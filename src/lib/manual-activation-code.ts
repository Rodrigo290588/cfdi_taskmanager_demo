import * as crypto from 'node:crypto'
import { getAuthSecretOrThrow } from '@/lib/security'

export const MANUAL_ACTIVATION_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'
export const MANUAL_ACTIVATION_CODE_LENGTH = 16
export const MANUAL_ACTIVATION_CODE_TTL_MINUTES = 30
export const MANUAL_ACTIVATION_CODE_TTL_MS = MANUAL_ACTIVATION_CODE_TTL_MINUTES * 60 * 1000
export const MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS = 5

const HKDF_SALT = 'manual-activation-code-v1'
const HKDF_INFO = 'member-activation-hmac-v1'
const ALLOWED_CHAR_SET = new Set(MANUAL_ACTIVATION_CODE_ALPHABET.split(''))
const SHA256_HEX_RE = /^[a-f0-9]{64}$/

function deriveManualActivationHmacKey(secret: Uint8Array): Buffer {
  const ikm = Buffer.from(secret)
  const prk = crypto.createHmac('sha256', Buffer.from(HKDF_SALT, 'utf8')).update(ikm).digest()
  return crypto.createHmac('sha256', prk).update(Buffer.from(HKDF_INFO, 'utf8')).digest()
}

export function normalizeManualActivationCode(input: string): string {
  return String(input || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .trim()
}

export function formatManualActivationCode(raw: string): string {
  const normalized = normalizeManualActivationCode(raw)
  const groups: string[] = []
  for (let i = 0; i < normalized.length; i += 4) {
    groups.push(normalized.slice(i, i + 4))
  }
  return groups.join('-')
}

export function isValidManualActivationCodeFormat(input: string): boolean {
  const normalized = normalizeManualActivationCode(input)
  if (normalized.length !== MANUAL_ACTIVATION_CODE_LENGTH) {
    return false
  }
  for (const ch of normalized) {
    if (!ALLOWED_CHAR_SET.has(ch)) {
      return false
    }
  }
  return true
}

export function generateManualActivationCode(): string {
  let raw = ''
  for (let i = 0; i < MANUAL_ACTIVATION_CODE_LENGTH; i++) {
    const idx = crypto.randomInt(0, MANUAL_ACTIVATION_CODE_ALPHABET.length)
    raw += MANUAL_ACTIVATION_CODE_ALPHABET[idx]
  }
  return formatManualActivationCode(raw)
}

export function hashManualActivationCode(params: {
  code: string
  memberId: string
  email: string
  secret?: Uint8Array
}): string {
  const normalizedCode = normalizeManualActivationCode(params.code)
  const normalizedEmail = params.email.trim().toLowerCase()
  const key = deriveManualActivationHmacKey(params.secret ?? getAuthSecretOrThrow())
  return crypto
    .createHmac('sha256', key)
    .update(`${params.memberId}:${normalizedEmail}:${normalizedCode}`, 'utf8')
    .digest('hex')
}

export function verifyManualActivationCode(params: {
  code: string
  expectedHash: string
  memberId: string
  email: string
  secret?: Uint8Array
}): boolean {
  if (!isValidManualActivationCodeFormat(params.code)) {
    return false
  }
  const normalizedExpected = String(params.expectedHash || '').trim().toLowerCase()
  if (!SHA256_HEX_RE.test(normalizedExpected)) {
    return false
  }
  const actualHash = hashManualActivationCode(params)
  try {
    return crypto.timingSafeEqual(
      Buffer.from(actualHash, 'hex'),
      Buffer.from(normalizedExpected, 'hex')
    )
  } catch {
    return false
  }
}

export function getManualActivationExpiresAt(
  ttlMinutes = MANUAL_ACTIVATION_CODE_TTL_MINUTES,
  nowMs = Date.now()
): Date {
  return new Date(nowMs + ttlMinutes * 60 * 1000)
}
