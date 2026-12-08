import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { canMemberUseManualActivation } from '@/lib/admin-roles'
import { createAuditEntry } from '@/lib/audit'
import { rateLimitByUserId, RateLimitError } from '@/lib/rate-limit'
import { SAT_SECURITY_HEADERS } from '@/lib/sat-gate-helpers'
import { getRealClientIp } from '@/lib/security'
import { ManualActivationError, regenerateManualActivationCode } from '@/lib/user-invitation-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const regenerateBodySchema = z.object({
  ttlMinutes: z.number().int().min(10).max(60).optional(),
  orgId: z.string().trim().optional()
}).strict()

function buildNoStoreHeaders(): Headers {
  const headers = new Headers()
  Object.entries(SAT_SECURITY_HEADERS).forEach(([k, v]) => headers.set(k, v))
  headers.set('Cache-Control', 'no-store, private, no-cache, max-age=0')
  headers.set('Pragma', 'no-cache')
  return headers
}

async function parseOptionalRegenerateBody(request: NextRequest) {
  const raw = await request.text()
  if (!raw || raw.trim() === '') {
    return regenerateBodySchema.parse({})
  }
  const parsedJson: unknown = JSON.parse(raw)
  return regenerateBodySchema.parse(parsedJson)
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const baseHeaders = buildNoStoreHeaders()

  try {
    const session = await auth()

    if (!session?.user) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 401, headers: baseHeaders }
      )
    }

    rateLimitByUserId({
      userId: session.user.id,
      key: 'admin-manual-activation-regenerate',
      limit: 15,
      windowMs: 60_000
    })

    let bodyData: z.infer<typeof regenerateBodySchema>
    try {
      bodyData = await parseOptionalRegenerateBody(request)
    } catch (parseErr) {
      if (parseErr instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Datos inválidos' },
          { status: 400, headers: baseHeaders }
        )
      }
      return NextResponse.json(
        { error: 'Payload JSON inválido' },
        { status: 400, headers: baseHeaders }
      )
    }

    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        status: 'APPROVED',
        ...(bodyData.orgId ? { organizationId: bodyData.orgId } : {})
      },
      include: {
        organization: true,
        customRole: {
          select: {
            canManageOrg: true,
            granularPermissions: true
          }
        }
      }
    })

    if (!membership) {
      return NextResponse.json(
        { error: 'No perteneces a ninguna organización' },
        { status: 404, headers: baseHeaders }
      )
    }

    const isOwner = membership.organization.ownerId === session.user.id
    const isAllowed = await canMemberUseManualActivation({
      organizationId: membership.organizationId,
      systemRole: session.user.systemRole as string | undefined,
      isOwner,
      membership: {
        role: membership.role,
        customRole: membership.customRole
      }
    })

    if (!isAllowed) {
      return NextResponse.json(
        { error: 'No tienes permisos para regenerar códigos de activación manual' },
        { status: 403, headers: baseHeaders }
      )
    }

    const { id: memberId } = await context.params

    const result = await regenerateManualActivationCode({
      organizationId: membership.organizationId,
      memberId,
      regeneratedByUserId: session.user.id,
      ttlMinutes: bodyData.ttlMinutes
    })

    await createAuditEntry({
      tableName: 'members',
      recordId: result.memberId,
      action: 'UPDATE',
      userId: session.user.id,
      userEmail: session.user.email,
      ipAddress: getRealClientIp(request.headers),
      userAgent: request.headers.get('user-agent'),
      description: 'Regeneración de código de activación manual',
      newValues: {
        targetUserId: result.userId,
        targetEmail: result.email,
        organizationId: membership.organizationId,
        activationMode: 'MANUAL_CODE',
        event: 'REGENERATE_CODE',
        expiresAt: result.expiresAt.toISOString()
      }
    }).catch(auditErr => {
      console.error('[admin/users/manual-activation/regenerate] audit error:', auditErr instanceof Error ? auditErr.message : String(auditErr))
    })

    return NextResponse.json(
      {
        success: true,
        memberId: result.memberId,
        userId: result.userId,
        email: result.email,
        name: result.name,
        activationCode: result.activationCode,
        activationUrl: '/auth/activate',
        expiresAt: result.expiresAt.toISOString()
      },
      { headers: baseHeaders }
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      const retrySec = Math.max(1, Math.ceil(error.retryAfterMs / 1000))
      baseHeaders.set('Retry-After', String(retrySec))
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: baseHeaders }
      )
    }

    if (error instanceof ManualActivationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode, headers: baseHeaders }
      )
    }

    console.error('[admin/users/manual-activation/regenerate POST]', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500, headers: baseHeaders }
    )
  }
}
