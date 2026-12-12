import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { sendInvitationEmail } from '@/lib/mail'
import { AdminRoleValidationError, resolveRoleForOrg } from '@/lib/admin-roles'
import {
  MANUAL_ACTIVATION_CODE_TTL_MINUTES,
  generateManualActivationCode,
  getManualActivationExpiresAt,
  hashManualActivationCode
} from '@/lib/manual-activation-code'
import {
  isEmployeeRoleName,
  validateCorporateEmployeeEmail,
  validateEmployeeName,
  validateEmployeeRfc
} from '@/lib/employee-validation'
import {
  EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS,
  EMPLOYEE_MEMBER_FLAGS,
  ensureEmployeeRoleForOrganization
} from '@/lib/employee-role'

export class UserInvitationValidationError extends Error {
  readonly statusCode: number
  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'UserInvitationValidationError'
    this.statusCode = statusCode
  }
}

export interface InviteUserServiceInput {
  organizationId: string
  invitedByUserId: string
  email: string
  name: string
  roleId: string
  companyIds?: string[]
  providerRfc?: string
  providerName?: string
  employeeRfc?: string
  employeeName?: string
}

export interface InviteUserServiceResult {
  success: true
  existingUser: boolean
  invitationToken: string
  memberId: string
  userId: string
  isProvider: boolean
  isEmployee: boolean
}

export async function inviteUserToOrganization({
  organizationId,
  invitedByUserId,
  email,
  name,
  roleId,
  companyIds = [],
  providerRfc,
  providerName,
  employeeRfc,
  employeeName
}: InviteUserServiceInput): Promise<InviteUserServiceResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      ownerId: true
    }
  })

  if (!organization) {
    throw new UserInvitationValidationError('Organización no encontrada', 404)
  }

  const normalizedEmail = email.trim().toLowerCase()
  const isSystemRole = ['ADMIN', 'AUDITOR', 'VIEWER'].includes(roleId)
  let systemRole: 'ADMIN' | 'AUDITOR' | 'VIEWER' = isSystemRole ? roleId as 'ADMIN' | 'AUDITOR' | 'VIEWER' : 'VIEWER'
  let customRoleId = isSystemRole ? null : roleId

  const customRoleObj = customRoleId
    ? await prisma.customRole.findUnique({ where: { id: customRoleId } })
    : null
  const isProvider = customRoleObj ? customRoleObj.name.toLowerCase().includes('proveedor') : false
  const isEmployee = isEmployeeRoleName(customRoleObj?.name) || isEmployeeRoleName(roleId)

  let normalizedEmployeeRfc: string | null = null
  let normalizedEmployeeName: string | null = null

  if (isEmployee) {
    const emailCheck = validateCorporateEmployeeEmail(normalizedEmail)
    if (!emailCheck.ok) {
      throw new UserInvitationValidationError(emailCheck.error, 400)
    }
    const rfcCheck = validateEmployeeRfc(employeeRfc || '')
    if (!rfcCheck.ok) {
      throw new UserInvitationValidationError(rfcCheck.error, 400)
    }
    const nameCheck = validateEmployeeName(employeeName || name)
    if (!nameCheck.ok) {
      throw new UserInvitationValidationError(nameCheck.error, 400)
    }
    const employeeRole = await ensureEmployeeRoleForOrganization(organizationId)
    systemRole = 'VIEWER'
    customRoleId = employeeRole.id
    normalizedEmployeeRfc = rfcCheck.normalizedRfc
    normalizedEmployeeName = nameCheck.normalizedName
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail }
  })

  if (existingUser) {
    const existingMembership = await prisma.member.findFirst({
      where: {
        userId: existingUser.id,
        organizationId
      }
    })

    if (existingMembership) {
      throw new UserInvitationValidationError('El usuario ya es miembro de esta organización', 409)
    }
  }

  const plainToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = crypto.createHash('sha256').update(plainToken).digest('hex')
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000)

  const { memberId, userId, existing } = await prisma.$transaction(async tx => {
    let targetUserId = existingUser?.id

    if (!targetUserId) {
      const newUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: name.trim(),
          systemRole: 'USER',
          onboardingStep: 'ORGANIZATION_INVITATION',
          onboardingData: {
            invitedBy: invitedByUserId,
            invitedAt: new Date(),
            organizationId
          }
        }
      })
      targetUserId = newUser.id
    }

    const member = await tx.member.create({
      data: {
        userId: targetUserId,
        organizationId,
        role: systemRole,
        customRoleId,
        status: 'PENDING',
        invitationTokenHash: tokenHash,
        invitationExpiresAt: expiresAt,
        providerRfc: providerRfc || null,
        providerName: providerName || null,
        employeeRfc: normalizedEmployeeRfc,
        employeeName: normalizedEmployeeName,
        ...(isEmployee
          ? {
              ...EMPLOYEE_MEMBER_FLAGS,
              granularPermissions: { ...EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS }
            }
          : {})
      }
    })

    if (companyIds.length > 0) {
      await tx.companyAccess.createMany({
        data: companyIds.map(companyId => ({
          companyId,
          memberId: member.id,
          organizationId,
          role: systemRole,
          customRoleId
        }))
      })
    }

    return {
      memberId: member.id,
      userId: targetUserId,
      existing: !!existingUser
    }
  })

  await sendInvitationEmail({
    to: normalizedEmail,
    name: existingUser?.name || name.trim(),
    invitationToken: plainToken,
    organizationName: organization.name,
    organizationId: organization.id,
    isProvider
  })

  return {
    success: true,
    existingUser: existing,
    invitationToken: plainToken,
    memberId,
    userId,
    isProvider,
    isEmployee
  }
}

