import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import { listEmployeePayrollReceipts } from '@/lib/employee-payroll-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const receiptsQuerySchema = z.strictObject({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  satStatus: z.enum(['ALL', 'VIGENTE', 'CANCELADO', 'NO_ENCONTRADO']).default('ALL'),
  tipoNomina: z.enum(['ALL', 'O', 'E']).default('ALL'),
  companyId: z.string().trim().min(1).max(64).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  orgId: z.string().trim().max(64).optional()
})

export async function GET(request: NextRequest) {
  const headers = buildEmployeeHeaders()

  try {
    const sp = request.nextUrl.searchParams
    const rawParams = Object.fromEntries(
      Array.from(sp.entries()).filter(([, v]) => v !== '')
    )
    const parsed = receiptsQuerySchema.parse(rawParams)

    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipts-list',
      limit: 120,
      orgId: parsed.orgId
    })
    if (!authz.ok) return authz.response

    const data = await listEmployeePayrollReceipts({
      context: authz.context,
      filters: {
        year: parsed.year,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        satStatus: parsed.satStatus,
        tipoNomina: parsed.tipoNomina,
        companyId: parsed.companyId,
        search: parsed.search,
        page: parsed.page,
        pageSize: parsed.pageSize
      }
    })

    return NextResponse.json(
      {
        success: true,
        employee: {
          name: authz.context.employeeName,
          email: authz.context.userEmail,
          rfc: authz.context.employeeRfc,
          organizationName: authz.context.organizationName
        },
        ...data
      },
      { status: 200, headers: authz.headers }
    )
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
