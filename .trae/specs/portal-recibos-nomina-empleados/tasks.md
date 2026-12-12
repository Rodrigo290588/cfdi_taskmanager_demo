# Tasks

> **Protocolo de Ejecución:** No iniciar la implementación de código sin autorización previa y explícita del usuario. Además, al concluir cada **Task** de esta lista, se deberá presentar un resumen claro de lo implementado y solicitar autorización explícita del usuario antes de comenzar con la siguiente **Task**.

- [x] Task 1: Modelar persistencia y migración SQL para empleados y bitácora de entrega.
  - [x] SubTask 1.1: Actualizar `prisma/schema.prisma` agregando `employeeRfc` y `employeeName` (con índice compuesto `organizationId + employeeRfc`) en `model Member`, el índice `organizationId + fechaPago` en `model PayrollReceipt`, el enum `PayrollDeliveryAction { VIEW_DETAIL DOWNLOAD_XML DOWNLOAD_PDF DOWNLOAD_ZIP }` y el modelo `PayrollReceiptDeliveryLog` (incluyendo `issuerRfc` con índice `organizationId + issuerRfc + createdAt`) con sus relaciones e índices compuestos.
  - [x] SubTask 1.2: Crear la migración idempotente en `prisma/migrations/` y ejecutar `npx prisma validate`, `npx prisma migrate deploy` y `npx prisma generate`.

- [x] Task 2: Crear helpers compartidos de validación corporativa, rol automático y contexto seguro (sin `import 'server-only'`).
  - [x] SubTask 2.1: Crear `src/lib/employee-validation.ts` con validación de RFC persona física (13 caracteres), bloqueo de dominios de correo comerciales/gratuitos (`isCorporateEmail`, `validateCorporateEmployeeEmail`), detector de rol `Empleado` (`isEmployeeRoleName`) y catálogos legibles SAT (motivos de cancelación, tipos de relación `04`, tipos de nómina y estatus SAT).
  - [x] SubTask 2.2: Crear `src/lib/employee-role.ts` con `ensureEmployeeRoleForOrganization(organizationId)` para garantizar el rol estándar `Empleado` (solo `employeePortalReceipts: true`, todos los demás módulos en `false`) y helper `isMemberEmployeeOnly`.
  - [x] SubTask 2.3: Crear `src/lib/employee-context.ts` con `resolveEmployeeContext(userId, orgId?)` para resolver `organizationId` y `employeeRfc` exclusivamente desde la sesión y BD en servidor.

- [x] Task 3: Configurar permisos granulares, JWT, proxy de seguridad y navegación.
  - [x] SubTask 3.1: Registrar `Permission.EMPLOYEE_PORTAL_VIEW` y `Permission.PAYROLL_DELIVERY_AUDIT_VIEW` en `src/lib/permissions.ts`, y agregar `employeePortalReceipts` y `payrollDeliveryAudit` en `src/lib/admin-roles.ts`.
  - [x] SubTask 3.2: Actualizar `GET /api/admin/roles` (`src/app/api/admin/roles/route.ts`) para garantizar la existencia del rol `Empleado` en la organización, y agregar los switches correspondientes en `/admin/roles` (`src/app/admin/roles/page.tsx`) conforme a la regla #10 de `AGENTS.md`.
  - [x] SubTask 3.3: Incluir `isEmployeeOnly` y `hasEmployeePortal` en el callback `jwt()` de `src/lib/auth.ts` y `src/auth-middleware.ts` (respetando la restricción de no importar Prisma/crypto estáticamente en `auth-middleware.ts`), y actualizar tipos en `src/types/` si aplica.
  - [x] SubTask 3.4: Actualizar `src/proxy.ts` para proteger `/employee/**`, redirigir al usuario con rol exclusivo `Empleado` hacia `/employee/receipts` si intenta abrir otros módulos y bloquear con `403` llamadas a APIs fuera de `/api/employee/**` (salvo `/api/auth`, `/api/user/member`, `/api/user/profile`).
  - [x] SubTask 3.5: Actualizar `src/app/api/user/member/route.ts` y `src/components/layout/sidebar.tsx` para ubicar **Mis Recibos de Nómina** (`/employee/receipts`) y **Bitácora de Entrega de Recibos** (`/dashboard/nomina/delivery-audit`) como **hijos del grupo `Nómina` existente**, mostrando al usuario con rol exclusivo `Empleado` el menú `Nómina` únicamente con su hijo *"Mis Recibos de Nómina"* y ocultando el resto de submenús de Nómina y demás módulos.

