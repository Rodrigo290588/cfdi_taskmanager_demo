'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  Wallet
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmployeeReceiptDetailDialog } from '@/components/employee/employee-receipt-detail-dialog'
import type {
  EmployeeAnnualSummary,
  EmployeeIssuerCompanyOption,
  EmployeeReceiptListItem
} from '@/lib/employee-payroll-service'

interface EmployeeHeaderInfo {
  name: string
  email: string
  rfc: string
  organizationName: string
}

interface FilterState {
  year: number
  startDate: string
  endDate: string
  satStatus: 'ALL' | 'VIGENTE' | 'CANCELADO' | 'NO_ENCONTRADO'
  tipoNomina: 'ALL' | 'O' | 'E'
  companyId: string
  search: string
}

interface ReceiptsApiResponse {
  success: boolean
  employee: EmployeeHeaderInfo
  items: EmployeeReceiptListItem[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  filtersMeta: {
    companies: EmployeeIssuerCompanyOption[]
    availableYears: number[]
  }
  error?: string
}

interface SummaryApiResponse {
  success: boolean
  employee: EmployeeHeaderInfo
  summary: EmployeeAnnualSummary
  error?: string
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(Number.isFinite(value) ? value : 0)
}

function extractDownloadFilename(headerValue: string | null, fallback: string): string {
  if (!headerValue) return fallback
  const match = /filename="?([^";\n]+)"?/i.exec(headerValue)
  return match?.[1]?.trim() || fallback
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function EmployeeReceiptsPortal() {
  const currentYear = useMemo(() => new Date().getFullYear(), [])

  const [draftFilters, setDraftFilters] = useState<FilterState>({
    year: currentYear,
    startDate: '',
    endDate: '',
    satStatus: 'ALL',
    tipoNomina: 'ALL',
    companyId: 'ALL',
    search: ''
  })

  const [appliedFilters, setAppliedFilters] = useState<FilterState>({
    year: currentYear,
    startDate: '',
    endDate: '',
    satStatus: 'ALL',
    tipoNomina: 'ALL',
    companyId: 'ALL',
    search: ''
  })

  const [page, setPage] = useState(1)
  const [pageSize] = useState(25)

  const [employeeInfo, setEmployeeInfo] = useState<EmployeeHeaderInfo | null>(null)
  const [items, setItems] = useState<EmployeeReceiptListItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [summary, setSummary] = useState<EmployeeAnnualSummary | null>(null)
  const [companies, setCompanies] = useState<EmployeeIssuerCompanyOption[]>([])
  const [availableYears, setAvailableYears] = useState<number[]>([currentYear])

  const [loading, setLoading] = useState(true)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null)

  const [selectedUuid, setSelectedUuid] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  const [zipModalOpen, setZipModalOpen] = useState(false)
  const [zipFormat, setZipFormat] = useState<'BOTH' | 'XML' | 'PDF'>('BOTH')
  const [zipIncludeCancelled, setZipIncludeCancelled] = useState(false)
  const [zipSubmitting, setZipSubmitting] = useState(false)

  const loadReceiptsAndSummary = useCallback(
    async (signal?: AbortSignal) => {
      await Promise.resolve()
      if (signal?.aborted) return

      setLoading(true)
      setErrorMessage(null)

      try {
        const listParams = new URLSearchParams()
        if (appliedFilters.startDate || appliedFilters.endDate) {
          if (appliedFilters.startDate) listParams.set('startDate', appliedFilters.startDate)
          if (appliedFilters.endDate) listParams.set('endDate', appliedFilters.endDate)
        } else {
          listParams.set('year', String(appliedFilters.year))
        }
        listParams.set('satStatus', appliedFilters.satStatus)
        listParams.set('tipoNomina', appliedFilters.tipoNomina)
        if (appliedFilters.companyId && appliedFilters.companyId !== 'ALL') {
          listParams.set('companyId', appliedFilters.companyId)
        }
        if (appliedFilters.search.trim()) {
          listParams.set('search', appliedFilters.search.trim())
        }
        listParams.set('page', String(page))
        listParams.set('pageSize', String(pageSize))

        const summaryParams = new URLSearchParams()
        if (appliedFilters.startDate || appliedFilters.endDate) {
          if (appliedFilters.startDate) summaryParams.set('startDate', appliedFilters.startDate)
          if (appliedFilters.endDate) summaryParams.set('endDate', appliedFilters.endDate)
        } else {
          summaryParams.set('year', String(appliedFilters.year))
        }
        if (appliedFilters.companyId && appliedFilters.companyId !== 'ALL') {
          summaryParams.set('companyId', appliedFilters.companyId)
        }

        const [receiptsRes, summaryRes] = await Promise.all([
          fetch(`/api/employee/receipts?${listParams.toString()}`, {
            cache: 'no-store',
            signal
          }),
          fetch(`/api/employee/summary?${summaryParams.toString()}`, {
            cache: 'no-store',
            signal
          })
        ])

        const receiptsJson = (await receiptsRes.json()) as ReceiptsApiResponse
        const summaryJson = (await summaryRes.json()) as SummaryApiResponse

        if (!receiptsRes.ok || !receiptsJson.success) {
          throw new Error(receiptsJson.error || 'No se pudieron consultar tus recibos de nómina.')
        }
        if (!summaryRes.ok || !summaryJson.success) {
          throw new Error(summaryJson.error || 'No se pudo calcular el resumen acumulado.')
        }

        setEmployeeInfo(receiptsJson.employee)
        setItems(receiptsJson.items)
        setTotalCount(receiptsJson.totalCount)
        setTotalPages(receiptsJson.totalPages)
        setSummary(summaryJson.summary)
        setCompanies(receiptsJson.filtersMeta.companies)

        const years = receiptsJson.filtersMeta.availableYears
        setAvailableYears(years.length > 0 ? years : [currentYear])
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const msg = err instanceof Error ? err.message : 'Error inesperado al cargar los recibos.'
        setErrorMessage(msg)
        toast.error(msg)
      } finally {
        if (!signal?.aborted) {
          setLoading(false)
        }
      }
    },
    [appliedFilters, page, pageSize, currentYear]
  )

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return loadReceiptsAndSummary(controller.signal)
      }
    })
    return () => controller.abort()
  }, [loadReceiptsAndSummary])

  const handleApplyFilters = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault()
      setPage(1)
      setAppliedFilters({ ...draftFilters })
    },
    [draftFilters]
  )

  const handleResetFilters = useCallback(() => {
    const reset: FilterState = {
      year: currentYear,
      startDate: '',
      endDate: '',
      satStatus: 'ALL',
      tipoNomina: 'ALL',
      companyId: 'ALL',
      search: ''
    }
    setDraftFilters(reset)
    setAppliedFilters(reset)
    setPage(1)
  }, [currentYear])

  const handleYearChange = useCallback((yearValue: string) => {
    const parsedYear = Number(yearValue)
    if (!Number.isFinite(parsedYear)) return
    setPage(1)
    setDraftFilters(prev => ({
      ...prev,
      year: parsedYear,
      startDate: '',
      endDate: ''
    }))
    setAppliedFilters(prev => ({
      ...prev,
      year: parsedYear,
      startDate: '',
      endDate: ''
    }))
  }, [])

  const handleOpenDetail = useCallback((uuid: string) => {
    setSelectedUuid(uuid)
    setDetailOpen(true)
  }, [])

  const handleCloseDetail = useCallback(() => {
    setDetailOpen(false)
    setSelectedUuid(null)
  }, [])

  const handleDownloadFile = useCallback(async (uuid: string, format: 'xml' | 'pdf') => {
    const key = `${uuid}:${format}`
    setDownloadingKey(key)
    try {
      const res = await fetch(`/api/employee/receipts/${encodeURIComponent(uuid)}/${format}`, {
        cache: 'no-store'
      })
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(errPayload?.error || `No se pudo descargar el ${format.toUpperCase()}.`)
      }
      const blob = await res.blob()
      const filename = extractDownloadFilename(
        res.headers.get('content-disposition'),
        `nomina_${uuid}.${format}`
      )
      triggerBrowserDownload(blob, filename)
      toast.success(`Archivo ${format.toUpperCase()} descargado correctamente.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al descargar el archivo.')
    } finally {
      setDownloadingKey(null)
    }
  }, [])

  const handleDownloadZip = useCallback(async () => {
    setZipSubmitting(true)
    try {
      const payload = {
        ...(appliedFilters.startDate || appliedFilters.endDate
          ? {
              ...(appliedFilters.startDate ? { startDate: appliedFilters.startDate } : {}),
              ...(appliedFilters.endDate ? { endDate: appliedFilters.endDate } : {})
            }
          : { year: appliedFilters.year }),
        tipoNomina: appliedFilters.tipoNomina,
        ...(appliedFilters.companyId !== 'ALL' ? { companyId: appliedFilters.companyId } : {}),
        format: zipFormat,
        includeCancelled: zipIncludeCancelled
      }

      const res = await fetch('/api/employee/receipts/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(errPayload?.error || 'No se pudo generar la descarga masiva en ZIP.')
      }

      const blob = await res.blob()
      const filename = extractDownloadFilename(
        res.headers.get('content-disposition'),
        `recibos_nomina_${employeeInfo?.rfc || 'empleado'}.zip`
      )
      triggerBrowserDownload(blob, filename)
      toast.success('Descarga masiva ZIP generada correctamente.')
      setZipModalOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al generar el archivo ZIP.')
    } finally {
      setZipSubmitting(false)
    }
  }, [appliedFilters, zipFormat, zipIncludeCancelled, employeeInfo])

  const handleExportExcel = useCallback(async () => {
    setExportingExcel(true)
    try {
      const exportParams = new URLSearchParams()
      if (appliedFilters.startDate || appliedFilters.endDate) {
        if (appliedFilters.startDate) exportParams.set('startDate', appliedFilters.startDate)
        if (appliedFilters.endDate) exportParams.set('endDate', appliedFilters.endDate)
      } else {
        exportParams.set('year', String(appliedFilters.year))
      }
      exportParams.set('satStatus', appliedFilters.satStatus)
      exportParams.set('tipoNomina', appliedFilters.tipoNomina)
      if (appliedFilters.companyId && appliedFilters.companyId !== 'ALL') {
        exportParams.set('companyId', appliedFilters.companyId)
      }
      if (appliedFilters.search.trim()) {
        exportParams.set('search', appliedFilters.search.trim())
      }

      const res = await fetch(`/api/employee/receipts/export?${exportParams.toString()}`, {
        cache: 'no-store'
      })
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(errPayload?.error || 'No se pudo exportar el reporte a Excel.')
      }

      const blob = await res.blob()
      const filename = extractDownloadFilename(
        res.headers.get('content-disposition'),
        `reporte_nomina_${employeeInfo?.rfc || 'empleado'}.xlsx`
      )
      triggerBrowserDownload(blob, filename)
      toast.success('Reporte Excel (.xlsx) descargado correctamente.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al exportar a Excel.')
    } finally {
      setExportingExcel(false)
    }
  }, [appliedFilters, employeeInfo])

  const activePeriodLabel = useMemo(() => {
    if (appliedFilters.startDate || appliedFilters.endDate) {
      return `${appliedFilters.startDate || '...'} al ${appliedFilters.endDate || '...'}`
    }
    return `Ejercicio ${appliedFilters.year}`
  }, [appliedFilters])

  const yearOptions = useMemo(() => {
    const set = new Set<number>(availableYears)
    for (let offset = 0; offset <= 5; offset += 1) {
      set.add(currentYear - offset)
    }
    set.add(appliedFilters.year)
    return Array.from(set).sort((a, b) => b - a)
  }, [availableYears, appliedFilters.year, currentYear])

  return (
    <div className="container mx-auto py-6 px-4 md:px-8 space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Mis Recibos de Nómina</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {employeeInfo ? (
              <>
                <span className="font-medium text-foreground">{employeeInfo.name}</span>
                <span>·</span>
                <span>{employeeInfo.email}</span>
                <span>·</span>
                <Badge variant="outline" className="font-mono">
                  RFC: {employeeInfo.rfc}
                </Badge>
                <span>·</span>
                <span>{employeeInfo.organizationName}</span>
              </>
            ) : (
              <span>Consulta y descarga tus recibos fiscales de nómina (XML y PDF)</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadReceiptsAndSummary()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExportExcel()}
            disabled={loading || exportingExcel || Boolean(errorMessage)}
          >
            {exportingExcel ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 mr-2 text-emerald-600" />
            )}
            Exportar Excel
          </Button>
          <Button
            type="button"
            onClick={() => setZipModalOpen(true)}
            disabled={loading || Boolean(errorMessage)}
          >
            <Archive className="h-4 w-4 mr-2" />
            Descargar ZIP
          </Button>
        </div>
      </div>

      {/* Tarjetas de Resumen Acumulado (Solo Vigentes) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Percepciones ({activePeriodLabel})</span>
              <Wallet className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {loading && !summary ? <Skeleton className="h-7 w-32" /> : formatMoney(summary?.totalPercepciones ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-0.5">
            <div>Gravado: {formatMoney(summary?.totalPercepcionesGravadas ?? 0)}</div>
            <div>Exento: {formatMoney(summary?.totalPercepcionesExentas ?? 0)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>ISR Retenido</span>
              <FileSpreadsheet className="h-4 w-4 text-amber-600" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {loading && !summary ? <Skeleton className="h-7 w-32" /> : formatMoney(summary?.totalIsrRetenido ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-0.5">
            <div>Otras deducciones: {formatMoney(summary?.totalOtrasDeducciones ?? 0)}</div>
            <div>Total deducciones: {formatMoney(summary?.totalDeducciones ?? 0)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Subsidio al Empleo Causado</span>
              <Calendar className="h-4 w-4 text-blue-600" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {loading && !summary ? <Skeleton className="h-7 w-32" /> : formatMoney(summary?.totalSubsidioCausado ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-0.5">
            <div>Otros pagos: {formatMoney(summary?.totalOtrosPagos ?? 0)}</div>
            <div>Solo comprobantes vigentes</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Neto Recibido Acumulado</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl text-emerald-700 dark:text-emerald-400">
              {loading && !summary ? <Skeleton className="h-7 w-32" /> : formatMoney(summary?.totalNetoRecibido ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge variant="secondary">{summary?.vigentesCount ?? 0} vigentes</Badge>
            {(summary?.canceladosCount ?? 0) > 0 && (
              <Badge variant="outline" className="text-red-600 border-red-200">
                {summary?.canceladosCount} cancelados (excluidos)
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Filter className="h-4 w-4 text-primary" />
            Filtros de Consulta
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleApplyFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="filter-year">Ejercicio (Año)</Label>
              <Select value={String(draftFilters.year)} onValueChange={handleYearChange}>
                <SelectTrigger id="filter-year">
                  <SelectValue placeholder="Selecciona año" />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map(y => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-start">Fecha Pago Inicio (opcional)</Label>
              <Input
                id="filter-start"
                type="date"
                value={draftFilters.startDate}
                onChange={e => setDraftFilters(prev => ({ ...prev, startDate: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-end">Fecha Pago Fin (opcional)</Label>
              <Input
                id="filter-end"
                type="date"
                value={draftFilters.endDate}
                onChange={e => setDraftFilters(prev => ({ ...prev, endDate: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-sat-status">Estatus SAT</Label>
              <Select
                value={draftFilters.satStatus}
                onValueChange={val =>
                  setDraftFilters(prev => ({
                    ...prev,
                    satStatus: val as FilterState['satStatus']
                  }))
                }
              >
                <SelectTrigger id="filter-sat-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos (Vigentes y Cancelados)</SelectItem>
                  <SelectItem value="VIGENTE">Solo Vigentes</SelectItem>
                  <SelectItem value="CANCELADO">Solo Cancelados</SelectItem>
                  <SelectItem value="NO_ENCONTRADO">Pendiente verificación SAT</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-tipo">Tipo de Nómina</Label>
              <Select
                value={draftFilters.tipoNomina}
                onValueChange={val =>
                  setDraftFilters(prev => ({
                    ...prev,
                    tipoNomina: val as FilterState['tipoNomina']
                  }))
                }
              >
                <SelectTrigger id="filter-tipo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas</SelectItem>
                  <SelectItem value="O">Ordinaria</SelectItem>
                  <SelectItem value="E">Extraordinaria</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-company">Empresa Emisora</Label>
              <Select
                value={draftFilters.companyId}
                onValueChange={val => setDraftFilters(prev => ({ ...prev, companyId: val }))}
              >
                <SelectTrigger id="filter-company">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas las empresas</SelectItem>
                  {companies.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.businessName} ({c.rfc})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-search">Buscar UUID, Serie o Folio</Label>
              <div className="relative">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  id="filter-search"
                  placeholder="Ej. A1B2C3 o 1045"
                  className="pl-8"
                  value={draftFilters.search}
                  onChange={e => setDraftFilters(prev => ({ ...prev, search: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit" className="flex-1" disabled={loading}>
                Aplicar filtros
              </Button>
              <Button type="button" variant="outline" onClick={handleResetFilters} disabled={loading}>
                Limpiar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>No se pudo cargar tu información</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Tabla de Recibos */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="text-base">Listado de Recibos</CardTitle>
            <CardDescription>
              {totalCount} recibo{totalCount === 1 ? '' : 's'} encontrado{totalCount === 1 ? '' : 's'} · {activePeriodLabel}
            </CardDescription>
          </div>
          <div className="text-xs text-muted-foreground">
            Página {page} de {totalPages}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha Pago</TableHead>
                  <TableHead>Periodo</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Empresa Emisora</TableHead>
                  <TableHead>Serie</TableHead>
                  <TableHead>Folio</TableHead>
                  <TableHead>Folio Fiscal (UUID)</TableHead>
                  <TableHead>Estatus SAT y Relaciones</TableHead>
                  <TableHead className="text-right">Percepciones</TableHead>
                  <TableHead className="text-right">Deducciones</TableHead>
                  <TableHead className="text-right">Neto</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <TableRow key={idx}>
                      <TableCell colSpan={12}>
                        <Skeleton className="h-8 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="text-center py-10 text-muted-foreground">
                      No se encontraron recibos de nómina con los filtros seleccionados.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map(item => (
                    <TableRow
                      key={item.id}
                      className={item.isCancelled ? 'bg-red-50/40 dark:bg-red-950/10' : undefined}
                    >
                      <TableCell className="whitespace-nowrap font-medium text-xs">
                        {item.fechaPago}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {item.fechaInicialPago} a {item.fechaFinalPago}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <Badge variant="outline">{item.tipoNominaLabel}</Badge>
                      </TableCell>
                      <TableCell className="text-xs max-w-[200px]">
                        <div className="truncate font-medium" title={item.issuerName}>
                          {item.issuerName}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {item.issuerRfc}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">{item.series || '—'}</TableCell>
                      <TableCell className="text-xs">{item.folio || '—'}</TableCell>
                      <TableCell className="font-mono text-xs max-w-[140px]">
                        <span className="block truncate" title={item.uuid}>
                          {item.uuid}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs space-y-1 min-w-[200px]">
                        <div>
                          {item.satStatus === 'CANCELADO' ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Cancelado
                            </Badge>
                          ) : item.satStatus === 'NO_ENCONTRADO' ? (
                            <Badge variant="outline" className="border-amber-500 text-amber-700 gap-1">
                              <Clock className="h-3 w-3" />
                              Pendiente SAT
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Vigente
                            </Badge>
                          )}
                        </div>
                        {item.substitutedByUuid && (
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(item.substitutedByUuid!)}
                            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                          >
                            Sustituido por <span className="font-mono">{item.substitutedByUuid.slice(0, 8)}...</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                        {item.substitutesUuids.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {item.substitutesUuids.map(rel => (
                              <button
                                key={rel.uuid}
                                type="button"
                                onClick={() => handleOpenDetail(rel.uuid)}
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary hover:underline"
                              >
                                Sustituye a <span className="font-mono">{rel.uuid.slice(0, 8)}...</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className={`text-right text-xs whitespace-nowrap ${item.isCancelled ? 'text-muted-foreground line-through' : ''}`}>
                        {formatMoney(item.totalPercepciones)}
                      </TableCell>
                      <TableCell className={`text-right text-xs whitespace-nowrap ${item.isCancelled ? 'text-muted-foreground line-through' : ''}`}>
                        {formatMoney(item.totalDeducciones)}
                      </TableCell>
                      <TableCell className={`text-right text-xs font-semibold whitespace-nowrap ${item.isCancelled ? 'text-muted-foreground line-through' : ''}`}>
                        {formatMoney(item.neto)}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Ver detalle del recibo"
                            onClick={() => handleOpenDetail(item.uuid)}
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            Detalle
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="Descargar XML"
                            disabled={downloadingKey === `${item.uuid}:xml`}
                            onClick={() => void handleDownloadFile(item.uuid, 'xml')}
                          >
                            {downloadingKey === `${item.uuid}:xml` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileCode className="h-3.5 w-3.5" />
                            )}
                            <span className="ml-1">XML</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            title="Descargar PDF"
                            disabled={downloadingKey === `${item.uuid}:pdf`}
                            onClick={() => void handleDownloadFile(item.uuid, 'pdf')}
                          >
                            {downloadingKey === `${item.uuid}:pdf` ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            <span className="ml-1">PDF</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t">
              <span className="text-xs text-muted-foreground">
                Mostrando página {page} de {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loading || page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loading || page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Detalle */}
      <EmployeeReceiptDetailDialog
        uuid={selectedUuid}
        open={detailOpen}
        onClose={handleCloseDetail}
        onSelectUuid={nextUuid => setSelectedUuid(nextUuid)}
        onDownloadFile={handleDownloadFile}
        downloadingKey={downloadingKey}
      />

      {/* Modal de Descarga Masiva ZIP */}
      <Dialog open={zipModalOpen} onOpenChange={setZipModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-primary" />
              Descargar Recibos en ZIP
            </DialogTitle>
            <DialogDescription>
              Genera un paquete comprimido con tus recibos de nómina correspondientes a{' '}
              <strong>{activePeriodLabel}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="zip-format">Formato de archivos a incluir</Label>
              <Select value={zipFormat} onValueChange={v => setZipFormat(v as 'BOTH' | 'XML' | 'PDF')}>
                <SelectTrigger id="zip-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BOTH">XML + PDF (Recomendado)</SelectItem>
                  <SelectItem value="XML">Solo XML (Hasta 500 recibos)</SelectItem>
                  <SelectItem value="PDF">Solo PDF (Hasta 60 recibos)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3 gap-3">
              <div className="space-y-0.5">
                <Label htmlFor="zip-include-cancelled" className="text-sm font-medium">
                  Incluir recibos cancelados
                </Label>
                <p className="text-xs text-muted-foreground">
                  Por defecto solo se descargan recibos vigentes. Si lo activas, los cancelados se guardan en una subcarpeta <code className="font-mono">cancelados/</code>.
                </p>
              </div>
              <Switch
                id="zip-include-cancelled"
                checked={zipIncludeCancelled}
                onCheckedChange={setZipIncludeCancelled}
              />
            </div>

            <Alert>
              <AlertDescription className="text-xs">
                Límites por paquete: máximo <strong>60 recibos</strong> cuando incluye PDF, o hasta{' '}
                <strong>500 recibos</strong> si eliges Solo XML. Si tienes más, acota el filtro por trimestre o mes.
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setZipModalOpen(false)}
              disabled={zipSubmitting}
            >
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleDownloadZip()} disabled={zipSubmitting}>
              {zipSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generando ZIP...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Descargar ZIP
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
