import { PayrollDeliveryAction, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createAuditEntry } from '@/lib/audit'
import type { EmployeeContext } from '@/lib/employee-context'
import { getInvoiceXmlRecordById } from '@/lib/invoice-xml-storage'
import { safeErrSummarySat } from '@/lib/sat-gate-helpers'
import type { CfdiCancellationInfo } from '@/components/pdf-templates/TemplateClassic'
import {
  getNominaTipoLabel,
  getSatCancelReasonLabel,
  getSatRelationTypeLabel,
  getSatStatusLabel,
  maskClabe
} from '@/lib/employee-validation'

export const EMPLOYEE_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const MAX_ZIP_XML_RECEIPTS = 500
export const MAX_ZIP_PDF_RECEIPTS = 60

export type EffectiveSatStatus = 'VIGENTE' | 'CANCELADO' | 'NO_ENCONTRADO'

export interface EmployeeIssuerCompanyOption {
  id: string
  rfc: string
  businessName: string
}

export interface EmployeeReceiptListItem {
  id: string
  uuid: string
  fechaPago: string
  fechaInicialPago: string
  fechaFinalPago: string
  fechaEmision: string
  numDiasPagados: number
  tipoNomina: string
  tipoNominaLabel: string
  companyId: string
  issuerRfc: string
  issuerName: string
  series: string | null
  folio: string | null
  totalPercepciones: number
  totalPercepcionesGravadas: number
  totalPercepcionesExentas: number
  totalDeducciones: number
  isrRetenido: number
  otrasDeducciones: number
  totalOtrosPagos: number
  subsidioCausado: number
  neto: number
  satStatus: EffectiveSatStatus
  satStatusLabel: string
  isCancelled: boolean
  cancellationDate: string | null
  cancellationReasonCode: string | null
  cancellationReasonLabel: string | null
  substitutedByUuid: string | null
  substitutedByStatus: EffectiveSatStatus | null
  substitutesUuids: Array<{ uuid: string; relationType: string; relationTypeLabel: string }>
}

export interface EmployeeAnnualSummary {
  year: number
  vigentesCount: number
  canceladosCount: number
  pendingCount: number
  totalPercepcionesGravadas: number
  totalPercepcionesExentas: number
  totalPercepciones: number
  totalIsrRetenido: number
  totalOtrasDeducciones: number
  totalDeducciones: number
  totalSubsidioCausado: number
  totalOtrosPagos: number
  totalNetoRecibido: number
  companies: EmployeeIssuerCompanyOption[]
  availableYears: number[]
}

export interface SubstitutionChainNode {
  uuid: string
  fechaPago: string | null
  tipoNomina: string | null
  satStatus: EffectiveSatStatus
  satStatusLabel: string
  neto: number | null
  relationDirection: 'PREVIOUS' | 'CURRENT' | 'NEXT'
  relationTypeLabel: string
}

export interface EmployeeReceiptDetail extends EmployeeReceiptListItem {
  version: string
  departamento: string | null
  banco: string | null
  clabeMasked: string | null
  receptor: {
    rfc: string
    nombre: string
    curp: string | null
    nss: string | null
    fechaInicioRelLaboral: string | null
    antiguedad: number | null
    tipoContrato: string | null
    sindicalizado: string | null
    tipoJornada: string | null
    tipoRegimen: string | null
    numEmpleado: string | null
    departamento: string | null
    puesto: string | null
    riesgoPuesto: string | null
    periodicidadPago: string | null
    salarioBaseCotApor: number | null
    salarioDiarioIntegrado: number | null
    claveEntFed: string | null
  }
  comprobante: {
    issuanceDate: string
    certificationDate: string | null
    certificationPac: string | null
    paymentMethod: string | null
    paymentForm: string | null
    cfdiUsage: string | null
    placeOfExpedition: string | null
    currency: string
  }
  percepciones: Array<{
    id: string
    tipoPercepcion: string
    clave: string | null
    concepto: string
    importeGravado: number
    importeExento: number
  }>
  deducciones: Array<{
    id: string
    tipoDeduccion: string
    clave: string | null
    concepto: string
    importe: number
  }>
  otrosPagos: Array<{
    id: string
    tipoOtroPago: string
    clave: string | null
    concepto: string
    importe: number
    subsidioCausado: number
  }>
  horasExtra: Array<{
    id: string
    dias: number
    tipoHoras: string
    horasExtra: number
    importePagado: number
  }>
  incapacidades: Array<{
    id: string
    incapacidad: number
    tipoIncapacidad: string
    numDias: number
    importeMonetario: number
  }>
  jubilacionPensionRetiro: {
    totalUnaParte: number
    totalEnPartes: number
    ingresoAcumulable: number
    ingresoNoAcumulable: number
  } | null
  separacionIndemnizacion: {
    totalPagado: number
    numAniosServicio: number | null
    ingresoAcumulable: number
    ingresoNoAcumulable: number
  } | null
  subContrataciones: Array<{
    id: string
    rfcLabora: string
    porcentajeTiempo: number
  }>
  substitutionChain: SubstitutionChainNode[]
}

export interface ListEmployeeReceiptsFilters {
  year?: number
  startDate?: Date
  endDate?: Date
  satStatus?: 'ALL' | EffectiveSatStatus
  tipoNomina?: 'ALL' | 'O' | 'E'
  companyId?: string
  search?: string
  page: number
  pageSize: number
}

