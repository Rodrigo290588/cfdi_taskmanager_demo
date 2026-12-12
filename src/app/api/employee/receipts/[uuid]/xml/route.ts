import { NextRequest, NextResponse } from 'next/server'
import { PayrollDeliveryAction } from '@prisma/client'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import {
  EMPLOYEE_UUID_REGEX,
  getEmployeeReceiptXmlAndMeta,
  recordPayrollDeliveryLog
} from '@/lib/employee-payroll-service'
import { sanitizeDownloadFilename } from '@/lib/download-filename'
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
      rateLimitKey: 'employee-receipt-xml',
      limit: 180,
      windowMs: 60 * 60 * 1000,
      orgId
    })
    if (!authz.ok) return authz.response

    const data = await getEmployeeReceiptXmlAndMeta({
      context: authz.context,
      uuid: cleanUuid
    })

    if (!data) {
      return NextResponse.json(
        { error: 'Archivo XML no encontrado o no autorizado.' },
        { status: 404, headers }
      )
    }

    await recordPayrollDeliveryLog({
      context: authz.context,
      action: PayrollDeliveryAction.DOWNLOAD_XML,
      format: 'XML',
      payrollReceiptId: data.receiptId,
      companyId: data.companyId,
      issuerRfc: data.issuerRfc,
      uuid: data.uuid,
      satStatusSnapshot: data.satStatus,
      periodLabel: data.fechaPagoIso,
      ipAddress: getRealClientIp(request.headers),
      userAgent: request.headers.get('user-agent')
    })

    const filename = sanitizeDownloadFilename(
      `nomina_${data.fechaPagoIso}_${data.uuid}`,
      `nomina_${data.uuid}`,
      'xml'
    )

    const xmlHeaders = buildEmployeeHeaders({
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`
    })

    return new NextResponse(data.xmlContent, { status: 200, headers: xmlHeaders })
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
