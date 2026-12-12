'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  Calendar,
  ClipboardList,
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  Filter,
  Loader2,
  Search,
  Users
} from 'lucide-react'
import { toast } from 'sonner'
import { ProtectedRoute } from '@/components/protected-route'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

interface AuditFilterState {
  startDate: string
  endDate: string
  employeeRfc: string
  issuerRfc: string
  employeeEmail: string
  uuid: string
  action: 'ALL' | 'VIEW_DETAIL' | 'DOWNLOAD_XML' | 'DOWNLOAD_PDF' | 'DOWNLOAD_ZIP'
}

interface DeliveryAuditItem {
  id: string
  createdAt: string
  employeeEmail: string
  employeeRfc: string
  issuerRfc: string | null
  action: 'VIEW_DETAIL' | 'DOWNLOAD_XML' | 'DOWNLOAD_PDF' | 'DOWNLOAD_ZIP'
  actionLabel: string
  format: string
  uuid: string | null
  satStatusSnapshot: string | null
  receiptCount: number
  periodLabel: string | null
  ipAddress: string | null
}

interface DeliveryAuditKpis {
  totalEvents: number
  uniqueEmployees: number
  viewDetails: number
  downloadXml: number
  downloadPdf: number
  downloadZip: number
}

interface DeliveryAuditResponse {
  success: boolean
  organizationName: string
  kpis: DeliveryAuditKpis
  items: DeliveryAuditItem[]
  issuerOptions: Array<{ rfc: string; businessName: string }>
  pagination: {
    page: number
    pageSize: number
    totalCount: number
    totalPages: number
  }
  error?: string
}

const EMPTY_FILTERS: AuditFilterState = {
  startDate: '',
  endDate: '',
  employeeRfc: '',
  issuerRfc: '',
  employeeEmail: '',
  uuid: '',
  action: 'ALL'
}

function toLocalIsoDate(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function extractFilename(header: string | null, fallback: string): string {
  if (!header) return fallback
  const match = /filename="?([^";\n]+)"?/i.exec(header)
  return match?.[1]?.trim() || fallback
}

