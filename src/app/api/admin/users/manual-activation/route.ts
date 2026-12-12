import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { canMemberUseManualActivation } from '@/lib/admin-roles'
import { createAuditEntry } from '@/lib/audit'
import { rateLimitByUserId, RateLimitError } from '@/lib/rate-limit'
import { SAT_SECURITY_HEADERS } from '@/lib/sat-gate-helpers'
import { getRealClientIp } from '@/lib/security'
import { ManualActivationError, provisionUserWithManualCode } from '@/lib/user-invitation-service'
import {
  isEmployeeRoleName,
  validateCorporateEmployeeEmail,
  validateEmployeeRfc
} from '@/lib/employee-validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i

const manualActivationSchema = z.object({
  email: z.string().trim().email('Correo electrónico inválido').max(254, 'El correo es demasiado largo'),
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo'),
  roleId: z.string().trim().min(1, 'El rol es requerido'),
  companyIds: z.array(z.string().trim().min(1)).optional().default([]),
  providerRfc: z.string().trim().optional(),
  providerName: z.string().trim().optional(),
  employeeRfc: z.string().trim().optional(),
  employeeName: z.string().trim().optional(),
  ttlMinutes: z.number().int().min(10).max(60).optional(),
  orgId: z.string().trim().optional()
}).strict()

function buildNoStoreHeaders(): Headers {
  const headers = new Headers()
  Object.entries(SAT_SECURITY_HEADERS).forEach(([k, v]) => headers.set(k, v))
  headers.set('Cache-Control', 'no-store, private, no-cache, max-age=0')
  headers.set('Pragma', 'no-cache')
  return headers
}

export async function POST(request: NextRequest) {
  const baseHeaders = buildNoStoreHeaders()

  try {
    const session = await auth()

    if (!session?.user) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 401, headers: baseHeaders }
      )
    }

    rateLimitByUserId({
      userId: session.user.id,
      key: 'admin-manual-activation-create',
      limit: 20,
      windowMs: 60_000
    })

    const body = await request.json()
    const validatedData = manualActivationSchema.parse(body)
    const {
      email,
      name,
      roleId,
      companyIds,
      providerRfc,
      providerName,
      employeeRfc,
      employeeName,
      ttlMinutes,
      orgId
    } = validatedData

    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        status: 'APPROVED',
        ...(orgId ? { organizationId: orgId } : {})
      },
      include: {
        organization: true,
        customRole: {
          select: {
            canManageOrg: true,
            granularPermissions: true
          }
        }
      }
    })

    if (!membership) {
      return NextResponse.json(
        { error: 'No perteneces a ninguna organización' },
        { status: 404, headers: baseHeaders }
      )
    }

    const isOwner = membership.organization.ownerId === session.user.id
    const isAllowed = await canMemberUseManualActivation({
      organizationId: membership.organizationId,
      systemRole: session.user.systemRole as string | undefined,
      isOwner,
      membership: {
        role: membership.role,
        customRole: membership.customRole
      }
    })

    if (!isAllowed) {
      return NextResponse.json(
        { error: 'No tienes permisos para dar de alta usuarios con código manual' },
        { status: 403, headers: baseHeaders }
      )
    }

    const uniqueCompanyIds = Array.from(new Set(companyIds))
    const isSystemRole = ['ADMIN', 'AUDITOR', 'VIEWER'].includes(roleId)
    if (!isSystemRole) {
      const targetCustomRole = await prisma.customRole.findFirst({
        where: {
          id: roleId,
          organizationId: membership.organizationId
        },
        select: { name: true }
      })

      const isProvider = Boolean(targetCustomRole?.name.toLowerCase().includes('proveedor'))
      if (isProvider) {
        if (!providerRfc || !RFC_REGEX.test(providerRfc)) {
          return NextResponse.json(
            { error: 'El RFC del proveedor es obligatorio y debe tener un formato válido' },
            { status: 400, headers: baseHeaders }
          )
        }
        if (!providerName) {
          return NextResponse.json(
            { error: 'El nombre del proveedor es obligatorio' },
            { status: 400, headers: baseHeaders }
          )
        }
        if (uniqueCompanyIds.length === 0) {
          return NextResponse.json(
            { error: 'Debes asignar al menos una empresa al proveedor' },
            { status: 400, headers: baseHeaders }
          )
        }
      }

      const isEmployee = isEmployeeRoleName(targetCustomRole?.name) || isEmployeeRoleName(roleId)
      if (isEmployee) {
        const emailCheck = validateCorporateEmployeeEmail(email)
        if (!emailCheck.ok) {
          return NextResponse.json(
            { error: emailCheck.error },
            { status: 400, headers: baseHeaders }
          )
        }
        const rfcCheck = validateEmployeeRfc(employeeRfc || '')
        if (!rfcCheck.ok) {
          return NextResponse.json(
            { error: rfcCheck.error },
            { status: 400, headers: baseHeaders }
          )
        }
      }
    }

    if (uniqueCompanyIds.length > 0) {
      const existingCompanies = await prisma.company.findMany({
        where: { id: { in: uniqueCompanyIds } },
        select: { id: true }
      })
      if (existingCompanies.length !== uniqueCompanyIds.length) {
        return NextResponse.json(
          { error: 'Una o más empresas seleccionadas no existen' },
          { status: 400, headers: baseHeaders }
        )
      }
    }

    const result = await provisionUserWithManualCode({
      organizationId: membership.organizationId,
      invitedByUserId: session.user.id,
      email,
      name,
      roleId,
      companyIds: uniqueCompanyIds,
      providerRfc: providerRfc ? providerRfc.toUpperCase() : undefined,
      providerName,
      employeeRfc: employeeRfc ? employeeRfc.toUpperCase() : undefined,
      employeeName: employeeName || name,
      ttlMinutes
    })

    await createAuditEntry({
      tableName: 'members',
      recordId: result.memberId,
      action: 'CREATE',
      userId: session.user.id,
      userEmail: session.user.email,
      ipAddress: getRealClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
      description: 'Alta de usuario mediante código de activación manual sin correo',
      newValues: {
        targetUserId: result.userId,
        targetEmail: email.toLowerCase(),
        organizationId: membership.organizationId,
        activationMode: 'MANUAL_CODE',
        expiresAt: result.expiresAt.toISOString(),
        existingUser: result.existingUser
      }
    }).catch(auditErr => {
      console.error('[admin/users/manual-activation] audit error:', auditErr instanceof Error ? auditErr.message : String(auditErr))
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Usuario creado con código de activación manual. Comparte el código por un canal interno autorizado.',
        memberId: result.memberId,
        userId: result.userId,
        existingUser: result.existingUser,
        activationCode: result.activationCode,
        activationUrl: '/auth/activate',
        expiresAt: result.expiresAt.toISOString()
      },
      { headers: baseHeaders }
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      const retrySec = Math.max(1, Math.ceil(error.retryAfterMs / 1000))
      baseHeaders.set('Retry-After', String(retrySec))
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: baseHeaders }
      )
    }

    if (error instanceof ManualActivationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: baseHeaders }
      )
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'Datos inválidos',
          details: error.issues.map(issue => ({
            field: issue.path.join('.'),
            message: issue.message
          }))
        },
        { status: 400, headers: baseHeaders }
      )
    }

    console.error('[admin/users/manual-activation POST]', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500, headers: baseHeaders }
    )
  }
}
