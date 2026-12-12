import { NextRequest, NextResponse } from 'next/server'
import { PayrollDeliveryAction } from '@prisma/client'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import {
  EMPLOYEE_UUID_REGEX,
  getEmployeeReceiptXmlAndMeta,
  recordPayrollDeliveryLog
} from '@/lib/employee-payroll-service'
import { generateCfdiPdfFromXml } from '@/lib/cfdi-pdf'
import { sanitizeDownloadFilename } from '@/lib/download-filename'
import { getRealClientIp } from '@/lib/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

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

    const sp = request.nextUrl.searchParams
    const orgId = sp.get('orgId')
    const disposition = sp.get('disposition') === 'inline' ? 'inline' : 'attachment'

    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipt-pdf',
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
        { error: 'Recibo de nómina no encontrado o no autorizado.' },
        { status: 404, headers }
      )
    }

    const { pdfBuffer } = await generateCfdiPdfFromXml({
      xmlRaw: data.xmlContent,
      invoiceIdForFallback: data.uuid,
      isCancelled: data.isCancelled,
      cancellationInfo: data.cancellationInfo,
      templateType: 'nomina'
    })

    await recordPayrollDeliveryLog({
      context: authz.context,
      action: PayrollDeliveryAction.DOWNLOAD_PDF,
      format: 'PDF',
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
      'pdf'
    )

    const pdfHeaders = buildEmployeeHeaders({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${filename}"`
    })

    return new NextResponse(new Uint8Array(pdfBuffer), { status: 200, headers: pdfHeaders })
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
