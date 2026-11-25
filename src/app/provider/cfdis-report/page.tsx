'use client'

import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileCode, FileText, Loader2, RefreshCw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { ProtectedRoute } from '@/components/protected-route'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useTenant } from '@/hooks/use-tenant'
import { MAX_PROVIDER_CFDI_UPLOAD } from '@/lib/provider-cfdi-report.constants'

type ProviderReportPaymentDetail = {
  paymentUuid: string
  paymentDate: string
  paymentSeries: string | null
  paymentFolio: string | null
  montoPagado: number
  montoTotalPagos: number
  monedaPago: string
  equivalenciaDR: number
  numParcialidad: number
  impSaldoAnt: number
  impSaldoInsoluto: number
}

type ProviderReportRow = {
  id: string
  storageId: string
  fileName: string
  receptorRfc: string
  providerId: string
  emisorRfc: string
  emisorNombre: string
  tipoComprobante: string
  serie: string
  folio: string
  uuid: string
  fechaComprobante: string
  fechaRecepcion: string
  metodoPago: string
  estatusPago: string
  fechaPago: string
  subtotal: number
  totalImpuestosTrasladados: number
  totalImpuestosRetenidos: number
  descuento: number
  total: number
  montoPago: number
  monedaPago: string
  totalOriginal: number
  totalPagado: number
  saldoPorCobrar: number
  moneda: string
  estatus: string
  satCodigoEstatus: string
  satEstado: string
  satEsCancelable: string
  satEstatusCancelacion: string
  satValidacionEFOS: string
  payments: ProviderReportPaymentDetail[]
}

type ProviderContext = {
  memberId: string
  organizationId: string
  providerRfc: string
  providerName: string | null
  allowedCompanies: Array<{
    id: string
    rfc: string
    businessName: string
  }>
}

type ProviderColumnKey =
  | 'receptorRfc'
  | 'providerId'
  | 'emisorRfc'
  | 'emisorNombre'
  | 'tipoComprobante'
  | 'serie'
  | 'folio'
  | 'uuid'
  | 'fechaComprobante'
  | 'fechaRecepcion'
  | 'metodoPago'
  | 'estatusPago'
  | 'fechaPago'
  | 'subtotal'
  | 'totalImpuestosTrasladados'
  | 'totalImpuestosRetenidos'
  | 'descuento'
  | 'total'
  | 'totalOriginal'
  | 'totalPagado'
  | 'saldoPorCobrar'
  | 'moneda'
  | 'estatus'
  | 'satCodigoEstatus'
  | 'satEstado'
  | 'satEsCancelable'
  | 'satEstatusCancelacion'
  | 'satValidacionEFOS'

type ProviderReportFilters = {
  startDate: string
  endDate: string
  uuid: string
  cfdiType: string
  status: string
}

const PROVIDER_PAGE_SIZE_OPTIONS = [50, 100, 200, 500]
const PROVIDER_STATUS_OPTIONS = [
  { value: 'PENDIENTE', label: 'Pendiente' },
  { value: 'PARCIALMENTE COBRADO', label: 'Parcialmente cobrado' },
  { value: 'PAGADO', label: 'Pagado' },
  { value: 'INICIAL', label: 'Inicial' },
  { value: 'EN_PROCESO', label: 'En proceso' },
  { value: 'COMPLETO', label: 'Completo' }
] as const

