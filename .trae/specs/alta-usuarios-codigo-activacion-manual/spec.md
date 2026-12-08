# Alta de Usuarios sin Correo mediante Código de Activación Manual Spec

## Why

Por políticas internas de seguridad y operación de la empresa cliente, no está permitido utilizar cuentas de correo electrónico ni tráfico SMTP saliente para enviar invitaciones de alta de usuarios desde `/admin/users`. Sin embargo, es indispensable seguir dando de alta usuarios nuevos (internos o proveedores) de forma controlada, auditable y sin debilitar el esquema actual de invitaciones por correo electrónico, ni los controles de ciberseguridad (OWASP ASVS, NIST SP 800-63B y reglas SAST del proyecto).

Implementar un modo alternativo de alta mediante un **Código de Activación Efímero de Un Solo Uso (Out-of-Band)** permite que el administrador genere un código temporal mostrado una sola vez para entregarlo por un canal interno autorizado, sin conocer ni definir jamás la contraseña definitiva del usuario (principio de no repudio), manteniendo 100% intacto el flujo actual por correo (`POST /api/admin/users/invite` y `[SAST-FIX #6]`).

## What Changes

- Incorporar el modo de alta `MANUAL_CODE` coexistiendo con el modo `EMAIL` actual.
- Actualizar `prisma/schema.prisma` (y crear su migración) con el enum `ActivationMode { EMAIL MANUAL_CODE }` y agregar en `model Member` las columnas `activationMode`, `activationCodeHash`, `activationCodeExpiresAt` y `activationCodeAttempts` (con índice sobre `activationCodeHash`), manteniendo `invitationTokenHash` exclusivo del flujo por correo.
- Crear `src/lib/manual-activation-code.ts` (sin `import 'server-only'` para compatibilidad con workers/scripts conforme a la regla #13 de `AGENTS.md`) con generación CSPRNG de 16 caracteres en formato `XXXX-XXXX-XXXX-XXXX` (alfabeto Base32 sin caracteres ambiguos `0/O/1/I/L`, 80 bits de entropía), normalización de entrada, almacenamiento exclusivo como HMAC-SHA256 ligado al contexto `(memberId, email)` derivado de `getAuthSecretOrThrow()`, comparación en tiempo constante (`crypto.timingSafeEqual`), TTL de 30 minutos y bloqueo automático al 5.º intento fallido.
- Extraer `src/lib/invite-session-cookie.ts` (sin `import 'server-only'`) para compartir la firma y emisión de la cookie `invite_session` `HttpOnly` entre `src/app/api/auth/invite/accept/route.ts` y `src/app/api/auth/activate/route.ts`, reutilizando `/auth/complete-registration` y `validatePasswordStrength`.
- Crear endpoints dedicados sin alterar el contrato de `POST /api/admin/users/invite`:
  - `POST /api/admin/users/manual-activation`: crea `User` + `Member` + `CompanyAccess` en estado `PENDING` sin invocar `sendInvitationEmail`, devuelve el código una sola vez con `Cache-Control: no-store, private, no-cache, max-age=0` y `Pragma: no-cache`, aplica rate limiting y registra evento en `AuditLog` sin exponer secretos.
  - `POST /api/admin/users/manual-activation/[id]/regenerate`: valida pertenencia a la organización, invalida el código anterior, reinicia el contador de intentos a `0`, genera nuevo código con TTL de 30 min y registra la regeneración en `AuditLog`.
  - `POST /api/auth/activate`: activación pública con `email + code`, validación CSRF (`Origin`/`Referer`), límite de payload ≤ 16KB, rate-limit dual por IP y por correo, tiempo de respuesta uniforme anti-enumeración, incremento atómico de intentos (bloqueo al 5.º fallo), consumo atómico de un solo uso y emisión de la cookie `invite_session` (o aprobación inmediata si el usuario ya tenía contraseña en otra organización).
- Ampliar únicamente `GET /api/admin/users/invite` con metadatos seguros (`activationMode`, `activationCodeExpiresAt`, `activationCodeExpired`, `activationCodeLocked`), dejando `POST /api/admin/users/invite` y `[SAST-FIX #6]` intactos.
- Registrar el permiso granular `Permission.USER_MANUAL_ACTIVATION` y `granularPermissions.orgUsersManualActivation` en `src/lib/permissions.ts`, `src/lib/admin-roles.ts` y su `Switch` correspondiente en `/admin/roles` (`src/app/admin/roles/page.tsx`) conforme a la regla #10 de `AGENTS.md`.
- Endurecer `src/lib/audit.ts` (redacción de claves `activationcode` y `activationcodehash`), `src/lib/rate-limit.ts` (claves `manualActivateIp` y `manualActivateEmail` en `AUTH_RATE_LIMITS`), `src/lib/mail.ts` (bloquear fallback automático a `smtp.ethereal.email` cuando `NODE_ENV === 'production'`) y `src/proxy.ts` (permitir `/auth/activate` en `isAuthNextAuthInternalPath`).
- Actualizar la UI en `src/components/admin/user-invitation-form.tsx` (selector de modo y modal de exhibición única con limpieza al cerrar), `src/app/admin/users/page.tsx` (badges `Correo` / `Código manual`, `Expirado` / `Bloqueado` y acción **Regenerar código**), crear `src/app/auth/activate/page.tsx` y agregar el enlace *"¿Tienes un código de activación?"* en `src/components/auth/signin-form.tsx`.

## Impact

- **Affected specs:** gestión de usuarios (`/admin/users`), roles y permisos granulares (`/admin/roles`), autenticación y registro de usuarios (`/auth/signin`, `/auth/complete-registration`), auditoría (`AuditLog`) y correo saliente (`mail.ts`).
- **Affected code:**
  - `prisma/schema.prisma` y nueva migración Prisma
  - `src/lib/manual-activation-code.ts` *(nuevo)*
  - `src/lib/invite-session-cookie.ts` *(nuevo)*
  - `src/lib/user-invitation-service.ts`
  - `src/lib/audit.ts`
  - `src/lib/rate-limit.ts`
  - `src/lib/mail.ts`
  - `src/lib/permissions.ts`
  - `src/lib/admin-roles.ts`
  - `src/proxy.ts`
  - `src/app/api/auth/invite/accept/route.ts`
  - `src/app/api/auth/activate/route.ts` *(nuevo)*
  - `src/app/api/admin/users/manual-activation/route.ts` *(nuevo)*
  - `src/app/api/admin/users/manual-activation/[id]/regenerate/route.ts` *(nuevo)*
  - `src/app/api/admin/users/invite/route.ts` *(solo `GET`)*
  - `src/app/admin/roles/page.tsx`
  - `src/app/admin/users/page.tsx`
  - `src/components/admin/user-invitation-form.tsx`
  - `src/app/auth/activate/page.tsx` *(nuevo)*
  - `src/components/auth/signin-form.tsx`
- **Affected data:** `members` (nuevas columnas para activación manual sin modificar registros existentes cuyo default será `EMAIL`), `audit_logs` y `custom_roles` (`granular_permissions`).
- **No-regression guarantee:** `POST /api/admin/users/invite` mantiene intacto su comportamiento y contrato JSON sin exponer `invitationToken` (`[SAST-FIX #6]`).

## Flujo Funcional (Perspectiva Usuario y Administrador)

1. **Administrador (`/admin/users`):** Selecciona el modo **Código manual (sin correo)**, captura nombre, correo identificador de acceso, rol y empresas, y envía el formulario. El sistema crea al usuario en estado pendiente sin enviar correos y abre una ventana modal mostrando una sola vez la URL `/auth/activate`, el código `XXXX-XXXX-XXXX-XXXX` y su vigencia (30 min) para compartirlo por un canal interno autorizado.
2. **Usuario Final (`/auth/activate` -> `/auth/complete-registration`):** Ingresa desde `/auth/signin` (*"¿Tienes un código de activación?"*) o desde el enlace recibido, captura su correo y el código temporal. Al validarse, el código se invalida para siempre y el usuario define su propia contraseña segura (≥ 12 caracteres, 3 de 4 tipos). Si el usuario ya tenía contraseña activa en otra organización, su membresía se aprueba directamente.
3. **Contingencias:** Si el código expira (30 min) o se bloquea tras 5 intentos fallidos, el administrador visualiza el estado `Expirado` o `Bloqueado` en Pendientes y puede pulsar **Regenerar código** para emitir uno nuevo e invalidar el anterior.

## ADDED Requirements

### Requirement: Manual activation provisioning without email

El sistema SHALL permitir que un administrador autorizado dé de alta un usuario en su organización usando el modo `MANUAL_CODE` a través de `POST /api/admin/users/manual-activation`, sin invocar envío de correo electrónico.

#### Scenario: Admin creates pending member with manual code

- **WHEN** un administrador con permiso válido envía nombre, correo, rol y empresas a `POST /api/admin/users/manual-activation`
- **THEN** el sistema crea `User` (si no existía), `Member` en estado `PENDING` con `activationMode = 'MANUAL_CODE'` y `CompanyAccess` en una transacción atómica, sin enviar ningún correo SMTP.
- **THEN** se almacena únicamente el HMAC-SHA256 del código ligado a `(memberId, email)` con expiración a 30 minutos y `activationCodeAttempts = 0`.

#### Scenario: Provider role validation in manual mode

- **WHEN** el rol seleccionado corresponde a proveedor y faltan `providerRfc`, `providerName` o `companyIds`
- **THEN** la validación Zod/negocio rechaza la solicitud con `400 Bad Request` sin crear registros parciales.

### Requirement: One-time code display and no-store caching

El código de activación en texto plano SHALL entregarse al administrador únicamente en la respuesta de creación o regeneración, con prohibición estricta de caché y sin persistencia recuperable.

#### Scenario: Non-cacheable admin response and single modal view

- **WHEN** `POST /api/admin/users/manual-activation` o `regenerate` responde exitosamente
- **THEN** la respuesta HTTP incluye `Cache-Control: no-store, private, no-cache, max-age=0` y `Pragma: no-cache`.
- **THEN** el modal de UI muestra el código una única vez, limpia el estado en memoria al cerrarse y `GET /api/admin/users/invite` nunca retorna el código ni su hash.

### Requirement: Public activation with email and code

El sistema SHALL proveer el endpoint `POST /api/auth/activate` y la página pública `/auth/activate` para canjear `email + code` por el flujo de creación de contraseña en `/auth/complete-registration`.

#### Scenario: Valid activation for new user without password

- **WHEN** el usuario nuevo envía su correo y código válido en `/auth/activate`
- **THEN** el backend consume el código de forma atómica (borrando `activationCodeHash` y expiración), emite la cookie `invite_session` `HttpOnly` firmada y redirige a `/auth/complete-registration` para que defina su propia contraseña conforme a `validatePasswordStrength`.

#### Scenario: Valid activation for existing user with password in another organization

- **WHEN** el correo corresponde a un `User` que ya tiene contraseña configurada en otra organización
- **THEN** `POST /api/auth/activate` consume el código atómicamente, aprueba directamente la membresía (`status = 'APPROVED'`) sin pedir nueva contraseña y redirige a `/auth/signin`.

### Requirement: Code regeneration and revocation

El sistema SHALL permitir regenerar un código manual pendiente mediante `POST /api/admin/users/manual-activation/[id]/regenerate` únicamente dentro de la misma organización.

#### Scenario: Regenerating invalidates previous code and resets attempts

- **WHEN** un administrador de la misma organización solicita regenerar el código de un `Member` en estado `PENDING`
- **THEN** se genera un nuevo código HMAC-SHA256 con 30 minutos de vigencia, `activationCodeAttempts` se reinicia a `0` y el código anterior queda inmediatamente inválido.

#### Scenario: Cross-tenant isolation (BOLA/IDOR protection)

- **WHEN** un administrador de la Organización B intenta regenerar el código de un `Member` perteneciente a la Organización A
- **THEN** el endpoint responde `403 Forbidden` y no modifica ni consulta el registro ajeno.

### Requirement: Brute-force lockout and dual rate limiting

El sistema SHALL bloquear el código tras 5 intentos fallidos y aplicar límites de tasa tanto por IP como por correo normalizado.

#### Scenario: Lockout after 5 wrong code attempts

- **WHEN** se envían 5 códigos incorrectos contra un mismo `Member` pendiente
- **THEN** el contador `activationCodeAttempts` se incrementa atómicamente y al llegar al 5.º fallo el backend anula `activationCodeHash` (`null`), bloqueando cualquier activación posterior incluso con el código original hasta que un administrador lo regenere.

#### Scenario: Dual rate limit exceeded

- **WHEN** se excede `AUTH_RATE_LIMITS.manualActivateIp` o `AUTH_RATE_LIMITS.manualActivateEmail` (o el rate limit del endpoint admin)
- **THEN** la API responde `429 Too Many Requests` con header `Retry-After`.

### Requirement: Anti-enumeration, CSRF and cryptographic domain separation

La activación pública SHALL protegerse contra enumeración de cuentas, ataques CSRF y confusión entre tokens de correo y códigos manuales.

#### Scenario: Uniform error and timing on invalid inputs

- **WHEN** falla la activación por correo inexistente, usuario ya aprobado, código inválido, expirado o bloqueado
- **THEN** `POST /api/auth/activate` devuelve el mismo código HTTP y mensaje genérico con un tiempo de respuesta mínimo uniforme.

#### Scenario: CSRF origin validation and domain separation

- **WHEN** llega una petición `POST /api/auth/activate` con `Origin`/`Referer` no permitido
- **THEN** es rechazada con `403 Forbidden`.
- **WHEN** se envía un token de invitación por correo a `/api/auth/activate` o un código manual a `/api/auth/invite/accept`
- **THEN** ambos endpoints rechazan el token por separación de columnas y formato criptográfico.

### Requirement: Granular RBAC permission

El alta manual sin correo SHALL estar gobernada por el permiso `Permission.USER_MANUAL_ACTIVATION` y su switch granular en `/admin/roles`.

#### Scenario: Role without manual activation permission

- **WHEN** un rol personalizado tiene deshabilitado `orgUsersManualActivation`
- **THEN** el usuario no puede ejecutar `POST /api/admin/users/manual-activation` ni `regenerate` (recibe `403 Forbidden`) y la opción se oculta/restringe en la UI.

### Requirement: Audit logging without secret leakage and production SMTP fallback guard

El sistema SHALL auditar creación, regeneración y activación sin registrar códigos ni hashes, y bloquear el fallback a Ethereal Email en producción.

#### Scenario: Audit trail and secret redaction

- **WHEN** ocurre un alta manual, regeneración o activación exitosa/fallida
- **THEN** se registra en `AuditLog` el actor, objetivo, organización, IP y modo `MANUAL_CODE`, y `audit.ts` redacta cualquier clave `activationcode` o `activationcodehash`.

#### Scenario: No Ethereal fallback in production

- **WHEN** `NODE_ENV === 'production'` y no existe configuración SMTP en BD ni variables de entorno
- **THEN** `src/lib/mail.ts` falla de forma explícita y controlada sin crear cuentas ni enviar tráfico saliente a `smtp.ethereal.email`.

## MODIFIED Requirements

### Requirement: Pending invitations listing metadata

`GET /api/admin/users/invite` SHALL devolver metadatos seguros (`activationMode`, `activationCodeExpiresAt`, `activationCodeExpired`, `activationCodeLocked`) para que `/admin/users` muestre badges diferenciados y el botón de regeneración, sin exponer jamás `invitationTokenHash` ni `activationCodeHash`. `POST /api/admin/users/invite` permanece sin cambios.

### Requirement: Admin users management UI and SignIn entry point

`/admin/users` SHALL incluir el selector de modo (*Invitación por correo* vs *Código manual sin correo*) y gestión de códigos expirados/bloqueados. `/auth/signin` SHALL mostrar un enlace visible *"¿Tienes un código de activación?"* dirigido a `/auth/activate`.

## Out of Scope

- Alta e inicio de sesión mediante `username` sin dirección de correo (Alternativa B) queda diferido a una especificación separada.
- Modificación del contrato o comportamiento de `POST /api/admin/users/invite` o `/api/admin/users/bulk-invite`.
