import { NextRequest, NextResponse } from 'next/server'
import { PayrollDeliveryAction, Prisma } from '@prisma/client'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getSystemRoleOverrideForOrg, isSystemRoleId } from '@/lib/admin-roles'
import { ORG_ID_REGEX } from '@/lib/provider-context'
import { rateLimitByUserId, RateLimitError } from '@/lib/rate-limit'
import { SAT_SECURITY_HEADERS, safeErrSummarySat } from '@/lib/sat-gate-helpers'
import { sanitizeDownloadFilename } from '@/lib/download-filename'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_RANGE_DAYS = 366
const CSV_BATCH_SIZE = 2000
const MAX_CSV_EXPORT_ROWS = 50_000

const deliveryAuditQuerySchema = z
  .strictObject({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    employeeRfc: z.string().trim().max(13).optional(),
    issuerRfc: z.string().trim().max(13).optional(),
    employeeEmail: z.string().trim().max(254).optional(),
    uuid: z.string().trim().max(48).optional(),
    action: z
      .enum(['ALL', 'VIEW_DETAIL', 'DOWNLOAD_XML', 'DOWNLOAD_PDF', 'DOWNLOAD_ZIP'])
      .default('ALL'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    tzOffsetMinutes: z.coerce.number().int().min(-840).max(840).default(360),
    export: z.enum(['csv']).optional(),
    orgId: z.string().trim().max(64).optional()
  })
  .superRefine((data, ctx) => {
    if (data.endDate.getTime() < data.startDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'La fecha fin debe ser mayor o igual a la fecha inicio.'
      })
    }
    const diffDays = (data.endDate.getTime() - data.startDate.getTime()) / (1000 * 60 * 60 * 24)
    if (diffDays > MAX_RANGE_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: `El rango máximo permitido es de ${MAX_RANGE_DAYS} días.`
      })
    }
  })

function buildHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers()
  for (const [k, v] of Object.entries(SAT_SECURITY_HEADERS)) {
    headers.set(k, v)
  }
  headers.set('Cache-Control', 'no-store, private, no-cache, max-age=0')
  headers.set('Pragma', 'no-cache')
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      headers.set(k, v)
    }
  }
  return headers
}

function escapeCsvCell(raw: unknown): string {
  let str = raw == null ? '' : String(raw)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  const escaped = str.replaceAll('"', '""')
  return `"${escaped}"`
}

function formatActionLabel(action: PayrollDeliveryAction): string {
  switch (action) {
    case 'VIEW_DETAIL':
      return 'Ver Detalle'
    case 'DOWNLOAD_XML':
      return 'Descarga XML'
    case 'DOWNLOAD_PDF':
      return 'Descarga PDF'
    case 'DOWNLOAD_ZIP':
      return 'Descarga ZIP'
    default:
      return String(action)
  }
}