const providerColumnDefinitions: Array<{
  key: ProviderColumnKey
  label: string
  align?: 'left' | 'center' | 'right'
}> = [
  { key: 'receptorRfc', label: 'RFC del receptor' },
  { key: 'providerId', label: 'ID Proveedor' },
  { key: 'emisorRfc', label: 'RFC del Emisor' },
  { key: 'emisorNombre', label: 'Nombre Emisor' },
  { key: 'tipoComprobante', label: 'Tipo de comprobante' },
  { key: 'serie', label: 'Serie' },
  { key: 'folio', label: 'Folio' },
  { key: 'uuid', label: 'UUID' },
  { key: 'fechaComprobante', label: 'Fecha de Comprobante' },
  { key: 'fechaRecepcion', label: 'Fecha de recepción del comprobante' },
  { key: 'metodoPago', label: 'Método de Pago' },
  { key: 'estatusPago', label: 'Estatus de Pago' },
  { key: 'fechaPago', label: 'Fecha de pago' },
  { key: 'subtotal', label: 'Subtotal', align: 'right' },
  { key: 'totalImpuestosTrasladados', label: 'Total de impuestos trasladados', align: 'right' },
  { key: 'totalImpuestosRetenidos', label: 'Total Impuestos Retenidos', align: 'right' },
  { key: 'descuento', label: 'Descuento', align: 'right' },
  { key: 'total', label: 'Total', align: 'right' },
  { key: 'totalOriginal', label: 'Total Original', align: 'right' },
  { key: 'totalPagado', label: 'Total Pagado', align: 'right' },
  { key: 'saldoPorCobrar', label: 'Saldo por cobrar', align: 'right' },
  { key: 'moneda', label: 'Moneda' },
  { key: 'estatus', label: 'Estatus' },
  { key: 'satCodigoEstatus', label: 'SAT CodigoEstatus' },
  { key: 'satEstado', label: 'SAT Estado' },
  { key: 'satEsCancelable', label: 'SAT EsCancelable' },
  { key: 'satEstatusCancelacion', label: 'SAT EstatusCancelacion' },
  { key: 'satValidacionEFOS', label: 'SAT ValidacionEFOS' }
]

const formatCurrency = (value: number, currency: string = 'MXN') =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: currency || 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(value || 0))

const formatDateTime = (value: string) => {
  if (!value) return ''

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(parsed)
}

function formatErrorSectionValue(lines: string[]) {
  return lines.join('\n').trim()
}

function parseRejectedError(error: string) {
  const lines = error
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)

  const firstLine = lines[0] || ''
  const separatorIndex = firstLine.indexOf(':')
  const fileName = separatorIndex >= 0 ? firstLine.slice(0, separatorIndex).trim() : ''
  const firstContentLine = separatorIndex >= 0 ? firstLine.slice(separatorIndex + 1).trim() : firstLine
  const contentLines = [firstContentLine, ...lines.slice(1)].filter(Boolean)

  const sections = {
    codigoDetectado: '',
    mensajeHumano: '',
    accionCorrectiva: '',
    responsable: '',
    detalleTecnico: ''
  }
  const genericLines: string[] = []

  let currentSection: keyof typeof sections | null = null

  contentLines.forEach(line => {
    if (line.startsWith('Codigo detectado:')) {
      sections.codigoDetectado = line.replace('Codigo detectado:', '').trim()
      currentSection = 'codigoDetectado'
      return
    }

    if (line.startsWith('Como solucionarlo:')) {
      sections.accionCorrectiva = line.replace('Como solucionarlo:', '').trim()
      currentSection = 'accionCorrectiva'
      return
    }

    if (line.startsWith('Responsable:')) {
      sections.responsable = line.replace('Responsable:', '').trim()
      currentSection = 'responsable'
      return
    }

    if (line.startsWith('Detalle tecnico:')) {
      sections.detalleTecnico = line.replace('Detalle tecnico:', '').trim()
      currentSection = 'detalleTecnico'
      return
    }

    if (currentSection === 'accionCorrectiva') {
      sections.accionCorrectiva = formatErrorSectionValue([sections.accionCorrectiva, line].filter(Boolean))
      return
    }

    if (currentSection === 'detalleTecnico') {
      sections.detalleTecnico = formatErrorSectionValue([sections.detalleTecnico, line].filter(Boolean))
      return
    }

    if (currentSection === 'codigoDetectado') {
      sections.mensajeHumano = formatErrorSectionValue([sections.mensajeHumano, line].filter(Boolean))
      currentSection = 'mensajeHumano'
      return
    }

    if (currentSection === 'mensajeHumano') {
      sections.mensajeHumano = formatErrorSectionValue([sections.mensajeHumano, line].filter(Boolean))
      return
    }

    genericLines.push(line)
  })

  if (!sections.mensajeHumano && genericLines.length > 0) {
    sections.mensajeHumano = formatErrorSectionValue(genericLines)
  }

  return {
    fileName: fileName || 'Archivo rechazado',
    ...sections
  }
}

function getRowFilterValue(row: ProviderReportRow, key: ProviderColumnKey) {
  const value = row[key]

  if (typeof value === 'number') {
    return String(value)
  }

  return value || ''
}

function getStatusBadgeVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  const normalized = status.trim().toLowerCase()

  if (normalized === 'pagado') return 'default'
  if (normalized === 'parcialmente cobrado') return 'secondary'
  if (normalized === 'pendiente') return 'destructive'

  return 'outline'
}

function matchesProviderDateRange(value: string, startDate: string, endDate: string) {
  const rowDate = value ? value.slice(0, 10) : ''
  if (startDate && (!rowDate || rowDate < startDate)) return false
  if (endDate && (!rowDate || rowDate > endDate)) return false
  return true
}

async function fetchProviderContextData(params: {
  tenantLoading: boolean
  organizationId?: string
  tenantError?: string | null
  setContextLoading: (value: boolean) => void
  setContextError: (value: string) => void
  setProviderContext: (value: ProviderContext | null) => void
  setRows: (value: ProviderReportRow[]) => void
}) {
  const {
    tenantLoading,
    organizationId,
    tenantError,
    setContextLoading,
    setContextError,
    setProviderContext,
    setRows
  } = params

  if (tenantLoading) return

  if (!organizationId) {
    setContextLoading(false)
    setContextError(tenantError || 'No se pudo determinar la organización activa')
    setProviderContext(null)
    setRows([])
    return
  }

  setContextLoading(true)
  setContextError('')

  try {
    const searchParams = new URLSearchParams({ orgId: organizationId })

    const response = await fetch(`/api/provider/cfdis-report${searchParams.toString() ? `?${searchParams.toString()}` : ''}`, {
      cache: 'no-store'
    })
    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || 'No fue posible obtener el contexto del proveedor')
    }

    setProviderContext(result.provider)
    setRows(Array.isArray(result.rows) ? result.rows : [])
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No fue posible obtener el contexto del proveedor'
    setContextError(message)
  } finally {
    setContextLoading(false)
  }
}

function hasActiveProviderReportFilter(filters: ProviderReportFilters) {
  return Boolean(
    filters.startDate
    || filters.endDate
    || filters.uuid.trim()
    || filters.cfdiType !== 'ALL'
    || filters.status !== 'ALL'
  )
}

function filterProviderReportRows(params: {
  rows: ProviderReportRow[]
  reportFilters: ProviderReportFilters
  columnFilters: Partial<Record<ProviderColumnKey, string>>
}) {
  return params.rows.filter(row =>
    matchesProviderDateRange(row.fechaComprobante, params.reportFilters.startDate, params.reportFilters.endDate)
    && (params.reportFilters.uuid.trim().length === 0
      || row.uuid.toLowerCase().includes(params.reportFilters.uuid.trim().toLowerCase()))
    && (params.reportFilters.cfdiType === 'ALL' || row.tipoComprobante === params.reportFilters.cfdiType)
    && (params.reportFilters.status === 'ALL' || row.estatusPago.trim().toUpperCase() === params.reportFilters.status)
    && providerColumnDefinitions.every(column => {
      const filterValue = (params.columnFilters[column.key] || '').trim().toLowerCase()
      return !filterValue || getRowFilterValue(row, column.key).toLowerCase().includes(filterValue)
    })
  )
}

function calculateProviderReportTotals(rows: ProviderReportRow[], includeRows: boolean) {
  return (includeRows ? rows : []).reduce(
    (acc, row) => ({
      totalOriginal: acc.totalOriginal + row.totalOriginal,
      totalPagado: acc.totalPagado + row.totalPagado,
      saldoPorCobrar: acc.saldoPorCobrar + row.saldoPorCobrar
    }),
    { totalOriginal: 0, totalPagado: 0, saldoPorCobrar: 0 }
  )
}

function openProviderDocument(params: {
  row: ProviderReportRow
  organizationId?: string
  documentType: 'xml' | 'pdf'
}) {
  const { row, organizationId, documentType } = params
  const documentLabel = documentType === 'xml' ? 'XML de la factura' : 'CFDI para generar el PDF'

  if (!row.storageId) {
    toast.error(`No se encontró el ${documentLabel}`)
    return
  }

  if (documentType === 'pdf') {
    toast.info('Generando PDF...')
  }

  const searchParams = new URLSearchParams({ id: row.storageId })
  if (organizationId) {
    searchParams.set('orgId', organizationId)
  }
  window.open(`/api/provider/cfdis-report/${documentType}?${searchParams.toString()}`, '_blank', 'noopener,noreferrer')
}

