export const PROVIDER_PAYMENT_STATUS_VALUES = ['INICIAL', 'EN_PROCESO', 'PAGADO', 'COMPLETO'] as const

export type ProviderPaymentStatusValue = (typeof PROVIDER_PAYMENT_STATUS_VALUES)[number]

export const PROVIDER_PAYMENT_DISPLAY_STATUS_VALUES = [
  'Pendiente',
  'Parcialmente cobrado',
  'Pagado',
  'Inicial',
  'En proceso',
  'Completo'
] as const

export type ProviderPaymentDisplayStatus = (typeof PROVIDER_PAYMENT_DISPLAY_STATUS_VALUES)[number]

export type ProviderPaymentState = {
  status: ProviderPaymentDisplayStatus
  paymentDate: string
  source: 'manual' | 'automatic'
  manualStatus: ProviderPaymentStatusValue | null
}

export type ProviderPaymentLinkAggregate = {
  totalPaid: number
  latestPaymentDate: string
}

const PAYMENT_STATUS_LABELS: Readonly<Record<ProviderPaymentStatusValue, ProviderPaymentDisplayStatus>> = {
  INICIAL: 'Inicial',
  EN_PROCESO: 'En proceso',
  PAGADO: 'Pagado',
  COMPLETO: 'Completo'
}

function normalizeText(value: string | null | undefined) {
  return (value || '').trim()
}

function toIsoString(value: Date | string | null | undefined) {
  if (!value) {
    return ''
  }

  const parsed = value instanceof Date ? value : new Date(value)
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString()
}

function toFiniteNumber(value: unknown) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0
  }

  if (typeof value === 'string') {
    const parsed = Number(value.replaceAll(',', '').trim())
    return Number.isFinite(parsed) ? parsed : 0
  }

  return 0
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function addPaymentLinkToAggregate(params: {
  paymentLink: unknown
  relatedInvoiceUuids: ReadonlySet<string>
  totalsByInvoice: Map<string, ProviderPaymentLinkAggregate>
}) {
  if (!isRecord(params.paymentLink)) {
    return
  }

  const relatedUuid = normalizeText(
    typeof params.paymentLink.relatedUuid === 'string' ? params.paymentLink.relatedUuid : ''
  ).toUpperCase()
  if (!params.relatedInvoiceUuids.has(relatedUuid)) {
    return
  }

  const montoPagado = toFiniteNumber(params.paymentLink.montoPagado)
  const equivalenciaRaw = toFiniteNumber(params.paymentLink.equivalenciaDR)
  const equivalenciaDR = equivalenciaRaw > 0 ? equivalenciaRaw : 1
  const paymentDate = normalizeText(
    typeof params.paymentLink.paymentDate === 'string' ? params.paymentLink.paymentDate : ''
  )
  const current = params.totalsByInvoice.get(relatedUuid) || {
    totalPaid: 0,
    latestPaymentDate: ''
  }
  const latestPaymentDate = current.latestPaymentDate > paymentDate
    ? current.latestPaymentDate
    : paymentDate

  params.totalsByInvoice.set(relatedUuid, {
    totalPaid: current.totalPaid + (montoPagado * equivalenciaDR),
    latestPaymentDate
  })
}

export function summarizeProviderPaymentLinks(params: {
  paymentLinksJsonValues: ReadonlyArray<unknown>
  relatedInvoiceUuids: ReadonlySet<string>
}): ReadonlyMap<string, ProviderPaymentLinkAggregate> {
  const totalsByInvoice = new Map<string, ProviderPaymentLinkAggregate>()

  for (const paymentLinksJson of params.paymentLinksJsonValues) {
    if (!Array.isArray(paymentLinksJson)) {
      continue
    }

    for (const paymentLink of paymentLinksJson) {
      addPaymentLinkToAggregate({
        paymentLink,
        relatedInvoiceUuids: params.relatedInvoiceUuids,
        totalsByInvoice
      })
    }
  }

  return totalsByInvoice
}

export function normalizeProviderPaymentStatus(
  value: string | null | undefined
): ProviderPaymentStatusValue | null {
  const normalized = normalizeText(value).toUpperCase()

  return PROVIDER_PAYMENT_STATUS_VALUES.includes(normalized as ProviderPaymentStatusValue)
    ? normalized as ProviderPaymentStatusValue
    : null
}

export function resolveProviderAutomaticPaymentStatus(params: {
  total: number
  paymentMethod: string | null | undefined
  totalPaid: number
}): Extract<ProviderPaymentDisplayStatus, 'Pendiente' | 'Parcialmente cobrado' | 'Pagado'> {
  if (normalizeText(params.paymentMethod).toUpperCase() === 'PUE') {
    return 'Pagado'
  }

  const balance = Math.max(params.total - params.totalPaid, 0)
  if (balance <= 0.01) {
    return 'Pagado'
  }

  return params.totalPaid > 0.01 ? 'Parcialmente cobrado' : 'Pendiente'
}

export function resolveProviderPaymentState(params: {
  manualStatus: string | null | undefined
  manualPaymentDate: Date | string | null | undefined
  automaticStatus: Extract<ProviderPaymentDisplayStatus, 'Pendiente' | 'Parcialmente cobrado' | 'Pagado'>
  automaticPaymentDate: string | null | undefined
}): ProviderPaymentState {
  const manualStatus = normalizeProviderPaymentStatus(params.manualStatus)

  if (manualStatus) {
    return {
      status: PAYMENT_STATUS_LABELS[manualStatus],
      paymentDate: toIsoString(params.manualPaymentDate),
      source: 'manual',
      manualStatus
    }
  }

  return {
    status: params.automaticStatus,
    paymentDate: normalizeText(params.automaticPaymentDate),
    source: 'automatic',
    manualStatus: null
  }
}