function toNum(val: unknown): number {
  if (val == null) return 0
  const n = Number(val)
  return Number.isFinite(n) ? n : 0
}

function toIsoDateOnly(val: Date | null | undefined): string {
  if (!val) return ''
  return val.toISOString().slice(0, 10)
}

function resolveDateRangeFromFilters(filters: {
  year?: number
  startDate?: Date
  endDate?: Date
}): { gte?: Date; lte?: Date } {
  if (filters.startDate || filters.endDate) {
    const start = filters.startDate ? new Date(filters.startDate) : undefined
    const end = filters.endDate ? new Date(filters.endDate) : undefined
    if (start) start.setUTCHours(0, 0, 0, 0)
    if (end) end.setUTCHours(23, 59, 59, 999)
    return { gte: start, lte: end }
  }
  if (filters.year) {
    const start = new Date(Date.UTC(filters.year, 0, 1, 0, 0, 0, 0))
    const end = new Date(Date.UTC(filters.year, 11, 31, 23, 59, 59, 999))
    return { gte: start, lte: end }
  }
  return {}
}

function buildBaseReceiptWhere(
  context: EmployeeContext,
  filters: {
    year?: number
    startDate?: Date
    endDate?: Date
    tipoNomina?: 'ALL' | 'O' | 'E'
    companyId?: string
    search?: string
  }
): Prisma.PayrollReceiptWhereInput {
  const dateRange = resolveDateRangeFromFilters(filters)
  const searchTrimmed = filters.search?.trim()

  const where: Prisma.PayrollReceiptWhereInput = {
    organizationId: context.organizationId,
    receptor: {
      is: {
        rfc: {
          equals: context.employeeRfc,
          mode: 'insensitive'
        }
      }
    }
  }

  if (dateRange.gte || dateRange.lte) {
    where.fechaPago = {
      ...(dateRange.gte ? { gte: dateRange.gte } : {}),
      ...(dateRange.lte ? { lte: dateRange.lte } : {})
    }
  }

  if (filters.tipoNomina && filters.tipoNomina !== 'ALL') {
    where.tipoNomina = filters.tipoNomina
  }

  if (filters.companyId) {
    where.companyId = filters.companyId
  }

  if (searchTrimmed) {
    where.OR = [
      { uuid: { contains: searchTrimmed, mode: 'insensitive' } },
      { invoice: { is: { folio: { contains: searchTrimmed, mode: 'insensitive' } } } },
      { invoice: { is: { series: { contains: searchTrimmed, mode: 'insensitive' } } } },
      { satInvoice: { is: { folio: { contains: searchTrimmed, mode: 'insensitive' } } } },
      { satInvoice: { is: { series: { contains: searchTrimmed, mode: 'insensitive' } } } }
    ]
  }

  return where
}

type RawListReceipt = Prisma.PayrollReceiptGetPayload<{
  include: {
    receptor: {
      select: {
        rfc: true
        nombre: true
      }
    }
    invoice: {
      select: {
        id: true
        uuid: true
        series: true
        folio: true
        status: true
        satStatus: true
        issuerRfc: true
        issuerName: true
        total: true
        isrWithheld: true
        issuanceDate: true
        relatedCfdis: {
          select: {
            relationType: true
            relatedUuid: true
          }
        }
      }
    }
    satInvoice: {
      select: {
        id: true
        uuid: true
        series: true
        folio: true
        status: true
        satStatus: true
        issuerRfc: true
        issuerName: true
        total: true
        isrRetenido: true
        issuanceDate: true
      }
    }
    percepciones: {
      select: {
        importeGravado: true
        importeExento: true
      }
    }
    deducciones: {
      select: {
        tipoDeduccion: true
        importe: true
      }
    }
    otrosPagos: {
      select: {
        subsidioCausado: true
      }
    }
    subsidioAlEmpleo: {
      select: {
        subsidioCausado: true
      }
    }
  }
}>

async function getEmployeeMetaFilters(context: EmployeeContext): Promise<{
  companies: EmployeeIssuerCompanyOption[]
  availableYears: number[]
}> {
  const receiptMetaRows = await prisma.payrollReceipt.findMany({
    where: {
      organizationId: context.organizationId,
      receptor: {
        is: {
          rfc: {
            equals: context.employeeRfc,
            mode: 'insensitive'
          }
        }
      }
    },
    select: {
      companyId: true,
      fechaPago: true
    },
    orderBy: { fechaPago: 'desc' }
  })

  const yearSet = new Set<number>()
  const companyIdsSet = new Set<string>()
  for (const row of receiptMetaRows) {
    if (row.fechaPago) {
      yearSet.add(row.fechaPago.getUTCFullYear())
    }
    if (row.companyId) {
      companyIdsSet.add(row.companyId)
    }
  }

  const companyIds = Array.from(companyIdsSet)
  const companies = companyIds.length > 0
    ? await prisma.company.findMany({
        where: { id: { in: companyIds } },
        select: {
          id: true,
          rfc: true,
          businessName: true,
          name: true
        },
        orderBy: { businessName: 'asc' }
      })
    : []

  return {
    companies: companies.map(c => ({
      id: c.id,
      rfc: c.rfc,
      businessName: c.businessName || c.name
    })),
    availableYears: Array.from(yearSet).sort((a, b) => b - a)
  }
}

