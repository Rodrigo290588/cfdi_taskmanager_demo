/**
 * @jest-environment node
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    payrollReceipt: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn()
    },
    cfdi: {
      findMany: jest.fn()
    },
    invoiceRelatedCfdi: {
      findMany: jest.fn()
    },
    company: {
      findMany: jest.fn()
    },
    payrollReceiptDeliveryLog: {
      create: jest.fn()
    }
  }
}))

jest.mock('@/lib/audit', () => ({
  createAuditEntry: jest.fn(async () => undefined)
}))

import JSZip from 'jszip'
import { XMLValidator } from 'fast-xml-parser'
import { prisma } from '@/lib/prisma'
import { ExternalUserSingleSchema } from '@/schemas/external'
import { isMemberEmployeeOnly } from '@/lib/employee-role'
import { getEmployeeAnnualSummary, type EmployeeReceiptListItem } from '@/lib/employee-payroll-service'
import { buildEmployeeReceiptsXlsx } from '@/lib/employee-receipts-xlsx'
import { generateTemplateNominaHtml } from '@/components/pdf-templates/TemplateNomina'
import type { EmployeeContext } from '@/lib/employee-context'

const mockPayrollFindMany = prisma.payrollReceipt.findMany as jest.Mock
const mockCfdiFindMany = prisma.cfdi.findMany as jest.Mock
const mockReverseRelatedFindMany = prisma.invoiceRelatedCfdi.findMany as jest.Mock
const mockCompanyFindMany = prisma.company.findMany as jest.Mock

describe('employee-portal :: esquema M2M Empleado y retrocompatibilidad', () => {
  it('acepta rol_empresa Empleado con correo corporativo, empresas y rfc_empleado válido', () => {
    const parsed = ExternalUserSingleSchema.safeParse({
      correo: 'ana.gomez@miempresa.com.mx',
      nombre_usuario: 'Ana Gomez',
      rol_empresa: 'Empleado',
      empresas: ['EMP010101ABC'],
      rfc_empleado: 'GOMA900512AB1',
      nombre_empleado: 'Ana Gomez Martinez'
    })

    expect(parsed.success).toBe(true)

    const withoutEmpresas = ExternalUserSingleSchema.safeParse({
      correo: 'carlos@corporativo.mx',
      nombre_usuario: 'Carlos Ruiz',
      rol_empresa: 'empleado',
      rfc_empleado: 'RUGC880101XY9'
    })
    expect(withoutEmpresas.success).toBe(false)

    const withEmptyEmpresas = ExternalUserSingleSchema.safeParse({
      correo: 'carlos@corporativo.mx',
      nombre_usuario: 'Carlos Ruiz',
      rol_empresa: 'empleado',
      rfc_empleado: 'RUGC880101XY9',
      empresas: []
    })

    expect(withEmptyEmpresas.success).toBe(false)
  })

  it('rechaza Empleado con correo comercial, sin rfc_empleado, RFC moral o campos de proveedor', () => {
    const personalEmail = ExternalUserSingleSchema.safeParse({
      correo: 'empleado@gmail.com',
      nombre_usuario: 'Empleado Uno',
      rol_empresa: 'Empleado',
      empresas: ['EMP010101ABC'],
      rfc_empleado: 'GOMA900512AB1'
    })
    expect(personalEmail.success).toBe(false)

    const missingRfc = ExternalUserSingleSchema.safeParse({
      correo: 'empleado@miempresa.com',
      nombre_usuario: 'Empleado Uno',
      rol_empresa: 'Empleado',
      empresas: ['EMP010101ABC']
    })
    expect(missingRfc.success).toBe(false)

    const moralRfc = ExternalUserSingleSchema.safeParse({
      correo: 'empleado@miempresa.com',
      nombre_usuario: 'Empleado Uno',
      rol_empresa: 'Empleado',
      empresas: ['EMP010101ABC'],
      rfc_empleado: 'EMP010101ABC'
    })
    expect(moralRfc.success).toBe(false)

    const withProviderFields = ExternalUserSingleSchema.safeParse({
      correo: 'empleado@miempresa.com',
      nombre_usuario: 'Empleado Uno',
      rol_empresa: 'Empleado',
      empresas: ['EMP010101ABC'],
      rfc_empleado: 'GOMA900512AB1',
      rfc_proveedor: 'EMP010101ABC'
    })
    expect(withProviderFields.success).toBe(false)
  })

  it('mantiene retrocompatibilidad para roles no Empleado (VIEWER y Proveedor)', () => {
    const viewerWithoutCompanies = ExternalUserSingleSchema.safeParse({
      correo: 'auditor@gmail.com',
      nombre_usuario: 'Auditor Uno',
      rol_empresa: 'VIEWER'
    })
    expect(viewerWithoutCompanies.success).toBe(false)

    const validViewer = ExternalUserSingleSchema.safeParse({
      correo: 'auditor@gmail.com',
      nombre_usuario: 'Auditor Uno',
      rol_empresa: 'VIEWER',
      empresas: ['EMP010101ABC']
    })
    expect(validViewer.success).toBe(true)

    const validProvider = ExternalUserSingleSchema.safeParse({
      correo: 'contacto@proveedor.com',
      nombre_usuario: 'Proveedor SA',
      rol_empresa: 'Proveedor',
      empresas: ['EMP010101ABC'],
      rfc_proveedor: 'PROV800101XYZ',
      nombre_proveedor: 'Proveedor Industrial SA'
    })
    expect(validProvider.success).toBe(true)
  })
})

describe('employee-portal :: detección de acceso exclusivo Empleado', () => {
  it('identifica como employee-only cuando solo tiene portal de empleados y flags corporativos en false', () => {
    expect(
      isMemberEmployeeOnly({
        canViewEmission: false,
        canViewReception: false,
        canViewPayroll: false,
        canViewSatPortal: false,
        canViewMassDownloads: false,
        canManageOrg: false,
        canUseAiChat: false,
        granularPermissions: { employeePortalReceipts: true },
        customRoleName: 'Empleado'
      })
    ).toBe(true)

    expect(
      isMemberEmployeeOnly({
        canViewPayroll: true,
        granularPermissions: { employeePortalReceipts: true },
        customRoleName: 'Empleado'
      })
    ).toBe(false)

    expect(
      isMemberEmployeeOnly({
        canManageOrg: true,
        customRoleName: 'ADMIN'
      })
    ).toBe(false)
  })
})

describe('employee-portal :: aislamiento multi-empresa y exclusión de cancelados en resumen anual', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('filtra por organizationId + employeeRfc y excluye CANCELADO y NO_ENCONTRADO de los acumulados vigentes', async () => {
    const context: EmployeeContext = {
      memberId: 'mem-1',
      userId: 'user-emp-1',
      userEmail: 'juan.perez@miempresa.com',
      userName: 'Juan Perez',
      organizationId: 'org-123',
      organizationName: 'Grupo Ejemplo',
      employeeRfc: 'PEPJ850101ABC',
      employeeName: 'Juan Perez',
      customRoleName: 'Empleado',
      granularPermissions: { employeePortalReceipts: true }
    }

    const receiptVigente = {
      id: 'pr-1',
      uuid: '11111111-1111-4111-8111-111111111111',
      companyId: 'comp-a',
      fechaPago: new Date('2026-03-15T00:00:00.000Z'),
      fechaInicialPago: new Date('2026-03-01T00:00:00.000Z'),
      fechaFinalPago: new Date('2026-03-15T00:00:00.000Z'),
      fechaEmision: new Date('2026-03-15T12:00:00.000Z'),
      numDiasPagados: 15,
      tipoNomina: 'O',
      totalPercepciones: 10000,
      totalDeducciones: 1500,
      totalOtrosPagos: 200,
      receptor: { rfc: 'PEPJ850101ABC', nombre: 'JUAN PEREZ' },
      invoice: {
        id: 'inv-1',
        uuid: '11111111-1111-4111-8111-111111111111',
        series: 'NOM',
        folio: '101',
        status: 'ACTIVE',
        satStatus: 'VIGENTE',
        issuerRfc: 'EMP010101AAA',
        issuerName: 'Empresa A SA de CV',
        total: 8700,
        isrWithheld: 1200,
        issuanceDate: new Date('2026-03-15T12:00:00.000Z'),
        relatedCfdis: []
      },
      satInvoice: null,
      percepciones: [{ importeGravado: 9000, importeExento: 1000 }],
      deducciones: [
        { tipoDeduccion: '002', importe: 1200 },
        { tipoDeduccion: '001', importe: 300 }
      ],
      otrosPagos: [{ subsidioCausado: 200 }],
      subsidioAlEmpleo: { subsidioCausado: 200 }
    }

    const receiptCancelado = {
      ...receiptVigente,
      id: 'pr-2',
      uuid: '22222222-2222-4222-8222-222222222222',
      companyId: 'comp-b',
      totalPercepciones: 50000,
      totalDeducciones: 10000,
      totalOtrosPagos: 0,
      invoice: {
        ...receiptVigente.invoice,
        id: 'inv-2',
        uuid: '22222222-2222-4222-8222-222222222222',
        folio: '100',
        status: 'CANCELLED',
        satStatus: 'CANCELADO',
        issuerRfc: 'EMP020202BBB',
        issuerName: 'Empresa B SA de CV',
        total: 40000,
        isrWithheld: 8000
      },
      percepciones: [{ importeGravado: 45000, importeExento: 5000 }],
      deducciones: [{ tipoDeduccion: '002', importe: 8000 }],
      otrosPagos: [],
      subsidioAlEmpleo: null
    }

    const receiptPendiente = {
      ...receiptVigente,
      id: 'pr-3',
      uuid: '33333333-3333-4333-8333-333333333333',
      totalPercepciones: 7000,
      totalDeducciones: 500,
      totalOtrosPagos: 0,
      invoice: {
        ...receiptVigente.invoice,
        id: 'inv-3',
        uuid: '33333333-3333-4333-8333-333333333333',
        satStatus: 'NO_ENCONTRADO',
        total: 6500,
        isrWithheld: 500
      },
      percepciones: [{ importeGravado: 7000, importeExento: 0 }],
      deducciones: [{ tipoDeduccion: '002', importe: 500 }],
      otrosPagos: [],
      subsidioAlEmpleo: null
    }

    mockPayrollFindMany
      .mockResolvedValueOnce([receiptVigente, receiptCancelado, receiptPendiente])
      .mockResolvedValueOnce([
        { companyId: 'comp-a', fechaPago: new Date('2026-03-15T00:00:00.000Z') },
        { companyId: 'comp-b', fechaPago: new Date('2026-03-01T00:00:00.000Z') }
      ])

    mockCompanyFindMany
      .mockResolvedValueOnce([
        { id: 'comp-a', rfc: 'EMP010101AAA', businessName: 'Empresa A SA de CV', name: 'Empresa A' },
        { id: 'comp-b', rfc: 'EMP020202BBB', businessName: 'Empresa B SA de CV', name: 'Empresa B' }
      ])
      .mockResolvedValueOnce([
        { id: 'comp-a', rfc: 'EMP010101AAA', businessName: 'Empresa A SA de CV', name: 'Empresa A' },
        { id: 'comp-b', rfc: 'EMP020202BBB', businessName: 'Empresa B SA de CV', name: 'Empresa B' }
      ])

    mockCfdiFindMany.mockResolvedValueOnce([])
    mockReverseRelatedFindMany.mockResolvedValueOnce([])

    const summary = await getEmployeeAnnualSummary({
      context,
      year: 2026
    })

    // Verifica que la consulta obligue organizationId + receptor RFC del contexto
    expect(mockPayrollFindMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-123',
          receptor: {
            is: {
              rfc: {
                equals: 'PEPJ850101ABC',
                mode: 'insensitive'
              }
            }
          }
        })
      })
    )

    expect(summary.year).toBe(2026)
    expect(summary.vigentesCount).toBe(1)
    expect(summary.canceladosCount).toBe(1)
    expect(summary.pendingCount).toBe(1)
    expect(summary.totalPercepcionesGravadas).toBe(9000)
    expect(summary.totalPercepcionesExentas).toBe(1000)
    expect(summary.totalPercepciones).toBe(10000)
    expect(summary.totalIsrRetenido).toBe(1200)
    expect(summary.totalOtrasDeducciones).toBe(300)
    expect(summary.totalDeducciones).toBe(1500)
    expect(summary.totalSubsidioCausado).toBe(200)
    expect(summary.totalNetoRecibido).toBe(8700)
    expect(summary.companies).toHaveLength(2)
  })
})

describe('employee-portal :: plantilla PDF TemplateNomina (RMF 2.7.1.7 y cancelación)', () => {
  const sampleCfdiData = {
    'cfdi:Comprobante': {
      '@_Version': '4.0',
      '@_Serie': 'NOM',
      '@_Folio': '1042',
      '@_Fecha': '2026-03-15T12:00:00',
      '@_NoCertificado': '00001000000500000001',
      '@_LugarExpedicion': '06600',
      '@_SubTotal': '10000.00',
      '@_Descuento': '1500.00',
      '@_Total': '8500.00',
      '@_MetodoPago': 'PUE',
      '@_FormaPago': '99',
      'cfdi:Emisor': {
        '@_Rfc': 'EMP010101AAA',
        '@_Nombre': 'EMPRESA EJEMPLO SA DE CV',
        '@_RegimenFiscal': '601'
      },
      'cfdi:Receptor': {
        '@_Rfc': 'PEPJ850101ABC',
        '@_Nombre': 'JUAN PEREZ',
        '@_RegimenFiscalReceptor': '605',
        '@_DomicilioFiscalReceptor': '06600',
        '@_UsoCFDI': 'CN01'
      },
      'cfdi:Conceptos': {
        'cfdi:Concepto': {
          '@_ClaveProdServ': '84111505',
          '@_Cantidad': '1',
          '@_ClaveUnidad': 'ACT',
          '@_Descripcion': 'Pago de nómina',
          '@_ValorUnitario': '10000.00',
          '@_Importe': '10000.00',
          '@_Descuento': '1500.00'
        }
      },
      'cfdi:Complemento': {
        'tfd:TimbreFiscalDigital': {
          '@_Version': '1.1',
          '@_UUID': '11111111-1111-4111-8111-111111111111',
          '@_FechaTimbrado': '2026-03-15T12:01:00',
          '@_RfcProvCertif': 'SAT970701NN3',
          '@_NoCertificadoSAT': '00001000000500000002',
          '@_SelloCFD': 'SELLO_CFD_BASE64',
          '@_SelloSAT': 'SELLO_SAT_BASE64'
        },
        'nomina12:Nomina': {
          '@_Version': '1.2',
          '@_TipoNomina': 'O',
          '@_FechaPago': '2026-03-15',
          '@_FechaInicialPago': '2026-03-01',
          '@_FechaFinalPago': '2026-03-15',
          '@_NumDiasPagados': '15',
          'nomina12:Receptor': {
            '@_Curp': 'PEPJ850101HDFRZN01',
            '@_TipoRegimen': '02',
            '@_NumEmpleado': '1001',
            '@_PeriodicidadPago': '04',
            '@_TipoContrato': '01',
            '@_TipoJornada': '01'
          },
          'nomina12:Percepciones': {
            'nomina12:Percepcion': [
              {
                '@_TipoPercepcion': '019',
                '@_Clave': '019',
                '@_Concepto': 'Horas extra',
                '@_ImporteGravado': '500.00',
                '@_ImporteExento': '500.00',
                'nomina12:HorasExtra': {
                  '@_Dias': '2',
                  '@_TipoHoras': '01',
                  '@_HorasExtra': '4',
                  '@_ImportePagado': '1000.00'
                }
              }
            ]
          },
          'nomina12:Deducciones': {
            'nomina12:Deduccion': {
              '@_TipoDeduccion': '002',
              '@_Clave': '002',
              '@_Concepto': 'ISR',
              '@_Importe': '1500.00'
            }
          }
        }
      }
    }
  }

  it('renderiza campos RMF 2.7.1.7, título interpolado y horas extra anidadas en Percepcion', () => {
    const html = generateTemplateNominaHtml({
      cfdiData: sampleCfdiData,
      qrCodeDataUrl: 'data:image/png;base64,QR_MOCK',
      isCancelled: false
    })

    expect(html).toContain('<title>Recibo de Nómina NOM1042</title>')
    expect(html).not.toContain('${')
    expect(html).toContain('605')
    expect(html).toContain('06600')
    expect(html).toContain('O - Ordinaria')
    expect(html).toContain('HORAS EXTRA')
    expect(html).toContain('Este documento es una representación impresa de un CFDI')
    expect(html).not.toContain('COMPROBANTE CANCELADO ANTE EL SAT')
  })

  it('muestra marca de agua, banner de cancelación, UUID sustituto y CFDI relacionados 04 cuando está cancelado', () => {
    const html = generateTemplateNominaHtml({
      cfdiData: sampleCfdiData,
      qrCodeDataUrl: 'data:image/png;base64,QR_MOCK',
      isCancelled: true,
      cancellationInfo: {
        satStatus: 'CANCELADO',
        cancellationDate: '2026-03-20',
        cancellationReason: '01 - Comprobante emitido con errores con relación',
        substitutedByUuid: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
        substitutesUuids: ['BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB']
      }
    })

    expect(html).toContain('<div class="watermark">CANCELADO</div>')
    expect(html).toContain('COMPROBANTE CANCELADO ANTE EL SAT')
    expect(html).toContain('AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA')
    expect(html).toContain('01 - Comprobante emitido con errores con relación')
    expect(html).toContain('CFDI Relacionados:')
    expect(html).toContain('BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB')
  })
})

describe('employee-portal :: exportación nativa Excel (.xlsx)', () => {
  it('genera un .xlsx válido con XML sin errores y fórmulas SUMIF para VIGENTE y CANCELADO', async () => {
    const baseItem: EmployeeReceiptListItem = {
      id: 'pr-1',
      uuid: '11111111-1111-4111-8111-111111111111',
      fechaPago: '2026-03-15',
      fechaInicialPago: '2026-03-01',
      fechaFinalPago: '2026-03-15',
      fechaEmision: '2026-03-15T12:00:00.000Z',
      numDiasPagados: 15,
      tipoNomina: 'O',
      tipoNominaLabel: 'Ordinaria',
      companyId: 'comp-a',
      issuerRfc: 'EMP010101AAA',
      issuerName: 'Empresa A SA de CV',
      series: 'NOM',
      folio: '101',
      totalPercepciones: 10000,
      totalPercepcionesGravadas: 9000,
      totalPercepcionesExentas: 1000,
      totalDeducciones: 1500,
      isrRetenido: 1200,
      otrasDeducciones: 300,
      totalOtrosPagos: 200,
      subsidioCausado: 200,
      neto: 8700,
      satStatus: 'VIGENTE',
      satStatusLabel: 'Vigente ante el SAT',
      isCancelled: false,
      cancellationDate: null,
      cancellationReasonCode: null,
      cancellationReasonLabel: null,
      substitutedByUuid: null,
      substitutedByStatus: null,
      substitutesUuids: []
    }

    const cancelledItem: EmployeeReceiptListItem = {
      ...baseItem,
      id: 'pr-2',
      uuid: '22222222-2222-4222-8222-222222222222',
      folio: '100',
      satStatus: 'CANCELADO',
      satStatusLabel: 'Cancelado ante el SAT',
      isCancelled: true,
      neto: 40000
    }

    const bytes = await buildEmployeeReceiptsXlsx({
      employee: {
        name: 'Juan Perez',
        email: 'juan.perez@miempresa.com',
        rfc: 'PEPJ850101ABC',
        organizationName: 'Grupo Ejemplo'
      },
      periodLabel: 'Ejercicio 2026',
      receipts: [baseItem, cancelledItem]
    })

    const zip = await JSZip.loadAsync(bytes)
    for (const fileName of Object.keys(zip.files)) {
      if (zip.files[fileName].dir) continue
      const xml = await zip.files[fileName].async('string')
      expect(XMLValidator.validate(xml)).toBe(true)
    }

    const contentTypesXml = await zip.files['[Content_Types].xml'].async('string')
    expect(contentTypesXml).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'
    )

    const sheetXml = await zip.files['xl/worksheets/sheet1.xml'].async('string')
    expect(sheetXml).toContain('11111111-1111-4111-8111-111111111111')
    expect(sheetXml).toContain('22222222-2222-4222-8222-222222222222')
    expect(sheetXml).toContain('SUMIF($I$7:$I$8,&quot;VIGENTE&quot;,J7:J8)')
    expect(sheetXml).toContain('SUMIF($I$7:$I$8,&quot;CANCELADO&quot;,J7:J8)')
  })
})
