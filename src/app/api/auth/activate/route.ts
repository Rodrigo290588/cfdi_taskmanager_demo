import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { createAuditEntry } from '@/lib/audit'
import { createInviteSessionToken, setInviteSessionCookie } from '@/lib/invite-session-cookie'
import {
  MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS,
  verifyManualActivationCode
} from '@/lib/manual-activation-code'
import { enforceAuthRateLimit } from '@/lib/rate-limit'
import { SAT_SECURITY_HEADERS, safeErrSummarySat } from '@/lib/sat-gate-helpers'
import { getPublicHostsAllowlist, getRealClientIp } from '@/lib/security'
import { updateTenantProgress } from '@/lib/tenant'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const bodySizeLimit = '16kb'
export const maxDuration = 15

const MAX_BODY_BYTES = 16 * 1024
const BASE_MIN_RESP_MS = 120
const GENERIC_ERROR = 'El correo o el código de activación no son válidos o han expirado.'

const activateSchema = z.object({
  email: z.string().trim().email('Correo electrónico inválido').max(254),
  code: z.string().trim().min(8, 'Formato de código inválido').max(64)
}).strict()

function buildHeaders(): Headers {
  const headers = new Headers()
  Object.entries(SAT_SECURITY_HEADERS).forEach(([k, v]) => headers.set(k, v))
  headers.set('Cache-Control', 'no-store, private, no-cache, max-age=0')
  headers.set('Pragma', 'no-cache')
  return headers
}

function checkOriginOrReferer(headers: Headers): boolean {
  const allowlist = getPublicHostsAllowlist()
  const origin = headers.get('origin')
  if (origin) {
    try {
      const u = new URL(origin)
      return allowlist.has(u.host.toLowerCase())
    } catch {
      return false
    }
  }
  const referer = headers.get('referer')
  if (referer) {
    try {
      const u = new URL(referer)
      return allowlist.has(u.host.toLowerCase())
    } catch {
      return false
    }
  }
  const host = headers.get('host')?.trim().toLowerCase()
  return Boolean(host && allowlist.has(host))
}

async function enforceMinResponseTime(startTs: number): Promise<void> {
  const delta = Date.now() - startTs
  if (delta < BASE_MIN_RESP_MS) {
    await new Promise<void>(resolve => setTimeout(resolve, BASE_MIN_RESP_MS - delta))
  }
}

async function parseAndValidateBody(request: NextRequest, baseHeaders: Headers): Promise<{
  data?: z.infer<typeof activateSchema>
  errorResponse?: NextResponse
}> {
  const contentLenRaw = request.headers.get('content-length')
  const contentLen = contentLenRaw ? Number.parseInt(contentLenRaw, 10) : Number.NaN
  if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
    return { errorResponse: NextResponse.json({ error: 'Payload excede tamaño permitido' }, { status: 413, headers: baseHeaders }) }
  }

  const rawBuf = await request.arrayBuffer()
  if (rawBuf.byteLength > MAX_BODY_BYTES) {
    return { errorResponse: NextResponse.json({ error: 'Payload excede tamaño permitido' }, { status: 413, headers: baseHeaders }) }
  }

  let parsedJson: unknown
  try {
    const rawText = Buffer.from(rawBuf).toString('utf8')
    parsedJson = rawText.trim() === '' ? {} : JSON.parse(rawText)
  } catch {
    return { errorResponse: NextResponse.json({ error: 'Payload JSON inválido' }, { status: 400, headers: baseHeaders }) }
  }

  const parsed = activateSchema.safeParse(parsedJson)
  if (!parsed.success) {
    return { errorResponse: NextResponse.json({ error: 'Datos de activación inválidos' }, { status: 400, headers: baseHeaders }) }
  }

  return { data: parsed.data }
}

