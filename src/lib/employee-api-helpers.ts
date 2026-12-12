import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { resolveEmployeeContext, type EmployeeContext } from '@/lib/employee-context'
import { rateLimitByUserId, RateLimitError } from '@/lib/rate-limit'
import { SAT_SECURITY_HEADERS, safeErrSummarySat } from '@/lib/sat-gate-helpers'

export function buildEmployeeHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers()
  for (const [key, val] of Object.entries(SAT_SECURITY_HEADERS)) {
    headers.set(key, val)
  }
  headers.set('Cache-Control', 'no-store, private, no-cache, max-age=0')
  headers.set('Pragma', 'no-cache')
  if (extra) {
    for (const [key, val] of Object.entries(extra)) {
      headers.set(key, val)
    }
  }
  return headers
}

export async function authorizeEmployeeRequest(opts: {
  rateLimitKey: string
  limit: number
  windowMs?: number
  orgId?: string | null
}): Promise<
  | { ok: true; context: EmployeeContext; headers: Headers }
  | { ok: false; response: NextResponse }
> {
  const headers = buildEmployeeHeaders()
  const session = await auth()

  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'No autorizado' }, { status: 401, headers })
    }
  }

  rateLimitByUserId({
    userId: session.user.id,
    key: opts.rateLimitKey,
    limit: opts.limit,
    windowMs: opts.windowMs ?? 60_000
  })

  const resolved = await resolveEmployeeContext(session.user.id, opts.orgId)
  if (!resolved.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: resolved.error },
        { status: resolved.status, headers }
      )
    }
  }

  return { ok: true, context: resolved.context, headers }
}

export function handleEmployeeApiError(error: unknown, headers: Headers): NextResponse {
  if (error instanceof RateLimitError) {
    const retrySec = Math.max(1, Math.ceil(error.retryAfterMs / 1000))
    headers.set('Retry-After', String(retrySec))
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode, headers }
    )
  }

  if (error instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: 'Parámetros inválidos',
        details: error.issues.map(issue => ({
          field: issue.path.join('.'),
          message: issue.message
        }))
      },
      { status: 400, headers }
    )
  }

  const safe = safeErrSummarySat(error)
  console.error('[api/employee]', safe.name, safe.incidentFingerprint)
  return NextResponse.json(
    { error: safe.message, incidentFingerprint: safe.incidentFingerprint },
    { status: 500, headers }
  )
}