async function enrichReceiptsWithSatAndRelations(
  context: EmployeeContext,
  receipts: RawListReceipt[]
): Promise<EmployeeReceiptListItem[]> {
  if (receipts.length === 0) return []

  const uuids = Array.from(new Set(receipts.map(r => r.uuid)))
  const companyIds = Array.from(new Set(receipts.map(r => r.companyId).filter(Boolean)))

  const [cfdiRows, reverseRelatedRows, companyRows] = await Promise.all([
    prisma.cfdi.findMany({
      where: { uuid: { in: uuids } },
      select: {
        uuid: true,
        statusSat: true,
        motivoCancelacion: true,
        fechaCancelacion: true,
        uuidSustitucion: true
      }
    }),
    prisma.invoiceRelatedCfdi.findMany({
      where: {
        relatedUuid: { in: uuids }
      },
      select: {
        relatedUuid: true,
        relationType: true,
        invoice: {
          select: {
            uuid: true,
            satStatus: true,
            status: true,
            receiverRfc: true,
            fiscalEntity: {
              select: {
                organizationId: true
              }
            }
          }
        }
      }
    }),
    companyIds.length > 0
      ? prisma.company.findMany({
          where: { id: { in: companyIds } },
          select: {
            id: true,
            rfc: true,
            businessName: true,
            name: true
          }
        })
      : Promise.resolve([])
  ])

  const cfdiMap = new Map(cfdiRows.map(c => [c.uuid.toUpperCase(), c]))
  const companyMap = new Map(companyRows.map(c => [c.id, c]))

  // Map de UUID cancelado -> UUID sustituto del mismo empleado y organización
  const reverseSubMap = new Map<string, { uuid: string; satStatus: EffectiveSatStatus }>()
  for (const rel of reverseRelatedRows) {
    const inv = rel.invoice
    if (!inv) continue
    if (inv.fiscalEntity?.organizationId !== context.organizationId) continue
    if (inv.receiverRfc.toUpperCase() !== context.employeeRfc) continue

    const targetKey = rel.relatedUuid.toUpperCase()
    const subStatus: EffectiveSatStatus =
      inv.satStatus === 'CANCELADO' || inv.status === 'CANCELLED'
        ? 'CANCELADO'
        : inv.satStatus === 'NO_ENCONTRADO'
          ? 'NO_ENCONTRADO'
          : 'VIGENTE'

    const existing = reverseSubMap.get(targetKey)
    if (!existing || (existing.satStatus === 'CANCELADO' && subStatus === 'VIGENTE')) {
      reverseSubMap.set(targetKey, { uuid: inv.uuid, satStatus: subStatus })
    }
  }

  // Verificar que los uuidSustitucion de Cfdi también pertenezcan al mismo empleado/org
  const cfdiCandidateSubUuids = cfdiRows
    .map(c => c.uuidSustitucion)
    .filter((u): u is string => Boolean(u))
  const validSubReceiptSet = new Set<string>()
  const validSubStatusMap = new Map<string, EffectiveSatStatus>()

  if (cfdiCandidateSubUuids.length > 0) {
    const matchingSubReceipts = await prisma.payrollReceipt.findMany({
      where: {
        organizationId: context.organizationId,
        uuid: { in: cfdiCandidateSubUuids },
        receptor: {
          is: {
            rfc: {
              equals: context.employeeRfc,
              mode: 'insensitive'
            }
          }
        }
      },
      select: {
        uuid: true,
        invoice: { select: { satStatus: true, status: true } },
        satInvoice: { select: { satStatus: true, status: true } }
      }
    })
    for (const sr of matchingSubReceipts) {
      const k = sr.uuid.toUpperCase()
      validSubReceiptSet.add(k)
      const st: EffectiveSatStatus =
        sr.invoice?.satStatus === 'CANCELADO' ||
        sr.invoice?.status === 'CANCELLED' ||
        sr.satInvoice?.satStatus === 'CANCELADO' ||
        sr.satInvoice?.status === 'CANCELLED'
          ? 'CANCELADO'
          : sr.invoice?.satStatus === 'NO_ENCONTRADO' || sr.satInvoice?.satStatus === 'NO_ENCONTRADO'
            ? 'NO_ENCONTRADO'
            : 'VIGENTE'
      validSubStatusMap.set(k, st)
    }
  }

  return receipts.map(r => {
    const uuidUpper = r.uuid.toUpperCase()
    const cfdiRow = cfdiMap.get(uuidUpper)
    const inv = r.invoice
    const satInv = r.satInvoice

    let satStatus: EffectiveSatStatus = 'VIGENTE'
    if (
      cfdiRow?.statusSat === 'CANCELADO' ||
      inv?.satStatus === 'CANCELADO' ||
      inv?.status === 'CANCELLED' ||
      satInv?.satStatus === 'CANCELADO' ||
      satInv?.status === 'CANCELLED'
    ) {
      satStatus = 'CANCELADO'
    } else if (
      cfdiRow?.statusSat === 'NO_ENCONTRADO' ||
      inv?.satStatus === 'NO_ENCONTRADO' ||
      satInv?.satStatus === 'NO_ENCONTRADO'
    ) {
      satStatus = 'NO_ENCONTRADO'
    }

    const totalPercepcionesGravadas = r.percepciones.reduce((acc, p) => acc + toNum(p.importeGravado), 0)
    const totalPercepcionesExentas = r.percepciones.reduce((acc, p) => acc + toNum(p.importeExento), 0)
    const totalPercepciones = toNum(r.totalPercepciones) || (totalPercepcionesGravadas + totalPercepcionesExentas)
    const totalDeducciones = toNum(r.totalDeducciones)
    const isrFromDeducciones = r.deducciones
      .filter(d => d.tipoDeduccion === '002')
      .reduce((acc, d) => acc + toNum(d.importe), 0)
    const isrRetenido = isrFromDeducciones || toNum(inv?.isrWithheld ?? satInv?.isrRetenido)
    const otrasDeducciones = Math.max(0, totalDeducciones - isrRetenido)
    const totalOtrosPagos = toNum(r.totalOtrosPagos)
    const subsidioCausado =
      toNum(r.subsidioAlEmpleo?.subsidioCausado) ||
      r.otrosPagos.reduce((acc, o) => acc + toNum(o.subsidioCausado), 0)
    const neto = toNum(inv?.total ?? satInv?.total ?? (totalPercepciones + totalOtrosPagos - totalDeducciones))

    const company = companyMap.get(r.companyId)
    const issuerRfc = inv?.issuerRfc || satInv?.issuerRfc || company?.rfc || ''
    const issuerName = inv?.issuerName || satInv?.issuerName || company?.businessName || company?.name || issuerRfc

    let substitutedByUuid: string | null = null
    let substitutedByStatus: EffectiveSatStatus | null = null
    if (cfdiRow?.uuidSustitucion && validSubReceiptSet.has(cfdiRow.uuidSustitucion.toUpperCase())) {
      substitutedByUuid = cfdiRow.uuidSustitucion
      substitutedByStatus = validSubStatusMap.get(cfdiRow.uuidSustitucion.toUpperCase()) ?? 'VIGENTE'
    } else {
      const rev = reverseSubMap.get(uuidUpper)
      if (rev) {
        substitutedByUuid = rev.uuid
        substitutedByStatus = rev.satStatus
      }
    }

    const substitutesUuids = (inv?.relatedCfdis || []).map(rel => ({
      uuid: rel.relatedUuid,
      relationType: rel.relationType,
      relationTypeLabel: getSatRelationTypeLabel(rel.relationType)
    }))

    return {
      id: r.id,
      uuid: r.uuid,
      fechaPago: toIsoDateOnly(r.fechaPago),
      fechaInicialPago: toIsoDateOnly(r.fechaInicialPago),
      fechaFinalPago: toIsoDateOnly(r.fechaFinalPago),
      fechaEmision: r.fechaEmision.toISOString(),
      numDiasPagados: toNum(r.numDiasPagados),
      tipoNomina: r.tipoNomina,
      tipoNominaLabel: getNominaTipoLabel(r.tipoNomina),
      companyId: r.companyId,
      issuerRfc,
      issuerName,
      series: inv?.series ?? satInv?.series ?? null,
      folio: inv?.folio ?? satInv?.folio ?? null,
      totalPercepciones,
      totalPercepcionesGravadas,
      totalPercepcionesExentas,
      totalDeducciones,
      isrRetenido,
      otrasDeducciones,
      totalOtrosPagos,
      subsidioCausado,
      neto,
      satStatus,
      satStatusLabel: getSatStatusLabel(satStatus),
      isCancelled: satStatus === 'CANCELADO',
      cancellationDate: cfdiRow?.fechaCancelacion ? cfdiRow.fechaCancelacion.toISOString() : null,
      cancellationReasonCode: cfdiRow?.motivoCancelacion ?? null,
      cancellationReasonLabel: getSatCancelReasonLabel(cfdiRow?.motivoCancelacion),
      substitutedByUuid,
      substitutedByStatus,
      substitutesUuids
    }
  })
}

