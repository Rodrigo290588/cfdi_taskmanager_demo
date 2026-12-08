/**
 * @jest-environment node
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    auditLog: {
      create: jest.fn((args: unknown) => Promise.resolve(args))
    },
    organization: {
      findUnique: jest.fn(async () => null)
    }
  }
}))

import { prisma } from '@/lib/prisma'
import { createAuditEntry } from '@/lib/audit'
import { sendInvitationEmail } from '@/lib/mail'
import {
  MANUAL_ACTIVATION_CODE_ALPHABET,
  MANUAL_ACTIVATION_CODE_LENGTH,
  MANUAL_ACTIVATION_CODE_TTL_MS,
  formatManualActivationCode,
  generateManualActivationCode,
  getManualActivationExpiresAt,
  hashManualActivationCode,
  isValidManualActivationCodeFormat,
  normalizeManualActivationCode,
  verifyManualActivationCode
} from '@/lib/manual-activation-code'

const TEST_SECRET = new TextEncoder().encode('unit-test-secret-key-for-manual-activation-code-at-least-64-chars!!')
const mockAuditCreate = prisma.auditLog.create as jest.Mock

describe('manual-activation-code :: crypto and formatting', () => {
  beforeEach(() => {
    mockAuditCreate.mockClear()
    process.env.AUTH_SECRET = 'unit-test-secret-key-for-manual-activation-code-at-least-64-chars!!'
  })

  it('generates codes in XXXX-XXXX-XXXX-XXXX format using unambiguous alphabet', () => {
    const allowedChars = new Set(MANUAL_ACTIVATION_CODE_ALPHABET.split(''))
    const generated = new Set<string>()

    for (let i = 0; i < 50; i++) {
      const code = generateManualActivationCode()
      expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
      const normalized = normalizeManualActivationCode(code)
      expect(normalized).toHaveLength(MANUAL_ACTIVATION_CODE_LENGTH)
      for (const ch of normalized) {
        expect(allowedChars.has(ch)).toBe(true)
        expect(['0', 'O', '1', 'I', 'L', 'U']).not.toContain(ch)
      }
      generated.add(code)
    }

    expect(generated.size).toBe(50)
  })

  it('normalizes lowercase, spaces, and dashes and validates format strictly', () => {
    const raw = '  ab23 - cd45 ef67 - gh89 '
    expect(normalizeManualActivationCode(raw)).toBe('AB23CD45EF67GH89')
    expect(formatManualActivationCode('ab23cd45ef67gh89')).toBe('AB23-CD45-EF67-GH89')
    expect(isValidManualActivationCodeFormat('ab23cd45ef67gh89')).toBe(true)

    expect(isValidManualActivationCodeFormat('AB23-CD45-EF67')).toBe(false)
    expect(isValidManualActivationCodeFormat('OB23-CD45-EF67-GH89')).toBe(false)
    expect(isValidManualActivationCodeFormat('0B23-CD45-EF67-GH89')).toBe(false)
    expect(isValidManualActivationCodeFormat('1B23-CD45-EF67-GH89')).toBe(false)
    expect(isValidManualActivationCodeFormat('IB23-CD45-EF67-GH89')).toBe(false)
    expect(isValidManualActivationCodeFormat('LB23-CD45-EF67-GH89')).toBe(false)
    expect(isValidManualActivationCodeFormat('AB23-CD45-EF67-GH8!')).toBe(false)
  })

  it('hashes deterministically and verifies in constant time bound to memberId and email', () => {
    const code = generateManualActivationCode()
    const hash = hashManualActivationCode({
      code,
      memberId: 'mem_123',
      email: 'Usuario@Empresa.MX',
      secret: TEST_SECRET
    })

    expect(hash).toMatch(/^[a-f0-9]{64}$/)

    expect(
      verifyManualActivationCode({
        code: normalizeManualActivationCode(code).toLowerCase(),
        expectedHash: hash,
        memberId: 'mem_123',
        email: 'usuario@empresa.mx',
        secret: TEST_SECRET
      })
    ).toBe(true)

    expect(
      verifyManualActivationCode({
        code,
        expectedHash: hash,
        memberId: 'mem_other',
        email: 'usuario@empresa.mx',
        secret: TEST_SECRET
      })
    ).toBe(false)

    expect(
      verifyManualActivationCode({
        code,
        expectedHash: hash,
        memberId: 'mem_123',
        email: 'otro@empresa.mx',
        secret: TEST_SECRET
      })
    ).toBe(false)

    expect(
      verifyManualActivationCode({
        code,
        expectedHash: hash,
        memberId: 'mem_123',
        email: 'usuario@empresa.mx',
        secret: new TextEncoder().encode('different-secret-key-with-more-than-32-characters-length!')
      })
    ).toBe(false)

    expect(
      verifyManualActivationCode({
        code,
        expectedHash: 'not-a-valid-sha256-hex',
        memberId: 'mem_123',
        email: 'usuario@empresa.mx',
        secret: TEST_SECRET
      })
    ).toBe(false)
  })

  it('computes expiration timestamp defaulting to 30 minutes', () => {
    const baseNow = 1_700_000_000_000
    expect(getManualActivationExpiresAt(undefined, baseNow).getTime()).toBe(
      baseNow + MANUAL_ACTIVATION_CODE_TTL_MS
    )
    expect(getManualActivationExpiresAt(15, baseNow).getTime()).toBe(
      baseNow + 15 * 60 * 1000
    )
  })
})

describe('manual-activation-code :: audit redaction and mail fallback guard', () => {
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv }
    mockAuditCreate.mockClear()
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('redacts activationCode, activation_code, and activationCodeHash in createAuditEntry', async () => {
    await createAuditEntry({
      tableName: 'members',
      recordId: 'mem_1',
      action: 'CREATE',
      userId: 'usr_admin',
      userEmail: 'admin@empresa.mx',
      description: 'Alta manual',
      newValues: {
        activationCode: 'ABCD-EFGH-JKMN-PQRS',
        activation_code: 'ABCD-EFGH-JKMN-PQRS',
        activationCodeHash: 'a'.repeat(64),
        activationMode: 'MANUAL_CODE'
      }
    })

    const saved = mockAuditCreate.mock.calls[0][0].data.newValues
    expect(saved.activationCode).toBe('[REDACTED]')
    expect(saved.activation_code).toBe('[REDACTED]')
    expect(saved.activationCodeHash).toBe('[REDACTED]')
    expect(saved.activationMode).toBe('MANUAL_CODE')
  })

  it('blocks Ethereal fallback when DISABLE_ETHEREAL_FALLBACK=true and no SMTP is configured', async () => {
    delete process.env.SMTP_HOST
    delete process.env.SMTP_PORT
    delete process.env.SMTP_USER
    delete process.env.SMTP_PASS
    process.env.DISABLE_ETHEREAL_FALLBACK = 'true'

    const mailResult = await sendInvitationEmail({
      to: 'user@empresa.mx',
      name: 'Usuario',
      invitationToken: 'token-123456',
      organizationName: 'Org Demo',
      organizationId: 'org_1'
    })

    expect(mailResult.success).toBe(false)
    expect((mailResult.error as Error)?.message).toMatch(/No existe configuración SMTP autorizada/)
  })
})
