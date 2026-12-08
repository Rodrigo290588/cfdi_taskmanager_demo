/**
 * @jest-environment node
 */

interface MockUserRecord {
  id: string
  email: string
  name: string | null
  password: string | null
  emailVerified: Date | null
  systemRole: 'SUPER_ADMIN' | 'ADMIN' | 'COMPANY_ADMIN' | 'USER'
  onboardingStep?: string | null
  onboardingData?: unknown
  createdAt: Date
}

interface MockOrgRecord {
  id: string
  name: string
  ownerId: string | null
  systemSettings: Record<string, unknown>
}

interface MockCustomRoleRecord {
  id: string
  organizationId: string
  name: string
  canManageOrg: boolean
  granularPermissions: Record<string, boolean>
}

interface MockMemberRecord {
  id: string
  userId: string
  organizationId: string
  role: 'ADMIN' | 'AUDITOR' | 'VIEWER'
  customRoleId: string | null
  status: string
  approvedBy: string | null
  approvedAt: Date | null
  invitationTokenHash: string | null
  invitationExpiresAt: Date | null
  activationMode: 'EMAIL' | 'MANUAL_CODE'
  activationCodeHash: string | null
  activationCodeExpiresAt: Date | null
  activationCodeAttempts: number
  providerRfc: string | null
  providerName: string | null
  createdAt: Date
}

interface MockAuditRecord {
  tableName: string
  recordId: string
  action: string
  userId: string
  userEmail: string
  description: string
  newValues?: unknown
  oldValues?: unknown
}

const mockStore = {
  users: [] as MockUserRecord[],
  organizations: [] as MockOrgRecord[],
  customRoles: [] as MockCustomRoleRecord[],
  companies: [] as Array<{ id: string; rfc: string; businessName: string }>,
  members: [] as MockMemberRecord[],
  companyAccesses: [] as Array<{ companyId: string; memberId: string; organizationId: string }>,
  auditLogs: [] as MockAuditRecord[],
  seq: 1
}

function nextId(prefix: string): string {
  mockStore.seq += 1
  return `${prefix}_${mockStore.seq}`
}

function matchesMemberWhere(m: MockMemberRecord, where: Record<string, unknown>): boolean {
  if (where.id && m.id !== where.id) return false
  if (where.userId && m.userId !== where.userId) return false
  if (where.organizationId && m.organizationId !== where.organizationId) return false
  if (where.activationMode && m.activationMode !== where.activationMode) return false
  if (where.status) {
    if (typeof where.status === 'string' && m.status !== where.status) return false
    if (typeof where.status === 'object' && where.status !== null) {
      const sObj = where.status as { equals?: string; in?: string[] }
      if (sObj.equals && m.status !== sObj.equals) return false
      if (sObj.in && !sObj.in.includes(m.status)) return false
    }
  }
  if (where.activationCodeHash !== undefined) {
    if (typeof where.activationCodeHash === 'string' && m.activationCodeHash !== where.activationCodeHash) {
      return false
    }
    if (typeof where.activationCodeHash === 'object' && where.activationCodeHash !== null) {
      const hObj = where.activationCodeHash as { not?: null }
      if (hObj.not === null && m.activationCodeHash === null) return false
    }
  }
  return true
}

function hydrateMember(
  m: MockMemberRecord,
  include?: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...m }
  if (include?.organization) {
    out.organization = mockStore.organizations.find(o => o.id === m.organizationId) || null
  }
  if (include?.user) {
    out.user = mockStore.users.find(u => u.id === m.userId) || null
  }
  if (include?.customRole) {
    out.customRole = m.customRoleId
      ? mockStore.customRoles.find(r => r.id === m.customRoleId) || null
      : null
  }
  return out
}

function hydrateUser(u: MockUserRecord, select?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...u }
  const membershipsCfg = select?.memberships as { where?: Record<string, unknown> } | undefined
  if (membershipsCfg) {
    const where = membershipsCfg.where || {}
    out.memberships = mockStore.members
      .filter(m => m.userId === u.id && matchesMemberWhere(m, where))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }
  return out
}