- [x] Task 4: Integrar el alta de empleados en los 3 canales existentes.
  - [x] SubTask 4.1: Extender `src/lib/user-invitation-service.ts` (`inviteUserToOrganization` y `provisionUserWithManualCode`) para detectar el rol `Empleado`, validar correo corporativo y RFC (13 chars), guardar `Member.employeeRfc` y `Member.employeeName`, enviar el correo de invitación cuando corresponda y aislar los permisos de la membresía.
  - [x] SubTask 4.2: Actualizar `/admin/users` (`src/components/admin/user-invitation-form.tsx`, `src/app/api/admin/users/invite/route.ts` y `src/app/api/admin/users/manual-activation/route.ts`) para capturar el RFC del empleado (con empresas opcionales) y devolver errores 400 claros ante correos comerciales o RFC inválidos.
  - [x] SubTask 4.3: Actualizar `/admin/users-bulk` (`src/app/api/admin/users/bulk-invite/route.ts` y `src/app/admin/users-bulk/page.tsx`) manteniendo exactamente las 6 columnas actuales, tomando el RFC del empleado en la columna 5 y el **nombre del empleado en la columna 6** cuando `Rol` sea `Empleado`, validando dominio corporativo, RFC y nombre por fila y **enviando el correo de invitación** (`sendInvitationEmail`) para que genere su contraseña.
  - [x] SubTask 4.4: Actualizar el webservice M2M `POST /api/external/users` (`src/schemas/external.ts`, `src/lib/external-user-provisioning.ts` y `src/app/api/external/users/route.ts`) para asignar automáticamente el rol `Empleado` cuando `rol_empresa` sea `"Empleado"`, exigir `rfc_empleado` (y soportar `nombre_empleado` o fallback a `nombre_usuario`), validar correo corporativo, **enviar el correo de invitación** (`inviteUserToOrganization` → `sendInvitationEmail`) para que genere su contraseña y mantener 100% retrocompatible el esquema para el resto de roles y para `cfdi-import`.

- [x] Task 5: Auditar y actualizar la plantilla PDF de nómina conservando su representación gráfica actual (RMF 2.7.1.7, Nómina 1.2 Rev. E y Cancelaciones).
  - [x] SubTask 5.1: Extender `InvoiceTemplateProps` y `generateCfdiPdfFromXml` (`src/components/pdf-templates/TemplateClassic.tsx`, `src/lib/cfdi-pdf.ts`) con `cancellationInfo` opcional (estatus SAT, fecha/motivo de cancelación, UUID sustituto y UUIDs sustituidos).
  - [x] SubTask 5.2: Actualizar `src/components/pdf-templates/TemplateNomina.tsx` **conservando y respetando la representación gráfica actual del proyecto**, corrigiendo `<title>` y la lectura de `HorasExtra` dentro de `Percepcion`, agregando fecha/hora de emisión, versión CFDI/Nómina, tipo de nómina, régimen fiscal receptor (`605`) y código postal receptor, además del banner de cancelación con UUID sustituto y la referencia de sustitución `04` cuando aplique.

