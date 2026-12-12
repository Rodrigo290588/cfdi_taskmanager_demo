import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import crypto from 'crypto'
import { sendInvitationEmail } from '@/lib/mail'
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

// 2. Prevención de CSV Injection (Sanitización)
const sanitizeCSV = (str: string) => {
  let sanitized = str.trim()
  if (/^[=\+\-@\t\r]/.test(sanitized)) {
    sanitized = "'" + sanitized // Escapamos el inicio para neutralizar fórmulas
  }
  return sanitized
}

// 3. Tipos y Extracciones auxiliares
interface ValidUserInvite {
  email: string
  name: string
  systemRole: 'ADMIN' | 'AUDITOR' | 'VIEWER'
  customRoleId: string | null
  isProvider: boolean
  isEmployee: boolean
  companyIds: string[]
  providerRfc: string | null
  providerName: string | null
  employeeRfc: string | null
  employeeName: string | null
  existingUser: { id: string; name: string | null } | null
}

async function validateProviderInfo(
  isProvider: boolean,
  providerRfc: string,
  providerName: string,
  companyRfcs: string[]
): Promise<string | null> {
  if (!isProvider) return null
  if (!providerRfc) return 'El RFC es obligatorio para el rol Proveedor'
  const rfcRegex = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i
  if (!rfcRegex.test(providerRfc)) return 'El RFC del proveedor no tiene un formato válido'
  if (!providerName) return 'El nombre es obligatorio para el rol Proveedor'
  if (companyRfcs.length === 0) return 'Debes asignar al menos una empresa (RFC) al proveedor'
  return null
}

function resolveRole(
  roleName: string,
  customRoles: Array<{ id: string; name: string }>
) {
  let systemRole: 'ADMIN' | 'AUDITOR' | 'VIEWER' = 'VIEWER'
  let customRoleId: string | null = null
  let isProvider = false
  let isEmployee = false
  let errorMsg: string | null = null

  const roleNameLower = roleName.toLowerCase()
  if (roleNameLower === 'administrador' || roleName === 'ADMIN') {
    systemRole = 'ADMIN'
  } else if (roleNameLower === 'auditor' || roleName === 'AUDITOR') {
    systemRole = 'AUDITOR'
  } else if (roleNameLower === 'visualizador' || roleName === 'VIEWER') {
    systemRole = 'VIEWER'
  } else {
    const foundCustomRole = customRoles.find(r => r.name.toLowerCase() === roleNameLower)
    if (foundCustomRole) {
      customRoleId = foundCustomRole.id
      if (foundCustomRole.name.toLowerCase().includes('proveedor')) isProvider = true
      if (isEmployeeRoleName(foundCustomRole.name)) isEmployee = true
    } else {
      errorMsg = `El rol "${roleName}" no existe en la organización`
    }
  }

  return { systemRole, customRoleId, isProvider, isEmployee, errorMsg }
}

async function validateUserExistence(email: string, membershipOrgId: string) {
  const existingUser = await prisma.user.findUnique({ where: { email } })
  if (existingUser) {
    const existingMembership = await prisma.member.findFirst({
      where: { userId: existingUser.id, organizationId: membershipOrgId }
    })
    if (existingMembership) {
      return { errorMsg: `El usuario con correo ${email} ya es miembro de esta organización`, existingUser: null }
    }
  }
  return { errorMsg: null, existingUser }
}

function resolveCompanyIds(
  companyRfcs: string[],
  companies: Array<{ id: string; rfc: string }>
): { companyIds: string[]; errorMsg: string | null } {
  const companyIds: string[] = []
  for (const rfc of companyRfcs) {
    const found = companies.find(c => c.rfc.toUpperCase() === rfc.toUpperCase())
    if (found) companyIds.push(found.id)
    else return { companyIds: [], errorMsg: `La empresa con RFC "${rfc}" no existe o no tienes acceso` }
  }
  return { companyIds, errorMsg: null }
}