interface MockPrismaClient {
  organization: { findUnique: jest.Mock }
  customRole: { findUnique: jest.Mock; findFirst: jest.Mock }
  company: { findMany: jest.Mock }
  companyAccess: { createMany: jest.Mock }
  user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock }
  member: {
    findFirst: jest.Mock
    findUnique: jest.Mock
    findMany: jest.Mock
    create: jest.Mock
    update: jest.Mock
    updateMany: jest.Mock
  }
  auditLog: { create: jest.Mock }
  $transaction: jest.Mock
}

const mockPrismaClient: MockPrismaClient = {
  organization: {
    findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
      return mockStore.organizations.find(o => o.id === where.id) || null
    })
  },
  customRole: {
    findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
      return mockStore.customRoles.find(r => r.id === where.id) || null
    }),
    findFirst: jest.fn(async ({ where }: { where: { id?: string; organizationId?: string } }) => {
      return (
        mockStore.customRoles.find(
          r => (!where.id || r.id === where.id) && (!where.organizationId || r.organizationId === where.organizationId)
        ) || null
      )
    })
  },
  company: {
    findMany: jest.fn(async ({ where }: { where?: { id?: { in?: string[] } } }) => {
      const ids = where?.id?.in
      if (!ids) return mockStore.companies
      return mockStore.companies.filter(c => ids.includes(c.id))
    })
  },
  companyAccess: {
    createMany: jest.fn(async ({ data }: { data: Array<{ companyId: string; memberId: string; organizationId: string }> }) => {
      mockStore.companyAccesses.push(...data)
      return { count: data.length }
    })
  },
  user: {
    findUnique: jest.fn(async ({ where, select }: { where: { id?: string; email?: string }; select?: Record<string, unknown> }) => {
      const found = mockStore.users.find(
        u => (where.id && u.id === where.id) || (where.email && u.email === where.email)
      )
      return found ? hydrateUser(found, select) : null
    }),
    create: jest.fn(async ({ data }: { data: Partial<MockUserRecord> }) => {
      const created: MockUserRecord = {
        id: nextId('usr'),
        email: data.email || '',
        name: data.name ?? null,
        password: data.password ?? null,
        emailVerified: data.emailVerified ?? null,
        systemRole: data.systemRole || 'USER',
        onboardingStep: data.onboardingStep ?? null,
        onboardingData: data.onboardingData ?? {},
        createdAt: new Date()
      }
      mockStore.users.push(created)
      return created
    }),
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockUserRecord> }) => {
      const idx = mockStore.users.findIndex(u => u.id === where.id)
      if (idx === -1) throw new Error('User not found')
      mockStore.users[idx] = { ...mockStore.users[idx], ...data }
      return mockStore.users[idx]
    })
  },
  member: {
    findFirst: jest.fn(async ({ where, include }: { where: Record<string, unknown>; include?: Record<string, unknown> }) => {
      const found = mockStore.members.find(m => matchesMemberWhere(m, where))
      return found ? hydrateMember(found, include) : null
    }),
    findUnique: jest.fn(async ({ where, include }: { where: { id: string }; include?: Record<string, unknown> }) => {
      const found = mockStore.members.find(m => m.id === where.id)
      return found ? hydrateMember(found, include) : null
    }),
    findMany: jest.fn(async ({ where, include }: { where: Record<string, unknown>; include?: Record<string, unknown> }) => {
      return mockStore.members
        .filter(m => matchesMemberWhere(m, where))
        .map(m => hydrateMember(m, include))
    }),
    create: jest.fn(async ({ data }: { data: Partial<MockMemberRecord> }) => {
      const created: MockMemberRecord = {
        id: nextId('mem'),
        userId: data.userId || '',
        organizationId: data.organizationId || '',
        role: data.role || 'VIEWER',
        customRoleId: data.customRoleId ?? null,
        status: data.status || 'PENDING',
        approvedBy: data.approvedBy ?? null,
        approvedAt: data.approvedAt ?? null,
        invitationTokenHash: data.invitationTokenHash ?? null,
        invitationExpiresAt: data.invitationExpiresAt ?? null,
        activationMode: data.activationMode || 'EMAIL',
        activationCodeHash: data.activationCodeHash ?? null,
        activationCodeExpiresAt: data.activationCodeExpiresAt ?? null,
        activationCodeAttempts: data.activationCodeAttempts ?? 0,
        providerRfc: data.providerRfc ?? null,
        providerName: data.providerName ?? null,
        createdAt: new Date()
      }
      mockStore.members.push(created)
      return created
    }),
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockMemberRecord> }) => {
      const idx = mockStore.members.findIndex(m => m.id === where.id)
      if (idx === -1) throw new Error('Member not found')
      mockStore.members[idx] = { ...mockStore.members[idx], ...data }
      return mockStore.members[idx]
    }),
    updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      let count = 0
      mockStore.members = mockStore.members.map(m => {
        if (!matchesMemberWhere(m, where)) return m
        count += 1
        const next = { ...m }
        for (const [k, v] of Object.entries(data)) {
          if (
            k === 'activationCodeAttempts' &&
            typeof v === 'object' &&
            v !== null &&
            'increment' in v
          ) {
            next.activationCodeAttempts += Number((v as { increment: number }).increment)
          } else {
            ;(next as Record<string, unknown>)[k] = v
          }
        }
        return next
      })
      return { count }
    })
  },
  auditLog: {
    create: jest.fn(async ({ data }: { data: MockAuditRecord }) => {
      mockStore.auditLogs.push(data)
      return data
    })
  },
  $transaction: jest.fn(async (cb: (tx: MockPrismaClient) => Promise<unknown>) => {
    return cb(mockPrismaClient)
  })
}

