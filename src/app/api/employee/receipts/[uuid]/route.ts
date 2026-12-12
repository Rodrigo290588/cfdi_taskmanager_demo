import { NextRequest, NextResponse } from 'next/server'
import { PayrollDeliveryAction } from '@prisma/client'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import {
  EMPLOYEE_UUID_REGEX,
  getEmployeeReceiptDetail,
  recordPayrollDeliveryLog
} from '@/lib/employee-payroll-service'
import { getRealClientIp } from '@/lib/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ uuid: string }> }
) {
  const headers = buildEmployeeHeaders()

  try {
    const { uuid } = await context.params
    const cleanUuid = (uuid || '').trim()
    if (!EMPLOYEE_UUID_REGEX.test(cleanUuid)) {
      return NextResponse.json(
        { error: 'Folio fiscal (UUID) inválido.' },
        { status: 400, headers }
      )
    }

    const orgId = request.nextUrl.searchParams.get('orgId')
    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipt-detail',
      limit: 120,
      orgId
    })
    if (!authz.ok) return authz.response

    const detail = await getEmployeeReceiptDetail({
      context: authz.context,
      uuid: cleanUuid
    })

    if (!detail) {
      return NextResponse.json(
        { error: 'Recibo de nómina no encontrado o no autorizado.' },
        { status: 404, headers }
      )
    }

    await recordPayrollDeliveryLog({
      context: authz.context,
      action: PayrollDeliveryAction.VIEW_DETAIL,
      format: 'DETAIL',
      payrollReceiptId: detail.id,
      companyId: detail.companyId,
      issuerRfc: detail.issuerRfc,
      uuid: detail.uuid,
      satStatusSnapshot: detail.satStatus,
      periodLabel: detail.fechaPago,
      ipAddress: getRealClientIp(request.headers),
      userAgent: request.headers.get('user-agent')
    })

    return NextResponse.json(
      {
        success: true,
        receipt: detail
      },
      { status: 200, headers: authz.headers }
    )
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
