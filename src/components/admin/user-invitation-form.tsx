'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Users, Mail, UserPlus, Loader2, Copy, Check, Building2, ChevronDown, KeyRound } from 'lucide-react'
import { showSuccess, showError } from '@/lib/toast'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  ManualActivationCodeDialog,
  type ManualActivationCodeDisplay
} from '@/components/admin/manual-activation-code-dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  isEmployeeRoleName,
  validateCorporateEmployeeEmail,
  validateEmployeeRfc
} from '@/lib/employee-validation'

interface UserInvitationFormProps {
  onSuccess?: () => void
  canUseManualActivation?: boolean
  orgId?: string
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Error HTTP ${response.status}: el servidor devolvió una respuesta no JSON. Verifica que next dev esté actualizado.`)
  }
  return response.json() as Promise<T>
}

export function UserInvitationForm({
  onSuccess,
  canUseManualActivation = false,
  orgId
}: UserInvitationFormProps) {
  const [loading, setLoading] = useState(false)
  const [roles, setRoles] = useState<Array<{ id: string; name: string; isSystemRole: boolean }>>([])
  const [companies, setCompanies] = useState<Array<{ id: string; businessName: string; rfc: string }>>([])
  const [activationMode, setActivationMode] = useState<'EMAIL' | 'MANUAL_CODE'>('EMAIL')
  const [manualActivationData, setManualActivationData] = useState<ManualActivationCodeDisplay | null>(null)
  
  // Dialog state
  const [showInviteDialog, setShowInviteDialog] = useState(false)
  const [inviteLink, setInviteLink] = useState('')
  const [copied, setCopied] = useState(false)
  
  const [formData, setFormData] = useState<{
    email: string
    name: string
    roleId: string
    companyIds: string[]
    providerRfc?: string
    providerName?: string
    employeeRfc?: string
  }>({
    email: '',
    name: '',
    roleId: 'VIEWER',
    companyIds: [],
    providerRfc: '',
    providerName: '',
    employeeRfc: ''
  })

  // Detect if selected role is provider or employee
  const selectedRoleName = roles.find(r => r.id === formData.roleId)?.name?.toLowerCase() || ''
  const isProvider = selectedRoleName.includes('proveedor')
  const isEmployee = isEmployeeRoleName(selectedRoleName)

  async function fetchRoles() {
    try {
      const res = await fetch('/api/admin/roles')
      const data = await res.json()
      if (res.ok && data.roles) {
        setRoles(data.roles)
      }
    } catch (error) {
      console.error('Error fetching roles:', error)
    }
  }

  async function fetchCompanies() {
    try {
      const res = await fetch('/api/user/company-access')
      const data = await res.json()
      if (res.ok && data.companies) {
        setCompanies(data.companies)
      }
    } catch (error) {
      console.error('Error fetching companies:', error)
    }
  }

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void fetchRoles()
      void fetchCompanies()
    }, 0)

    return () => clearTimeout(timeoutId)
  }, [])

  const toggleCompany = (companyId: string) => {
    setFormData(prev => {
      const newCompanyIds = prev.companyIds.includes(companyId)
        ? prev.companyIds.filter(id => id !== companyId)
        : [...prev.companyIds, companyId]
      return { ...prev, companyIds: newCompanyIds }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Custom Validations for Provider
    if (isProvider) {
      if (!formData.providerRfc || formData.providerRfc.trim() === '') {
        showError('Validación', 'El RFC del proveedor es obligatorio.')
        return
      }
      
      const rfcRegex = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/i
      if (!rfcRegex.test(formData.providerRfc.trim())) {
        showError('Validación', 'El RFC del proveedor no tiene un formato válido.')
        return
      }

      if (!formData.providerName || formData.providerName.trim() === '') {
        showError('Validación', 'El nombre del proveedor es obligatorio.')
        return
      }

      if (formData.companyIds.length === 0) {
        showError('Validación', 'Debes asignar al menos una empresa al proveedor.')
        return
      }
    }

    if (isEmployee) {
      const emailCheck = validateCorporateEmployeeEmail(formData.email)
      if (!emailCheck.ok) {
        showError('Validación', emailCheck.error)
        return
      }

      const rfcCheck = validateEmployeeRfc(formData.employeeRfc || '')
      if (!rfcCheck.ok) {
        showError('Validación', rfcCheck.error)
        return
      }
    }
    
    try {
      setLoading(true)

      const useManual = canUseManualActivation && activationMode === 'MANUAL_CODE'

      if (useManual) {
        const manualPayload = {
          email: formData.email.trim(),
          name: formData.name.trim(),
          roleId: formData.roleId,
          companyIds: formData.companyIds,
          ...(isProvider
            ? {
                providerRfc: formData.providerRfc?.trim(),
                providerName: formData.providerName?.trim()
              }
            : {}),
          ...(isEmployee
            ? {
                employeeRfc: formData.employeeRfc?.trim().toUpperCase(),
                employeeName: formData.name.trim()
              }
            : {}),
          ...(orgId ? { orgId } : {})
        }

        const response = await fetch('/api/admin/users/manual-activation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(manualPayload)
        })

        const data = await parseJsonResponse<{
          error?: string
          activationCode?: string
          activationUrl?: string
          expiresAt?: string
          existingUser?: boolean
        }>(response)

        if (!response.ok) {
          throw new Error(data.error || 'Error al generar código de activación manual')
        }

        setManualActivationData({
          email: formData.email.trim().toLowerCase(),
          name: formData.name.trim(),
          activationCode: data.activationCode || '',
          activationUrl: data.activationUrl || '/auth/activate',
          expiresAt: data.expiresAt || '',
          existingUser: data.existingUser
        })

        showSuccess(
          'Código generado exitosamente',
          data.existingUser
            ? 'El usuario ya existía y quedó listo para activar su acceso a esta organización.'
            : 'Comparte el código de activación por un canal interno autorizado.'
        )

        setFormData({ email: '', name: '', roleId: 'VIEWER', companyIds: [], providerRfc: '', providerName: '', employeeRfc: '' })
        if (onSuccess) onSuccess()
        return
      }

      const invitePayload = {
        email: formData.email.trim(),
        name: formData.name.trim(),
        roleId: formData.roleId,
        companyIds: formData.companyIds,
        ...(isProvider
          ? {
              providerRfc: formData.providerRfc?.trim(),
              providerName: formData.providerName?.trim()
            }
          : {}),
        ...(isEmployee
          ? {
              employeeRfc: formData.employeeRfc?.trim().toUpperCase(),
              employeeName: formData.name.trim()
            }
          : {})
      }

      const response = await fetch('/api/admin/users/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(invitePayload)
      })

      const data = await parseJsonResponse<{
        error?: string
        existingUser?: boolean
        invitationToken?: string
      }>(response)

      if (!response.ok) {
        throw new Error(data.error || 'Error al invitar usuario')
      }

      showSuccess('Usuario invitado exitosamente', 
        data.existingUser 
          ? 'El usuario ya existe y fue agregado a la organización'
          : 'Se ha enviado una invitación al usuario'
      )

      if (data.invitationToken) {
        const link = `${window.location.origin}/auth/accept-invite?token=${data.invitationToken}`
        setInviteLink(link)
        setShowInviteDialog(true)
      }

      // Reset form
      setFormData({ email: '', name: '', roleId: 'VIEWER', companyIds: [], providerRfc: '', providerName: '', employeeRfc: '' })
      
      // Notify parent to refresh list
      if (onSuccess) onSuccess()
    } catch (error) {
      showError('Error al invitar usuario', error instanceof Error ? error.message : 'Error desconocido')
    } finally {
      setLoading(false)
    }
  }

  const isManualMode = canUseManualActivation && activationMode === 'MANUAL_CODE'

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlus className="h-5 w-5" />
          Alta de Usuario
        </CardTitle>
        <CardDescription>
          Agregue nuevos usuarios a su organización por correo o código de activación manual
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {canUseManualActivation && (
            <div className="space-y-2">
              <Label>Modo de activación</Label>
              <Tabs
                value={activationMode}
                onValueChange={(value) => setActivationMode(value as 'EMAIL' | 'MANUAL_CODE')}
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="EMAIL" className="gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    Invitación por correo
                  </TabsTrigger>
                  <TabsTrigger value="MANUAL_CODE" className="gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    Código manual (sin correo)
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {isManualMode && (
                <Alert>
                  <KeyRound className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    No se enviará ningún correo electrónico. Se generará un código único con vigencia de 30 minutos para que el usuario defina su propia contraseña.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">
              <Mail className="h-4 w-4 inline mr-1" />
              Correo Electrónico
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="usuario@empresa.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">
              <Users className="h-4 w-4 inline mr-1" />
              Nombre Completo
            </Label>
            <Input
              id="name"
              type="text"
              placeholder="Juan Pérez García"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="role">Rol en la Organización</Label>
            <Select
              value={formData.roleId}
              onValueChange={(value) => setFormData({ ...formData, roleId: value })}
            >
              <SelectTrigger id="role">
                <SelectValue placeholder="Seleccione un rol" />
              </SelectTrigger>
              <SelectContent>
                {roles.map(role => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
                {roles.length === 0 && (
                  <>
                    <SelectItem value="VIEWER">Visualizador</SelectItem>
                    <SelectItem value="AUDITOR">Auditor</SelectItem>
                    <SelectItem value="ADMIN">Administrador</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          </div>

          {isProvider && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="providerRfc">RFC del Proveedor <span className="text-red-500">*</span></Label>
                <Input
                  id="providerRfc"
                  type="text"
                  placeholder="XAXX010101000"
                  value={formData.providerRfc}
                  onChange={(e) => setFormData({ ...formData, providerRfc: e.target.value.toUpperCase() })}
                  maxLength={13}
                  required={isProvider}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="providerName">Nombre del Proveedor <span className="text-red-500">*</span></Label>
                <Input
                  id="providerName"
                  type="text"
                  placeholder="Razón Social o Nombre"
                  value={formData.providerName}
                  onChange={(e) => setFormData({ ...formData, providerName: e.target.value })}
                  required={isProvider}
                />
              </div>
            </div>
          )}

          {isEmployee && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
              <div className="space-y-2">
                <Label htmlFor="employeeRfc">RFC del Empleado (13 caracteres) <span className="text-red-500">*</span></Label>
                <Input
                  id="employeeRfc"
                  type="text"
                  placeholder="LOPM900101AB1"
                  value={formData.employeeRfc}
                  onChange={(e) => setFormData({ ...formData, employeeRfc: e.target.value.toUpperCase() })}
                  maxLength={13}
                  required={isEmployee}
                  className="font-mono uppercase"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                El correo debe ser corporativo (no se permiten dominios comerciales como gmail, hotmail, outlook o yahoo). El empleado solo podrá consultar sus recibos de nómina vinculados a este RFC en cualquier empresa de la organización.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>Empresas Asignadas {isProvider ? <span className="text-red-500">*</span> : '(Opcional)'}</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="outline" 
                  className="w-full justify-between bg-background font-normal"
                >
                  <span className="flex items-center truncate">
                    <Building2 className="h-4 w-4 mr-2 text-muted-foreground shrink-0" />
                    {formData.companyIds.length === 0 
                      ? "Seleccionar empresas..." 
                      : `${formData.companyIds.length} empresa${formData.companyIds.length > 1 ? 's' : ''} seleccionada${formData.companyIds.length > 1 ? 's' : ''}`}
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[--radix-dropdown-menu-trigger-width] max-h-60 overflow-y-auto">
                {companies.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground text-center">
                    No tienes empresas asignadas
                  </div>
                ) : (
                  companies.map(company => (
                    <DropdownMenuCheckboxItem
                      key={company.id}
                      checked={formData.companyIds.includes(company.id)}
                      onCheckedChange={() => toggleCompany(company.id)}
                    >
                      <div className="flex flex-col max-w-full">
                        <span className="truncate">{company.businessName}</span>
                        <span className="text-xs text-muted-foreground">{company.rfc}</span>
                      </div>
                    </DropdownMenuCheckboxItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {isManualMode ? 'Generando código...' : 'Invitando...'}
              </>
            ) : (
              <>
                {isManualMode ? <KeyRound className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}
                {isManualMode ? 'Crear usuario y generar código' : 'Invitar Usuario'}
              </>
            )}
          </Button>
        </form>
      </CardContent>

      <ManualActivationCodeDialog
        open={Boolean(manualActivationData)}
        data={manualActivationData}
        onClose={() => setManualActivationData(null)}
      />

      <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invitación Creada</DialogTitle>
            <DialogDescription>
              Se ha enviado un correo electrónico al usuario con este enlace. También puedes copiarlo y enviarlo manualmente.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center space-x-2 mt-4">
            <div className="grid flex-1 gap-2">
              <Input
                id="link"
                defaultValue={inviteLink}
                readOnly
                className="bg-muted"
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="px-3"
              onClick={() => {
                try {
                  if (navigator.clipboard && window.isSecureContext) {
                    navigator.clipboard.writeText(inviteLink)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                    showSuccess('Copiado', 'Enlace copiado al portapapeles')
                  } else {
                    const textArea = document.createElement("textarea")
                    textArea.value = inviteLink
                    textArea.style.position = "fixed"
                    textArea.style.left = "-999999px"
                    document.body.appendChild(textArea)
                    textArea.focus()
                    textArea.select()
                    const successful = document.execCommand('copy')
                    document.body.removeChild(textArea)
                    
                    if (successful) {
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                      showSuccess('Copiado', 'Enlace copiado al portapapeles')
                    } else {
                      showError('Error', 'No se pudo copiar el enlace')
                    }
                  }
                } catch (err) {
                  console.error(err)
                  showError('Error', 'Tu navegador bloqueó el portapapeles')
                }
              }}
            >
              <span className="sr-only">Copiar</span>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
          <DialogFooter className="sm:justify-end mt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowInviteDialog(false)}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
