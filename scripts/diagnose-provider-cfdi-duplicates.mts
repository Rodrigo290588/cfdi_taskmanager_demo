import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { Prisma, PrismaClient } from '@prisma/client'

const require = createRequire(import.meta.url)
const { loadEnvConfig } = require('@next/env') as { loadEnvConfig: (directory: string) => void }

loadEnvConfig(process.cwd())

type DiagnosticRow = {
  organization_id: string
  uuid: string
  legacy_invoice_id: string
  legacy_company_id: string | null
  canonical_provider_cfdi_id: string
  canonical_company_id: string | null
  legacy_issuer_rfc: string
  canonical_issuer_rfc: string
  legacy_receiver_rfc: string
  canonical_receiver_rfc: string
  legacy_cfdi_type: string
  canonical_cfdi_type: string
  legacy_payment_method: string
  canonical_payment_method: string | null
  legacy_total: Prisma.Decimal
  canonical_total: Prisma.Decimal
  legacy_issuance_date: Date
  canonical_issuance_date: Date | null
  legacy_xml_sha256: string | null
  canonical_xml_sha256: string
  legacy_status: string
  canonical_validation_status: string
  canonical_sat_status: string | null
}

type ReportRow = Record<string, string>

type DiagnosticSummaryRow = {
  category: string
  count: bigint
}

function parseArguments(args: readonly string[]) {
  const values = new Map<string, string>()

  for (const argument of args) {
    const [name, value] = argument.split('=', 2)
    if (!name.startsWith('--') || !value) {
      throw new Error(`Argumento no reconocido: ${argument}`)
    }
    values.set(name, value)
  }

  return {
    organizationId: values.get('--organization-id') || '',
    output: values.get('--output') || ''
  }
}

function csvEscape(value: string) {
  return `"${value.replaceAll('"', '""')}"`
}

function normalize(value: string | null | undefined) {
  return (value || '').trim().toUpperCase()
}

function dateValue(value: Date | null) {
  return value ? value.toISOString() : ''
}

function decimalValue(value: Prisma.Decimal) {
  return value.toFixed(6)
}

function xmlFingerprintMatches(row: DiagnosticRow) {
  if (!row.legacy_xml_sha256) {
    return 'No disponible'
  }

  return row.legacy_xml_sha256 === row.canonical_xml_sha256 ? 'Sí' : 'No'
}

function resolveReasons(row: DiagnosticRow) {
  const reasons: string[] = []

  if (normalize(row.legacy_issuer_rfc) !== normalize(row.canonical_issuer_rfc)) {
    reasons.push('RFC_EMISOR_DIFERENTE')
  }
  if (normalize(row.legacy_receiver_rfc) !== normalize(row.canonical_receiver_rfc)) {
    reasons.push('RFC_RECEPTOR_DIFERENTE')
  }
  if (normalize(row.legacy_cfdi_type) !== normalize(row.canonical_cfdi_type)) {
    reasons.push('TIPO_CFDI_DIFERENTE')
  }
  if (normalize(row.legacy_payment_method) !== normalize(row.canonical_payment_method)) {
    reasons.push('METODO_PAGO_DIFERENTE')
  }
  if (decimalValue(row.legacy_total) !== decimalValue(row.canonical_total)) {
    reasons.push('TOTAL_DIFERENTE')
  }
  if (dateValue(row.legacy_issuance_date) !== dateValue(row.canonical_issuance_date)) {
    reasons.push('FECHA_EMISION_DIFERENTE')
  }
  if (
    row.legacy_company_id
    && row.canonical_company_id
    && row.legacy_company_id !== row.canonical_company_id
  ) {
    reasons.push('EMPRESA_RECEPTORA_DIFERENTE')
  }
  if (row.legacy_xml_sha256 && row.legacy_xml_sha256 !== row.canonical_xml_sha256) {
    reasons.push('HUELLA_XML_DIFERENTE')
  }
  if (!row.legacy_xml_sha256) {
    reasons.push('HUELLA_XML_HEREDADA_NO_DISPONIBLE')
  }

  return reasons
}

