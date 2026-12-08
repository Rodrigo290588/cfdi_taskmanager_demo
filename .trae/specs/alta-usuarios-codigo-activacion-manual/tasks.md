# Tasks

- [x] Task 1: Modelar persistencia y núcleo criptográfico de activación manual.
  - [x] SubTask 1.1: Actualizar `prisma/schema.prisma` agregando `enum ActivationMode { EMAIL MANUAL_CODE }` y en `model Member` los campos `activationMode`, `activationCodeHash`, `activationCodeExpiresAt`, `activationCodeAttempts` e índice en `activationCodeHash`, y generar la migración Prisma correspondiente.
  - [x] SubTask 1.2: Crear `src/lib/manual-activation-code.ts` (sin `import 'server-only'`) con generación CSPRNG en formato `XXXX-XXXX-XXXX-XXXX` (80 bits, alfabeto sin `0/O/1/I/L`), normalización, HMAC-SHA256 ligado a `(memberId, email)`, comparación con `crypto.timingSafeEqual` y constantes TTL = 30 min y máximo 5 intentos.
  - [x] SubTask 1.3: Extraer `src/lib/invite-session-cookie.ts` (sin `import 'server-only'`) para emitir la cookie `invite_session` `HttpOnly` firmada y reutilizarlo en `src/app/api/auth/invite/accept/route.ts` manteniendo compatibilidad exacta con `src/app/api/auth/complete-registration/route.ts`.
  - [x] SubTask 1.4: Endurecer `src/lib/audit.ts` (redacción de `activationcode`/`activationcodehash`), `src/lib/rate-limit.ts` (límites `manualActivateIp` y `manualActivateEmail` en `AUTH_RATE_LIMITS`), `src/lib/mail.ts` (bloquear fallback automático a `smtp.ethereal.email` cuando `NODE_ENV === 'production'`) y `src/proxy.ts` (permitir `/auth/activate` en `isAuthNextAuthInternalPath`).

- [x] Task 2: Registrar permisos granulares y servicios de negocio.
  - [x] SubTask 2.1: Registrar `Permission.USER_MANUAL_ACTIVATION` en `src/lib/permissions.ts` y `granularPermissions.orgUsersManualActivation` en `src/lib/admin-roles.ts`.
  - [x] SubTask 2.2: Agregar el switch correspondiente en la interfaz de creación y edición de roles (`/admin/roles` en `src/app/admin/roles/page.tsx`) conforme a la regla #10 de `AGENTS.md`.
  - [x] SubTask 2.3: Implementar `provisionUserWithManualCode` y `regenerateManualActivationCode` en `src/lib/user-invitation-service.ts` reutilizando la creación transaccional de `User`, `Member` y `CompanyAccess` sin enviar correos.

- [x] Task 3: Implementar endpoints administrativos y de activación pública.
  - [x] SubTask 3.1: Crear `src/app/api/admin/users/manual-activation/route.ts` (`POST` con validación Zod, control RBAC + permiso granular, rate limit 20/min, `AuditLog` y headers `Cache-Control: no-store, private, no-cache, max-age=0`).
  - [x] SubTask 3.2: Crear `src/app/api/admin/users/manual-activation/[id]/regenerate/route.ts` (`POST` con validación de pertenencia multi-tenant, invalidación del código previo, reinicio de intentos y `AuditLog`).
  - [x] SubTask 3.3: Ampliar `GET` en `src/app/api/admin/users/invite/route.ts` para devolver `activationMode`, `activationCodeExpiresAt`, `activationCodeExpired` y `activationCodeLocked` sin exponer secretos y manteniendo `POST /api/admin/users/invite` (`[SAST-FIX #6]`) 100% intacto.
  - [x] SubTask 3.4: Crear `src/app/api/auth/activate/route.ts` (`POST` con validación CSRF `Origin`/`Referer`, límite de body ≤ 16KB, rate-limit dual IP + correo, tiempo mínimo uniforme anti-enumeración, incremento atómico de intentos con bloqueo al 5.º fallo, consumo atómico de un solo uso y emisión de cookie `invite_session` o aprobación directa si ya tenía contraseña).

- [x] Task 4: Actualizar interfaz de administración y pantallas públicas de activación.
  - [x] SubTask 4.1: Actualizar `src/components/admin/user-invitation-form.tsx` agregando selector de modo (*Invitación por correo* vs *Código manual sin correo*) y modal seguro de exhibición única con botones de copiado y limpieza del estado al cerrar.
  - [x] SubTask 4.2: Actualizar `src/app/admin/users/page.tsx` para mostrar badges diferenciados (`Correo`, `Código manual`, `Expirado`, `Bloqueado`) y botón **Regenerar código** en la lista de pendientes.
  - [x] SubTask 4.3: Crear `src/app/auth/activate/page.tsx` para capturar correo y código con autoformateo, manejar errores genéricos y redirigir a `/auth/complete-registration` (o `/auth/signin` cuando ya tenga contraseña).
  - [x] SubTask 4.4: Agregar enlace *"¿Tienes un código de activación?"* en `src/components/auth/signin-form.tsx` apuntando a `/auth/activate`.

- [x] Task 5: Implementar pruebas automatizadas unitarias, funcionales y SAST.
  - [x] SubTask 5.1: Crear `tests/unit/lib/manual-activation-code.unit.test.ts` cubriendo entropía/formato, normalización, HMAC ligado a `(memberId, email)`, verificación en tiempo constante y validación de expiración/bloqueo.
  - [x] SubTask 5.2: Crear `tests/auth/manual-activation.test.ts` cubriendo alta sin correo, exhibición única con headers `no-store`, consumo único (anti-replay), expiración 30 min, bloqueo al 5.º intento, regeneración, aislamiento multi-tenant, RBAC, CSRF, anti-enumeración, separación de dominios de token y auditoría sin fuga de secretos.
  - [x] SubTask 5.3: Verificar no regresión sobre el flujo actual de invitaciones por correo (`[SAST-FIX #6]`) y autenticación.

- [x] Task 6: Validación integral, QA manual y cierre de entrega.
  - [x] SubTask 6.1: Ejecutar `npm run test:unit`, `npm run test:auth` y `npm run lint` verificando que todas las suites pasen sin errores ni advertencias.
  - [x] SubTask 6.2: Ejecutar los casos funcionales (`TC-01` a `TC-08`) y de ciberseguridad (`SEC-01` a `SEC-10`) documentados en `guia-pruebas.md`.
  - [x] SubTask 6.3: Recordar al usuario ejecutar manualmente `npm run build` desde su terminal (conforme a la regla #11 de `AGENTS.md`).
  - [x] SubTask 6.4: Actualizar `CHANGELOG.md` con versión, fecha y resumen al preparar la entrega final.

# Task Dependencies

- Task 2 depende de Task 1.
- Task 3 depende de Tasks 1 y 2.
- Task 4 depende de Task 3.
- Task 5 puede iniciar en su parte unitaria (SubTask 5.1) tras SubTask 1.2, y su parte de integración/SAST (SubTasks 5.2 y 5.3) depende de Task 3.
- Task 6 depende de Tasks 1 a 5.