const LIST_RECEIPT_INCLUDE = {
  receptor: {
    select: {
      rfc: true,
      nombre: true
    }
  },
  invoice: {
    select: {
      id: true,
      uuid: true,
      series: true,
      folio: true,
      status: true,
      satStatus: true,
      issuerRfc: true,
      issuerName: true,
      total: true,
      isrWithheld: true,
      issuanceDate: true,
      relatedCfdis: {
        select: {
          relationType: true,
          relatedUuid: true
        }
      }
    }
  },
  satInvoice: {
    select: {
      id: true,
      uuid: true,
      series: true,
      folio: true,
      status: true,
      satStatus: true,
      issuerRfc: true,
      issuerName: true,
      total: true,
      isrRetenido: true,
      issuanceDate: true
    }
  },
  percepciones: {
    select: {
      importeGravado: true,
      importeExento: true
    }
  },
  deducciones: {
    select: {
      tipoDeduccion: true,
      importe: true
    }
  },
  otrosPagos: {
    select: {
      subsidioCausado: true
    }
  },
  subsidioAlEmpleo: {
    select: {
      subsidioCausado: true
    }
  }
} as const

export async function listEmployeePayrollReceipts(params: {
  context: EmployeeContext
  filters: ListEmployeeReceiptsFilters
}) {
  const { context, filters } = params
  const where = buildBaseReceiptWhere(context, filters)

  const [rawReceipts, filtersMeta] = await Promise.all([
    prisma.payrollReceipt.findMany({
      where,
      include: LIST_RECEIPT_INCLUDE,
      orderBy: [{ fechaPago: 'desc' }, { fechaEmision: 'desc' }, { id: 'desc' }]
    }),
    getEmployeeMetaFilters(context)
  ])

  const enriched = await enrichReceiptsWithSatAndRelations(context, rawReceipts)

  const filteredBySat =
    filters.satStatus && filters.satStatus !== 'ALL'
      ? enriched.filter(item => item.satStatus === filters.satStatus)
      : enriched

  const totalCount = filteredBySat.length
  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize))
  const safePage = Math.min(Math.max(1, filters.page), totalPages)
  const startIndex = (safePage - 1) * filters.pageSize
  const items = filteredBySat.slice(startIndex, startIndex + filters.pageSize)

  return {
    items,
    totalCount,
    page: safePage,
    pageSize: filters.pageSize,
    totalPages,
    filtersMeta
  }
}