- [x] Task 6: Implementar servicio de dominio y APIs del Portal de Empleados (`/api/employee/**`).
  - [x] SubTask 6.1: Crear `src/lib/employee-payroll-service.ts` (sin `server-only`, sin leer `xmlContent` en listados/resúmenes) con consultas paginadas multi-empresa filtradas por `organizationId + employeeRfc`, resolución batch de estatus SAT y sustituciones bidireccionales (`InvoiceRelatedCfdi` + `Cfdi`), cálculo de resumen anual excluyendo cancelados, detalle completo con cadena de sustituciones, obtención segura de XML (`InvoiceBlob` / `SatInvoice`) y registro en `PayrollReceiptDeliveryLog` + `AuditLog`.
  - [x] SubTask 6.2: Crear `GET /api/employee/receipts` y `GET /api/employee/summary`.
  - [x] SubTask 6.3: Crear `GET /api/employee/receipts/[uuid]` (registra `VIEW_DETAIL`), `GET /api/employee/receipts/[uuid]/xml` (registra `DOWNLOAD_XML`) y `GET /api/employee/receipts/[uuid]/pdf` (registra `DOWNLOAD_PDF`).
  - [x] SubTask 6.4: Crear `POST /api/employee/receipts/zip` con `JSZip`, límites de seguridad (500 XML / 60 PDFs), soporte para solo vigentes por defecto o carpeta `cancelados/` opcional, y registro de `DOWNLOAD_ZIP`.

- [x] Task 7: Construir interfaz del Portal de Empleados (`/employee/receipts`).
  - [x] SubTask 7.1: Crear la página `src/app/employee/receipts/page.tsx` y el componente principal `src/components/employee/employee-receipts-portal.tsx` con selector de ejercicio/fechas, filtros (estatus SAT, tipo de nómina, empresa emisora, búsqueda), tarjetas de resumen anual (solo vigentes), tabla paginada con indicadores de cancelación/sustitución clicables y modal de descarga masiva ZIP.
  - [x] SubTask 7.2: Crear `src/components/employee/employee-receipt-detail-dialog.tsx` con banner de cancelación, línea de tiempo/cadena de sustituciones navegable, desglose de percepciones (gravado/exento), deducciones, otros pagos/subsidio, horas extra, incapacidades, enmascaramiento parcial de CLABE y limpieza de estado al cerrar.

- [x] Task 8: Implementar Bitácora de Entrega de Recibos para Administradores de Nómina / RH.
  - [x] SubTask 8.1: Crear `GET /api/dashboard/nomina/delivery-audit` con autorización RBAC (`PAYROLL_DELIVERY_AUDIT_VIEW`), validación Zod estricta de **rango de fechas de búsqueda** (máx 366 días), filtros rápidos por **RFC del empleado**, **RFC de la empresa emisora** (`issuerRfc`), correo, UUID y tipo de acción, KPIs del periodo, paginación y exportación CSV con BOM UTF-8 (`\uFEFF`).
  - [x] SubTask 8.2: Crear `src/app/dashboard/nomina/delivery-audit/page.tsx` (bajo **Nómina → Bitácora de Entrega de Recibos**) en estado inicial vacío hasta aplicar rango de fechas, separación de filtros capturados vs aplicados (rango de fechas, RFC empleado, RFC empresa emisora, correo, UUID, acción), KPIs de cumplimiento RMF 2.7.5.2 / LFT Art. 101, tabla paginada y botón de exportación CSV.

- [x] Task 9: Pruebas automatizadas, QA manual y cierre de entrega.
  - [x] SubTask 9.1: Crear `tests/unit/lib/employee-validation.unit.test.ts` y `tests/unit/lib/employee-portal-isolation.unit.test.ts` cubriendo validación de correo corporativo, RFC persona física, esquema M2M `"Empleado"`, exclusión de cancelados y renderizado de `TemplateNomina`.
  - [x] SubTask 9.2: Ejecutar suites de pruebas unitarias/externas, `npx tsc --noEmit` y `npm run lint` sin regresiones.
  - [x] SubTask 9.3: Validar los casos de `guia-pruebas.md`, recordar al usuario ejecutar manualmente `npm run build` desde su terminal (Regla #11 de `AGENTS.md`) y actualizar `CHANGELOG.md` al cierre.

# Task Dependencies

- Task 2 depende de Task 1.
- Task 3 y Task 4 dependen de Tasks 1 y 2.
- Task 5 es independiente de Task 3/4, pero es requerida por Task 6.3 y Task 6.4.
- Task 6 depende de Tasks 1, 2 y 5.
- Task 7 depende de Tasks 3 y 6.
- Task 8 depende de Tasks 1, 2 y 3.
- Task 9 depende de Tasks 1 a 8.
