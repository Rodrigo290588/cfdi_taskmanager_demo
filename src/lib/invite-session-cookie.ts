import type { NextResponse } from 'next/server'
import * as crypto from 'node:crypto'
import { SignJWT } from 'jose'
import { getAuthSecretOrThrow } from '@/lib/security'

export const INVITE_SESSION_COOKIE_NAME = 'invite_session'

const HKDF_SALT = 'invite-session-v1'
const HKDF_INFO = 'invite-session-cookie-v1'

export function deriveInviteSessionHmacKey(secret: Uint8Array): Uint8Array {
  const ikm = Buffer.from(secret)
  const saltBuf = Buffer.from(HKDF_SALT, 'utf8')
  const prk = crypto.createHmac('sha256', saltBuf).update(ikm).digest()
  const info = Buffer.from(HKDF_INFO, 'utf8')
  const okm = crypto.createHmac('sha256', prk).update(info).digest()
  return new Uint8Array(okm)
}

export function signInviteSessionCookieValue(rawToken: string, key: Uint8Array): string {
  const hmac = crypto.createHmac('sha256', Buffer.from(key))
  hmac.update(rawToken)
  const sig = hmac.digest('base64url')
  return rawToken + '.' + sig
}

export function verifyAndStripInviteSessionCookieSig(signed: string, key: Uint8Array): string | null {
  const lastDot = signed.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === signed.length - 1) return null
  const raw = signed.slice(0, lastDot)
  const sigExpected = signed.slice(lastDot + 1)
  const hmac = crypto.createHmac('sha256', Buffer.from(key))
  hmac.update(raw)
  const sigActual = hmac.digest('base64url')
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sigExpected), Buffer.from(sigActual))) return null
  } catch {
    return null
  }
  return raw
}

export async function createInviteSessionToken(userId: string, memberId: string): Promise<string> {
  const secret = getAuthSecretOrThrow()
  const jti = crypto.randomUUID()
  const sessionTokenUnsigned = await new SignJWT({ userId, memberId, jti })
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret)

  const hmacKey = deriveInviteSessionHmacKey(secret)
  return signInviteSessionCookieValue(sessionTokenUnsigned, hmacKey)
}

export function setInviteSessionCookie(response: NextResponse, signedToken: string): void {
  response.cookies.set({
    name: INVITE_SESSION_COOKIE_NAME,
    value: signedToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 60 * 10,
    priority: 'high'
  })
}
