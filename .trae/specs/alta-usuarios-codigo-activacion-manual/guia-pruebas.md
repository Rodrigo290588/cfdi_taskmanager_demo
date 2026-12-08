# Guía de Pruebas — Alta de Usuarios sin Correo (Código de Activación Manual)

## 1. Objetivo y Alcance

Validar de punta a punta el funcionamiento, la experiencia de usuario y los controles de ciberseguridad del alta de usuarios mediante **Código de Activación Efímero de Un Solo Uso (`MANUAL_CODE`)**, asegurando que:
- No se envían correos electrónicos en el modo manual.
- El flujo clásico de invitación por correo (`EMAIL`) permanece intacto.
- Se cumplen las reglas OWASP ASVS, NIST SP 800-63B y SAST del proyecto.

### Resumen del Flujo para QA
1. **Administrador (`/admin/users`):** Elige **Código manual (sin correo)**, captura los datos del usuario y recibe en un modal de exhibición única la URL `/auth/activate` y un código temporal (`XXXX-XXXX-XXXX-XXXX`) vigente por **30 minutos**. Lo entrega por un canal interno autorizado.
2. **Usuario Final (`/auth/activate` -> `/auth/complete-registration`):** Ingresa su correo y el código recibido. El sistema invalida el código inmediatamente y le permite crear su propia contraseña segura (mínimo 12 caracteres) para iniciar sesión en `/auth/signin`.

---

## 2. Pre-requisitos y Datos de Prueba

- Servicios de base de datos PostgreSQL y Redis activos (`docker compose up -d`).
- Migraciones Prisma aplicadas y servidor de desarrollo reiniciado tras los cambios.
- Contar con las siguientes cuentas de prueba:
  1. **Admin Org A:** Usuario Owner o `ADMIN` con permiso `orgUsersManualActivation` activo.
  2. **Usuario Limitado Org A:** Usuario con rol personalizado que tenga `orgUsersManualActivation = false`.
  3. **Admin Org B:** Administrador de una segunda organización distinta (para pruebas de aislamiento multi-tenant).
  4. **Usuario Existente Org B:** Usuario que ya tiene contraseña activa en la Organización B (para probar membresía cruzada).
- Preparar dos sesiones del navegador: una sesión normal (Admin) y una ventana de incógnito (Usuario nuevo), además de DevTools (pestaña **Network**) para inspeccionar headers y respuestas.

---

## 3. Casos de Prueba Funcionales