function notifyProviderUploadResult(result: {
  summary?: { acceptedInvoices?: number }
  errors?: unknown
  validationMessages?: unknown
}) {
  const validationMessages = Array.isArray(result.validationMessages)
    ? result.validationMessages.filter((message): message is string => typeof message === 'string' && message.trim().length > 0)
    : []
  const errors = Array.isArray(result.errors) ? result.errors : []
  const acceptedInvoices = result.summary?.acceptedInvoices || 0

  validationMessages.forEach(message => toast.success(message))

  if (acceptedInvoices > 0) {
    toast.success(`Se cargaron ${acceptedInvoices} factura(s) para el proveedor`)
  }

  if (errors.length === 0) {
    return
  }

  toast.error(
    acceptedInvoices > 0
      ? `Se cargaron ${acceptedInvoices} CFDI, pero ${errors.length} archivo(s) fueron rechazados. Revisa el detalle en "Archivos rechazados".`
      : 'No se pudo cargar ningun XML. Revisa el detalle en "Archivos rechazados".'
  )
}

async function uploadProviderFiles(params: {
  files: FileList | null
  providerContext: ProviderContext | null
  organizationId?: string
  setUploading: (value: boolean) => void
  setRows: (value: ProviderReportRow[]) => void
  setErrors: (value: string[]) => void
  setExpandedRows: (value: Record<string, boolean>) => void
  setCurrentPage: (value: number) => void
}) {
  if (!params.files || params.files.length === 0) return
  if (!params.providerContext) {
    toast.error('Primero se debe cargar el contexto del proveedor')
    return
  }

  params.setUploading(true)
  try {
    const formData = new FormData()
    if (params.organizationId) {
      formData.append('orgId', params.organizationId)
    }
    Array.from(params.files).forEach(file => formData.append('files', file))

    const response = await fetch('/api/provider/cfdis-report', { method: 'POST', body: formData })
    const result = await response.json()
    if (!response.ok) {
      throw new Error(result.error || 'Error al procesar los CFDI del proveedor')
    }

    params.setRows(result.rows || [])
    params.setErrors(result.errors || [])
    params.setExpandedRows({})
    params.setCurrentPage(1)
    notifyProviderUploadResult(result)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Error al procesar los CFDI del proveedor')
  } finally {
    params.setUploading(false)
  }
}

function RejectedFilesCard({ errors }: Readonly<{ errors: readonly string[] }>) {
  if (errors.length === 0) {
    return null
  }

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="text-base">Archivos rechazados</CardTitle>
        <CardDescription>
          El sistema muestra los motivos de rechazo detectados durante la validación de XML o ZIP.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {errors.slice(0, 10).map((error, index) => (
          <RejectedFileDetail key={`${error}-${index}`} error={error} />
        ))}
        {errors.length > 10 && (
          <p className="text-xs text-muted-foreground">Se muestran los primeros 10 errores de {errors.length} detectados.</p>
        )}
      </CardContent>
    </Card>
  )
}

function RejectedFileDetail({ error }: Readonly<{ error: string }>) {
  const parsedError = parseRejectedError(error)

  return (
    <div className="rounded-md border border-destructive/20 bg-destructive/5 px-4 py-3 break-words">
      <div className="space-y-3">
        <div className="flex flex-col gap-1 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-destructive/80">Archivo</p>
            <p className="font-medium text-foreground">{parsedError.fileName}</p>
          </div>
          {parsedError.codigoDetectado ? (
            <Badge variant="destructive" className="w-fit font-mono">
              {parsedError.codigoDetectado}
            </Badge>
          ) : null}
        </div>

        {parsedError.mensajeHumano ? (
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Diagnóstico</p>
            <p className="leading-6 text-foreground">{parsedError.mensajeHumano}</p>
          </div>
        ) : null}

        {parsedError.accionCorrectiva ? (
          <div className="space-y-1 rounded-md border border-amber-200/60 bg-amber-50/70 px-3 py-2 text-amber-950">
            <p className="text-xs uppercase tracking-wide text-amber-800">Cómo solucionarlo</p>
            <p className="leading-6">{parsedError.accionCorrectiva}</p>
          </div>
        ) : null}

        {parsedError.responsable ? (
          <Badge variant="outline">Responsable: {parsedError.responsable}</Badge>
        ) : null}

        {parsedError.detalleTecnico ? (
          <details className="rounded-md border border-border/70 bg-background/70 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Ver detalle técnico
            </summary>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-5 text-muted-foreground">
              {parsedError.detalleTecnico}
            </pre>
          </details>
        ) : null}
      </div>
    </div>
  )
}

