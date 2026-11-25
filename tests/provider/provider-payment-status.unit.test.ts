import {
  PROVIDER_PAYMENT_DISPLAY_STATUS_VALUES,
  normalizeProviderPaymentStatus,
  resolveProviderAutomaticPaymentStatus,
  resolveProviderPaymentState,
  summarizeProviderPaymentLinks
} from '@/lib/provider-payment-status'

describe('provider payment status resolver', () => {
  it.each([
    { paymentMethod: 'PUE', total: 116, totalPaid: 0, expected: 'Pagado' },
    { paymentMethod: 'PPD', total: 116, totalPaid: 0, expected: 'Pendiente' },
    { paymentMethod: 'PPD', total: 116, totalPaid: 50, expected: 'Parcialmente cobrado' },
    { paymentMethod: 'PPD', total: 116, totalPaid: 116, expected: 'Pagado' },
    { paymentMethod: 'PPD', total: 116, totalPaid: 115.995, expected: 'Pagado' }
  ] as const)('resuelve $paymentMethod con total pagado $totalPaid como $expected', ({ paymentMethod, total, totalPaid, expected }) => {
    expect(resolveProviderAutomaticPaymentStatus({ paymentMethod, total, totalPaid })).toBe(expected)
  })

  it.each([
    ['INICIAL', 'Inicial'],
    ['EN_PROCESO', 'En proceso'],
    ['PAGADO', 'Pagado'],
    ['COMPLETO', 'Completo']
  ] as const)('prioriza el estatus manual %s y expone la etiqueta %s', (manualStatus, expected) => {
    const result = resolveProviderPaymentState({
      manualStatus,
      manualPaymentDate: '2026-11-21T00:00:00.000Z',
      automaticStatus: 'Pendiente',
      automaticPaymentDate: ''
    })

    expect(result).toMatchObject({
      status: expected,
      source: 'manual',
      manualStatus
    })
    expect(result.paymentDate).toBe('2026-11-21T00:00:00.000Z')
  })

  it('usa el cálculo automático cuando el estatus manual es inválido', () => {
    const result = resolveProviderPaymentState({
      manualStatus: 'CERRADO',
      manualPaymentDate: null,
      automaticStatus: 'Parcialmente cobrado',
      automaticPaymentDate: '2026-11-20T00:00:00.000Z'
    })

    expect(result).toEqual({
      status: 'Parcialmente cobrado',
      paymentDate: '2026-11-20T00:00:00.000Z',
      source: 'automatic',
      manualStatus: null
    })
  })

  it('limita los valores mostrables a los seis estatus de negocio', () => {
    expect(PROVIDER_PAYMENT_DISPLAY_STATUS_VALUES).toEqual([
      'Pendiente',
      'Parcialmente cobrado',
      'Pagado',
      'Inicial',
      'En proceso',
      'Completo'
    ])
    expect(normalizeProviderPaymentStatus('en_proceso')).toBe('EN_PROCESO')
    expect(normalizeProviderPaymentStatus('DESCONOCIDO')).toBeNull()
  })

  it('acumula sólo los REP relacionados con los CFDI solicitados', () => {
    const totals = summarizeProviderPaymentLinks({
      relatedInvoiceUuids: new Set(['FACTURA-001']),
      paymentLinksJsonValues: [[
        {
          relatedUuid: 'factura-001',
          montoPagado: '50.00',
          equivalenciaDR: '1',
          paymentDate: '2026-01-10T00:00:00.000Z'
        },
        {
          relatedUuid: 'FACTURA-001',
          montoPagado: 25,
          equivalenciaDR: 2,
          paymentDate: '2026-01-15T00:00:00.000Z'
        },
        {
          relatedUuid: 'OTRA-FACTURA',
          montoPagado: 500,
          paymentDate: '2026-01-20T00:00:00.000Z'
        }
      ]]
    })

    expect(totals.get('FACTURA-001')).toEqual({
      totalPaid: 100,
      latestPaymentDate: '2026-01-15T00:00:00.000Z'
    })
  })
})
