/**
 * @jest-environment node
 */

import {
  extractEmailDomain,
  getNominaTipoLabel,
  getSatCancelReasonLabel,
  getSatRelationTypeLabel,
  getSatStatusLabel,
  isCorporateEmail,
  isEmployeeRoleName,
  maskClabe,
  validateCorporateEmployeeEmail,
  validateEmployeeName,
  validateEmployeeRfc
} from '@/lib/employee-validation'

describe('employee-validation :: correo corporativo y RFC persona física', () => {
  it('extrae el dominio normalizado de un correo válido', () => {
    expect(extractEmailDomain('  Juan.Perez@MiEmpresa.COM.MX  ')).toBe('miempresa.com.mx')
    expect(extractEmailDomain('sin-arroba')).toBeNull()
    expect(extractEmailDomain('usuario@localhost')).toBeNull()
  })

  it('acepta dominios corporativos y normaliza el correo', () => {
    const corpDomains = [
      'juan.perez@miempresa.com',
      'ANA.LOPEZ@GrupoFinanciero.com.mx',
      'soporte+nomina@industrial-norte.mx'
    ]

    for (const email of corpDomains) {
      expect(isCorporateEmail(email)).toBe(true)
      const res = validateCorporateEmployeeEmail(`  ${email}  `)
      expect(res).toEqual({
        ok: true,
        normalizedEmail: email.trim().toLowerCase()
      })
    }
  })

  it('rechaza dominios comerciales/gratuitos, subdominios de estos y correos malformados', () => {
    const blockedEmails = [
      'empleado@gmail.com',
      'empleado@googlemail.com',
      'empleado@hotmail.com',
      'empleado@hotmail.com.mx',
      'empleado@outlook.com',
      'empleado@outlook.es',
      'empleado@live.com.mx',
      'empleado@yahoo.com',
      'empleado@yahoo.com.mx',
      'empleado@icloud.com',
      'empleado@proton.me',
      'empleado@protonmail.com',
      'empleado@prodigy.net.mx',
      'empleado@sub.gmail.com'
    ]

    for (const email of blockedEmails) {
      expect(isCorporateEmail(email)).toBe(false)
      const res = validateCorporateEmployeeEmail(email)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error).toMatch(/corporativo/i)
      }
    }

    const malformed = validateCorporateEmployeeEmail('correo-invalido')
    expect(malformed.ok).toBe(false)
  })

  it('valida RFC persona física (13 caracteres) y normaliza a mayúsculas', () => {
    const valid1 = validateEmployeeRfc('  pepj850101abc  ')
    expect(valid1).toEqual({ ok: true, normalizedRfc: 'PEPJ850101ABC' })

    const validWithSpecial = validateEmployeeRfc('ñ&aa901231xyz')
    expect(validWithSpecial).toEqual({ ok: true, normalizedRfc: 'Ñ&AA901231XYZ' })

    expect(validateEmployeeRfc('').ok).toBe(false)
    // RFC de persona moral (12 caracteres) no permitido para empleado
    expect(validateEmployeeRfc('EMP010101ABC').ok).toBe(false)
    expect(validateEmployeeRfc('1234567890123').ok).toBe(false)
  })

  it('valida nombre de empleado y detección insensible a mayúsculas de rol Empleado', () => {
    expect(validateEmployeeName('  Juan Pérez  ')).toEqual({
      ok: true,
      normalizedName: 'Juan Pérez'
    })
    expect(validateEmployeeName('A').ok).toBe(false)
    expect(validateEmployeeName('A'.repeat(256)).ok).toBe(false)

    expect(isEmployeeRoleName('Empleado')).toBe(true)
    expect(isEmployeeRoleName('  empleado ')).toBe(true)
    expect(isEmployeeRoleName('EMPLEADO')).toBe(true)
    expect(isEmployeeRoleName('Proveedor')).toBe(false)
    expect(isEmployeeRoleName('ADMIN')).toBe(false)
    expect(isEmployeeRoleName(null)).toBe(false)
  })

  it('enmascara CLABE bancaria dejando visibles solo los últimos 4 dígitos', () => {
    expect(maskClabe('012180001234567890')).toBe('**************7890')
    expect(maskClabe('1234')).toBe('****')
    expect(maskClabe('')).toBeNull()
    expect(maskClabe(null)).toBeNull()
  })

  it('traduce catálogos SAT legibles para cancelaciones, relaciones, tipo de nómina y estatus', () => {
    expect(getSatCancelReasonLabel('01')).toContain('01')
    expect(getSatCancelReasonLabel('02')).toContain('02')
    expect(getSatCancelReasonLabel('')).toBeNull()

    expect(getSatRelationTypeLabel('04')).toContain('Sustitución')
    expect(getNominaTipoLabel('O')).toBe('Ordinaria')
    expect(getNominaTipoLabel('E')).toBe('Extraordinaria')
    expect(getSatStatusLabel('VIGENTE')).toBe('Vigente ante el SAT')
    expect(getSatStatusLabel('CANCELADO')).toBe('Cancelado ante el SAT')
    expect(getSatStatusLabel('NO_ENCONTRADO')).toBe('Pendiente de verificación SAT')
  })
})
