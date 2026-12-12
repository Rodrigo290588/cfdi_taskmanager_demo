import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { isEmployeeRoleName } from '@/lib/employee-validation'

export const EMPLOYEE_ROLE_NAME = 'Empleado'
export const EMPLOYEE_ROLE_DESCRIPTION = 'Acceso exclusivo al portal de recibos de nómina del empleado.'

export const EMPLOYEE_MEMBER_FLAGS = {
  canViewEmission: false,
  canViewReception: false,
  canViewPayroll: false,
  canViewSatPortal: false,
  canViewMassDownloads: false,
  canManageOrg: false,
  canUseAiChat: false
} as const

export const EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS: Readonly<Record<string, boolean>> = {
  emissionDashboard: false,
  emissionWorkpaper: false,
  emissionPartial: false,
  emissionCancelations: false,
  receptionDashboard: false,
  receptionFiscalAudit: false,
  receptionCancellationAlerts: false,
  receptionBusinessRules: false,
  receptionBusinessRulePueForma99: false,
  receptionBusinessRuleResicoRetention: false,
  receptionBusinessRuleObjetoImpVsIva: false,
  receptionWorkpaper: false,
  payrollDashboard: false,
  payrollReceipts: false,
  payrollDeliveryAudit: false,
  employeePortalReceipts: true,
  satConnection: false,
  satCfdiStatus: false,
  massKeys: false,
  massRequests: false,
  massVerification: false,
  massPackages: false,
  massPanel: false,
  orgCompanies: false,
  orgUsers: false,
  orgUsersManualActivation: false,
  orgProfiles: false,
  orgRoles: false,
  orgSettings: false,
  providerDashboard: false,
  providerPaymentsUpdate: false,
  providerBusinessRules: false,
  providerBusinessRulePueForma99: false,
  providerBusinessRuleResicoRetention: false,
  providerBusinessRuleObjetoImpVsIva: false
}

type RoleDbClient = PrismaClient | Prisma.TransactionClient

export async function ensureEmployeeRoleForOrganization(
  organizationId: string,
  prismaClient: RoleDbClient = prisma
) {
  const existing = await prismaClient.customRole.findFirst({
    where: {
      organizationId,
      name: {
        equals: EMPLOYEE_ROLE_NAME,
        mode: 'insensitive'
      }
    }
  })

  if (existing) {
    return existing
  }

  try {
    return await prismaClient.customRole.create({
      data: {
        organizationId,
        name: EMPLOYEE_ROLE_NAME,
        description: EMPLOYEE_ROLE_DESCRIPTION,
        ...EMPLOYEE_MEMBER_FLAGS,
        granularPermissions: { ...EMPLOYEE_DEFAULT_GRANULAR_PERMISSIONS }
      }
    })
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : ''

    if (code === 'P2002') {
      const concurrent = await prismaClient.customRole.findFirst({
        where: {
          organizationId,
          name: {
            equals: EMPLOYEE_ROLE_NAME,
            mode: 'insensitive'
          }
        }
      })
      if (concurrent) return concurrent
    }
    throw error
  }
}

export function isMemberEmployeeOnly(input: {
  canViewEmission?: boolean | null
  canViewReception?: boolean | null
  canViewPayroll?: boolean | null
  canViewSatPortal?: boolean | null
  canViewMassDownloads?: boolean | null
  canManageOrg?: boolean | null
  canUseAiChat?: boolean | null
  granularPermissions?: Record<string, unknown> | null
  customRoleName?: string | null
}): boolean {
  const hasOtherModules =
    Boolean(input.canManageOrg) ||
    Boolean(input.canViewEmission) ||
    Boolean(input.canViewReception) ||
    Boolean(input.canViewPayroll) ||
    Boolean(input.canViewSatPortal) ||
    Boolean(input.canViewMassDownloads)

  if (hasOtherModules) return false

  return (
    input.granularPermissions?.employeePortalReceipts === true ||
    isEmployeeRoleName(input.customRoleName)
  )
}