export class ManualActivationError extends Error {
  readonly statusCode: number
  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'ManualActivationError'
    this.statusCode = statusCode
  }
}

export interface ManualActivationUserInput {
  organizationId: string
  invitedByUserId: string
  email: string
  name: string
  roleId: string
  companyIds?: string[]
  providerRfc?: string
  providerName?: string
  employeeRfc?: string
  employeeName?: string
  ttlMinutes?: number
}

export interface ManualActivationUserResult {
  success: true
  existingUser: boolean
  activationCode: string
  expiresAt: Date
  memberId: string
  userId: string
  isProvider: boolean
  isEmployee: boolean
}

export interface RegenerateManualActivationInput {
  organizationId: string
  memberId: string
  regeneratedByUserId: string
  ttlMinutes?: number
}

export interface RegenerateManualActivationResult {
  success: true
  memberId: string
  userId: string
  email: string
  name: string | null
  activationCode: string
  expiresAt: Date
}

function clampManualTtlMinutes(ttlMinutes?: number): number {
  if (typeof ttlMinutes !== 'number' || !Number.isFinite(ttlMinutes)) {
    return MANUAL_ACTIVATION_CODE_TTL_MINUTES
  }
  return Math.min(60, Math.max(10, Math.round(ttlMinutes)))
}

