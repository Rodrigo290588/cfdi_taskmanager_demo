jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn()
  }
}))

jest.mock('@/lib/cfdi-complement-projection-storage', () => ({
  upsertProviderUploadedCfdiComplementProjection: jest.fn()
}))

jest.mock('@/lib/provider-received-cfdi-summary', () => ({
  syncProviderReceivedCfdiSummaryRecordChange: jest.fn()
}))

import { prisma } from '@/lib/prisma'
import { upsertProviderUploadedCfdiComplementProjection } from '@/lib/cfdi-complement-projection-storage'
import { syncProviderReceivedCfdiSummaryRecordChange } from '@/lib/provider-received-cfdi-summary'
import { persistProviderAcceptedCfdis } from '@/lib/provider-cfdi-storage'

let mockTransactionClient: {
  providerUploadedCfdi: { findUnique: jest.Mock }
  $executeRaw: jest.Mock
  $queryRaw: jest.Mock
}

describe('provider CFDI canonical persistence', () => {
  beforeEach(() => {
    const findUnique = jest.fn().mockResolvedValue(null)
    const executeRaw = jest.fn().mockResolvedValue(1)
    const queryRaw = jest.fn().mockResolvedValue([{ id: 'canonical-storage-id' }])
    mockTransactionClient = {
      providerUploadedCfdi: { findUnique },
      $executeRaw: executeRaw,
      $queryRaw: queryRaw
    }

    process.env.PROVIDER_CFDI_XML_ENCRYPTION_KEY = 'a'.repeat(64)
    process.env.PROVIDER_CFDI_XML_KEY_VERSION = 'v2'

    jest.mocked(upsertProviderUploadedCfdiComplementProjection).mockResolvedValue(undefined)
    jest.mocked(syncProviderReceivedCfdiSummaryRecordChange).mockResolvedValue(undefined)
    jest.mocked(prisma.$transaction).mockImplementation(async (callback) => callback(mockTransactionClient as never))
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('serializa el UUID y usa el identificador canónico devuelto por la base', async () => {
    await persistProviderAcceptedCfdis({
      records: [{
        fileName: 'recibido.xml',
        xmlContent: '<xml>contenido válido para cifrado</xml>',
        uuid: 'cfdi-uuid-001',
        providerRfc: 'AAA010101AAA',
        providerName: 'Proveedor demo',
        issuerRfc: 'AAA010101AAA',
        issuerName: 'Proveedor demo',
        receiverRfc: 'BBB010101BBB',
        receiverName: 'Empresa receptora',
        cfdiType: 'I',
        series: '',
        folio: '',
        paymentMethod: 'PPD',
        paymentForm: '99',
        issuerFiscalRegime: '601',
        hasResicoIsrRetention: false,
        hasObjetoImpTaxMismatch: false,
        objetoImpTaxMismatchReason: '',
        currency: 'MXN',
        subtotal: 100,
        transferredTaxesTotal: 16,
        withheldTaxesTotal: 0,
        discount: 0,
        total: 116,
        issuanceDate: '2026-01-01T00:00:00.000Z',
        certificationDate: '2026-01-01T00:00:00.000Z',
        validationAnexo20: 'OK',
        validationSat: 'OK',
        satCodigoEstatus: 'S',
        satEstado: 'Vigente',
        satEsCancelable: 'Cancelable sin aceptación',
        satEstatusCancelacion: '',
        satValidacionEFOS: ''
      }],
      context: {
        organizationId: 'org-001',
        memberId: 'member-001',
        providerRfc: 'AAA010101AAA',
        providerName: 'Proveedor demo',
        allowedCompanies: [{ id: 'company-001', rfc: 'BBB010101BBB' }]
      },
      uploadedByUserId: 'user-001'
    })

    expect(mockTransactionClient.$executeRaw).toHaveBeenCalledTimes(2)
    const lockQuery = mockTransactionClient.$executeRaw.mock.calls[0]?.[0] as { strings?: readonly string[] }
    expect(lockQuery.strings?.join('')).toContain('pg_advisory_xact_lock')
    expect(mockTransactionClient.$queryRaw).toHaveBeenCalledTimes(1)
    expect(jest.mocked(upsertProviderUploadedCfdiComplementProjection)).toHaveBeenCalledWith(expect.anything(), {
      providerUploadedCfdiId: 'canonical-storage-id',
      xmlContent: '<xml>contenido válido para cifrado</xml>'
    })
  })
})
