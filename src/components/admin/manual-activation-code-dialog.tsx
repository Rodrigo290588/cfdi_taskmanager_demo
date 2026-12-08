'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Check, Copy, KeyRound, ShieldAlert } from 'lucide-react'
import { showError, showSuccess } from '@/lib/toast'

export interface ManualActivationCodeDisplay {
  email: string
  name?: string | null
  activationCode: string
  activationUrl: string
  expiresAt: string
  existingUser?: boolean
}

interface ManualActivationCodeDialogProps {
  open: boolean
  data: ManualActivationCodeDisplay | null
  onClose: () => void
  title?: string
}

export function ManualActivationCodeDialog({
  open,
  data,
  onClose,
  title = 'Código de Activación Generado'
}: ManualActivationCodeDialogProps) {
  const [copiedField, setCopiedField] = useState<'url' | 'code' | 'instructions' | null>(null)

  const fullActivationUrl =
    typeof window !== 'undefined' && data
      ? `${window.location.origin}${data.activationUrl}`
      : data?.activationUrl || '/auth/activate'

  const formattedExpiry = data?.expiresAt
    ? new Date(data.expiresAt).toLocaleString('es-MX', {
        dateStyle: 'short',
        timeStyle: 'short'
      })
    : ''

  const copyText = async (
    value: string,
    field: 'url' | 'code' | 'instructions',
    successMessage: string
  ) => {
    try {
      let copiedOk = false
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value)
        copiedOk = true
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = value
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        copiedOk = document.execCommand('copy')
        document.body.removeChild(textArea)
      }

      if (!copiedOk) {
        showError('Error', 'No se pudo copiar al portapapeles')
        return
      }

      setCopiedField(field)
      setTimeout(() => setCopiedField(prev => (prev === field ? null : prev)), 2000)
      showSuccess('Copiado', successMessage)
    } catch {
      showError('Error', 'Tu navegador bloqueó el acceso al portapapeles')
    }
  }

  const handleClose = () => {
    setCopiedField(null)
    onClose()
  }

  const buildInstructionsText = () => {
    if (!data) return ''
    return [
      `Hola${data.name ? ` ${data.name}` : ''}, se ha habilitado tu acceso al portal.`,
      `1. Entra a: ${fullActivationUrl}`,
      `2. Captura tu correo: ${data.email}`,
      `3. Ingresa el código de activación: ${data.activationCode}`,
      data.existingUser
        ? '4. Una vez validado, inicia sesión con tu contraseña actual.'
        : '4. Crea tu propia contraseña segura (mínimo 12 caracteres) para activar tu cuenta.',
      `Nota: Este código es de un solo uso y vence el ${formattedExpiry}.`
    ].join('\n')
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) handleClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>
            {data?.email
              ? `Comparte estos datos con ${data.email} por un canal interno autorizado.`
              : 'Comparte estos datos por un canal interno autorizado.'}
          </DialogDescription>
        </DialogHeader>

        {data && (
          <div className="space-y-4 py-2">
            <Alert>
              <ShieldAlert className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Este código se muestra una sola vez y vence en 30 minutos ({formattedExpiry}). Al cerrar esta ventana no podrá volver a consultarse; compártelo solo por un canal interno autorizado.
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label htmlFor="manual-activation-url">Enlace de activación</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="manual-activation-url"
                  value={fullActivationUrl}
                  readOnly
                  className="bg-muted text-sm"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyText(fullActivationUrl, 'url', 'Enlace de activación copiado')}
                >
                  {copiedField === 'url' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="sr-only">Copiar enlace</span>
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-activation-code">Código único de activación</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="manual-activation-code"
                  value={data.activationCode}
                  readOnly
                  className="bg-muted font-mono text-base tracking-widest font-semibold"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyText(data.activationCode, 'code', 'Código de activación copiado')}
                >
                  {copiedField === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span className="sr-only">Copiar código</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between mt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void copyText(buildInstructionsText(), 'instructions', 'Instrucciones completas copiadas')}
            disabled={!data}
          >
            {copiedField === 'instructions' ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
            Copiar instrucciones completas
          </Button>
          <Button type="button" onClick={handleClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