const mockAuth = jest.fn()
const mockSendInvitationEmail = jest.fn(async (..._args: unknown[]) => ({ success: true, messageId: 'msg_1' }))
const mockUpdateTenantProgress = jest.fn(async (..._args: unknown[]) => undefined)
const mockCreateInviteSessionToken = jest.fn(async (userId: string, memberId: string) => `signed.${userId}.${memberId}`)

jest.mock('@/lib/prisma', () => ({
  prisma: {
    organization: {
      findUnique: (...args: unknown[]) => mockPrismaClient.organization.findUnique(...args)
    },
    customRole: {
      findUnique: (...args: unknown[]) => mockPrismaClient.customRole.findUnique(...args),
      findFirst: (...args: unknown[]) => mockPrismaClient.customRole.findFirst(...args)
    },
    company: {
      findMany: (...args: unknown[]) => mockPrismaClient.company.findMany(...args)
    },
    companyAccess: {
      createMany: (...args: unknown[]) => mockPrismaClient.companyAccess.createMany(...args)
    },
    user: {
      findUnique: (...args: unknown[]) => mockPrismaClient.user.findUnique(...args),
      create: (...args: unknown[]) => mockPrismaClient.user.create(...args),
      update: (...args: unknown[]) => mockPrismaClient.user.update(...args)
    },
    member: {
      findFirst: (...args: unknown[]) => mockPrismaClient.member.findFirst(...args),
      findUnique: (...args: unknown[]) => mockPrismaClient.member.findUnique(...args),
      findMany: (...args: unknown[]) => mockPrismaClient.member.findMany(...args),
      create: (...args: unknown[]) => mockPrismaClient.member.create(...args),
      update: (...args: unknown[]) => mockPrismaClient.member.update(...args),
      updateMany: (...args: unknown[]) => mockPrismaClient.member.updateMany(...args)
    },
    auditLog: {
      create: (...args: unknown[]) => mockPrismaClient.auditLog.create(...args)
    },
    $transaction: (...args: unknown[]) => mockPrismaClient.$transaction(...args)
  }
}))
jest.mock('@/lib/auth', () => ({ auth: () => mockAuth() }))
jest.mock('@/lib/mail', () => ({ sendInvitationEmail: (...args: unknown[]) => mockSendInvitationEmail(...args) }))
jest.mock('@/lib/tenant', () => ({ updateTenantProgress: (...args: unknown[]) => mockUpdateTenantProgress(...args) }))
jest.mock('@/lib/invite-session-cookie', () => ({
  createInviteSessionToken: (userId: string, memberId: string) => mockCreateInviteSessionToken(userId, memberId),
  setInviteSessionCookie: (
    response: { cookies: { set: (cookie: Record<string, unknown>) => void } },
    signedToken: string
  ) => {
    response.cookies.set({
      name: 'invite_session',
      value: signedToken,
      httpOnly: true,
      secure: false,
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: 600,
      priority: 'high'
    })
  }
}))

