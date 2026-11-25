# Tasks

- [x] Task 1: Confirmar el contrato canónico de CFDI recibidos.
  - [x] SubTask 1.1: Documentar qué tipos de CFDI se consideran recibidos y cuándo un CFDI debe permanecer en `Invoice`.
  - [x] SubTask 1.2: Confirmar la clave de deduplicación `organizationId + uuid` y las reglas de empresa receptora.
  - [x] SubTask 1.3: Identificar todos los consumidores que actualmente leen `Invoice` o `provider_uploaded_cfdis`.

- [x] Task 2: Crear el resolver compartido de estado de pago.
  - [x] SubTask 2.1: Extraer las reglas PUE, PPD, REP, saldo y estado manual.
  - [x] SubTask 2.2: Definir tipos seguros y etiquetas de negocio para los seis estados permitidos.
  - [x] SubTask 2.3: Agregar pruebas unitarias para pendiente, parcial, pagado y estados manuales.

- [x] Task 3: Unificar la persistencia del portal, JAR y descargas masivas.
  - [x] SubTask 3.1: Crear una operación idempotente de alta/complemento sobre `provider_uploaded_cfdis`.
  - [x] SubTask 3.2: Adaptar el flujo M2M que usa `cfdi-ingest` para CFDI recibidos nuevos, sin cambiar el tratamiento de CFDI emitidos.
  - [x] SubTask 3.3: Verificar que el worker de descargas masivas use la misma operación.
  - [x] SubTask 3.4: Mantener validación, cifrado XML, aislamiento multi-organización y auditoría.
  - [x] SubTask 3.5: Cubrir reintentos y cargas concurrentes sin duplicados.

- [x] Task 4: Alinear lecturas y reportes.
  - [x] SubTask 4.1: Hacer que el portal y el workpaper recibidos lean el registro canónico.
  - [x] SubTask 4.2: Adaptar el dashboard general para leer CFDI recibidos nuevos desde el registro canónico.
  - [x] SubTask 4.3: Mostrar el mismo estado de pago en portal, workpaper y reportes.
  - [x] SubTask 4.4: Revisar filtros, paginación, exportaciones y conteos para evitar dobles sumas.

- [x] Task 5: Crear diagnóstico histórico sin modificación de datos.
  - [x] SubTask 5.1: Crear un reporte de sólo lectura que compare UUID, XML, organización, empresa y estado.
  - [x] SubTask 5.2: Clasificar coincidencias, faltantes y conflictos.
  - [x] SubTask 5.3: Registrar evidencia y conteos sin consolidar, borrar ni actualizar las copias existentes.
  - [x] SubTask 5.4: Dejar documentada una futura migración como trabajo separado.

- [x] Task 6: Validar regresión y operación.
  - [x] SubTask 6.1: Probar los tres canales con factura PUE, factura PPD sin REP, REP parcial y REP completo.
  - [x] SubTask 6.2: Probar reintentos, importación duplicada y concurrencia.
  - [x] SubTask 6.3: Validar aislamiento entre organizaciones y empresas.
  - [x] SubTask 6.4: Ejecutar TypeScript, ESLint, pruebas focalizadas y pruebas de integración.
  - [x] SubTask 6.5: Actualizar `CHANGELOG.md` al cierre de la validación, sin consolidar históricos.

# Task Dependencies

- Task 2 depende de Task 1.
- Task 3 depende de Tasks 1 y 2.
- Task 4 depende de Task 3.
- Task 5 puede iniciar en paralelo con Task 3 y no modifica datos históricos.
- Task 6 depende de Tasks 2 a 5.