export const MAX_EMPLOYEE_EXCEL_EXPORT_ROWS = 5000

export async function listEmployeePayrollReceiptsForExport(params: {
  context: EmployeeContext
  filters: Omit<ListEmployeeReceiptsFilters, 'page' | 'pageSize'>
}): Promise<EmployeeReceiptListItem[]> {
  const { context, filters } = params
  const where = buildBaseReceiptWhere(context, filters)

  const rawReceipts = await prisma.payrollReceipt.findMany({
    where,
    include: LIST_RECEIPT_INCLUDE,
    orderBy: [{ fechaPago: 'desc' }, { fechaEmision: 'desc' }, { id: 'desc' }],
    take: MAX_EMPLOYEE_EXCEL_EXPORT_ROWS
  })

  const enriched = await enrichReceiptsWithSatAndRelations(context, rawReceipts)

  if (filters.satStatus && filters.satStatus !== 'ALL') {
    return enriched.filter(item => item.satStatus === filters.satStatus)
  }

  return enriched
}

export async function getEmployeeAnnualSummary(params: {
  context: EmployeeContext
  year?: number
  startDate?: Date
  endDate?: Date
  companyId?: string
}): Promise<EmployeeAnnualSummary> {
  const { context, year, startDate, endDate, companyId } = params
  const effectiveYear = year ?? new Date().getUTCFullYear()

  const where = buildBaseReceiptWhere(context, {
    year: startDate || endDate ? undefined : effectiveYear,
    startDate,
    endDate,
    companyId
  })

  const [rawReceipts, filtersMeta] = await Promise.all([
    prisma.payrollReceipt.findMany({
      where,
      include: LIST_RECEIPT_INCLUDE
    }),
    getEmployeeMetaFilters(context)
  ])

  const enriched = await enrichReceiptsWithSatAndRelations(context, rawReceipts)

  let vigentesCount = 0
  let canceladosCount = 0
  let pendingCount = 0
  let totalPercepcionesGravadas = 0
  let totalPercepcionesExentas = 0
  let totalPercepciones = 0
  let totalIsrRetenido = 0
  let totalOtrasDeducciones = 0
  let totalDeducciones = 0
  let totalSubsidioCausado = 0
  let totalOtrosPagos = 0
  let totalNetoRecibido = 0

  for (const item of enriched) {
    if (item.satStatus === 'CANCELADO') {
      canceladosCount += 1
      continue
    }
    if (item.satStatus === 'NO_ENCONTRADO') {
      pendingCount += 1
      continue
    }

    vigentesCount += 1
    totalPercepcionesGravadas += item.totalPercepcionesGravadas
    totalPercepcionesExentas += item.totalPercepcionesExentas
    totalPercepciones += item.totalPercepciones
    totalIsrRetenido += item.isrRetenido
    totalOtrasDeducciones += item.otrasDeducciones
    totalDeducciones += item.totalDeducciones
    totalSubsidioCausado += item.subsidioCausado
    totalOtrosPagos += item.totalOtrosPagos
    totalNetoRecibido += item.neto
  }

  return {
    year: effectiveYear,
    vigentesCount,
    canceladosCount,
    pendingCount,
    totalPercepcionesGravadas,
    totalPercepcionesExentas,
    totalPercepciones,
    totalIsrRetenido,
    totalOtrasDeducciones,
    totalDeducciones,
    totalSubsidioCausado,
    totalOtrosPagos,
    totalNetoRecibido,
    companies: filtersMeta.companies,
    availableYears: filtersMeta.availableYears
  }
}

async function fetchEmployeeSummaryNode(
  context: EmployeeContext,
  uuid: string
): Promise<EmployeeReceiptListItem | null> {
  const row = await prisma.payrollReceipt.findFirst({
    where: {
      organizationId: context.organizationId,
      uuid,
      receptor: {
        is: {
          rfc: {
            equals: context.employeeRfc,
            mode: 'insensitive'
          }
        }
      }
    },
    include: LIST_RECEIPT_INCLUDE
  })
  if (!row) return null
  const [enriched] = await enrichReceiptsWithSatAndRelations(context, [row])
  return enriched ?? null
}