jest.mock('next/server', () => {
  class MockNextRequest {
    url: string
    headers: Headers
    private rawBody: string

    constructor(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) {
      this.url = url
      this.headers = new Headers(init?.headers || {})
      this.rawBody = init?.body ?? ''
    }

    async json() {
      return this.rawBody ? JSON.parse(this.rawBody) : {}
    }

    async text() {
      return this.rawBody
    }

    async arrayBuffer() {
      return Buffer.from(this.rawBody, 'utf8')
    }
  }

  const MockNextResponse = {
    json(body: unknown, init?: { status?: number; headers?: HeadersInit }) {
      const headers = new Headers(init?.headers)
      const cookiesStore: Array<Record<string, unknown>> = []
      return {
        status: init?.status ?? 200,
        headers,
        cookies: {
          set(cookie: Record<string, unknown>) {
            cookiesStore.push(cookie)
          },
          getAll() {
            return cookiesStore
          }
        },
        async json() {
          return body
        }
      }
    }
  }

  return {
    NextRequest: MockNextRequest,
    NextResponse: MockNextResponse
  }
})

import { NextRequest } from 'next/server'
import { POST as manualActivationPost } from '@/app/api/admin/users/manual-activation/route'
import { POST as regeneratePost } from '@/app/api/admin/users/manual-activation/[id]/regenerate/route'
import { GET as inviteGet, POST as invitePost } from '@/app/api/admin/users/invite/route'
import { POST as activatePost } from '@/app/api/auth/activate/route'
import { clearRateLimit } from '@/lib/rate-limit'
import { normalizeManualActivationCode } from '@/lib/manual-activation-code'

function makeAdminRequest(url: string, body?: unknown) {
  const Req = NextRequest as unknown as new (
    u: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => NextRequest
  return new Req(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://localhost:3000'
    },
    body: body === undefined ? '' : JSON.stringify(body)
  })
}

function makeGetRequest(url: string) {
  const Req = NextRequest as unknown as new (u: string) => NextRequest
  return new Req(url)
}

function makePublicActivateRequest(body: unknown, origin = 'http://localhost:3000', ip = '203.0.113.10') {
  const Req = NextRequest as unknown as new (
    u: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => NextRequest
  return new Req('http://localhost:3000/api/auth/activate', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin,
      host: 'localhost:3000',
      'x-forwarded-for': ip
    },
    body: JSON.stringify(body)
  })
}