async function parseLineColumns(
  cols: string[],
  rowNumber: number,
  customRoles: Array<{ id: string; name: string }>,
  companies: Array<{ id: string; rfc: string }>,
  membershipOrgId: string
): Promise<{ error?: { rowNumber: number; message: string }; invite?: ValidUserInvite }> {
  const email = cols[0].toLowerCase()
  const name = cols[1]
  const roleName = cols[2]
  const companyRfcs = cols[3] ? cols[3].split(',').map(r => sanitizeCSV(r)).filter(r => r.length > 0) : []
  const fifthColumnRfc = cols[4] || ''
  const sixthColumnName = cols[5] || ''

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: { rowNumber, message: 'Formato de correo electrónico inválido' } }
  }

  if (name.length < 2) {
    return { error: { rowNumber, message: 'El nombre debe tener al menos 2 caracteres' } }
  }

  const { systemRole, customRoleId, isProvider, isEmployee, errorMsg } = resolveRole(roleName, customRoles)
  if (errorMsg) return { error: { rowNumber, message: errorMsg } }

  if (isEmployee) {
    const emailCheck = validateCorporateEmployeeEmail(email)
    if (!emailCheck.ok) {
      return { error: { rowNumber, message: emailCheck.error } }
    }
    const rfcCheck = validateEmployeeRfc(fifthColumnRfc)
    if (!rfcCheck.ok) {
      return {
        error: {
          rowNumber,
          message: 'El RFC del empleado (columna 5) es obligatorio y debe ser un RFC de persona física válido (13 caracteres)'
        }
      }
    }
    const empNameCheck = validateEmployeeName(sixthColumnName)
    if (!empNameCheck.ok) {
      return {
        error: {
          rowNumber,
          message: 'El nombre del empleado (columna 6) es obligatorio y debe tener al menos 2 caracteres'
        }
      }
    }

    const { companyIds, errorMsg: companyError } = resolveCompanyIds(companyRfcs, companies)
    if (companyError) return { error: { rowNumber, message: companyError } }

    const { errorMsg: userError, existingUser } = await validateUserExistence(email, membershipOrgId)
    if (userError) return { error: { rowNumber, message: userError } }

    return {
      invite: {
        email,
        name,
        systemRole,
        customRoleId,
        isProvider: false,
        isEmployee: true,
        companyIds,
        providerRfc: null,
        providerName: null,
        employeeRfc: rfcCheck.normalizedRfc,
        employeeName: empNameCheck.normalizedName,
        existingUser
      }
    }
  }

  const providerError = await validateProviderInfo(isProvider, fifthColumnRfc, sixthColumnName, companyRfcs)
  if (providerError) return { error: { rowNumber, message: providerError } }

  const { companyIds, errorMsg: companyError } = resolveCompanyIds(companyRfcs, companies)
  if (companyError) return { error: { rowNumber, message: companyError } }

  const { errorMsg: userError, existingUser } = await validateUserExistence(email, membershipOrgId)
  if (userError) return { error: { rowNumber, message: userError } }

  return {
    invite: {
      email, name, systemRole, customRoleId, isProvider, isEmployee: false, companyIds,
      providerRfc: isProvider ? fifthColumnRfc.toUpperCase() : null,
      providerName: isProvider ? sixthColumnName : null,
      employeeRfc: null,
      employeeName: null,
      existingUser
    }
  }
}

async function processLine(
  line: string,
  rowNumber: number,
  customRoles: Array<{ id: string; name: string }>,
  companies: Array<{ id: string; rfc: string }>,
  membershipOrgId: string
): Promise<{ error?: { rowNumber: number; message: string }; invite?: ValidUserInvite }> {
  const trimmedLine = line.trim()
  if (!trimmedLine) return {}
  
  if (rowNumber === 1 && !trimmedLine.includes('@')) return {}

  const cols = trimmedLine.split('|').map(c => sanitizeCSV(c))
  if (cols.length < 3) {
    return { error: { rowNumber, message: 'La fila no tiene el formato mínimo requerido (Correo | Nombre | Rol)' } }
  }

  return parseLineColumns(cols, rowNumber, customRoles, companies, membershipOrgId)
}

async function validateAndSaveFile(request: NextRequest): Promise<{ errorResponse?: NextResponse, filePath?: string, fileBuffer?: Buffer }> {
  const formData = await request.formData()
  const file = formData.get('file') as File | null

  if (!file) {
    return { errorResponse: NextResponse.json({ error: 'No se recibió ningún archivo' }, { status: 400 }) }
  }

  const MAX_SIZE = 5 * 1024 * 1024
  if (file.size > MAX_SIZE) {
    return { errorResponse: NextResponse.json({ error: 'El archivo excede el límite permitido de 5MB' }, { status: 400 }) }
  }

  if (!file.name.toLowerCase().endsWith('.txt') || file.type !== 'text/plain') {
    return { errorResponse: NextResponse.json({ error: 'Tipo de archivo no permitido. Solo se admite texto plano (.txt)' }, { status: 400 }) }
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
    if (buffer[i] === 0) {
      return { errorResponse: NextResponse.json({ error: 'Contenido inválido. El archivo parece ser un binario disfrazado.' }, { status: 400 }) }
    }
  }

  return { fileBuffer: buffer }
}