async function buildSubstitutionChain(
  context: EmployeeContext,
  currentItem: EmployeeReceiptListItem
): Promise<SubstitutionChainNode[]> {
  const visited = new Set<string>([currentItem.uuid.toUpperCase()])
  const previousNodes: SubstitutionChainNode[] = []
  const nextNodes: SubstitutionChainNode[] = []

  // Caminar hacia atrás (recibos sustituidos) máx 10 saltos
  let backwardCursor: EmployeeReceiptListItem | null = currentItem
  for (let hop = 0; hop < 10 && backwardCursor; hop++) {
    const prevRef = backwardCursor.substitutesUuids.find(
      rel => !visited.has(rel.uuid.toUpperCase())
    )
    if (!prevRef) break
    visited.add(prevRef.uuid.toUpperCase())
    const prevItem = await fetchEmployeeSummaryNode(context, prevRef.uuid)
    if (!prevItem) break
    previousNodes.unshift({
      uuid: prevItem.uuid,
      fechaPago: prevItem.fechaPago,
      tipoNomina: prevItem.tipoNominaLabel,
      satStatus: prevItem.satStatus,
      satStatusLabel: prevItem.satStatusLabel,
      neto: prevItem.neto,
      relationDirection: 'PREVIOUS',
      relationTypeLabel: prevRef.relationTypeLabel
    })
    backwardCursor = prevItem
  }

  // Caminar hacia adelante (recibos sustitutos) máx 10 saltos
  let forwardCursor: EmployeeReceiptListItem | null = currentItem
  for (let hop = 0; hop < 10 && forwardCursor; hop++) {
    const nextUuid = forwardCursor.substitutedByUuid
    if (!nextUuid || visited.has(nextUuid.toUpperCase())) break
    visited.add(nextUuid.toUpperCase())
    const nextItem = await fetchEmployeeSummaryNode(context, nextUuid)
    if (!nextItem) break
    nextNodes.push({
      uuid: nextItem.uuid,
      fechaPago: nextItem.fechaPago,
      tipoNomina: nextItem.tipoNominaLabel,
      satStatus: nextItem.satStatus,
      satStatusLabel: nextItem.satStatusLabel,
      neto: nextItem.neto,
      relationDirection: 'NEXT',
      relationTypeLabel: 'Sustituto posterior'
    })
    forwardCursor = nextItem
  }

  if (previousNodes.length === 0 && nextNodes.length === 0) {
    return []
  }

  return [
    ...previousNodes,
    {
      uuid: currentItem.uuid,
      fechaPago: currentItem.fechaPago,
      tipoNomina: currentItem.tipoNominaLabel,
      satStatus: currentItem.satStatus,
      satStatusLabel: currentItem.satStatusLabel,
      neto: currentItem.neto,
      relationDirection: 'CURRENT',
      relationTypeLabel: 'Recibo actual'
    },
    ...nextNodes
  ]
}