export async function GET(request: NextRequest) {
  const headers = buildHeaders()

  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401, headers })
    }

    const sp = request.nextUrl.searchParams
    const rawParams = Object.fromEntries(
      Array.from(sp.entries()).filter(([, v]) => v !== '')
    )
    const parsed = deliveryAuditQuerySchema.parse(rawParams)

    if (parsed.orgId && !ORG_ID_REGEX.test(parsed.orgId)) {
      return NextResponse.json({ error: 'orgId inválido' }, { status: 400, headers })
    }

    rateLimitByUserId({
      userId: session.user.id,
      key: parsed.export === 'csv' ? 'nomina-delivery-audit-export' : 'nomina-delivery-audit-list',
      limit: parsed.export === 'csv' ? 10 : 60,
      windowMs: 60_000
    })

    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        status: 'APPROVED',
        ...(parsed.orgId ? { organizationId: parsed.orgId } : {})
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        organization: {
          select: { id: true, name: true, ownerId: true }
        },
        customRole: true
      }
    })

    if (!membership) {
      return NextResponse.json(
        { error: 'No se encontró una membresía aprobada en la organización.' },
        { status: 404, headers }
      )
    }

    const isSuperAdmin = (session.user.systemRole as string) === 'SUPER_ADMIN'
    const isOwner = membership.organization.ownerId === session.user.id

    let canViewPayroll = false
    let canViewDeliveryAudit = false

    if (isSuperAdmin || isOwner) {
      canViewPayroll = true
      canViewDeliveryAudit = true
    } else if (membership.customRole) {
      const granular = (membership.customRole.granularPermissions as Record<string, unknown> | null) || {}
      canViewPayroll = Boolean(membership.customRole.canViewPayroll)
      canViewDeliveryAudit = canViewPayroll && granular.payrollDeliveryAudit === true
    } else if (isSystemRoleId(membership.role)) {
      const override = await getSystemRoleOverrideForOrg(membership.organizationId, membership.role)
      canViewPayroll = Boolean(override.canViewPayroll)
      canViewDeliveryAudit = canViewPayroll && override.granularPermissions.payrollDeliveryAudit === true
    } else {
      const granular = (membership.granularPermissions as Record<string, unknown> | null) || {}
      canViewPayroll = Boolean(membership.canViewPayroll)
      canViewDeliveryAudit = canViewPayroll && granular.payrollDeliveryAudit === true
    }

    if (!canViewPayroll || !canViewDeliveryAudit) {
      return NextResponse.json(
        { error: 'No tienes permisos para consultar la Bitácora de Entrega de Recibos.' },
        { status: 403, headers }
      )
    }

    const offsetMs = parsed.tzOffsetMinutes * 60_000
    const startUtc = new Date(
      Date.UTC(
        parsed.startDate.getUTCFullYear(),
        parsed.startDate.getUTCMonth(),
        parsed.startDate.getUTCDate(),
        0,
        0,
        0,
        0
      ) + offsetMs
    )
    const endUtc = new Date(
      Date.UTC(
        parsed.endDate.getUTCFullYear(),
        parsed.endDate.getUTCMonth(),
        parsed.endDate.getUTCDate(),
        23,
        59,
        59,
        999
      ) + offsetMs
    )

    const where: Prisma.PayrollReceiptDeliveryLogWhereInput = {
      organizationId: membership.organizationId,
      createdAt: {
        gte: startUtc,
        lte: endUtc
      }
    }

    if (parsed.employeeRfc) {
      where.employeeRfc = { contains: parsed.employeeRfc.toUpperCase(), mode: 'insensitive' }
    }
    if (parsed.issuerRfc) {
      where.issuerRfc = { contains: parsed.issuerRfc.toUpperCase(), mode: 'insensitive' }
    }
    if (parsed.employeeEmail) {
      where.employeeEmail = { contains: parsed.employeeEmail, mode: 'insensitive' }
    }
    if (parsed.uuid) {
      where.uuid = { contains: parsed.uuid, mode: 'insensitive' }
    }
    if (parsed.action !== 'ALL') {
      where.action = parsed.action
    }

    if (parsed.export === 'csv') {
      const csvLines: string[] = [
        [
          'Fecha y Hora',
          'Correo Empleado',
          'RFC Empleado',
          'RFC Empresa Emisora',
          'Accion',
          'Formato',
          'Folio Fiscal (UUID)',
          'Estatus SAT',
          'Cantidad Recibos',
          'Periodo',
          'Direccion IP'
        ]
          .map(escapeCsvCell)
          .join(',')
      ]

      let cursorId: string | undefined
      let exportedRows = 0

      while (exportedRows < MAX_CSV_EXPORT_ROWS) {
        const batch = await prisma.payrollReceiptDeliveryLog.findMany({
          where,
          take: Math.min(CSV_BATCH_SIZE, MAX_CSV_EXPORT_ROWS - exportedRows),
          ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
        })

        if (batch.length === 0) break

        for (const row of batch) {
          const localDateTime = new Date(row.createdAt.getTime() - offsetMs)
            .toISOString()
            .slice(0, 19)
            .replace('T', ' ')

          csvLines.push(
            [
              localDateTime,
              row.employeeEmail,
              row.employeeRfc,
              row.issuerRfc || '',
              formatActionLabel(row.action),
              row.format,
              row.uuid || '',
              row.satStatusSnapshot || '',
              row.receiptCount,
              row.periodLabel || '',
              row.ipAddress || ''
            ]
              .map(escapeCsvCell)
              .join(',')
          )
        }

        exportedRows += batch.length
        cursorId = batch[batch.length - 1].id
        if (batch.length < CSV_BATCH_SIZE) break
      }

      const csvContent = `\uFEFF${csvLines.join('\r\n')}`
      const startIso = parsed.startDate.toISOString().slice(0, 10)
      const endIso = parsed.endDate.toISOString().slice(0, 10)
      const filename = sanitizeDownloadFilename(
        `bitacora_entrega_nomina_${startIso}_a_${endIso}`,
        'bitacora_entrega_nomina',
        'csv'
      )

      const csvHeaders = buildHeaders({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`
      })

      return new NextResponse(csvContent, { status: 200, headers: csvHeaders })
    }

    const skip = (parsed.page - 1) * parsed.pageSize

    const [totalCount, rows, actionGroups, uniqueEmployeeGroups, fiscalEntities] = await Promise.all([
      prisma.payrollReceiptDeliveryLog.count({ where }),
      prisma.payrollReceiptDeliveryLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: parsed.pageSize
      }),
      prisma.payrollReceiptDeliveryLog.groupBy({
        by: ['action'],
        where,
        _count: { _all: true }
      }),
      prisma.payrollReceiptDeliveryLog.groupBy({
        by: ['employeeRfc'],
        where
      }),
      prisma.fiscalEntity.findMany({
        where: { organizationId: membership.organizationId, isActive: true },
        select: { rfc: true, businessName: true },
        orderBy: { businessName: 'asc' }
      })
    ])

    const countsByAction: Record<PayrollDeliveryAction, number> = {
      VIEW_DETAIL: 0,
      DOWNLOAD_XML: 0,
      DOWNLOAD_PDF: 0,
      DOWNLOAD_ZIP: 0
    }
    for (const grp of actionGroups) {
      countsByAction[grp.action] = grp._count._all
    }

    const totalPages = Math.max(1, Math.ceil(totalCount / parsed.pageSize))

    return NextResponse.json(
      {
        success: true,
        organizationName: membership.organization.name,
        kpis: {
          totalEvents: totalCount,
          uniqueEmployees: uniqueEmployeeGroups.length,
          viewDetails: countsByAction.VIEW_DETAIL,
          downloadXml: countsByAction.DOWNLOAD_XML,
          downloadPdf: countsByAction.DOWNLOAD_PDF,
          downloadZip: countsByAction.DOWNLOAD_ZIP
        },
        items: rows.map(r => ({
          id: r.id,
          createdAt: r.createdAt.toISOString(),
          employeeEmail: r.employeeEmail,
          employeeRfc: r.employeeRfc,
          issuerRfc: r.issuerRfc,
          action: r.action,
          actionLabel: formatActionLabel(r.action),
          format: r.format,
          uuid: r.uuid,
          satStatusSnapshot: r.satStatusSnapshot,
          receiptCount: r.receiptCount,
          periodLabel: r.periodLabel,
          ipAddress: r.ipAddress
        })),
        issuerOptions: fiscalEntities,
        pagination: {
          page: parsed.page,
          pageSize: parsed.pageSize,
          totalCount,
          totalPages
        }
      },
      { status: 200, headers }
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      const retrySec = Math.max(1, Math.ceil(error.retryAfterMs / 1000))
      headers.set('Retry-After', String(retrySec))
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers }
      )
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'Parámetros de consulta inválidos',
          details: error.issues.map(issue => ({
            field: issue.path.join('.'),
            message: issue.message
          }))
        },
        { status: 400, headers }
      )
    }

    const safe = safeErrSummarySat(error)
    console.error('[api/dashboard/nomina/delivery-audit]', safe.name, safe.incidentFingerprint)
    return NextResponse.json(
      { error: safe.message, incidentFingerprint: safe.incidentFingerprint },
      { status: 500, headers }
    )
  }
}