export async function provisionUserWithManualCode({
  organizationId,
  invitedByUserId,
  email,
  name,
  roleId,
  companyIds = [],
  providerRfc,
  providerName,
  employeeRfc,
  employeeName,
  ttlMinutes
}: ManualActivationUserInput): Promise<ManualActivationUserResult> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true }
  })

  if (!organization) {
    throw new ManualActivationError('Organización no encontrada', 404)
  }

  let resolvedRole: { systemRole: 'ADMIN' | 'AUDITOR' | 'VIEWER'; customRoleId: string | null }
  if (isEmployeeRoleName(roleId)) {
    const employeeRole = await ensureEmployeeRoleForOrganization(organizationId)
    resolvedRole = { systemRole: 'VIEWER', customRoleId: employeeRole.id }
  } else {
    try {
      resolvedRole = await resolveRoleForOrg(roleId, organizationId)
    } catch (err) {
      if (err instanceof AdminRoleValidationError) {
        throw new ManualActivationError(err.message, 400)
      }
      throw err
    }
  }

  let { systemRole, customRoleId } = resolvedRole
  const customRoleObj = customRoleId
    ? await prisma.customRole.findUnique({ where: { id: customRoleId }, select: { name: true } })
    : null
  const isProvider = customRoleObj ? customRoleObj.name.toLowerCase().includes('proveedor') : false
  const isEmployee = isEmployeeRoleName(customRoleObj?.name) || isEmployeeRoleName(roleId)

  const normalizedEmail = email.trim().toLowerCase()
  let normalizedEmployeeRfc: string | null = null
  let normalizedEmployeeName: string | null = null

  if (isEmployee) {
    const emailCheck = validateCorporateEmployeeEmail(normalizedEmail)
    if (!emailCheck.ok) {
      throw new ManualActivationError(emailCheck.error, 400)
    }
    const rfcCheck = validateEmployeeRfc(employeeRfc || '')
    if (!rfcCheck.ok) {
      throw new ManualActivationError(rfcCheck.error, 400)
    }
    const nameCheck = validateEmployeeName(employeeName || name)
    if (!nameCheck.ok) {
      throw new ManualActivationError(nameCheck.error, 400)
    }
    const employeeRole = await ensureEmployeeRoleForOrganization(organizationId)
    systemRole = 'VIEWER'
    customRoleId = employeeRole.id
    normalizedEmployeeRfc = rfcCheck.normalizedRfc
    normalizedEmployeeName = nameCheck.normalizedName
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true }
  })

  if (existingUser) {
    const existingMembership = await prisma.member.findFirst({
      where: {
        userId: existingUser.id,
        organizationId
      },
      select: { id: true }
    })

    if (existingMembership) {
      throw new ManualActivationError('El usuario ya es miembro de esta organización', 409)
    }
  }

  const effectiveTtl = clampManualTtlMinutes(ttlMinutes)
  const activationCode = generateManualActivationCode()
  const expiresAt = getManualActivationExpiresAt(effectiveTtl)
  const uniqueCompanyIds = Array.from(new Set(companyIds))

  const { memberId, userId, existing } = await prisma.$transaction(async tx => {
    let targetUserId = existingUser?.id

    if (!targetUserId) {
      const newUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: name.trim(),
          systemRole: 'USER',
          onboardingStep: 'ORGANIZATION_INVITATION',
          onboardingData: {
            invitedBy: invitedByUserId,
            invitedAt: new Date().toISOString(),
            organizationId,
            activationMode: 'MANUAL_CODE'
          }
        }
      })
      targetUserId = newUser.id
    }

    const member = await tx.member.create({
      data: {
        userId: targetUserId,
        organizationId,
        role: systemRole,
        customRoleId,
        status: 'PENDING',
        invitationTokenHash: null,
        invitationExpiresAt: null,
        activationMode: 'MANUAL_CODE',
        activationCodeExpiresAt: expiresAt,
        activationCodeAttempts: 0,
        providerRfc: providerRfc || null,
        providerName: providerName || null,
        employeeRfc: normalizedEmployeeRfc,
        employeeName: normalizedEmployeeName,
        ...(isEmployee
          ? {
              ...EMPLOYEE_MEMBER_FLAGS,
              granularPermissions: { ...EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS }
            }
          : {})
      }
    })

    const codeHash = hashManualActivationCode({
      code: activationCode,
      memberId: member.id,
      email: normalizedEmail
    })

    await tx.member.update({
      where: { id: member.id },
      data: { activationCodeHash: codeHash }
    })

    if (uniqueCompanyIds.length > 0) {
      await tx.companyAccess.createMany({
        data: uniqueCompanyIds.map(companyId => ({
          companyId,
          memberId: member.id,
          organizationId,
          role: systemRole,
          customRoleId
        }))
      })
    }

    return {
      memberId: member.id,
      userId: targetUserId,
      existing: !!existingUser
    }
  })

  return {
    success: true,
    existingUser: existing,
    activationCode,
    expiresAt,
    memberId,
    userId,
    isProvider,
    isEmployee
  }
}

export async function regenerateManualActivationCode({
  organizationId,
  memberId,
  ttlMinutes
}: RegenerateManualActivationInput): Promise<RegenerateManualActivationResult> {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true
        }
      }
    }
  })

  if (!member) {
    throw new ManualActivationError('Invitación o activación pendiente no encontrada', 404)
  }

  if (member.organizationId !== organizationId) {
    throw new ManualActivationError('No tienes permisos para regenerar códigos de otra organización', 403)
  }

  if (member.status !== 'PENDING' && member.status !== 'ONBOARDING') {
    throw new ManualActivationError('Solo se puede regenerar el código para usuarios pendientes de activación', 409)
  }

  const normalizedEmail = member.user.email.trim().toLowerCase()
  const effectiveTtl = clampManualTtlMinutes(ttlMinutes)
  const activationCode = generateManualActivationCode()
  const expiresAt = getManualActivationExpiresAt(effectiveTtl)
  const codeHash = hashManualActivationCode({
    code: activationCode,
    memberId: member.id,
    email: normalizedEmail
  })

  await prisma.member.update({
    where: { id: member.id },
    data: {
      activationMode: 'MANUAL_CODE',
      activationCodeHash: codeHash,
      activationCodeExpiresAt: expiresAt,
      activationCodeAttempts: 0,
      invitationTokenHash: null,
      invitationExpiresAt: null
    }
  })

  return {
    success: true,
    memberId: member.id,
    userId: member.user.id,
    email: normalizedEmail,
    name: member.user.name,
    activationCode,
    expiresAt
  }
}