export async function getEmployeeReceiptDetail(params: {
  context: EmployeeContext
  uuid: string
}): Promise<EmployeeReceiptDetail | null> {
  const { context, uuid } = params
  if (!EMPLOYEE_UUID_REGEX.test(uuid)) return null

  const receipt = await prisma.payrollReceipt.findFirst({
    where: {
      organizationId: context.organizationId,
      uuid,
      receptor: {
        is: {
          rfc: {
            equals: context.employeeRfc,
            mode: 'insensitive'
          }
        }
      }
    },
    include: {
      receptor: true,
      invoice: {
        select: {
          id: true,
          uuid: true,
          series: true,
          folio: true,
          currency: true,
          status: true,
          satStatus: true,
          issuerRfc: true,
          issuerName: true,
          total: true,
          isrWithheld: true,
          issuanceDate: true,
          certificationDate: true,
          certificationPac: true,
          paymentMethod: true,
          paymentForm: true,
          cfdiUsage: true,
          placeOfExpedition: true,
          relatedCfdis: {
            select: {
              relationType: true,
              relatedUuid: true
            }
          }
        }
      },
      satInvoice: {
        select: {
          id: true,
          uuid: true,
          series: true,
          folio: true,
          currency: true,
          status: true,
          satStatus: true,
          issuerRfc: true,
          issuerName: true,
          total: true,
          isrRetenido: true,
          issuanceDate: true,
          certificationDate: true,
          certificationPac: true,
          paymentMethod: true,
          paymentForm: true,
          usageCfdi: true,
          expeditionPlace: true
        }
      },
      percepciones: true,
      deducciones: true,
      otrosPagos: true,
      horasExtra: true,
      incapacidades: true,
      subsidioAlEmpleo: true,
      jubilacionPensionRetiro: true,
      separacionIndemnizacion: true,
      subContrataciones: true
    }
  })

  if (!receipt || !receipt.receptor) {
    return null
  }

  const [baseItem] = await enrichReceiptsWithSatAndRelations(context, [receipt as unknown as RawListReceipt])
  const substitutionChain = await buildSubstitutionChain(context, baseItem)

  const inv = receipt.invoice
  const satInv = receipt.satInvoice

  return {
    ...baseItem,
    version: receipt.version,
    departamento: receipt.departamento ?? null,
    banco: receipt.banco ?? null,
    clabeMasked: maskClabe(receipt.clabe),
    receptor: {
      rfc: receipt.receptor.rfc,
      nombre: receipt.receptor.nombre,
      curp: receipt.receptor.curp ?? null,
      nss: receipt.receptor.nss ?? null,
      fechaInicioRelLaboral: toIsoDateOnly(receipt.receptor.fechaInicioRelLaboral) || null,
      antiguedad: receipt.receptor.antiguedad ?? null,
      tipoContrato: receipt.receptor.tipoContrato ?? null,
      sindicalizado: receipt.receptor.sindicalizado ?? null,
      tipoJornada: receipt.receptor.tipoJornada ?? null,
      tipoRegimen: receipt.receptor.tipoRegimen ?? null,
      numEmpleado: receipt.receptor.numEmpleado ?? null,
      departamento: receipt.receptor.departamento ?? null,
      puesto: receipt.receptor.puesto ?? null,
      riesgoPuesto: receipt.receptor.riesgoPuesto ?? null,
      periodicidadPago: receipt.receptor.periodicidadPago ?? null,
      salarioBaseCotApor: receipt.receptor.salarioBaseCotApor != null ? toNum(receipt.receptor.salarioBaseCotApor) : null,
      salarioDiarioIntegrado: receipt.receptor.salarioDiarioIntegrado != null ? toNum(receipt.receptor.salarioDiarioIntegrado) : null,
      claveEntFed: receipt.receptor.claveEntFed ?? null
    },
    comprobante: {
      issuanceDate: (inv?.issuanceDate ?? satInv?.issuanceDate ?? receipt.fechaEmision).toISOString(),
      certificationDate: (inv?.certificationDate ?? satInv?.certificationDate)?.toISOString() ?? null,
      certificationPac: inv?.certificationPac ?? satInv?.certificationPac ?? null,
      paymentMethod: inv?.paymentMethod ?? satInv?.paymentMethod ?? null,
      paymentForm: inv?.paymentForm ?? satInv?.paymentForm ?? null,
      cfdiUsage: inv?.cfdiUsage ?? satInv?.usageCfdi ?? null,
      placeOfExpedition: inv?.placeOfExpedition ?? satInv?.expeditionPlace ?? null,
      currency: inv?.currency ?? satInv?.currency ?? 'MXN'
    },
    percepciones: receipt.percepciones.map(p => ({
      id: p.id,
      tipoPercepcion: p.tipoPercepcion,
      clave: p.clave ?? null,
      concepto: p.concepto,
      importeGravado: toNum(p.importeGravado),
      importeExento: toNum(p.importeExento)
    })),
    deducciones: receipt.deducciones.map(d => ({
      id: d.id,
      tipoDeduccion: d.tipoDeduccion,
      clave: d.clave ?? null,
      concepto: d.concepto,
      importe: toNum(d.importe)
    })),
    otrosPagos: receipt.otrosPagos.map(o => ({
      id: o.id,
      tipoOtroPago: o.tipoOtroPago,
      clave: o.clave ?? null,
      concepto: o.concepto,
      importe: toNum(o.importe),
      subsidioCausado: toNum(o.subsidioCausado)
    })),
    horasExtra: receipt.horasExtra.map(h => ({
      id: h.id,
      dias: h.dias,
      tipoHoras: h.tipoHoras,
      horasExtra: toNum(h.horasExtra),
      importePagado: toNum(h.importePagado)
    })),
    incapacidades: receipt.incapacidades.map(i => ({
      id: i.id,
      incapacidad: i.incapacidad,
      tipoIncapacidad: i.tipoIncapacidad,
      numDias: toNum(i.numDias),
      importeMonetario: toNum(i.importeMonetario)
    })),
    jubilacionPensionRetiro: receipt.jubilacionPensionRetiro
      ? {
          totalUnaParte: toNum(receipt.jubilacionPensionRetiro.totalUnaParte),
          totalEnPartes: toNum(receipt.jubilacionPensionRetiro.totalEnPartes),
          ingresoAcumulable: toNum(receipt.jubilacionPensionRetiro.ingresoAcumulable),
          ingresoNoAcumulable: toNum(receipt.jubilacionPensionRetiro.ingresoNoAcumulable)
        }
      : null,
    separacionIndemnizacion: receipt.separacionIndemnizacion
      ? {
          totalPagado: toNum(receipt.separacionIndemnizacion.totalPagado),
          numAniosServicio: receipt.separacionIndemnizacion.numAniosServicio != null
            ? toNum(receipt.separacionIndemnizacion.numAniosServicio)
            : null,
          ingresoAcumulable: toNum(receipt.separacionIndemnizacion.ingresoAcumulable),
          ingresoNoAcumulable: toNum(receipt.separacionIndemnizacion.ingresoNoAcumulable)
        }
      : null,
    subContrataciones: receipt.subContrataciones.map(s => ({
      id: s.id,
      rfcLabora: s.rfcLabora,
      porcentajeTiempo: toNum(s.porcentajeTiempo)
    })),
    substitutionChain
  }
}