function seedBaseFixtures() {
  mockStore.users = [
    {
      id: 'usr_owner_a',
      email: 'owner.a@empresa.mx',
      name: 'Owner Org A',
      password: 'hashed-password',
      emailVerified: new Date(),
      systemRole: 'ADMIN',
      createdAt: new Date()
    },
    {
      id: 'usr_owner_b',
      email: 'owner.b@otra.mx',
      name: 'Owner Org B',
      password: 'hashed-password',
      emailVerified: new Date(),
      systemRole: 'ADMIN',
      createdAt: new Date()
    },
    {
      id: 'usr_limited_a',
      email: 'limited.a@empresa.mx',
      name: 'Limited A',
      password: 'hashed-password',
      emailVerified: new Date(),
      systemRole: 'USER',
      createdAt: new Date()
    },
    {
      id: 'usr_existing_b',
      email: 'yaexiste@otra.mx',
      name: 'Usuario Existente B',
      password: 'existing-bcrypt-hash',
      emailVerified: new Date(),
      systemRole: 'USER',
      createdAt: new Date()
    }
  ]

  mockStore.organizations = [
    { id: 'org_a', name: 'Org A', ownerId: 'usr_owner_a', systemSettings: {} },
    { id: 'org_b', name: 'Org B', ownerId: 'usr_owner_b', systemSettings: {} }
  ]

  mockStore.customRoles = [
    {
      id: 'role_no_manual',
      organizationId: 'org_a',
      name: 'Operador Usuarios',
      canManageOrg: true,
      granularPermissions: { orgUsers: true, orgUsersManualActivation: false }
    },
    {
      id: 'role_with_manual',
      organizationId: 'org_a',
      name: 'Operador Manual',
      canManageOrg: true,
      granularPermissions: { orgUsers: true, orgUsersManualActivation: true }
    },
    {
      id: 'role_provider_a',
      organizationId: 'org_a',
      name: 'Proveedor',
      canManageOrg: false,
      granularPermissions: {}
    }
  ]

  mockStore.companies = [
    { id: 'comp_a1', rfc: 'AAA010101AAA', businessName: 'Empresa A1 SA' }
  ]

  mockStore.members = [
    {
      id: 'mem_owner_a',
      userId: 'usr_owner_a',
      organizationId: 'org_a',
      role: 'ADMIN',
      customRoleId: null,
      status: 'APPROVED',
      approvedBy: 'usr_owner_a',
      approvedAt: new Date(),
      invitationTokenHash: null,
      invitationExpiresAt: null,
      activationMode: 'EMAIL',
      activationCodeHash: null,
      activationCodeExpiresAt: null,
      activationCodeAttempts: 0,
      providerRfc: null,
      providerName: null,
      createdAt: new Date()
    },
    {
      id: 'mem_owner_b',
      userId: 'usr_owner_b',
      organizationId: 'org_b',
      role: 'ADMIN',
      customRoleId: null,
      status: 'APPROVED',
      approvedBy: 'usr_owner_b',
      approvedAt: new Date(),
      invitationTokenHash: null,
      invitationExpiresAt: null,
      activationMode: 'EMAIL',
      activationCodeHash: null,
      activationCodeExpiresAt: null,
      activationCodeAttempts: 0,
      providerRfc: null,
      providerName: null,
      createdAt: new Date()
    },
    {
      id: 'mem_limited_a',
      userId: 'usr_limited_a',
      organizationId: 'org_a',
      role: 'VIEWER',
      customRoleId: 'role_no_manual',
      status: 'APPROVED',
      approvedBy: 'usr_owner_a',
      approvedAt: new Date(),
      invitationTokenHash: null,
      invitationExpiresAt: null,
      activationMode: 'EMAIL',
      activationCodeHash: null,
      activationCodeExpiresAt: null,
      activationCodeAttempts: 0,
      providerRfc: null,
      providerName: null,
      createdAt: new Date()
    },
    {
      id: 'mem_existing_b',
      userId: 'usr_existing_b',
      organizationId: 'org_b',
      role: 'VIEWER',
      customRoleId: null,
      status: 'APPROVED',
      approvedBy: 'usr_owner_b',
      approvedAt: new Date(),
      invitationTokenHash: null,
      invitationExpiresAt: null,
      activationMode: 'EMAIL',
      activationCodeHash: null,
      activationCodeExpiresAt: null,
      activationCodeAttempts: 0,
      providerRfc: null,
      providerName: null,
      createdAt: new Date()
    }
  ]

  mockStore.companyAccesses = []
  mockStore.auditLogs = []
  mockStore.seq = 100
}