function toReportRow(row: DiagnosticRow): ReportRow {
  const reasons = resolveReasons(row)

  return {
    clasificacion: reasons.length === 0 ? 'COINCIDENCIA' : 'REVISAR',
    motivos: reasons.join('|') || 'METADATOS_COINCIDENTES',
    organizacion_id: row.organization_id,
    uuid: row.uuid,
    invoice_heredado_id: row.legacy_invoice_id,
    provider_cfdi_id: row.canonical_provider_cfdi_id,
    empresa_heredada_id: row.legacy_company_id || '',
    empresa_canonica_id: row.canonical_company_id || '',
    rfc_emisor_heredado: row.legacy_issuer_rfc,
    rfc_emisor_canonico: row.canonical_issuer_rfc,
    rfc_receptor_heredado: row.legacy_receiver_rfc,
    rfc_receptor_canonico: row.canonical_receiver_rfc,
    tipo_heredado: row.legacy_cfdi_type,
    tipo_canonico: row.canonical_cfdi_type,
    metodo_pago_heredado: row.legacy_payment_method,
    metodo_pago_canonico: row.canonical_payment_method || '',
    total_heredado: decimalValue(row.legacy_total),
    total_canonico: decimalValue(row.canonical_total),
    fecha_emision_heredada: dateValue(row.legacy_issuance_date),
    fecha_emision_canonica: dateValue(row.canonical_issuance_date),
    huella_xml_heredada_disponible: row.legacy_xml_sha256 ? 'Sí' : 'No',
    huella_xml_coincide: xmlFingerprintMatches(row),
    estatus_heredado: row.legacy_status,
    validacion_canonica: row.canonical_validation_status,
    estatus_sat_canonico: row.canonical_sat_status || ''
  }
}