export async function getEmployeeReceiptXmlAndMeta(params: {
  context: EmployeeContext
  uuid: string
}): Promise<{
  xmlContent: string
  receiptId: string
  uuid: string
  fechaPagoIso: string
  companyId: string
  issuerRfc: string
  satStatus: EffectiveSatStatus
  isCancelled: boolean
  cancellationInfo: CfdiCancellationInfo
} | null> {
  const { context, uuid } = params
  if (!EMPLOYEE_UUID_REGEX.test(uuid)) return null

  const receipt = await prisma.payrollReceipt.findFirst({
    where: {
      organizationId: context.organizationId,
      uuid,
      receptor: {
        is: {
          rfc: {
            equals: context.employeeRfc,
            mode: 'insensitive'
          }
        }
      }
    },
    include: LIST_RECEIPT_INCLUDE
  })

  if (!receipt) return null

  const [enriched] = await enrichReceiptsWithSatAndRelations(context, [receipt])
  let xmlContent = ''

  if (receipt.invoiceId) {
    const invRecord = await getInvoiceXmlRecordById(receipt.invoiceId, context.organizationId)
    xmlContent = invRecord?.xmlContent || ''
  } else if (receipt.satInvoiceId) {
    const satInv = await prisma.satInvoice.findUnique({
      where: { id: receipt.satInvoiceId },
      select: {
        xmlContent: true,
        receiverRfc: true,
        fiscalEntity: {
          select: { organizationId: true }
        }
      }
    })
    if (
      satInv &&
      satInv.fiscalEntity?.organizationId === context.organizationId &&
      satInv.receiverRfc.toUpperCase() === context.employeeRfc
    ) {
      xmlContent = satInv.xmlContent || ''
    }
  }

  if (!xmlContent) return null

  return {
    xmlContent,
    receiptId: receipt.id,
    uuid: receipt.uuid,
    fechaPagoIso: enriched.fechaPago,
    companyId: enriched.companyId,
    issuerRfc: enriched.issuerRfc,
    satStatus: enriched.satStatus,
    isCancelled: enriched.isCancelled,
    cancellationInfo: {
      satStatus: enriched.satStatus,
      cancellationDate: enriched.cancellationDate ? enriched.cancellationDate.slice(0, 10) : null,
      cancellationReason: enriched.cancellationReasonLabel,
      substitutedByUuid: enriched.substitutedByUuid,
      substitutesUuids: enriched.substitutesUuids.map(s => s.uuid)
    }
  }
}

export async function getEmployeeReceiptsForZip(params: {
  context: EmployeeContext
  year?: number
  startDate?: Date
  endDate?: Date
  tipoNomina?: 'ALL' | 'O' | 'E'
  companyId?: string
  includeCancelled: boolean
}) {
  const { context, includeCancelled, ...filters } = params
  const where = buildBaseReceiptWhere(context, filters)

  const rawReceipts = await prisma.payrollReceipt.findMany({
    where,
    include: LIST_RECEIPT_INCLUDE,
    orderBy: [{ fechaPago: 'desc' }, { id: 'desc' }]
  })

  const enriched = await enrichReceiptsWithSatAndRelations(context, rawReceipts)
  const filtered = includeCancelled
    ? enriched
    : enriched.filter(r => !r.isCancelled)

  return {
    receipts: filtered,
    rawByUuid: new Map(rawReceipts.map(r => [r.uuid, r]))
  }
}

export async function recordPayrollDeliveryLog(params: {
  context: EmployeeContext
  action: PayrollDeliveryAction
  format: string
  payrollReceiptId?: string | null
  companyId?: string | null
  issuerRfc?: string | null
  uuid?: string | null
  satStatusSnapshot?: string | null
  receiptCount?: number
  periodLabel?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  metadata?: Record<string, unknown>
}) {
  const created = await prisma.payrollReceiptDeliveryLog.create({
    data: {
      organizationId: params.context.organizationId,
      companyId: params.companyId || null,
      issuerRfc: params.issuerRfc ? params.issuerRfc.toUpperCase() : null,
      payrollReceiptId: params.payrollReceiptId || null,
      uuid: params.uuid || null,
      employeeUserId: params.context.userId,
      employeeMemberId: params.context.memberId,
      employeeEmail: params.context.userEmail,
      employeeRfc: params.context.employeeRfc,
      action: params.action,
      format: params.format,
      satStatusSnapshot: params.satStatusSnapshot || null,
      receiptCount: params.receiptCount ?? 1,
      periodLabel: params.periodLabel || null,
      ipAddress: params.ipAddress || null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 500) : null,
      metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : undefined
    }
  })

  await createAuditEntry({
    tableName: 'payroll_receipt_delivery_logs',
    recordId: created.id,
    action: 'EXPORT',
    userId: params.context.userId,
    userEmail: params.context.userEmail,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    companyId: params.companyId || null,
    description: `Entrega/consulta de recibo de nómina (${params.action} - ${params.format})`,
    newValues: {
      employeeRfc: params.context.employeeRfc,
      issuerRfc: params.issuerRfc || null,
      uuid: params.uuid || null,
      format: params.format,
      receiptCount: params.receiptCount ?? 1,
      periodLabel: params.periodLabel || null
    }
  }).catch(err => {
    const safe = safeErrSummarySat(err)
    console.warn('[employee-payroll-service] audit log skip:', safe.name, safe.incidentFingerprint)
  })

  return created
}