async function recordFailedAttempt(params: {
  memberId: string
  userId: string
  email: string
  organizationId: string
  ip: string
  userAgent: string | null
}) {
  const lockState = await prisma.$transaction(async tx => {
    const updated = await tx.member.updateMany({
      where: {
        id: params.memberId,
        status: { in: ['PENDING', 'ONBOARDING'] },
        activationMode: 'MANUAL_CODE',
        activationCodeHash: { not: null }
      },
      data: {
        activationCodeAttempts: { increment: 1 }
      }
    })

    if (updated.count === 0) {
      return { attempts: 0, locked: false }
    }

    const current = await tx.member.findUnique({
      where: { id: params.memberId },
      select: { activationCodeAttempts: true }
    })

    const attempts = current?.activationCodeAttempts ?? 0
    const locked = attempts >= MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS
    if (locked) {
      await tx.member.update({
        where: { id: params.memberId },
        data: {
          activationCodeHash: null,
          activationCodeExpiresAt: null
        }
      })
    }

    return { attempts, locked }
  })

  await createAuditEntry({
    tableName: 'members',
    recordId: params.memberId,
    action: 'UPDATE',
    userId: params.userId,
    userEmail: params.email,
    ipAddress: params.ip,
    userAgent: params.userAgent,
    description: lockState.locked
      ? 'Bloqueo de código de activación manual tras alcanzar el límite de intentos fallidos'
      : 'Intento fallido de activación manual con código inválido',
    newValues: {
      organizationId: params.organizationId,
      activationMode: 'MANUAL_CODE',
      event: lockState.locked ? 'ACTIVATE_LOCKED' : 'ACTIVATE_FAILED',
      attempts: lockState.attempts
    }
  }).catch(() => {})
}