async function insertValidUsers(
  validUsersToInvite: Array<ValidUserInvite>,
  sessionUserId: string,
  membership: { organizationId: string; organization: { name: string } }
): Promise<number> {
  let invitedCount = 0
  for (const invite of validUsersToInvite) {
    const plainToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = crypto.createHash('sha256').update(plainToken).digest('hex')
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000)

    await prisma.$transaction(async (tx) => {
      let userId = invite.existingUser?.id

      if (!userId) {
        const newUser = await tx.user.create({
          data: {
            email: invite.email,
            name: invite.name,
            systemRole: 'USER',
            onboardingStep: 'ORGANIZATION_INVITATION',
            onboardingData: {
              invitedBy: sessionUserId,
              invitedAt: new Date(),
              organizationId: membership.organizationId
            }
          }
        })
        userId = newUser.id
      }

      const newMember = await tx.member.create({
        data: {
          userId: userId,
          organizationId: membership.organizationId,
          role: invite.systemRole,
          customRoleId: invite.customRoleId,
          status: 'PENDING',
          invitationTokenHash: tokenHash,
          invitationExpiresAt: expiresAt,
          providerRfc: invite.providerRfc,
          providerName: invite.providerName,
          employeeRfc: invite.employeeRfc,
          employeeName: invite.employeeName,
          ...(invite.isEmployee
            ? {
                ...EMPLOYEE_MEMBER_FLAGS,
                granularPermissions: { ...EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS }
              }
            : {})
        }
      })

      if (invite.companyIds && invite.companyIds.length > 0) {
        await tx.companyAccess.createMany({
          data: invite.companyIds.map((companyId: string) => ({
            companyId,
            memberId: newMember.id,
            organizationId: membership.organizationId,
            role: invite.systemRole,
            customRoleId: invite.customRoleId
          }))
        })
      }
    })

    await sendInvitationEmail({
      to: invite.email,
      name: invite.existingUser?.name || invite.name,
      invitationToken: plainToken,
      organizationName: membership.organization.name,
      organizationId: membership.organizationId,
      isProvider: invite.isProvider
    }).catch(err => console.error("Error sending bulk email", err))

    invitedCount++
  }
  return invitedCount
}

async function getContextData(organizationId: string) {
  await ensureEmployeeRoleForOrganization(organizationId)

  const customRoles = await prisma.customRole.findMany({
    where: { organizationId }
  })

  const orgMembers = await prisma.member.findMany({
    where: { organizationId },
    select: { userId: true }
  })
  const userIds = orgMembers.map(m => m.userId)
  const companies = await prisma.company.findMany({
    where: { createdBy: { in: userIds } }
  })

  return { customRoles, companies }
}

async function processFileLines(
  fileBuffer: Buffer,
  customRoles: Array<{ id: string; name: string }>,
  companies: Array<{ id: string; rfc: string }>,
  organizationId: string
) {
  const errors: Array<{ rowNumber: number; message: string }> = []
  const validUsersToInvite: Array<ValidUserInvite> = []

  const lines = fileBuffer.toString('utf8').split(/\r?\n/)

  let rowNumber = 0
  for (const line of lines) {
    rowNumber++
    const { error, invite } = await processLine(line, rowNumber, customRoles, companies, organizationId)
    if (error) errors.push(error)
    if (invite) validUsersToInvite.push(invite)
  }

  return { errors, validUsersToInvite }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const membership = await prisma.member.findFirst({
      where: { userId: session.user.id, status: { equals: 'APPROVED' } },
      include: { organization: true }
    })
    if (!membership) {
      return NextResponse.json({ error: 'No perteneces a ninguna organización' }, { status: 404 })
    }

    // Only organization owner, admin or super admin can invite users
    const isOwner = membership.organization.ownerId === session.user.id
    const isSuperAdmin = (session.user.systemRole as string) === 'SUPER_ADMIN'
    const isAdmin = membership.role === 'ADMIN'

    if (!isOwner && !isSuperAdmin && !isAdmin) {
      return NextResponse.json({ error: 'No tienes permisos para invitar usuarios' }, { status: 403 })
    }

    const fileValidationResult = await validateAndSaveFile(request)
    if (fileValidationResult.errorResponse) return fileValidationResult.errorResponse
    const fileBuffer = fileValidationResult.fileBuffer!

    const { customRoles, companies } = await getContextData(membership.organizationId)

    const { errors, validUsersToInvite } = await processFileLines(fileBuffer, customRoles, companies, membership.organizationId)

    if (errors.length > 0) {
      return NextResponse.json({ success: false, message: 'Se encontraron errores en el archivo', errors }, { status: 400 })
    }

    const invitedCount = await insertValidUsers(validUsersToInvite, session.user.id, membership)

    return NextResponse.json({
      success: true,
      message: `Se han invitado exitosamente a ${invitedCount} usuarios`,
      invitedCount
    })

  } catch (error) {
    console.error(`[SECURITY LOG - ${new Date().toISOString()}] Bulk Upload Error:`, error)
    return NextResponse.json(
      { error: 'Error interno al procesar el archivo. Contacte al administrador.' },
      { status: 500 }
    )
  }
}
