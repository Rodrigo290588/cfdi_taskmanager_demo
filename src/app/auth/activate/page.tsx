'use client'

import { useState, type SyntheticEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toast } from 'sonner'
import { AlertCircle, ArrowLeft, KeyRound, Loader2, Mail } from 'lucide-react'

function formatActivationCodeInput(rawValue: string): string {
  const cleaned = rawValue
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16)

  const groups: string[] = []
  for (let i = 0; i < cleaned.length; i += 4) {
    groups.push(cleaned.slice(i, i + 4))
  }
  return groups.join('-')
}

export default function ActivateAccountPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleCodeChange = (rawValue: string) => {
    setCode(formatActivationCodeInput(rawValue))
  }

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')

    const normalizedEmail = email.trim().toLowerCase()
    const compactCode = code.replace(/[^A-Z0-9]/gi, '')

    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Ingresa un correo electrónico válido.')
      return
    }

    if (compactCode.length < 8) {
      setError('Ingresa el código de activación completo proporcionado por tu administrador.')
      return
    }

    setSubmitting(true)

    try {
      const response = await fetch('/api/auth/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          code: code.trim()
        })
      })

      const data = await response.json()

      if (!response.ok) {
        const message = data.error || 'El correo o el código de activación no son válidos o han expirado.'
        setError(message)
        toast.error(message)
        return
      }

      const targetRedirect = typeof data.redirect === 'string' && data.redirect.startsWith('/auth/')
        ? data.redirect
        : '/auth/complete-registration'

      toast.success(
        targetRedirect === '/auth/signin'
          ? 'Tu acceso a la organización fue aprobado. Ya puedes iniciar sesión.'
          : 'Código verificado. Ahora crea tu contraseña.'
      )

      router.push(targetRedirect)
    } catch {
      const fallbackMsg = 'No se pudo validar el código. Intenta nuevamente.'
      setError(fallbackMsg)
      toast.error(fallbackMsg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-white dark:from-gray-950 dark:to-gray-900 px-4 py-12">
      <Card className="w-full max-w-md mx-auto shadow-xl">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto bg-primary/10 w-12 h-12 rounded-full flex items-center justify-center mb-2">
            <KeyRound className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">Activar Cuenta</CardTitle>
          <CardDescription className="text-base">
            Ingresa tu correo electrónico y el código de activación temporal entregado por tu administrador.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="activate-email">Correo Electrónico</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="activate-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@empresa.com"
                  className="pl-10"
                  disabled={submitting}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="activate-code">Código de Activación</Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="activate-code"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="pl-10 font-mono uppercase tracking-widest"
                  maxLength={19}
                  disabled={submitting}
                  autoComplete="one-time-code"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                El código es de un solo uso y tiene vigencia de 30 minutos.
              </p>
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Validando código...
                </>
              ) : (
                'Continuar'
              )}
            </Button>
            <Button variant="link" size="sm" className="text-muted-foreground" asChild>
              <Link href="/auth/signin" className="inline-flex items-center gap-1.5">
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver al inicio de sesión
              </Link>
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