| ID | Escenario | Pasos de Ejecución | Resultado Esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Alta con código manual (flujo feliz) | 1. Iniciar sesión como **Admin Org A** e ir a `/admin/users`.<br>2. Seleccionar el modo **Código manual (sin correo)**.<br>3. Capturar nombre, correo nuevo, rol (`VIEWER`) y al menos una empresa.<br>4. Hacer clic en **Crear usuario**. | Se crea el usuario en la sección **Pendientes** con el badge `Código manual`, NO se envía correo alguno, y se abre el modal con la URL `/auth/activate`, el código `XXXX-XXXX-XXXX-XXXX` y la hora de expiración (+30 min). | [x] Aprobado |
| **TC-02** | Visualización única del código | 1. Copiar el código del modal de **TC-01** y cerrarlo.<br>2. Recargar la página `/admin/users` y revisar la respuesta de `GET /api/admin/users/invite` en Network. | El código **no vuelve a mostrarse** en pantalla ni aparece en el JSON de `GET /api/admin/users/invite` (ni el texto plano ni su hash). | [X] OK|
| **TC-03** | Activación y definición de contraseña por usuario final | 1. En ventana incógnito, abrir `/auth/signin` y hacer clic en **"¿Tienes un código de activación?"**.<br>2. En `/auth/activate`, ingresar el correo de **TC-01** y el código (probar también en minúsculas o sin guiones).<br>3. Pulsar **Continuar**.<br>4. En `/auth/complete-registration`, ingresar una contraseña válida (≥ 12 caracteres, 3 de 4 tipos) y confirmar. | Redirige a `/auth/complete-registration`, guarda la contraseña, marca la membresía como `APPROVED` y redirige a `/auth/signin`. El usuario inicia sesión con éxito y visualiza únicamente las empresas y permisos asignados. | [X] OK |
| **TC-04** | Alta de usuario con rol Proveedor en modo manual | 
1. En `/admin/users`, elegir modo **Código manual** y rol **Proveedor**.<br>
2. Intentar enviar sin `providerRfc`, `providerName` o sin empresa.<br>
3. Completar datos válidos y enviar.<br>
4. Activar desde `/auth/activate`. | El paso 2 muestra errores de validación y bloquea el envío; el paso 3 genera el código manual y al completarse la activación el proveedor accede con su `providerRfc` y empresas vinculadas. | [X] OK |
| **TC-05** | Usuario ya existente en otra organización | 1. Como **Admin Org A**, dar de alta por código manual el correo de **Usuario Existente Org B** (que ya tiene contraseña).<br>2. En incógnito, ir a `/auth/activate` e ingresar correo + código. | No solicita crear contraseña nueva; aprueba directamente su membresía en Org A (`APPROVED`) y redirige a `/auth/signin`. | [x] Aprobado |
| **TC-06** | Regeneración de código pendiente | 1. Crear un usuario pendiente por código manual (**código #1**).<br>2. En Pendientes, hacer clic en **Regenerar código** (**código #2**).<br>3. Intentar activar en `/auth/activate` con **código #1**.<br>4. Activar con **código #2**. | **Código #1** es rechazado inmediatamente; **código #2** activa la cuenta correctamente y reinicia la ventana de 30 minutos. | [x] Aprobado |
| **TC-07** | Convivencia con flujo clásico por correo | 1. En `/admin/users`, elegir **Invitación por correo** y crear un usuario.<br>2. Revisar la respuesta de `POST /api/admin/users/invite` en Network. | Se ejecuta el flujo tradicional por correo y la respuesta JSON **NO incluye** `invitationToken` (`[SAST-FIX #6]`). | [x] Aprobado |
| **TC-08** | Control de permiso granular en `/admin/roles` | 1. En `/admin/roles`, verificar el switch `orgUsersManualActivation`.<br>2. Iniciar sesión con **Usuario Limitado Org A** (`orgUsersManualActivation = false`).<br>3. Intentar acceder a la opción en UI y llamar directo a `POST /api/admin/users/manual-activation`. | La UI oculta o restringe el alta manual y el backend responde `403 Forbidden`. | [x] Aprobado |

---

## 4. Casos de Prueba de Ciberseguridad y Resiliencia

| ID | Control OWASP / SAST | Pasos de Ejecución | Resultado Esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | Uso único (Anti-Replay) | Tras completar **TC-03**, volver a `/auth/activate` e intentar enviar nuevamente el mismo correo y código ya utilizados. | Rechazado con error genérico (`400`/`401`), sin emitir cookie `invite_session`. | [x] Aprobado |
| **SEC-02** | Caducidad estricta (TTL 30 min) | En base de datos de prueba, ajustar `activation_code_expires_at` de un miembro pendiente a una fecha pasada (o esperar > 30 min) e intentar activar en `/auth/activate`. | Activación rechazada con error genérico; en `/admin/users` el registro muestra el badge `Expirado` con botón **Regenerar código**. | [x] Aprobado |
| **SEC-03** | Fuerza bruta (Bloqueo tras 5 intentos) | Ingresar un correo pendiente válido y enviar **5 códigos incorrectos** seguidos en `/auth/activate`; en el **intento 6**, enviar el código original correcto. | Al 5.º fallo el backend limpia `activation_code_hash = NULL` en BD. El intento 6 falla aunque el código sea el correcto; en `/admin/users` aparece `Bloqueado` y requiere regeneración. | [x] Aprobado |
| **SEC-04** | Rate limiting por IP / correo | Enviar ráfagas rápidas (> 5–10 peticiones/min) a `POST /api/auth/activate` o > 20/min a `POST /api/admin/users/manual-activation`. | El servidor responde `429 Too Many Requests` incluyendo el encabezado `Retry-After`. | [x] Aprobado |
| **SEC-05** | Anti-enumeración de correos | Comparar código HTTP, cuerpo de respuesta y tiempo aproximado para: (a) correo inexistente, (b) correo ya aprobado, (c) código incorrecto, (d) código expirado. | En los 4 casos el status HTTP y el mensaje de error son **idénticos** y el tiempo de respuesta se mantiene uniforme. | [x] Aprobado |
| **SEC-06** | Separación de dominios de token | 1. Enviar un código manual `XXXX-XXXX-XXXX-XXXX` a `POST /api/auth/invite/accept`.<br>2. Enviar un `invitationToken` de correo a `POST /api/auth/activate`. | Ambos endpoints rechazan los tokens cruzados. | [x] Aprobado |
| **SEC-07** | Aislamiento Multi-Tenant (BOLA / IDOR) | Autenticado como **Admin Org B**, enviar `POST /api/admin/users/manual-activation/<memberId_de_Org_A>/regenerate`. | Respuesta `403 Forbidden`; el usuario pendiente de Org A no sufre cambios ni invalida su código vigente. | [x] Aprobado |
| **SEC-08** | Política de contraseñas | En `/auth/complete-registration` tras activar por código, intentar guardar una clave débil (`12345678`, menor a 12 caracteres o que contenga el nombre/correo). | Rechazada en UI y en backend por `validatePasswordStrength`. | [x] Aprobado |
| **SEC-09** | Cero caché y cero fuga en logs / `AuditLog` | 1. Revisar headers de respuesta de `manual-activation` y `regenerate` en Network.<br>2. Revisar consola del servidor y tabla `audit_logs`. | Respuestas contienen `Cache-Control: no-store, private, no-cache, max-age=0` y `Pragma: no-cache`. `audit_logs` registra creación, regeneración y activación, pero **en ningún campo ni log aparece el código en claro ni su hash**. | [x] Aprobado |
| **SEC-10** | Protección CSRF en activación pública | Ejecutar un `POST /api/auth/activate` con header `Origin: https://evil.example` (ej. vía Postman/PowerShell). | Rechazado con `403 Forbidden` (CSRF). | [x] Aprobado |

---

## 5. Verificación Automatizada y Compilación

Ejecutar en terminal al finalizar la implementación:

```powershell
# 1. Suite focalizada de activación manual y regresión directa (audit / rate-limit)
npx cross-env NODE_ENV=test jest tests/unit/lib/manual-activation-code.unit.test.ts tests/unit/lib/audit.unit.test.ts tests/unit/lib/rate-limit.unit.test.ts tests/auth/manual-activation.test.ts --runInBand

# 2. Todas las pruebas unitarias bajo tests/unit
npx cross-env NODE_ENV=test jest tests/unit --runInBand

# 3. Pruebas de autenticación y SAST (incluye manual-activation.test.ts y no-regresión invite)
npm run test:auth

# 4. Verificación de tipos TypeScript y análisis estático ESLint
npx tsc --noEmit
npm run lint
```

> **Nota sobre `npm run test:unit`:** el script de `package.json` usa `--selectProjects unit`, pero mientras `projects` no esté definido en `jest.config.mjs` no selecciona archivos; por ello debe ejecutarse directamente con `npx cross-env NODE_ENV=test jest tests/unit --runInBand`.

> **Recordatorio obligatorio (`AGENTS.md` regla #11):** Ejecutar manualmente `npm run build` desde tu terminal para verificar que la compilación de Next.js finaliza sin errores antes de pasar a QA/producción.

---

## 6. Registro de Ejecución y Aprobación QA

- **Responsable QA:** `Usuario (Validación manual + automatizada)`
- **Fecha de ejecución:** `2026-12-08`
- **Resultado Jest (`tests/unit` / `test:auth`) / `tsc` / `lint`:** `[x] Aprobado` `[ ] Con observaciones`
- **Resultado `npm run build` manual:** `[x] Aprobado` `[ ] Con observaciones`
- **Evidencias adjuntas / Observaciones:**
  - `TC-01` a `TC-08` y `SEC-01` a `SEC-10` validados en entorno local (`2026-12-08`).
  - `npm run test:auth`: `7/7` suites (`52/52` pruebas) aprobadas.