describe('manual-activation :: end-to-end API and SAST verification', () => {
  beforeEach(() => {
    clearRateLimit()
    seedBaseFixtures()
    mockSendInvitationEmail.mockClear()
    mockUpdateTenantProgress.mockClear()
    mockCreateInviteSessionToken.mockClear()
    process.env.AUTH_SECRET = 'integration-test-secret-for-manual-activation-at-least-64-characters-long!'
    mockAuth.mockResolvedValue({
      user: {
        id: 'usr_owner_a',
        email: 'owner.a@empresa.mx',
        systemRole: 'ADMIN'
      }
    })
  })

  it('creates pending user in MANUAL_CODE mode without sending email, sets no-store headers, and logs audit without secrets', async () => {
    const res = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'Maria.Nueva@Empresa.MX',
        name: 'Maria Nueva',
        roleId: 'VIEWER',
        companyIds: ['comp_a1']
      })
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store, private, no-cache, max-age=0')
    expect(res.headers.get('pragma')).toBe('no-cache')

    const data = await res.json()
    expect(data.success).toBe(true)
    expect(data.activationUrl).toBe('/auth/activate')
    expect(data.activationCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    expect(mockSendInvitationEmail).not.toHaveBeenCalled()

    const createdMember = mockStore.members.find(m => m.id === data.memberId)
    expect(createdMember).toBeDefined()
    expect(createdMember?.activationMode).toBe('MANUAL_CODE')
    expect(createdMember?.activationCodeHash).toMatch(/^[a-f0-9]{64}$/)
    expect(createdMember?.invitationTokenHash).toBeNull()
    expect(createdMember?.status).toBe('PENDING')

    expect(mockStore.auditLogs.length).toBe(1)
    const serializedAudit = JSON.stringify(mockStore.auditLogs[0])
    expect(serializedAudit).not.toContain(data.activationCode)
    expect(serializedAudit).not.toContain(createdMember?.activationCodeHash)
  })

  it('enforces granular RBAC permission orgUsersManualActivation and provider validation', async () => {
    mockAuth.mockResolvedValue({
      user: { id: 'usr_limited_a', email: 'limited.a@empresa.mx', systemRole: 'USER' }
    })

    const forbiddenRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'nuevo@empresa.mx',
        name: 'Nuevo Usuario',
        roleId: 'VIEWER'
      })
    )
    expect(forbiddenRes.status).toBe(403)

    // Switch limited user to custom role with orgUsersManualActivation = true
    const limitedMember = mockStore.members.find(m => m.id === 'mem_limited_a')!
    limitedMember.customRoleId = 'role_with_manual'

    const missingProviderRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'prov@empresa.mx',
        name: 'Proveedor Uno',
        roleId: 'role_provider_a',
        companyIds: []
      })
    )
    expect(missingProviderRes.status).toBe(400)

    const allowedRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'empleado@empresa.mx',
        name: 'Empleado Uno',
        roleId: 'VIEWER'
      })
    )
    expect(allowedRes.status).toBe(200)
  })

  it('preserves POST /api/admin/users/invite [SAST-FIX #6] and exposes safe metadata in GET', async () => {
    const emailInviteRes = await invitePost(
      makeAdminRequest('http://localhost:3000/api/admin/users/invite', {
        email: 'clasico@empresa.mx',
        name: 'Invitado Correo',
        roleId: 'VIEWER',
        companyIds: ['comp_a1']
      })
    )
    expect(emailInviteRes.status).toBe(200)
    expect(mockSendInvitationEmail).toHaveBeenCalledTimes(1)
    const emailInviteBody = await emailInviteRes.json()
    expect(emailInviteBody.invitationToken).toBeUndefined()

    const manualRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'manual@empresa.mx',
        name: 'Invitado Manual',
        roleId: 'VIEWER'
      })
    )
    expect(manualRes.status).toBe(200)

    const listRes = await inviteGet(makeGetRequest('http://localhost:3000/api/admin/users/invite?orgId=org_a'))
    expect(listRes.status).toBe(200)
    const listBody = await listRes.json()

    expect(listBody.canUseManualActivation).toBe(true)
    const manualItem = listBody.invitations.find((item: { email: string }) => item.email === 'manual@empresa.mx')
    expect(manualItem.activationMode).toBe('MANUAL_CODE')
    expect(manualItem.activationCodeExpired).toBe(false)
    expect(manualItem.activationCodeLocked).toBe(false)
    expect(manualItem.activationCodeHash).toBeUndefined()
    expect(manualItem.invitationTokenHash).toBeUndefined()
  })

  it('activates new user once via /api/auth/activate, sets invite_session cookie, and blocks replay', async () => {
    const createRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'activar@empresa.mx',
        name: 'Usuario Activar',
        roleId: 'VIEWER'
      })
    )
    const { activationCode } = await createRes.json()

    const compactLowerCode = normalizeManualActivationCode(activationCode).toLowerCase()
    const activateRes = await activatePost(
      makePublicActivateRequest({ email: 'activar@empresa.mx', code: compactLowerCode })
    )
    expect(activateRes.status).toBe(200)
    const activateBody = await activateRes.json()
    expect(activateBody.redirect).toBe('/auth/complete-registration')

    const setCookies = (activateRes as unknown as { cookies: { getAll: () => Array<Record<string, unknown>> } }).cookies.getAll()
    expect(setCookies).toHaveLength(1)
    expect(setCookies[0].name).toBe('invite_session')
    expect(setCookies[0].httpOnly).toBe(true)
    expect(setCookies[0].sameSite).toBe('strict')
    expect(setCookies[0].path).toBe('/api/auth')

    const replayRes = await activatePost(
      makePublicActivateRequest({ email: 'activar@empresa.mx', code: activationCode })
    )
    expect(replayRes.status).toBe(401)
  })

  it('approves existing user with password directly without issuing invite_session cookie', async () => {
    const createRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'yaexiste@otra.mx',
        name: 'Usuario Existente B',
        roleId: 'VIEWER'
      })
    )
    const { activationCode, memberId } = await createRes.json()

    const activateRes = await activatePost(
      makePublicActivateRequest({ email: 'yaexiste@otra.mx', code: activationCode })
    )
    expect(activateRes.status).toBe(200)
    const body = await activateRes.json()
    expect(body.redirect).toBe('/auth/signin')

    const updatedMember = mockStore.members.find(m => m.id === memberId)
    expect(updatedMember?.status).toBe('APPROVED')
    expect(updatedMember?.activationCodeHash).toBeNull()

    const setCookies = (activateRes as unknown as { cookies: { getAll: () => Array<Record<string, unknown>> } }).cookies.getAll()
    expect(setCookies).toHaveLength(0)
  })

  it('rejects expired codes and enforces lockout after 5 wrong attempts', async () => {
    const expiredCreate = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'expirado@empresa.mx',
        name: 'Expirado',
        roleId: 'VIEWER'
      })
    )
    const expiredJson = await expiredCreate.json()
    const expiredMember = mockStore.members.find(m => m.id === expiredJson.memberId)!
    expiredMember.activationCodeExpiresAt = new Date(Date.now() - 60_000)

    const expiredAttempt = await activatePost(
      makePublicActivateRequest({ email: 'expirado@empresa.mx', code: expiredJson.activationCode }, 'http://localhost:3000', '203.0.113.20')
    )
    expect(expiredAttempt.status).toBe(401)

    const lockCreate = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'bloqueo@empresa.mx',
        name: 'Bloqueo',
        roleId: 'VIEWER'
      })
    )
    const lockJson = await lockCreate.json()

    for (let i = 0; i < 5; i++) {
      const failRes = await activatePost(
        makePublicActivateRequest({ email: 'bloqueo@empresa.mx', code: 'AAAA-BBBB-CCCC-DDDD' }, 'http://localhost:3000', `203.0.113.${30 + i}`)
      )
      expect(failRes.status).toBe(401)
    }

    const lockedMember = mockStore.members.find(m => m.id === lockJson.memberId)!
    expect(lockedMember.activationCodeAttempts).toBe(5)
    expect(lockedMember.activationCodeHash).toBeNull()

    const sixthAttemptWithValidCode = await activatePost(
      makePublicActivateRequest({ email: 'bloqueo@empresa.mx', code: lockJson.activationCode }, 'http://localhost:3000', '203.0.113.40')
    )
    expect(sixthAttemptWithValidCode.status).toBe(401)
  })

  it('isolates regenerate across tenants and invalidates previous code on regenerate', async () => {
    const createRes = await manualActivationPost(
      makeAdminRequest('http://localhost:3000/api/admin/users/manual-activation', {
        email: 'regen@empresa.mx',
        name: 'Regen',
        roleId: 'VIEWER'
      })
    )
    const { memberId, activationCode: oldCode } = await createRes.json()

    // Admin from Org B tries to regenerate member of Org A
    mockAuth.mockResolvedValue({
      user: { id: 'usr_owner_b', email: 'owner.b@otra.mx', systemRole: 'ADMIN' }
    })
    const crossTenantRes = await regeneratePost(
      makeAdminRequest(`http://localhost:3000/api/admin/users/manual-activation/${memberId}/regenerate`, {}),
      { params: Promise.resolve({ id: memberId }) }
    )
    expect(crossTenantRes.status).toBe(403)

    // Admin from Org A regenerates
    mockAuth.mockResolvedValue({
      user: { id: 'usr_owner_a', email: 'owner.a@empresa.mx', systemRole: 'ADMIN' }
    })
    const regenRes = await regeneratePost(
      makeAdminRequest(`http://localhost:3000/api/admin/users/manual-activation/${memberId}/regenerate`, {}),
      { params: Promise.resolve({ id: memberId }) }
    )
    expect(regenRes.status).toBe(200)
    const { activationCode: newCode } = await regenRes.json()
    expect(newCode).not.toBe(oldCode)

    const oldAttempt = await activatePost(
      makePublicActivateRequest({ email: 'regen@empresa.mx', code: oldCode }, 'http://localhost:3000', '203.0.113.50')
    )
    expect(oldAttempt.status).toBe(401)

    const newAttempt = await activatePost(
      makePublicActivateRequest({ email: 'regen@empresa.mx', code: newCode }, 'http://localhost:3000', '203.0.113.51')
    )
    expect(newAttempt.status).toBe(200)
  })

  it('enforces anti-enumeration, domain separation, CSRF protection, and dual rate limit', async () => {
    // Email-mode invitation cannot be redeemed via /api/auth/activate
    await invitePost(
      makeAdminRequest('http://localhost:3000/api/admin/users/invite', {
        email: 'soloemail@empresa.mx',
        name: 'Solo Email',
        roleId: 'VIEWER'
      })
    )

    const nonExistentRes = await activatePost(
      makePublicActivateRequest({ email: 'noexiste@empresa.mx', code: 'ABCD-EFGH-JKMN-PQRS' }, 'http://localhost:3000', '203.0.113.60')
    )
    const emailModeRes = await activatePost(
      makePublicActivateRequest({ email: 'soloemail@empresa.mx', code: 'ABCD-EFGH-JKMN-PQRS' }, 'http://localhost:3000', '203.0.113.61')
    )

    expect(nonExistentRes.status).toBe(401)
    expect(emailModeRes.status).toBe(401)
    expect(await nonExistentRes.json()).toEqual(await emailModeRes.json())

    const csrfRes = await activatePost(
      makePublicActivateRequest({ email: 'noexiste@empresa.mx', code: 'ABCD-EFGH-JKMN-PQRS' }, 'https://evil.example', '203.0.113.62')
    )
    expect(csrfRes.status).toBe(403)

    for (let i = 0; i < 6; i++) {
      const okRate = await activatePost(
        makePublicActivateRequest({ email: 'ratelimit@empresa.mx', code: 'ABCD-EFGH-JKMN-PQRS' }, 'http://localhost:3000', `203.0.113.${70 + i}`)
      )
      expect(okRate.status).toBe(401)
    }

    const throttledRes = await activatePost(
      makePublicActivateRequest({ email: 'ratelimit@empresa.mx', code: 'ABCD-EFGH-JKMN-PQRS' }, 'http://localhost:3000', '203.0.113.79')
    )
    expect(throttledRes.status).toBe(429)
    expect(Number(throttledRes.headers.get('retry-after'))).toBeGreaterThan(0)
  })
})