function ProviderReportOverview(props: Readonly<{
  contextLoading: boolean
  contextError: string
  providerContext: ProviderContext | null
  hasActiveReportFilter: boolean
  filteredRowCount: number
  totals: { totalPagado: number; saldoPorCobrar: number }
}>) {
  const {
    contextLoading,
    contextError,
    providerContext,
    hasActiveReportFilter,
    filteredRowCount,
    totals
  } = props

  return (
    <>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex-1 space-y-3">
          {!contextLoading && !contextError && providerContext ? (
            <div className="flex justify-end gap-6 text-sm">
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">RFC del proveedor</p>
                <p className="font-mono font-semibold text-foreground">{providerContext.providerRfc || 'Sin RFC'}</p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Nombre del proveedor</p>
                <p className="font-medium text-foreground">{providerContext.providerName || 'Sin nombre configurado'}</p>
              </div>
            </div>
          ) : null}
          {contextLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando configuración del proveedor...
            </div>
          ) : contextError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
              {contextError}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription>Facturas visibles</CardDescription>
            <CardTitle className="text-2xl">{hasActiveReportFilter ? filteredRowCount : 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Facturas válidas ligadas al RFC del proveedor.
          </CardContent>
        </Card>
        <Card className="border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription>Total pagado</CardDescription>
            <CardTitle className="text-2xl">{formatCurrency(totals.totalPagado)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sumatoria de pagos aplicados a las facturas visibles.
          </CardContent>
        </Card>
        <Card className="border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription>Saldo por cobrar</CardDescription>
            <CardTitle className="text-2xl">{formatCurrency(totals.saldoPorCobrar)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Resultado de total original menos pagos aplicados en la vista filtrada.
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function ProviderReportTableState(props: Readonly<{
  contextLoading: boolean
  hasActiveReportFilter: boolean
  hasVisibleRows: boolean
  children: ReactNode
}>) {
  const colSpan = providerColumnDefinitions.length + 2

  if (props.contextLoading) {
    return (
      <TableRow>
        <TableCell colSpan={colSpan} className="h-24 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin" />
        </TableCell>
      </TableRow>
    )
  }

  if (!props.hasActiveReportFilter) {
    return (
      <TableRow>
        <TableCell colSpan={colSpan} className="h-24 text-center text-muted-foreground">
          Selecciona al menos un filtro para consultar los CFDI del proveedor.
        </TableCell>
      </TableRow>
    )
  }

  if (!props.hasVisibleRows) {
    return (
      <TableRow>
        <TableCell colSpan={colSpan} className="h-24 text-center">
          No se encontraron CFDI con los filtros seleccionados.
        </TableCell>
      </TableRow>
    )
  }

  return <>{props.children}</>
}

export default function ProviderCfdisReportPage() {
  const { tenantState, loading: tenantLoading, error: tenantError } = useTenant()
  const [providerContext, setProviderContext] = useState<ProviderContext | null>(null)
  const [contextLoading, setContextLoading] = useState(true)
  const [contextError, setContextError] = useState('')
  const [rows, setRows] = useState<ProviderReportRow[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [reportFilters, setReportFilters] = useState<ProviderReportFilters>({
    startDate: '',
    endDate: '',
    uuid: '',
    cfdiType: 'ALL',
    status: 'ALL'
  })
  const [columnFilters, setColumnFilters] = useState<Partial<Record<ProviderColumnKey, string>>>({})
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({})
  const [uploading, setUploading] = useState(false)
  const [pageSize, setPageSize] = useState(PROVIDER_PAGE_SIZE_OPTIONS[0])
  const [currentPage, setCurrentPage] = useState(1)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const updateReportFilters = (changes: Partial<ProviderReportFilters>) => {
    setCurrentPage(1)
    setReportFilters(prev => ({ ...prev, ...changes }))
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void fetchProviderContextData({
        tenantLoading,
        organizationId: tenantState?.organizationId,
        tenantError,
        setContextLoading,
        setContextError,
        setProviderContext,
        setRows
      })
    }, 0)

    return () => clearTimeout(timeoutId)
  }, [tenantError, tenantLoading, tenantState?.organizationId])

  const filteredRows = useMemo(
    () => filterProviderReportRows({ rows, reportFilters, columnFilters }),
    [rows, reportFilters, columnFilters]
  )

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const visiblePage = Math.min(currentPage, totalPages)
  const hasActiveReportFilter = hasActiveProviderReportFilter(reportFilters)

  const paginatedRows = useMemo(() => {
    const startIndex = (visiblePage - 1) * pageSize
    return filteredRows.slice(startIndex, startIndex + pageSize)
  }, [filteredRows, pageSize, visiblePage])

  const visibleRows = hasActiveReportFilter ? paginatedRows : []

  const totals = useMemo(
    () => calculateProviderReportTotals(filteredRows, hasActiveReportFilter),
    [filteredRows, hasActiveReportFilter]
  )

  const openFilePicker = () => {
    const input = fileInputRef.current
    if (!input) return

    input.value = ''
    input.click()
  }

  const toggleRow = (uuid: string) => {
    setExpandedRows(prev => ({
      ...prev,
      [uuid]: !prev[uuid]
    }))
  }

  return (
    <ProtectedRoute>
      <div className="flex-1 space-y-4 p-4 md:p-6 pt-6">
        <ProviderReportOverview
          contextLoading={contextLoading}
          contextError={contextError}
          providerContext={providerContext}
          hasActiveReportFilter={hasActiveReportFilter}
          filteredRowCount={filteredRows.length}
          totals={totals}
        />

        <RejectedFilesCard errors={errors} />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="space-y-1">
              <CardTitle>CFDI del proveedor</CardTitle>
              <CardDescription>
                Carga hasta {MAX_PROVIDER_CFDI_UPLOAD} CFDI por operación en formato XML o ZIP
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={openFilePicker}
                disabled={uploading || contextLoading || !providerContext}
                className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-md hover:shadow-lg rounded-full px-6"
              >
                {uploading ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Cargar XML / ZIP
                  </>
                )}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xml,.zip"
                multiple
                className="hidden"
                onChange={(event) => {
                  void uploadProviderFiles({
                    files: event.target.files,
                    providerContext,
                    organizationId: tenantState?.organizationId,
                    setUploading,
                    setRows,
                    setErrors,
                    setExpandedRows,
                    setCurrentPage
                  })
                  event.target.value = ''
                }}
              />
            </div>
          </CardHeader>
          <div className="border-y bg-muted/20 px-6 py-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Fecha de comprobante (inicio)</span>
                <Input
                  type="date"
                  value={reportFilters.startDate}
                  onChange={event => updateReportFilters({ startDate: event.target.value })}
                  className="h-9 bg-background text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Fecha de comprobante (fin)</span>
                <Input
                  type="date"
                  value={reportFilters.endDate}
                  onChange={event => updateReportFilters({ endDate: event.target.value })}
                  className="h-9 bg-background text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>UUID</span>
                <Input
                  placeholder="Buscar UUID..."
                  value={reportFilters.uuid}
                  onChange={event => updateReportFilters({ uuid: event.target.value })}
                  className="h-9 bg-background text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Tipo de comprobante</span>
                <select
                  value={reportFilters.cfdiType}
                  onChange={event => updateReportFilters({ cfdiType: event.target.value })}
                  className="flex h-9 w-full rounded-lg border-2 border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none focus-visible:border-primary focus-visible:ring-primary/20"
                >
                  <option value="ALL">Todos</option>
                  <option value="I">I - Ingreso</option>
                  <option value="E">E - Egreso</option>
                  <option value="T">T - Traslado</option>
                  <option value="P">P - Pago</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-muted-foreground">
                <span>Estatus de pago</span>
                <select
                  value={reportFilters.status}
                  onChange={event => updateReportFilters({ status: event.target.value })}
                  className="flex h-9 w-full rounded-lg border-2 border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none focus-visible:border-primary focus-visible:ring-primary/20"
                >
                  <option value="ALL">Todos</option>
                  {PROVIDER_STATUS_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Mostrando {hasActiveReportFilter ? paginatedRows.length : 0} de {hasActiveReportFilter ? filteredRows.length : 0} registros filtrados.
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setReportFilters({ startDate: '', endDate: '', uuid: '', cfdiType: 'ALL', status: 'ALL' })
                  setColumnFilters({})
                  setCurrentPage(1)
                }}
              >
                Limpiar filtros
              </Button>
            </div>
          </div>
          <CardContent>
            <div className="rounded-md border">
              <Table className="min-w-[4100px]">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[50px]"></TableHead>
                    {providerColumnDefinitions.map(column => (
                      <TableHead
                        key={`${column.key}-filter`}
                        className={column.align === 'right' ? 'text-right px-2 py-1 align-top' : 'px-2 py-1 align-top'}
                      >
                        <div className="flex flex-col gap-2">
                          <span className={`select-none font-semibold text-[11px] uppercase text-muted-foreground whitespace-nowrap ${column.align === 'right' ? 'text-right' : 'text-left'}`}>
                            {column.label}
                          </span>
                          <Input
                            placeholder="Filtrar..."
                            className={`h-8 min-w-[120px] border-2 text-xs ${column.align === 'right' ? 'text-right' : ''}`}
                            value={columnFilters[column.key] || ''}
                            onChange={event =>
                              setColumnFilters(prev => ({
                                ...prev,
                                [column.key]: event.target.value
                              }))
                            }
                          />
                        </div>
                      </TableHead>
                    ))}
                    <TableHead className="px-2 py-1 align-top text-center w-24 sticky right-0 bg-background z-10 border-l shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]">
                      <div className="flex flex-col gap-2">
                        <span className="select-none font-semibold text-[11px] uppercase text-muted-foreground whitespace-nowrap">
                          Acciones
                        </span>
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <ProviderReportTableState
                    contextLoading={contextLoading}
                    hasActiveReportFilter={hasActiveReportFilter}
                    hasVisibleRows={visibleRows.length > 0}
                  >
                    {visibleRows.map(row => (
                      <Fragment key={row.id}>
                        <TableRow key={row.id} className={expandedRows[row.uuid] ? 'bg-muted/50' : ''}>
                          <TableCell>
                            {row.payments.length > 0 ? (
                              <Button variant="ghost" size="sm" onClick={() => toggleRow(row.uuid)}>
                                {expandedRows[row.uuid] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              </Button>
                            ) : null}
                          </TableCell>
                          <TableCell className="font-mono text-xs">{row.receptorRfc}</TableCell>
                          <TableCell className="font-mono text-xs">{row.providerId}</TableCell>
                          <TableCell className="font-mono text-xs">{row.emisorRfc}</TableCell>
                          <TableCell className="max-w-[220px] truncate" title={row.emisorNombre}>{row.emisorNombre || '-'}</TableCell>
                          <TableCell>{row.tipoComprobante}</TableCell>
                          <TableCell>{row.serie || '-'}</TableCell>
                          <TableCell>{row.folio || '-'}</TableCell>
                          <TableCell className="font-mono text-xs" title={row.uuid}>{row.uuid}</TableCell>
                          <TableCell>{formatDateTime(row.fechaComprobante)}</TableCell>
                          <TableCell>{formatDateTime(row.fechaRecepcion)}</TableCell>
                          <TableCell>{row.metodoPago || '-'}</TableCell>
                          <TableCell>{row.estatusPago || '-'}</TableCell>
                          <TableCell>{row.fechaPago ? formatDateTime(row.fechaPago) : '-'}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.subtotal, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.totalImpuestosTrasladados, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.totalImpuestosRetenidos, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.descuento, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.total, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium">{formatCurrency(row.totalOriginal, row.moneda)}</TableCell>
                          <TableCell className="text-right font-medium text-green-600">{formatCurrency(row.totalPagado, row.moneda)}</TableCell>
                          <TableCell className={`text-right font-bold ${row.saldoPorCobrar > 0.01 ? 'text-red-500' : 'text-gray-500'}`}>
                            {formatCurrency(row.saldoPorCobrar, row.moneda)}
                          </TableCell>
                          <TableCell>{row.moneda || '-'}</TableCell>
                          <TableCell>
                            <Badge variant={getStatusBadgeVariant(row.estatus)}>
                              {row.estatus || 'Sin estatus'}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[260px] whitespace-pre-wrap break-words">{row.satCodigoEstatus || '-'}</TableCell>
                          <TableCell>{row.satEstado || '-'}</TableCell>
                          <TableCell className="max-w-[220px] whitespace-pre-wrap break-words">{row.satEsCancelable || '-'}</TableCell>
                          <TableCell className="max-w-[220px] whitespace-pre-wrap break-words">{row.satEstatusCancelacion || '-'}</TableCell>
                          <TableCell>{row.satValidacionEFOS || '-'}</TableCell>
                          <TableCell className="px-2 py-2 text-center align-middle whitespace-nowrap sticky right-0 bg-background z-10 border-l shadow-[-5px_0_5px_-5px_rgba(0,0,0,0.1)]">
                            <div className="flex justify-center gap-2">
                              <Button
                                variant="outline"
                                size="icon"
                                title="XML"
                                onClick={() => openProviderDocument({
                                  row,
                                  organizationId: tenantState?.organizationId,
                                  documentType: 'xml'
                                })}
                              >
                                <FileCode className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="icon"
                                title="PDF"
                                onClick={() => openProviderDocument({
                                  row,
                                  organizationId: tenantState?.organizationId,
                                  documentType: 'pdf'
                                })}
                                className="text-primary bg-transparent hover:bg-primary hover:text-white shadow-sm size-10"
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                        {expandedRows[row.uuid] && (
                          <TableRow className="bg-muted/30 hover:bg-muted/30">
                            <TableCell colSpan={providerColumnDefinitions.length + 2} className="p-0">
                              <div className="p-4 pl-12 space-y-2">
                                <h4 className="text-sm font-semibold mb-2">Desglose de Pagos (REPs)</h4>
                                {row.payments.length > 0 ? (
                                  <Table className="w-auto min-w-0">
                                    <TableHeader>
                                      <TableRow className="h-8">
                                        <TableHead className="text-xs px-2 py-1 w-[120px]">Fecha Pago</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[250px]">UUID Pago</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[110px] text-right">Monto Pagado</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[80px]">Moneda Pago</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[90px] text-right">T. Cambio (DR)</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[110px] text-right">Saldo Anterior</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[130px] text-right">Saldo Insoluto (REP)</TableHead>
                                        <TableHead className="text-xs px-2 py-1 w-[70px] text-center">Parcialidad</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {row.payments.map((payment, index) => (
                                        <TableRow key={`${row.uuid}-payment-${index}`} className="h-8">
                                          <TableCell className="text-xs px-2 py-1 whitespace-nowrap">{formatDateTime(payment.paymentDate)}</TableCell>
                                          <TableCell className="text-xs px-2 py-1 font-mono whitespace-nowrap">{payment.paymentUuid}</TableCell>
                                          <TableCell className="text-xs px-2 py-1 text-right font-medium whitespace-nowrap">
                                            {formatCurrency(payment.montoPagado, payment.monedaPago)}
                                          </TableCell>
                                          <TableCell className="text-xs px-2 py-1 whitespace-nowrap">{payment.monedaPago}</TableCell>
                                          <TableCell className="text-xs px-2 py-1 text-right whitespace-nowrap">{payment.equivalenciaDR}</TableCell>
                                          <TableCell className="text-xs px-2 py-1 text-right text-muted-foreground whitespace-nowrap">
                                            {formatCurrency(payment.impSaldoAnt, row.moneda)}
                                          </TableCell>
                                          <TableCell className="text-xs px-2 py-1 text-right text-muted-foreground whitespace-nowrap">
                                            {formatCurrency(payment.impSaldoInsoluto, row.moneda)}
                                          </TableCell>
                                          <TableCell className="text-xs px-2 py-1 text-center whitespace-nowrap">{payment.numParcialidad}</TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                ) : (
                                  <p className="text-sm text-muted-foreground italic">No hay pagos registrados asociados a esta factura.</p>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    ))}
                  </ProviderReportTableState>
                </TableBody>
              </Table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="text-sm text-muted-foreground">
                Página {visiblePage} de {totalPages}
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>Registros por página</span>
                  <select
                    value={pageSize}
                    onChange={event => {
                      setCurrentPage(1)
                      setPageSize(Number(event.target.value))
                    }}
                    className="h-9 rounded-lg border-2 border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-primary/20"
                  >
                    {PROVIDER_PAGE_SIZE_OPTIONS.map(option => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={visiblePage <= 1}
                  onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={visiblePage >= totalPages}
                  onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  )
}