function DeliveryAuditContent() {
  const [draftFilters, setDraftFilters] = useState<AuditFilterState>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<AuditFilterState | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(25)

  const [loading, setLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [data, setData] = useState<DeliveryAuditResponse | null>(null)

  const buildQueryParams = useCallback(
    (filters: AuditFilterState, targetPage: number, exportCsv = false) => {
      const sp = new URLSearchParams()
      sp.set('startDate', filters.startDate)
      sp.set('endDate', filters.endDate)
      if (filters.employeeRfc.trim()) sp.set('employeeRfc', filters.employeeRfc.trim().toUpperCase())
      if (filters.issuerRfc.trim()) sp.set('issuerRfc', filters.issuerRfc.trim().toUpperCase())
      if (filters.employeeEmail.trim()) sp.set('employeeEmail', filters.employeeEmail.trim())
      if (filters.uuid.trim()) sp.set('uuid', filters.uuid.trim())
      sp.set('action', filters.action)
      sp.set('tzOffsetMinutes', String(new Date().getTimezoneOffset()))
      if (exportCsv) {
        sp.set('export', 'csv')
      } else {
        sp.set('page', String(targetPage))
        sp.set('pageSize', String(pageSize))
      }
      return sp
    },
    [pageSize]
  )

  useEffect(() => {
    if (!appliedFilters) return

    const controller = new AbortController()
    const currentFilters = appliedFilters
    const currentPage = page

    void (async () => {
      await Promise.resolve()
      if (controller.signal.aborted) return

      setLoading(true)
      setErrorMsg(null)

      try {
        const sp = buildQueryParams(currentFilters, currentPage, false)
        const res = await fetch(`/api/dashboard/nomina/delivery-audit?${sp.toString()}`, {
          cache: 'no-store',
          signal: controller.signal
        })
        const json = (await res.json()) as DeliveryAuditResponse
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'No se pudo consultar la bitácora de entrega.')
        }
        if (!controller.signal.aborted) {
          setData(json)
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const msg = err instanceof Error ? err.message : 'Error al consultar bitácora.'
        if (!controller.signal.aborted) {
          setErrorMsg(msg)
          toast.error(msg)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    })()

    return () => controller.abort()
  }, [appliedFilters, page, buildQueryParams])

  const handleSubmitFilters = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (!draftFilters.startDate || !draftFilters.endDate) {
        toast.error('Debes seleccionar Fecha Inicio y Fecha Fin antes de consultar.')
        return
      }
      if (draftFilters.endDate < draftFilters.startDate) {
        toast.error('La Fecha Fin debe ser mayor o igual a la Fecha Inicio.')
        return
      }
      setPage(1)
      setAppliedFilters({ ...draftFilters })
    },
    [draftFilters]
  )

  const handleClearFilters = useCallback(() => {
    setDraftFilters(EMPTY_FILTERS)
    setAppliedFilters(null)
    setData(null)
    setErrorMsg(null)
    setPage(1)
  }, [])

  const applyDatePreset = useCallback((preset: 'today' | '15days' | 'month') => {
    const now = new Date()
    const end = toLocalIsoDate(now)
    let start = end
    if (preset === '15days') {
      const prev = new Date(now)
      prev.setDate(prev.getDate() - 14)
      start = toLocalIsoDate(prev)
    } else if (preset === 'month') {
      start = toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), 1))
    }
    setDraftFilters(prev => ({ ...prev, startDate: start, endDate: end }))
  }, [])

  const handleExportCsv = useCallback(async () => {
    if (!appliedFilters) return
    setIsExporting(true)
    try {
      const sp = buildQueryParams(appliedFilters, 1, true)
      const res = await fetch(`/api/dashboard/nomina/delivery-audit?${sp.toString()}`, {
        cache: 'no-store'
      })
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(errJson?.error || 'No se pudo exportar la bitácora.')
      }
      const blob = await res.blob()
      const filename = extractFilename(
        res.headers.get('content-disposition'),
        `bitacora_entrega_nomina_${appliedFilters.startDate}_a_${appliedFilters.endDate}.csv`
      )
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success('Bitácora exportada a CSV (UTF-8) correctamente.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al exportar CSV.')
    } finally {
      setIsExporting(false)
    }
  }, [appliedFilters, buildQueryParams])

  const issuerSuggestions = useMemo(() => data?.issuerOptions ?? [], [data?.issuerOptions])

  return (
    <div className="container mx-auto py-6 px-4 md:px-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <ClipboardList className="h-7 w-7 text-primary" />
            Bitácora de Entrega de Recibos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Evidencia auditable de consultas y descargas realizadas por empleados (RMF 2.7.5.2 y LFT Art. 101).
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={!appliedFilters || loading || isExporting || (data?.pagination.totalCount ?? 0) === 0}
          onClick={() => void handleExportCsv()}
        >
          {isExporting ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 mr-2" />
          )}
          Exportar a Excel (CSV)
        </Button>
      </div>

      {/* Filtros de Consulta */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Filter className="h-4 w-4 text-primary" />
                Filtros de Búsqueda
              </CardTitle>
              <CardDescription>
                Define el rango de fechas y opcionalmente filtra por RFC del empleado o RFC de la empresa emisora.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" variant="secondary" onClick={() => applyDatePreset('today')}>
                Hoy
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => applyDatePreset('15days')}>
                Últimos 15 días
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={() => applyDatePreset('month')}>
                Mes actual
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmitFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="audit-start">
                Fecha Inicio <span className="text-red-500">*</span>
              </Label>
              <Input
                id="audit-start"
                type="date"
                value={draftFilters.startDate}
                onChange={e => setDraftFilters(prev => ({ ...prev, startDate: e.target.value }))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-end">
                Fecha Fin <span className="text-red-500">*</span>
              </Label>
              <Input
                id="audit-end"
                type="date"
                value={draftFilters.endDate}
                onChange={e => setDraftFilters(prev => ({ ...prev, endDate: e.target.value }))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-employee-rfc">RFC del Empleado</Label>
              <Input
                id="audit-employee-rfc"
                placeholder="Ej. LOPM900101AB1"
                className="font-mono uppercase"
                maxLength={13}
                value={draftFilters.employeeRfc}
                onChange={e =>
                  setDraftFilters(prev => ({ ...prev, employeeRfc: e.target.value.toUpperCase() }))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-issuer-rfc">RFC Empresa Emisora</Label>
              <Input
                id="audit-issuer-rfc"
                list="issuer-rfc-suggestions"
                placeholder="Ej. EME900101XYZ"
                className="font-mono uppercase"
                maxLength={13}
                value={draftFilters.issuerRfc}
                onChange={e =>
                  setDraftFilters(prev => ({ ...prev, issuerRfc: e.target.value.toUpperCase() }))
                }
              />
              {issuerSuggestions.length > 0 && (
                <datalist id="issuer-rfc-suggestions">
                  {issuerSuggestions.map(item => (
                    <option key={item.rfc} value={item.rfc}>
                      {item.businessName}
                    </option>
                  ))}
                </datalist>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-email">Correo del Empleado</Label>
              <Input
                id="audit-email"
                placeholder="empleado@empresa.com"
                value={draftFilters.employeeEmail}
                onChange={e => setDraftFilters(prev => ({ ...prev, employeeEmail: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-uuid">Folio Fiscal (UUID)</Label>
              <Input
                id="audit-uuid"
                placeholder="UUID completo o parcial"
                className="font-mono"
                value={draftFilters.uuid}
                onChange={e => setDraftFilters(prev => ({ ...prev, uuid: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="audit-action">Tipo de Acción</Label>
              <Select
                value={draftFilters.action}
                onValueChange={val =>
                  setDraftFilters(prev => ({
                    ...prev,
                    action: val as AuditFilterState['action']
                  }))
                }
              >
                <SelectTrigger id="audit-action">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todas las acciones</SelectItem>
                  <SelectItem value="VIEW_DETAIL">Ver Detalle</SelectItem>
                  <SelectItem value="DOWNLOAD_XML">Descarga XML</SelectItem>
                  <SelectItem value="DOWNLOAD_PDF">Descarga PDF</SelectItem>
                  <SelectItem value="DOWNLOAD_ZIP">Descarga ZIP</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit" className="flex-1" disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 mr-2" />
                )}
                Consultar
              </Button>
              <Button type="button" variant="outline" onClick={handleClearFilters} disabled={loading}>
                Limpiar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {errorMsg && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error al consultar bitácora</AlertTitle>
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}

      {!appliedFilters ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center space-y-2">
            <Calendar className="h-10 w-10 mx-auto text-muted-foreground/70" />
            <h3 className="font-semibold text-base">Selecciona un rango de fechas para consultar</h3>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              Para optimizar el rendimiento con grandes volúmenes de nómina, la bitácora no carga registros históricos automáticamente. Elige <strong>Fecha Inicio</strong> y <strong>Fecha Fin</strong> y presiona <strong>Consultar</strong>.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Tarjetas KPI */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Total Eventos</span>
                  <ClipboardList className="h-3.5 w-3.5 text-primary" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.totalEvents ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Empleados Únicos</span>
                  <Users className="h-3.5 w-3.5 text-emerald-600" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.uniqueEmployees ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Ver Detalle</span>
                  <Eye className="h-3.5 w-3.5 text-slate-600" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.viewDetails ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Descargas XML</span>
                  <FileCode className="h-3.5 w-3.5 text-blue-600" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.downloadXml ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Descargas PDF</span>
                  <Download className="h-3.5 w-3.5 text-amber-600" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.downloadPdf ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-1.5 pt-4 px-4">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Descargas ZIP</span>
                  <Archive className="h-3.5 w-3.5 text-indigo-600" />
                </CardDescription>
                <CardTitle className="text-xl">
                  {loading && !data ? <Skeleton className="h-6 w-14" /> : (data?.kpis.downloadZip ?? 0)}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Tabla de Eventos */}
          <Card>
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base">Registro de Entregas y Consultas</CardTitle>
                <CardDescription>
                  {data?.pagination.totalCount ?? 0} registro{(data?.pagination.totalCount ?? 0) === 1 ? '' : 's'} del {appliedFilters.startDate} al {appliedFilters.endDate}
                </CardDescription>
              </div>
              <div className="text-xs text-muted-foreground">
                Página {page} de {data?.pagination.totalPages ?? 1}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha y Hora</TableHead>
                      <TableHead>Correo Empleado</TableHead>
                      <TableHead>RFC Empleado</TableHead>
                      <TableHead>RFC Empresa Emisora</TableHead>
                      <TableHead>Acción</TableHead>
                      <TableHead>Formato</TableHead>
                      <TableHead>Folio Fiscal (UUID)</TableHead>
                      <TableHead>Estatus SAT</TableHead>
                      <TableHead className="text-center">Recibos</TableHead>
                      <TableHead>Periodo</TableHead>
                      <TableHead>IP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      Array.from({ length: 5 }).map((_, idx) => (
                        <TableRow key={idx}>
                          <TableCell colSpan={11}>
                            <Skeleton className="h-8 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : !data || data.items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={11} className="text-center py-10 text-muted-foreground">
                          No se encontraron registros de entrega en el periodo y filtros seleccionados.
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.items.map(item => (
                        <TableRow key={item.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {formatDateTime(item.createdAt)}
                          </TableCell>
                          <TableCell className="text-xs">{item.employeeEmail}</TableCell>
                          <TableCell className="font-mono text-xs">{item.employeeRfc}</TableCell>
                          <TableCell className="font-mono text-xs">{item.issuerRfc || '—'}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            <Badge variant="secondary">{item.actionLabel}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{item.format}</TableCell>
                          <TableCell className="font-mono text-xs max-w-[140px]">
                            {item.uuid ? (
                              <span className="block truncate" title={item.uuid}>
                                {item.uuid}
                              </span>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell className="text-xs">{item.satStatusSnapshot || '—'}</TableCell>
                          <TableCell className="text-center text-xs">{item.receiptCount}</TableCell>
                          <TableCell className="text-xs whitespace-nowrap">{item.periodLabel || '—'}</TableCell>
                          <TableCell className="font-mono text-xs">{item.ipAddress || '—'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {(data?.pagination.totalPages ?? 1) > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t">
                  <span className="text-xs text-muted-foreground">
                    Página {page} de {data?.pagination.totalPages ?? 1}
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
                      disabled={loading || page >= (data?.pagination.totalPages ?? 1)}
                      onClick={() => setPage(p => Math.min(data?.pagination.totalPages ?? 1, p + 1))}
                    >
                      Siguiente
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

export default function PayrollDeliveryAuditPage() {
  return (
    <ProtectedRoute>
      <DeliveryAuditContent />
    </ProtectedRoute>
  )
}