async function main() {
  const args = parseArguments(process.argv.slice(2))
  const generatedAt = new Date().toISOString().replace(/[:.]/g, '-')
  const outputPath = resolve(
    args.output || `reports/diagnosticos/cfdi-recibidos-duplicados-${generatedAt}.csv`
  )
  const summaryPath = outputPath.replace(/\.csv$/i, '-resumen.csv')
  const prisma = new PrismaClient()

  try {
    const { rows, summaryRows } = await prisma.$transaction(async tx => {
      // The transaction itself is read-only; the query cannot alter application data.
      await tx.$executeRaw(Prisma.sql`SET TRANSACTION READ ONLY`)

      const rows = await tx.$queryRaw<DiagnosticRow[]>(Prisma.sql`
        SELECT
          p.organization_id,
          p.uuid,
          i.id AS legacy_invoice_id,
          legacy_company.id AS legacy_company_id,
          p.id AS canonical_provider_cfdi_id,
          p.receiver_company_id AS canonical_company_id,
          i.issuer_rfc AS legacy_issuer_rfc,
          p.issuer_rfc AS canonical_issuer_rfc,
          i.receiver_rfc AS legacy_receiver_rfc,
          p.receiver_rfc AS canonical_receiver_rfc,
          i.cfdi_type::text AS legacy_cfdi_type,
          p.cfdi_type AS canonical_cfdi_type,
          i.payment_method AS legacy_payment_method,
          p.payment_method AS canonical_payment_method,
          i.total AS legacy_total,
          p.total AS canonical_total,
          i.issuance_date AS legacy_issuance_date,
          p.issuance_date AS canonical_issuance_date,
          invoice_blob.xml_sha256 AS legacy_xml_sha256,
          p.xml_sha256 AS canonical_xml_sha256,
          i.status::text AS legacy_status,
          p.validation_status AS canonical_validation_status,
          p.sat_estado AS canonical_sat_status
        FROM provider_uploaded_cfdis p
        INNER JOIN invoices i
          ON UPPER(i.uuid) = UPPER(p.uuid)
        INNER JOIN fiscal_entities receiver_entity
          ON receiver_entity.organization_id = p.organization_id
          AND UPPER(receiver_entity.rfc) = UPPER(i.receiver_rfc)
        LEFT JOIN companies legacy_company
          ON UPPER(legacy_company.rfc) = UPPER(i.receiver_rfc)
        LEFT JOIN invoice_blobs invoice_blob
          ON invoice_blob.invoice_id = i.id
        WHERE (${args.organizationId} = '' OR p.organization_id = ${args.organizationId})
        ORDER BY p.organization_id ASC, p.uuid ASC
      `)
      const summaryRows = await tx.$queryRaw<DiagnosticSummaryRow[]>(Prisma.sql`
        WITH legacy_received AS (
          SELECT
            receiver_entity.organization_id,
            i.uuid
          FROM invoices i
          INNER JOIN fiscal_entities receiver_entity
            ON UPPER(receiver_entity.rfc) = UPPER(i.receiver_rfc)
        ),
        matched AS (
          SELECT p.organization_id, p.uuid
          FROM provider_uploaded_cfdis p
          INNER JOIN legacy_received l
            ON l.organization_id = p.organization_id
            AND UPPER(l.uuid) = UPPER(p.uuid)
        ),
        legacy_only AS (
          SELECT l.organization_id, l.uuid
          FROM legacy_received l
          LEFT JOIN provider_uploaded_cfdis p
            ON p.organization_id = l.organization_id
            AND UPPER(p.uuid) = UPPER(l.uuid)
          WHERE p.id IS NULL
        ),
        canonical_only AS (
          SELECT p.organization_id, p.uuid
          FROM provider_uploaded_cfdis p
          LEFT JOIN legacy_received l
            ON l.organization_id = p.organization_id
            AND UPPER(l.uuid) = UPPER(p.uuid)
          WHERE l.uuid IS NULL
        )
        SELECT 'COINCIDENCIA_ENTRE_ALMACENES' AS category, COUNT(*) AS count
        FROM matched
        WHERE (${args.organizationId} = '' OR organization_id = ${args.organizationId})
        UNION ALL
        SELECT 'SOLO_INVOICE_HEREDADO' AS category, COUNT(*) AS count
        FROM legacy_only
        WHERE (${args.organizationId} = '' OR organization_id = ${args.organizationId})
        UNION ALL
        SELECT 'SOLO_PROVIDER_CANONICO' AS category, COUNT(*) AS count
        FROM canonical_only
        WHERE (${args.organizationId} = '' OR organization_id = ${args.organizationId})
      `)

      return { rows, summaryRows }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })

    const reportRows = rows.map(toReportRow)
    const headers = Object.keys(reportRows[0] || toReportRow({
      organization_id: '',
      uuid: '',
      legacy_invoice_id: '',
      legacy_company_id: null,
      canonical_provider_cfdi_id: '',
      canonical_company_id: null,
      legacy_issuer_rfc: '',
      canonical_issuer_rfc: '',
      legacy_receiver_rfc: '',
      canonical_receiver_rfc: '',
      legacy_cfdi_type: '',
      canonical_cfdi_type: '',
      legacy_payment_method: '',
      canonical_payment_method: null,
      legacy_total: new Prisma.Decimal(0),
      canonical_total: new Prisma.Decimal(0),
      legacy_issuance_date: new Date(0),
      canonical_issuance_date: null,
      legacy_xml_sha256: null,
      canonical_xml_sha256: '',
      legacy_status: '',
      canonical_validation_status: '',
      canonical_sat_status: null
    }))
    const csv = [
      headers.map(csvEscape).join(','),
      ...reportRows.map(row => headers.map(header => csvEscape(row[header] || '')).join(','))
    ].join('\r\n')
    const summaryCsv = [
      ['categoria', 'cantidad'].map(csvEscape).join(','),
      ...summaryRows.map(row => [row.category, row.count.toString()].map(csvEscape).join(','))
    ].join('\r\n')

    await mkdir(dirname(outputPath), { recursive: true })
    await writeFile(outputPath, `\uFEFF${csv}\r\n`, 'utf8')
    await writeFile(summaryPath, `\uFEFF${summaryCsv}\r\n`, 'utf8')

    const reviewCount = reportRows.filter(row => row.clasificacion === 'REVISAR').length
    console.log(`[DIAG-CFDI] Reporte generado: ${outputPath}`)
    console.log(`[DIAG-CFDI] Resumen generado: ${summaryPath}`)
    console.log(`[DIAG-CFDI] Coincidencias encontradas: ${reportRows.length}`)
    console.log(`[DIAG-CFDI] Registros para revisión: ${reviewCount}`)
    console.log('[DIAG-CFDI] Ejecución de sólo lectura; no se modificó ningún CFDI.')
  } finally {
    await prisma.$disconnect()
  }
}

try {
  await main()
} catch (error) {
  console.error('[DIAG-CFDI] Error al generar el diagnóstico:', error)
  process.exitCode = 1
}
