'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileCode,
  FileText,
  GitBranch,
  Loader2,
  User
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { EmployeeReceiptDetail } from '@/lib/employee-payroll-service'

interface EmployeeReceiptDetailDialogProps {
  uuid: string | null
  open: boolean
  onClose: () => void
  onSelectUuid: (nextUuid: string) => void
  onDownloadFile: (uuid: string, format: 'xml' | 'pdf') => Promise<void>
  downloadingKey: string | null
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(Number.isFinite(value) ? value : 0)
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function StatusBadge({ status, label }: { status: string; label: string }) {
  if (status === 'CANCELADO') {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="h-3 w-3" />
        {label}
      </Badge>
    )
  }
  if (status === 'NO_ENCONTRADO') {
    return (
      <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400 gap-1">
        <Clock className="h-3 w-3" />
        {label}
      </Badge>
    )
  }
  return (
    <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1">
      <CheckCircle2 className="h-3 w-3" />
      {label}
    </Badge>
  )
}

export function EmployeeReceiptDetailDialog({
  uuid,
  open,
  onClose,
  onSelectUuid,
  onDownloadFile,
  downloadingKey
}: Readonly<EmployeeReceiptDetailDialogProps>) {
  const [detail, setDetail] = useState<EmployeeReceiptDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setDetail(null)
        setError(null)
        setLoading(false)
        onClose()
      }
    },
    [onClose]
  )

  useEffect(() => {
    if (!open || !uuid) {
      return
    }

    const controller = new AbortController()
    const targetUuid = uuid

    void (async () => {
      await Promise.resolve()
      if (controller.signal.aborted) return

      setLoading(true)
      setError(null)
      setDetail(null)

      try {
        const res = await fetch(`/api/employee/receipts/${encodeURIComponent(targetUuid)}`, {
          cache: 'no-store',
          signal: controller.signal
        })
        const payload = (await res.json()) as { receipt?: EmployeeReceiptDetail; error?: string }
        if (!res.ok || !payload.receipt) {
          throw new Error(payload.error || 'No se pudo cargar el detalle del recibo.')
        }
        if (!controller.signal.aborted) {
          setDetail(payload.receipt)
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        const msg = err instanceof Error ? err.message : 'Error al consultar el recibo.'
        if (!controller.signal.aborted) {
          setError(msg)
          toast.error(msg)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    })()

    return () => controller.abort()
  }, [open, uuid])

  const totalsPercepciones = useMemo(() => {
    if (!detail) return { gravado: 0, exento: 0 }
    return detail.percepciones.reduce(
      (acc, p) => ({
        gravado: acc.gravado + p.importeGravado,
        exento: acc.exento + p.importeExento
      }),
      { gravado: 0, exento: 0 }
    )
  }, [detail])

  const totalDeduccionesSum = useMemo(() => {
    if (!detail) return 0
    return detail.deducciones.reduce((acc, d) => acc + d.importe, 0)
  }, [detail])

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="!max-w-[95vw] sm:!max-w-[95vw] w-[95vw] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2 text-xl">
                <FileText className="h-5 w-5 text-primary" />
                Detalle de Recibo de Nómina
                {detail && (
                  <span className="text-sm font-normal text-muted-foreground">
                    ({detail.tipoNominaLabel})
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="mt-1 font-mono text-xs break-all">
                UUID: {uuid || '—'}
              </DialogDescription>
            </div>
            {detail && (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detail.satStatus} label={detail.satStatusLabel} />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={downloadingKey === `${detail.uuid}:xml`}
                  onClick={() => void onDownloadFile(detail.uuid, 'xml')}
                >
                  {downloadingKey === `${detail.uuid}:xml` ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <FileCode className="h-4 w-4 mr-1.5" />
                  )}
                  XML
                </Button>
                <Button
                  size="sm"
                  disabled={downloadingKey === `${detail.uuid}:pdf`}
                  onClick={() => void onDownloadFile(detail.uuid, 'pdf')}
                >
                  {downloadingKey === `${detail.uuid}:pdf` ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 mr-1.5" />
                  )}
                  PDF
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        {!open ? null : loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm">Cargando información del recibo...</p>
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>No se pudo cargar el recibo</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : detail ? (
          <div className="space-y-5 text-sm">
            {detail.isCancelled && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Este comprobante está CANCELADO ante el SAT</AlertTitle>
                <AlertDescription className="space-y-2 mt-1">
                  <p>
                    Este recibo no suma en tu acumulado del año y su representación PDF incluye marca de agua{' '}
                    <strong>CANCELADO</strong>.
                  </p>
                  <div className="text-xs space-y-1">
                    {detail.cancellationDate && (
                      <p>
                        <strong>Fecha de cancelación:</strong> {formatDateTime(detail.cancellationDate)}
                      </p>
                    )}
                    {detail.cancellationReasonLabel && (
                      <p>
                        <strong>Motivo SAT:</strong> {detail.cancellationReasonLabel}
                      </p>
                    )}
                  </div>
                  {detail.substitutedByUuid && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="gap-1.5"
                        onClick={() => onSelectUuid(detail.substitutedByUuid!)}
                      >
                        Ver recibo sustituto ({detail.substitutedByStatus || 'VIGENTE'})
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            {detail.substitutionChain.length > 0 && (
              <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-xs uppercase tracking-wide text-muted-foreground">
                  <GitBranch className="h-4 w-4 text-primary" />
                  Historial / Cadena de Sustituciones
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detail.substitutionChain.map((node, idx) => {
                    const isCurrent = node.relationDirection === 'CURRENT'
                    return (
                      <div key={`${node.uuid}-${idx}`} className="flex items-center gap-2">
                        {idx > 0 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => !isCurrent && onSelectUuid(node.uuid)}
                          className={`text-left rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                            isCurrent
                              ? 'border-primary bg-primary/10 font-semibold cursor-default'
                              : 'hover:bg-accent cursor-pointer bg-background'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono">{node.uuid.slice(0, 8)}...</span>
                            <Badge
                              variant={node.satStatus === 'CANCELADO' ? 'destructive' : 'outline'}
                              className="text-[10px] px-1.5 py-0"
                            >
                              {node.satStatus}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {node.relationTypeLabel} {node.fechaPago ? `· ${node.fechaPago}` : ''}
                          </div>
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  <Building2 className="h-4 w-4" />
                  Empresa Emisora y Comprobante
                </div>
                <p><strong>Empresa:</strong> {detail.issuerName}</p>
                <p><strong>RFC Emisor:</strong> <span className="font-mono">{detail.issuerRfc}</span></p>
                <p>
                  <strong>Serie / Folio:</strong>{' '}
                  {detail.series || detail.folio
                    ? `${detail.series || ''}${detail.series && detail.folio ? '-' : ''}${detail.folio || ''}`
                    : '—'}
                </p>
                <p><strong>Fecha de Pago:</strong> {detail.fechaPago}</p>
                <p><strong>Periodo Pagado:</strong> {detail.fechaInicialPago} al {detail.fechaFinalPago} ({detail.numDiasPagados} días)</p>
                <p><strong>Fecha Emisión:</strong> {formatDateTime(detail.comprobante.issuanceDate)}</p>
                <p><strong>Fecha Certificación SAT:</strong> {formatDateTime(detail.comprobante.certificationDate)}</p>
                <p>
                  <strong>Uso CFDI / Método / Forma:</strong>{' '}
                  {detail.comprobante.cfdiUsage || 'CN01'} · {detail.comprobante.paymentMethod || 'PUE'} · {detail.comprobante.paymentForm || '99'}
                </p>
                <p><strong>Lugar de Expedición:</strong> {detail.comprobante.placeOfExpedition || '—'}</p>
              </div>

              <div className="rounded-lg border p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-2">
                  <User className="h-4 w-4" />
                  Datos del Trabajador
                </div>
                <p><strong>Nombre:</strong> {detail.receptor.nombre}</p>
                <p><strong>RFC Receptor:</strong> <span className="font-mono">{detail.receptor.rfc}</span></p>
                <p><strong>CURP:</strong> <span className="font-mono">{detail.receptor.curp || '—'}</span></p>
                <p><strong>NSS:</strong> <span className="font-mono">{detail.receptor.nss || '—'}</span></p>
                <p><strong>No. Empleado:</strong> {detail.receptor.numEmpleado || '—'}</p>
                <p><strong>Departamento / Puesto:</strong> {detail.receptor.departamento || detail.departamento || '—'} / {detail.receptor.puesto || '—'}</p>
                <p><strong>Periodicidad / Régimen:</strong> {detail.receptor.periodicidadPago || '—'} · Régimen {detail.receptor.tipoRegimen || '—'}</p>
                <p><strong>Inicio Relación Laboral:</strong> {detail.receptor.fechaInicioRelLaboral || '—'}</p>
                <p><strong>Banco / CLABE:</strong> {detail.banco || '—'} / <span className="font-mono">{detail.clabeMasked || '—'}</span></p>
              </div>
            </div>

            <Separator />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-semibold text-sm">Percepciones</h4>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">SAT</TableHead>
                        <TableHead>Concepto</TableHead>
                        <TableHead className="text-right">Gravado</TableHead>
                        <TableHead className="text-right">Exento</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.percepciones.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center text-muted-foreground">
                            Sin percepciones registradas
                          </TableCell>
                        </TableRow>
                      ) : (
                        <>
                          {detail.percepciones.map(p => (
                            <TableRow key={p.id}>
                              <TableCell className="font-mono text-xs">{p.tipoPercepcion}</TableCell>
                              <TableCell className="text-xs">{p.concepto}</TableCell>
                              <TableCell className="text-right text-xs">{formatMoney(p.importeGravado)}</TableCell>
                              <TableCell className="text-right text-xs">{formatMoney(p.importeExento)}</TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="bg-muted/40 font-semibold">
                            <TableCell colSpan={2} className="text-xs">Total Percepciones</TableCell>
                            <TableCell className="text-right text-xs">{formatMoney(totalsPercepciones.gravado)}</TableCell>
                            <TableCell className="text-right text-xs">{formatMoney(totalsPercepciones.exento)}</TableCell>
                          </TableRow>
                        </>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-sm">Deducciones</h4>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">SAT</TableHead>
                        <TableHead>Concepto</TableHead>
                        <TableHead className="text-right">Importe</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.deducciones.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground">
                            Sin deducciones registradas
                          </TableCell>
                        </TableRow>
                      ) : (
                        <>
                          {detail.deducciones.map(d => (
                            <TableRow key={d.id}>
                              <TableCell className="font-mono text-xs">{d.tipoDeduccion}</TableCell>
                              <TableCell className="text-xs">{d.concepto}</TableCell>
                              <TableCell className="text-right text-xs">{formatMoney(d.importe)}</TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="bg-muted/40 font-semibold">
                            <TableCell colSpan={2} className="text-xs">Total Deducciones</TableCell>
                            <TableCell className="text-right text-xs">{formatMoney(totalDeduccionesSum)}</TableCell>
                          </TableRow>
                        </>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>

            {detail.otrosPagos.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-semibold text-sm">Otros Pagos y Subsidio para el Empleo</h4>
                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">SAT</TableHead>
                        <TableHead>Concepto</TableHead>
                        <TableHead className="text-right">Importe</TableHead>
                        <TableHead className="text-right">Subsidio Causado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.otrosPagos.map(o => (
                        <TableRow key={o.id}>
                          <TableCell className="font-mono text-xs">{o.tipoOtroPago}</TableCell>
                          <TableCell className="text-xs">{o.concepto}</TableCell>
                          <TableCell className="text-right text-xs">{formatMoney(o.importe)}</TableCell>
                          <TableCell className="text-right text-xs">{formatMoney(o.subsidioCausado)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {(detail.horasExtra.length > 0 || detail.incapacidades.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {detail.horasExtra.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-sm">Horas Extra</h4>
                    <div className="rounded-md border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Tipo</TableHead>
                            <TableHead className="text-center">Días</TableHead>
                            <TableHead className="text-center">Horas</TableHead>
                            <TableHead className="text-right">Importe</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detail.horasExtra.map(h => (
                            <TableRow key={h.id}>
                              <TableCell className="text-xs">{h.tipoHoras}</TableCell>
                              <TableCell className="text-center text-xs">{h.dias}</TableCell>
                              <TableCell className="text-center text-xs">{h.horasExtra}</TableCell>
                              <TableCell className="text-right text-xs">{formatMoney(h.importePagado)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                {detail.incapacidades.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-sm">Incapacidades</h4>
                    <div className="rounded-md border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Tipo</TableHead>
                            <TableHead className="text-center">Días</TableHead>
                            <TableHead className="text-right">Importe</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {detail.incapacidades.map(inc => (
                            <TableRow key={inc.id}>
                              <TableCell className="text-xs">{inc.tipoIncapacidad}</TableCell>
                              <TableCell className="text-center text-xs">{inc.numDias}</TableCell>
                              <TableCell className="text-right text-xs">{formatMoney(inc.importeMonetario)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-lg border bg-muted/30 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Total Percepciones</p>
                <p className="font-semibold">{formatMoney(detail.totalPercepciones)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Otros Pagos / Subsidio</p>
                <p className="font-semibold">
                  {formatMoney(detail.totalOtrosPagos)}
                  {detail.subsidioCausado > 0 && (
                    <span className="text-xs font-normal text-muted-foreground block">
                      Subsidio: {formatMoney(detail.subsidioCausado)}
                    </span>
                  )}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Deducciones</p>
                <p className="font-semibold">{formatMoney(detail.totalDeducciones)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Neto Pagado</p>
                <p className={`font-bold text-base ${detail.isCancelled ? 'line-through text-muted-foreground' : 'text-primary'}`}>
                  {formatMoney(detail.neto)}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
