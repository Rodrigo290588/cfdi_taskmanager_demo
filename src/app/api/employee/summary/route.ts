import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import { getEmployeeAnnualSummary } from '@/lib/employee-payroll-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const summaryQuerySchema = z.strictObject({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  companyId: z.string().trim().min(1).max(64).optional(),
  orgId: z.string().trim().max(64).optional()
})

export async function GET(request: NextRequest) {
  const headers = buildEmployeeHeaders()

  try {
    const sp = request.nextUrl.searchParams
    const rawParams = Object.fromEntries(
      Array.from(sp.entries()).filter(([, v]) => v !== '')
    )
    const parsed = summaryQuerySchema.parse(rawParams)

    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipts-summary',
      limit: 120,
      orgId: parsed.orgId
    })
    if (!authz.ok) return authz.response

    const summary = await getEmployeeAnnualSummary({
      context: authz.context,
      year: parsed.year,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      companyId: parsed.companyId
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
        summary
      },
      { status: 200, headers: authz.headers }
    )
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
