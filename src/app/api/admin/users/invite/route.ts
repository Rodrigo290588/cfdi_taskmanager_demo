import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import {
  inviteUserToOrganization,
  UserInvitationValidationError
} from '@/lib/user-invitation-service'
import { canMemberManageUsers, canMemberUseManualActivation } from '@/lib/admin-roles'
import { MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS } from '@/lib/manual-activation-code'

const inviteUserSchema = z.object({
  email: z.string().email('Correo electrónico inválido'),
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
  roleId: z.string(), // ID del rol (puede ser del sistema o personalizado)
  companyIds: z.array(z.string()).optional().default([]),
  providerRfc: z.string().optional(),
  providerName: z.string().optional(),
  employeeRfc: z.string().trim().optional(),
  employeeName: z.string().trim().optional()
})

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const validatedData = inviteUserSchema.parse(body)
    const {
      email,
      name,
      roleId,
      companyIds,
      providerRfc,
      providerName,
      employeeRfc,
      employeeName
    } = validatedData

    // Get user's organization
    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        status: { equals: 'APPROVED' }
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
        { status: 404 }
      )
    }

    // Only organization owner, admin, super admin or authorized custom role can invite users
    const isOwner = membership.organization.ownerId === session.user.id
    const isSuperAdmin = (session.user.systemRole as string) === 'SUPER_ADMIN'
    const isAdmin = membership.role === 'ADMIN'
    const canManageUsers = await canMemberManageUsers({
      organizationId: membership.organizationId,
      systemRole: session.user.systemRole as string | undefined,
      isOwner,
      membership: {
        role: membership.role,
        customRole: membership.customRole
      }
    })

    if (!isOwner && !isSuperAdmin && !isAdmin && !canManageUsers) {
      return NextResponse.json(
        { error: 'No tienes permisos para invitar usuarios' },
        { status: 403 }
      )
    }

    const invitation = await inviteUserToOrganization({
      organizationId: membership.organizationId,
      invitedByUserId: session.user.id,
      email,
      name,
      roleId,
      companyIds,
      providerRfc,
      providerName,
      employeeRfc,
      employeeName
    })

    // [SAST-FIX #6] NO exponer invitationToken en la respuesta JSON.
    // - Reverse proxies, APMs y herramientas SIEM loguean bodies HTTP automáticamente.
    // - DevTools cachea Network responses indefinidamente.
    // El token se transmite ÚNICAMENTE por el correo electrónico.
    return NextResponse.json({
      success: true,
      message: 'Usuario invitado exitosamente. Se envió un enlace de acceso al correo proporcionado.',
      existingUser: invitation.existingUser,
    })

  } catch (error) {
    console.error('Invite user error:', error)

    if (error instanceof UserInvitationValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      )
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { 
          error: 'Datos inválidos',
          details: error.issues.map(issue => ({
            field: issue.path.join('.'),
            message: issue.message
          }))
        },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const url = new URL(request.url);
    const requestedOrgId = url.searchParams.get('orgId');

    // Get user's organization
    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        status: { equals: 'APPROVED' },
        ...(requestedOrgId ? { organizationId: requestedOrgId } : {})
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
        { status: 404 }
      )
    }

    // Only organization owner, admin, super admin or authorized custom role can view pending invitations
    const isOwner = membership.organization.ownerId === session.user.id
    const isSuperAdmin = (session.user.systemRole as string) === 'SUPER_ADMIN'
    const isAdmin = membership.role === 'ADMIN'
    const memberCtx = {
      organizationId: membership.organizationId,
      systemRole: session.user.systemRole as string | undefined,
      isOwner,
      membership: {
        role: membership.role,
        customRole: membership.customRole
      }
    }
    const [canManageUsers, canUseManualActivation] = await Promise.all([
      canMemberManageUsers(memberCtx),
      canMemberUseManualActivation(memberCtx)
    ])

    if (!isOwner && !isSuperAdmin && !isAdmin && !canManageUsers && !canUseManualActivation) {
      return NextResponse.json(
        { error: 'No tienes permisos para ver las invitaciones' },
        { status: 403 }
      )
    }

    const pendingInvitations = await prisma.member.findMany({
      where: {
        organizationId: membership.organizationId,
        status: { in: ['PENDING', 'ONBOARDING'] }
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true
          }
        },
        customRole: {
          select: {
            id: true,
            name: true
          }
        }
      }
    })

    const now = new Date()

    return NextResponse.json({
      success: true,
      canUseManualActivation,
      invitations: pendingInvitations.map(invitation => {
        const isManual = invitation.activationMode === 'MANUAL_CODE'
        return {
          id: invitation.id,
          userId: invitation.userId,
          name: invitation.user.name,
          email: invitation.user.email,
          role: invitation.customRole ? invitation.customRole.name : invitation.role,
          isCustomRole: !!invitation.customRole,
          status: invitation.status,
          invitedAt: invitation.createdAt,
          activationMode: invitation.activationMode,
          activationCodeExpiresAt: isManual && invitation.activationCodeExpiresAt
            ? invitation.activationCodeExpiresAt.toISOString()
            : null,
          activationCodeExpired: isManual && Boolean(
            invitation.activationCodeExpiresAt && invitation.activationCodeExpiresAt <= now
          ),
          activationCodeLocked: isManual && (
            invitation.activationCodeAttempts >= MANUAL_ACTIVATION_CODE_MAX_ATTEMPTS ||
            !invitation.activationCodeHash
          )
          // We do not return tokens or hashes here
        }
      })
    })

  } catch (error) {
    console.error('Get invitations error:', error)
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    )
  }
}
