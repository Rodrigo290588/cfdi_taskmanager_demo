import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import { listEmployeePayrollReceiptsForExport } from '@/lib/employee-payroll-service'
import { buildEmployeeReceiptsXlsx } from '@/lib/employee-receipts-xlsx'
import { sanitizeDownloadFilename } from '@/lib/download-filename'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const exportQuerySchema = z.strictObject({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  satStatus: z.enum(['ALL', 'VIGENTE', 'CANCELADO', 'NO_ENCONTRADO']).default('ALL'),
  tipoNomina: z.enum(['ALL', 'O', 'E']).default('ALL'),
  companyId: z.string().trim().min(1).max(64).optional(),
  search: z.string().trim().max(120).optional(),
  orgId: z.string().trim().max(64).optional()
})

export async function GET(request: NextRequest) {
  const headers = buildEmployeeHeaders()

  try {
    const sp = request.nextUrl.searchParams
    const rawParams = Object.fromEntries(
      Array.from(sp.entries()).filter(([, v]) => v !== '')
    )
    const parsed = exportQuerySchema.parse(rawParams)

    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipts-export',
      limit: 30,
      orgId: parsed.orgId
    })
    if (!authz.ok) return authz.response

    const receipts = await listEmployeePayrollReceiptsForExport({
      context: authz.context,
      filters: {
        year: parsed.year,
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        satStatus: parsed.satStatus,
        tipoNomina: parsed.tipoNomina,
        companyId: parsed.companyId,
        search: parsed.search
      }
    })

    const periodLabel =
      parsed.startDate || parsed.endDate
        ? `${parsed.startDate ? parsed.startDate.toISOString().slice(0, 10) : '...'} al ${parsed.endDate ? parsed.endDate.toISOString().slice(0, 10) : '...'}`
        : parsed.year
          ? `Ejercicio ${parsed.year}`
          : 'Histórico'

    const xlsxBytes = await buildEmployeeReceiptsXlsx({
      employee: {
        name: authz.context.employeeName,
        email: authz.context.userEmail,
        rfc: authz.context.employeeRfc,
        organizationName: authz.context.organizationName
      },
      periodLabel,
      receipts
    })

    const fileSuffix =
      parsed.startDate && parsed.endDate
        ? `${parsed.startDate.toISOString().slice(0, 10)}_a_${parsed.endDate.toISOString().slice(0, 10)}`
        : parsed.year
          ? String(parsed.year)
          : 'historico'

    const filename = sanitizeDownloadFilename(
      `reporte_nomina_${authz.context.employeeRfc}_${fileSuffix}`,
      `reporte_nomina_${authz.context.employeeRfc}`,
      'xlsx'
    )

    const xlsxHeaders = buildEmployeeHeaders({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`
    })

    return new NextResponse(Buffer.from(xlsxBytes), { status: 200, headers: xlsxHeaders })
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
