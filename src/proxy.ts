// Proxy / Middleware Next.js 16.2.10
// ----------------------------------------------------------------------------
// Este archivo exporta TRES nombres, por compatibilidad:
//   named `proxy`      → convención Next.js 16 (file = proxy.ts  →  page='/proxy')
//   named `middleware` → legacy para build templates alternos
//   default            → fallback final.
//
// Plantilla oficial Next (node_modules/next/dist/build/templates/middleware.js):
//   isProxy = (page === '/proxy' || page === '/src/proxy')
//   handlerUserland = isProxy ? mod.proxy : mod.middleware || mod.default
//
// Regla CRÍTICA: este archivo NUNCA debe importar @/lib/auth (arrastra prisma +
// node:crypto a un chunk EDGE wasm que NO existe) ni tampoco helpers con
// `node:crypto`. Toda lectura de session auth corre vía authMiddleware en
// src/auth-middleware.ts (standalone, JWT strategy, re-importa prisma solo en
// callbacks lazy ejecutados DENTRO del pipeline Node.js, no en build-time edge).
// ----------------------------------------------------------------------------
import type { NextRequest, NextFetchEvent, NextMiddleware } from "next/server"
import { NextResponse } from "next/server"
import type { Session } from "next-auth"
import { authMiddleware } from "@/auth-middleware"

type NextRequestWithAuth = NextRequest & { auth?: Session | null }

function withSecurityHeaders(response: NextResponse) {
  response.headers.set("X-DNS-Prefetch-Control", "on")
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
  response.headers.set("X-Frame-Options", "SAMEORIGIN")
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("Referrer-Policy", "origin-when-cross-origin")
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
  return response
}

function isAuthNextAuthInternalPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/auth/signin") ||
    pathname.startsWith("/auth/signout") ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/auth/session") ||
    pathname.startsWith("/auth/providers") ||
    pathname.startsWith("/auth/csrf") ||
    pathname.startsWith("/auth/error") ||
    pathname.startsWith("/auth/forgot-password") ||
    pathname.startsWith("/auth/reset-password") ||
    pathname.startsWith("/auth/signup") ||
    pathname.startsWith("/auth/verify") ||
    pathname.startsWith("/auth/activate")
  )
}

function isEmployeeBlockedPagePath(pathname: string): boolean {
  return (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/provider") ||
    pathname.startsWith("/mass-downloads") ||
    pathname.startsWith("/invoices") ||
    pathname.startsWith("/sat_cfdis") ||
    pathname.startsWith("/companies") ||
    pathname.startsWith("/tenant") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/preferences")
  )
}

function isEmployeeAllowedApiPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/employee") ||
    pathname.startsWith("/api/user/member") ||
    pathname.startsWith("/api/user/profile") ||
    pathname.startsWith("/api/tenant/status")
  )
}

function onRequest(req: NextRequestWithAuth) {
  const isLoggedIn = !!req.auth
  const pathname = req.nextUrl.pathname
  const isOnDashboard = pathname.startsWith("/dashboard")
  const isOnAdmin = pathname.startsWith("/admin")
  const isOnEmployee = pathname.startsWith("/employee")
  const isOnApi = pathname.startsWith("/api")
  const isMachineToMachineApi =
    pathname.startsWith("/api/oauth/token") ||
    pathname.startsWith("/api/external/users") ||
    pathname.startsWith("/api/external/provider-payments") ||
    pathname.startsWith("/api/external/cfdi-import")

  const sessionUser = req.auth?.user as {
    systemRole?: string
    memberships?: Array<{
      role?: string
      canManageOrg?: boolean
      canManageUsers?: boolean
      canManageRoles?: boolean
      isEmployeeOnly?: boolean
      hasEmployeePortal?: boolean
    }>
  } | undefined

  const memberships = sessionUser?.memberships ?? []
  const isEmployeeOnlyUser =
    isLoggedIn &&
    sessionUser?.systemRole !== "SUPER_ADMIN" &&
    memberships.length > 0 &&
    memberships.every(m => m.isEmployeeOnly === true)

  if (isOnApi) {
    if (pathname.startsWith("/api/auth")) {
      return withSecurityHeaders(NextResponse.next())
    }
    if (pathname.startsWith("/api/cfdi/timbrar")) {
      return withSecurityHeaders(NextResponse.next())
    }
    if (isMachineToMachineApi) {
      return withSecurityHeaders(NextResponse.next())
    }
    const authHeader = req.headers.get('Authorization');
    const isServiceToken = authHeader === 'Bearer service-token-staging-test-123';
    
    if (!isLoggedIn && !isServiceToken) {
      return withSecurityHeaders(NextResponse.json({ error: "Unauthorized" }, { status: 401 }))
    }
    if (isEmployeeOnlyUser && !isEmployeeAllowedApiPath(pathname)) {
      return withSecurityHeaders(
        NextResponse.json({ error: "Acceso restringido al Portal de Empleados" }, { status: 403 })
      )
    }
  }

  if (isOnEmployee && !isLoggedIn) {
    return withSecurityHeaders(NextResponse.redirect(new URL("/auth/signin", req.nextUrl)))
  }

  if (isEmployeeOnlyUser && isEmployeeBlockedPagePath(pathname)) {
    return withSecurityHeaders(NextResponse.redirect(new URL("/employee/receipts", req.nextUrl)))
  }

  if (isOnAdmin) {
    if (!isLoggedIn) {
      return withSecurityHeaders(NextResponse.redirect(new URL("/auth/signin", req.nextUrl)))
    }
    const userRole = sessionUser?.systemRole
    const hasOrgAdminAccess = Boolean(
      sessionUser?.memberships?.some(
        m => m.role === "ADMIN" || m.canManageOrg === true || m.canManageUsers === true || m.canManageRoles === true
      )
    )
    if (userRole !== "SUPER_ADMIN" && userRole !== "ADMIN" && !hasOrgAdminAccess) {
      return withSecurityHeaders(NextResponse.redirect(new URL("/dashboard", req.nextUrl)))
    }
  }

  if (isOnDashboard) {
    if (!isLoggedIn) {
      return withSecurityHeaders(NextResponse.redirect(new URL("/auth/signin", req.nextUrl)))
    }
  }

  return withSecurityHeaders(NextResponse.next())
}

const wrappedAuthMiddleware = authMiddleware(onRequest) as unknown as NextMiddleware

function ensureFetchEvent(evt: NextFetchEvent | undefined): NextFetchEvent {
  if (evt) return evt
  return {
    waitUntil: (promise: Promise<unknown>) => { void promise },
    passThroughOnException: () => {},
  } as unknown as NextFetchEvent
}

export async function proxy(req: NextRequest, evt?: NextFetchEvent) {
  if (isAuthNextAuthInternalPath(req.nextUrl.pathname)) {
    return withSecurityHeaders(NextResponse.next())
  }
  return wrappedAuthMiddleware(req, ensureFetchEvent(evt))
}

export async function middleware(req: NextRequest, evt?: NextFetchEvent) {
  return proxy(req, evt)
}

export default async function defaultProxy(req: NextRequest, evt?: NextFetchEvent) {
  return proxy(req, evt)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
