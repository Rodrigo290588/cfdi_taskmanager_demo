import { NextRequest, NextResponse } from 'next/server'
import JSZip from 'jszip'
import { PayrollDeliveryAction } from '@prisma/client'
import { z } from 'zod'
import { authorizeEmployeeRequest, buildEmployeeHeaders, handleEmployeeApiError } from '@/lib/employee-api-helpers'
import {
  MAX_ZIP_PDF_RECEIPTS,
  MAX_ZIP_XML_RECEIPTS,
  getEmployeeReceiptXmlAndMeta,
  getEmployeeReceiptsForZip,
  recordPayrollDeliveryLog
} from '@/lib/employee-payroll-service'
import { generateCfdiPdfFromXml } from '@/lib/cfdi-pdf'
import { sanitizeDownloadFilename } from '@/lib/download-filename'
import { getRealClientIp } from '@/lib/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const zipRequestSchema = z.strictObject({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  tipoNomina: z.enum(['ALL', 'O', 'E']).default('ALL'),
  companyId: z.string().trim().min(1).max(64).optional(),
  format: z.enum(['XML', 'PDF', 'BOTH']).default('BOTH'),
  includeCancelled: z.boolean().default(false),
  orgId: z.string().trim().max(64).optional()
})

export async function POST(request: NextRequest) {
  const headers = buildEmployeeHeaders()

  try {
    const rawBody = await request.json()
    const parsed = zipRequestSchema.parse(rawBody)

    const authz = await authorizeEmployeeRequest({
      rateLimitKey: 'employee-receipts-zip',
      limit: 20,
      windowMs: 60 * 60 * 1000,
      orgId: parsed.orgId
    })
    if (!authz.ok) return authz.response

    const { receipts } = await getEmployeeReceiptsForZip({
      context: authz.context,
      year: parsed.year,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      tipoNomina: parsed.tipoNomina,
      companyId: parsed.companyId,
      includeCancelled: parsed.includeCancelled
    })

    if (receipts.length === 0) {
      return NextResponse.json(
        { error: 'No se encontraron recibos de nómina en el periodo seleccionado.' },
        { status: 404, headers: authz.headers }
      )
    }

    const includesPdf = parsed.format === 'PDF' || parsed.format === 'BOTH'
    if (!includesPdf && receipts.length > MAX_ZIP_XML_RECEIPTS) {
      return NextResponse.json(
        {
          error: `La descarga ZIP de XML permite máximo ${MAX_ZIP_XML_RECEIPTS} recibos por lote (encontrados: ${receipts.length}). Acota el rango de fechas.`
        },
        { status: 400, headers: authz.headers }
      )
    }

    if (includesPdf && receipts.length > MAX_ZIP_PDF_RECEIPTS) {
      return NextResponse.json(
        {
          error: `La descarga ZIP con PDF permite máximo ${MAX_ZIP_PDF_RECEIPTS} recibos por lote (encontrados: ${receipts.length}). Acota por trimestre o mes, o elige el formato "Solo XML".`
        },
        { status: 400, headers: authz.headers }
      )
    }

    const zip = new JSZip()
    const hasCancelledIncluded = parsed.includeCancelled && receipts.some(r => r.isCancelled)
    const vigentesFolder = hasCancelledIncluded ? zip.folder('vigentes') : zip
    const canceladosFolder = hasCancelledIncluded ? zip.folder('cancelados') : null

    let processedCount = 0
    let vigentesCount = 0
    let canceladosCount = 0

    for (const item of receipts) {
      const xmlData = await getEmployeeReceiptXmlAndMeta({
        context: authz.context,
        uuid: item.uuid
      })
      if (!xmlData) continue

      const targetFolder = item.isCancelled && canceladosFolder ? canceladosFolder : (vigentesFolder || zip)
      const prefix = item.isCancelled ? 'CANCELADO_nomina' : 'nomina'
      const baseName = `${prefix}_${item.fechaPago}_${item.uuid}`

      if (parsed.format === 'XML' || parsed.format === 'BOTH') {
        targetFolder.file(`${baseName}.xml`, xmlData.xmlContent)
      }

      if (includesPdf) {
        const { pdfBuffer } = await generateCfdiPdfFromXml({
          xmlRaw: xmlData.xmlContent,
          invoiceIdForFallback: xmlData.uuid,
          isCancelled: xmlData.isCancelled,
          cancellationInfo: xmlData.cancellationInfo,
          templateType: 'nomina'
        })
        targetFolder.file(`${baseName}.pdf`, pdfBuffer)
      }

      processedCount += 1
      if (item.isCancelled) canceladosCount += 1
      else vigentesCount += 1
    }

    if (processedCount === 0) {
      return NextResponse.json(
        { error: 'No se pudieron recuperar archivos XML/PDF válidos para los recibos del periodo.' },
        { status: 404, headers: authz.headers }
      )
    }

    const zipUint8 = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    })

    const periodLabel =
      parsed.startDate && parsed.endDate
        ? `${parsed.startDate.toISOString().slice(0, 10)}_a_${parsed.endDate.toISOString().slice(0, 10)}`
        : parsed.year
          ? String(parsed.year)
          : 'historico'

    const uniqueIssuerRfcs = Array.from(new Set(receipts.map(r => r.issuerRfc).filter(Boolean)))
    const uniqueCompanyIds = Array.from(new Set(receipts.map(r => r.companyId).filter(Boolean)))

    await recordPayrollDeliveryLog({
      context: authz.context,
      action: PayrollDeliveryAction.DOWNLOAD_ZIP,
      format: `ZIP_${parsed.format}`,
      companyId: uniqueCompanyIds.length === 1 ? uniqueCompanyIds[0] : (parsed.companyId || null),
      issuerRfc: uniqueIssuerRfcs.length === 1 ? uniqueIssuerRfcs[0] : null,
      uuid: null,
      satStatusSnapshot: hasCancelledIncluded ? 'MIXTO' : 'VIGENTE',
      receiptCount: processedCount,
      periodLabel,
      ipAddress: getRealClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
      metadata: {
        includeCancelled: parsed.includeCancelled,
        vigentesCount,
        canceladosCount,
        format: parsed.format
      }
    })

    const filename = sanitizeDownloadFilename(
      `recibos_nomina_${authz.context.employeeRfc}_${periodLabel}`,
      `recibos_nomina_${authz.context.employeeRfc}`,
      'zip'
    )

    const zipHeaders = buildEmployeeHeaders({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`
    })

    return new NextResponse(Buffer.from(zipUint8), { status: 200, headers: zipHeaders })
  } catch (error) {
    return handleEmployeeApiError(error, headers)
  }
}
