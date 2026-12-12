export const EMPLOYEE_RFC_PERSONA_FISICA_REGEX = /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/i
export const EMAIL_BASIC_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const PERSONAL_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'hotmail.es',
  'hotmail.com.mx',
  'outlook.com',
  'outlook.es',
  'outlook.com.mx',
  'live.com',
  'live.com.mx',
  'msn.com',
  'yahoo.com',
  'yahoo.com.mx',
  'yahoo.es',
  'ymail.com',
  'rocketmail.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  'zoho.com',
  'gmx.com',
  'gmx.es',
  'gmx.net',
  'yandex.com',
  'yandex.ru',
  'mail.com',
  'tutanota.com',
  'tuta.io',
  'fastmail.com',
  'hushmail.com',
  'inbox.com',
  'prodigy.net.mx'
])

export function extractEmailDomain(email: string): string | null {
  const trimmed = String(email || '').trim().toLowerCase()
  if (!EMAIL_BASIC_REGEX.test(trimmed)) return null
  const atIndex = trimmed.lastIndexOf('@')
  if (atIndex < 0) return null
  const domain = trimmed.slice(atIndex + 1).trim()
  return domain.includes('.') ? domain : null
}

export function isCorporateEmail(email: string): boolean {
  const domain = extractEmailDomain(email)
  if (!domain) return false
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return false
  for (const personalDomain of PERSONAL_EMAIL_DOMAINS) {
    if (domain.endsWith(`.${personalDomain}`)) {
      return false
    }
  }
  return true
}

export function validateCorporateEmployeeEmail(
  email: string
): { ok: true; normalizedEmail: string } | { ok: false; error: string } {
  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (!EMAIL_BASIC_REGEX.test(normalizedEmail)) {
    return { ok: false, error: 'El correo electrónico del empleado no tiene un formato válido.' }
  }
  if (!isCorporateEmail(normalizedEmail)) {
    return {
      ok: false,
      error: 'Para el rol Empleado solo se permiten correos corporativos (no dominios comerciales como gmail, hotmail, outlook o yahoo).'
    }
  }
  return { ok: true, normalizedEmail }
}

export function validateEmployeeRfc(
  rfc: string
): { ok: true; normalizedRfc: string } | { ok: false; error: string } {
  const normalizedRfc = String(rfc || '').trim().toUpperCase()
  if (!normalizedRfc) {
    return { ok: false, error: 'El RFC del empleado es obligatorio.' }
  }
  if (!EMPLOYEE_RFC_PERSONA_FISICA_REGEX.test(normalizedRfc)) {
    return {
      ok: false,
      error: 'El RFC del empleado debe corresponder a una persona física válida en México (13 caracteres).'
    }
  }
  return { ok: true, normalizedRfc }
}

export function validateEmployeeName(
  name: string
): { ok: true; normalizedName: string } | { ok: false; error: string } {
  const normalizedName = String(name || '').trim()
  if (normalizedName.length < 2) {
    return { ok: false, error: 'El nombre del empleado debe tener al menos 2 caracteres.' }
  }
  if (normalizedName.length > 255) {
    return { ok: false, error: 'El nombre del empleado no puede exceder 255 caracteres.' }
  }
  return { ok: true, normalizedName }
}

export function isEmployeeRoleName(name?: string | null): boolean {
  return typeof name === 'string' && name.trim().toLowerCase() === 'empleado'
}

export function maskClabe(clabe?: string | null): string | null {
  const clean = String(clabe || '').trim()
  if (!clean) return null
  if (clean.length <= 4) return '****'
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`
}

export const SAT_CANCEL_REASON_LABELS: Readonly<Record<string, string>> = {
  '01': '01 - Comprobante emitido con errores con relación',
  '02': '02 - Comprobante emitido con errores sin relación',
  '03': '03 - No se llevó a cabo la operación',
  '04': '04 - Operación nominativa relacionada en una factura global'
}

export const SAT_RELATION_TYPE_LABELS: Readonly<Record<string, string>> = {
  '01': '01 - Nota de crédito de los documentos relacionados',
  '02': '02 - Nota de débito de los documentos relacionados',
  '03': '03 - Devolución de mercancía sobre facturas o traslados previos',
  '04': '04 - Sustitución de los CFDI previos',
  '05': '05 - Traslados de mercancías facturados previamente',
  '06': '06 - Factura generada por los traslados previos',
  '07': '07 - CFDI por aplicación de anticipo',
  '08': '08 - Factura generada por pagos en parcialidades',
  '09': '09 - Factura generada por pagos diferidos'
}

export const NOMINA_TIPO_LABELS: Readonly<Record<string, string>> = {
  O: 'Ordinaria',
  E: 'Extraordinaria'
}

export const SAT_STATUS_LABELS: Readonly<Record<string, string>> = {
  VIGENTE: 'Vigente ante el SAT',
  CANCELADO: 'Cancelado ante el SAT',
  NO_ENCONTRADO: 'Pendiente de verificación SAT'
}

export function getSatCancelReasonLabel(code?: string | null): string | null {
  const clean = String(code || '').trim()
  if (!clean) return null
  return SAT_CANCEL_REASON_LABELS[clean] || clean
}

export function getSatRelationTypeLabel(code?: string | null): string {
  const clean = String(code || '').trim()
  if (!clean) return 'Relación CFDI'
  return SAT_RELATION_TYPE_LABELS[clean] || clean
}

export function getNominaTipoLabel(code?: string | null): string {
  const clean = String(code || '').trim().toUpperCase()
  return NOMINA_TIPO_LABELS[clean] || clean || 'Nómina'
}

export function getSatStatusLabel(status?: string | null): string {
  const clean = String(status || '').trim().toUpperCase()
  return SAT_STATUS_LABELS[clean] || clean || 'Desconocido'
}
