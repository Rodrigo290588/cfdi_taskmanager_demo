import { prisma } from '@/lib/prisma'
import { getSystemRoleOverrideForOrg, isSystemRoleId } from '@/lib/admin-roles'
import { ORG_ID_REGEX } from '@/lib/provider-context'
import { isEmployeeRoleName, validateEmployeeRfc } from '@/lib/employee-validation'

export interface EmployeeContext {
  memberId: string
  userId: string
  userEmail: string
  userName: string
  organizationId: string
  organizationName: string
  employeeRfc: string
  employeeName: string
  customRoleName: string | null
  granularPermissions: Record<string, boolean>
}

export type ResolveEmployeeContextResult =
  | { ok: true; context: EmployeeContext }
  | { ok: false; status: 400 | 403 | 404; error: string }

function toBooleanMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, boolean> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val === 'boolean') {
      out[key] = val
    }
  }
  return out
}

export async function resolveEmployeeContext(
  userId: string,
  requestedOrgId?: string | null
): Promise<ResolveEmployeeContextResult> {
  const normalizedOrgId = typeof requestedOrgId === 'string' ? requestedOrgId.trim() : ''
  if (normalizedOrgId) {
    if (normalizedOrgId.length > 40 || !ORG_ID_REGEX.test(normalizedOrgId)) {
      return {
        ok: false,
        status: 400,
        error: 'orgId inválido (se esperaba un identificador válido de organización)'
      }
    }
  }

  const members = await prisma.member.findMany({
    where: {
      userId,
      status: 'APPROVED',
      ...(normalizedOrgId ? { organizationId: normalizedOrgId } : {})
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      organization: {
        select: {
          id: true,
          name: true
        }
      },
      user: {
        select: {
          email: true,
          name: true
        }
      },
      customRole: true
    }
  })

  if (members.length === 0) {
    return {
      ok: false,
      status: 404,
      error: 'No se encontró una membresía aprobada para consultar recibos de nómina.'
    }
  }

  const resolvedMembers = await Promise.all(
    members.map(async member => {
      let granularPermissions: Record<string, boolean>
      if (member.customRole?.granularPermissions && typeof member.customRole.granularPermissions === 'object') {
        granularPermissions = toBooleanMap(member.customRole.granularPermissions)
      } else if (!member.customRoleId && isSystemRoleId(member.role)) {
        const override = await getSystemRoleOverrideForOrg(member.organizationId, member.role)
        granularPermissions = override.granularPermissions
      } else {
        granularPermissions = toBooleanMap(member.granularPermissions)
      }

      const hasPortalPermission =
        granularPermissions.employeePortalReceipts === true ||
        isEmployeeRoleName(member.customRole?.name)

      return {
        member,
        granularPermissions,
        hasPortalPermission
      }
    })
  )

  const selected =
    resolvedMembers.find(item => Boolean(item.member.employeeRfc) && item.hasPortalPermission) ||
    resolvedMembers.find(item => Boolean(item.member.employeeRfc)) ||
    resolvedMembers.find(item => item.hasPortalPermission) ||
    resolvedMembers[0]

  if (!selected.hasPortalPermission) {
    return {
      ok: false,
      status: 403,
      error: 'Tu rol no tiene habilitado el acceso al Portal de Empleados.'
    }
  }

  const rfcCheck = validateEmployeeRfc(selected.member.employeeRfc || '')
  if (!rfcCheck.ok) {
    return {
      ok: false,
      status: 403,
      error: 'Tu cuenta no tiene un RFC de empleado válido configurado. Contacta a Recursos Humanos.'
    }
  }

  const userEmail = selected.member.user?.email || ''
  const userName = selected.member.employeeName || selected.member.user?.name || userEmail

  return {
    ok: true,
    context: {
      memberId: selected.member.id,
      userId,
      userEmail,
      userName,
      organizationId: selected.member.organizationId,
      organizationName: selected.member.organization.name,
      employeeRfc: rfcCheck.normalizedRfc,
      employeeName: userName,
      customRoleName: selected.member.customRole?.name ?? null,
      granularPermissions: selected.granularPermissions
    }
  }
}