export async function POST(request: NextRequest) {
  const startTs = Date.now()
  const baseHeaders = buildHeaders()

  try {
    const ip = getRealClientIp(request.headers)
    const userAgent = request.headers.get('user-agent')

    if (!checkOriginOrReferer(request.headers)) {
      console.warn('[auth:activate] CSRF origin/referer mismatch ip=' + ip.slice(0, 32))
      return NextResponse.json(
        { error: 'Solicitud no autorizada (CSRF).' },
        { status: 403, headers: baseHeaders }
      )
    }

    const { data, errorResponse } = await parseAndValidateBody(request, baseHeaders)
    if (errorResponse || !data) {
      return errorResponse as NextResponse
    }

    const normalizedEmail = data.email.trim().toLowerCase()

    const rlIp = await enforceAuthRateLimit(ip, 'manualActivateIp')
    if (!rlIp.success) {
      const retrySec = Math.max(1, Math.ceil((rlIp.retryAfterMs || 60_000) / 1000))
      baseHeaders.set('Retry-After', String(retrySec))
      return NextResponse.json(
        { error: 'Demasiados intentos. Intenta nuevamente más tarde.' },
        { status: 429, headers: baseHeaders }
      )
    }

    const rlEmail = await enforceAuthRateLimit(normalizedEmail, 'manualActivateEmail')
    if (!rlEmail.success) {
      const retrySec = Math.max(1, Math.ceil((rlEmail.retryAfterMs || 60_000) / 1000))
      baseHeaders.set('Retry-After', String(retrySec))
      return NextResponse.json(
        { error: 'Demasiados intentos. Intenta nuevamente más tarde.' },
        { status: 429, headers: baseHeaders }
      )
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        email: true,
        password: true,
        emailVerified: true,
        memberships: {
          where: {
            status: { in: ['PENDING', 'ONBOARDING'] },
            activationMode: 'MANUAL_CODE',
            activationCodeHash: { not: null }
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            organizationId: true,
            activationCodeHash: true,
            activationCodeExpiresAt: true,
            activationCodeAttempts: true
          }
        }
      }
    })

    if (!user || user.memberships.length === 0) {
      await enforceMinResponseTime(startTs)
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: baseHeaders }
      )
    }

    const now = new Date()
    const validCandidates = user.memberships.filter(m =>
      Boolean(m.activationCodeHash) &&
      Boolean(m.activationCodeExpiresAt && m.activationCodeExpiresAt > now) &&
      m.activationCodeAttempts < MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS
    )

    const matched = validCandidates.find(candidate =>
      verifyManualActivationCode({
        code: data.code,
        expectedHash: candidate.activationCodeHash as string,
        memberId: candidate.id,
        email: normalizedEmail
      })
    )

    if (!matched) {
      const activeTarget = validCandidates[0]
      if (activeTarget) {
        await recordFailedAttempt({
          memberId: activeTarget.id,
          userId: user.id,
          email: normalizedEmail,
          organizationId: activeTarget.organizationId,
          ip,
          userAgent
        })
      }
      await enforceMinResponseTime(startTs)
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: baseHeaders }
      )
    }

    const needsPassword = !user.password

    const consumed = await prisma.$transaction(async tx => {
      const updated = await tx.member.updateMany({
        where: {
          id: matched.id,
          status: { in: ['PENDING', 'ONBOARDING'] },
          activationMode: 'MANUAL_CODE',
          activationCodeHash: matched.activationCodeHash
        },
        data: needsPassword
          ? {
              status: 'PENDING',
              activationCodeHash: null,
              activationCodeExpiresAt: null,
              activationCodeAttempts: 0,
              invitationTokenHash: null,
              invitationExpiresAt: new Date(Date.now() + 15 * 60 * 1000)
            }
          : {
              status: 'APPROVED',
              activationCodeHash: null,
              activationCodeExpiresAt: null,
              activationCodeAttempts: 0,
              invitationTokenHash: null,
              invitationExpiresAt: null,
              approvedAt: new Date(),
              approvedBy: user.id
            }
      })

      if (updated.count === 0) {
        return false
      }

      if (!needsPassword && !user.emailVerified) {
        await tx.user.update({
          where: { id: user.id },
          data: { emailVerified: new Date() }
        })
      }

      return true
    })

    if (!consumed) {
      await enforceMinResponseTime(startTs)
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: baseHeaders }
      )
    }

    await createAuditEntry({
      tableName: 'members',
      recordId: matched.id,
      action: needsPassword ? 'UPDATE' : 'APPROVE',
      userId: user.id,
      userEmail: normalizedEmail,
      ipAddress: ip,
      userAgent,
      description: needsPassword
        ? 'Código de activación manual canjeado para completar registro de contraseña'
        : 'Membresía aprobada mediante código de activación manual',
      newValues: {
        organizationId: matched.organizationId,
        activationMode: 'MANUAL_CODE',
        event: needsPassword ? 'ACTIVATE_CODE_REDEEMED' : 'ACTIVATE_APPROVED_EXISTING_USER'
      }
    }).catch(() => {})

    if (!needsPassword) {
      await updateTenantProgress(matched.organizationId).catch(err => {
        console.error('[auth:activate] Error updating tenant progress:', err)
      })
      await enforceMinResponseTime(startTs)
      return NextResponse.json(
        {
          success: true,
          nextStep: 'SIGN_IN',
          redirect: '/auth/signin'
        },
        { headers: baseHeaders }
      )
    }

    const sessionTokenSigned = await createInviteSessionToken(user.id, matched.id)
    const response = NextResponse.json(
      {
        success: true,
        nextStep: 'COMPLETE_REGISTRATION',
        redirect: '/auth/complete-registration'
      },
      { headers: baseHeaders }
    )
    setInviteSessionCookie(response, sessionTokenSigned)

    await enforceMinResponseTime(startTs)
    return response
  } catch (error) {
    const safe = safeErrSummarySat(error)
    console.error('[auth:activate] fatal err name=' + safe.name + ' fp=' + safe.incidentFingerprint)
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500, headers: baseHeaders }
    )
  }
}
