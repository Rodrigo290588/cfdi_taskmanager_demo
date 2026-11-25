# Unificar Persistencia de CFDI Multi-Canal Spec

## Why

El portal de proveedores, el JAR `cfdi-ingest` y las descargas masivas pueden procesar el mismo UUID usando almacenamientos diferentes. Esto puede producir una copia en el portal y otra en el dashboard general, además de estados de pago inconsistentes.

Se necesita una fuente única para los CFDI recibidos y un cálculo común del estado de pago, sin borrar información existente ni interrumpir los procesos actuales.

## What Changes

- Definir `provider_uploaded_cfdis` como registro canónico para CFDI recibidos asociados a una organización y UUID.
- Hacer que los tres canales consulten y actualicen ese registro mediante una operación idempotente por `(organizationId, uuid)`.
- Adaptar el JAR para que los CFDI recibidos nuevos utilicen el flujo canónico del portal de proveedores.
- Adaptar las lecturas del dashboard general para consultar el registro canónico cuando el CFDI sea recibido.
- Reutilizar un único resolver para estados automáticos y manuales de pago.
- Mantener la prioridad del estado manual registrado por `/api/external/provider-payments`.
- Evitar crear una segunda copia cuando el UUID ya exista, aunque el CFDI llegue por otro canal.
- Diseñar una reconciliación sólo informativa para registros históricos que ya existan en `invoice` y `provider_uploaded_cfdis`.
- Mantener compatibilidad para CFDI emitidos y otros procesos que legítimamente usan el modelo `Invoice`.
- Conservar el XML cifrado, las relaciones de complementos y los datos de auditoría existentes.
- Exponer el resultado de deduplicación y los conflictos de forma auditable, sin eliminar registros automáticamente.

## Impact

- Affected specs: importación M2M de CFDI, descargas masivas SAT, portal de proveedores, estados de pago y workpapers recibidos.
- Affected code: `src/app/api/import/route.ts`, `src/lib/invoice-import.ts`, `src/lib/external-cfdi-import-processing.ts`, `src/lib/provider-cfdi-storage.ts`, workers de importación/descarga y consultas de `dashboard_recibidos`.
- Affected data: `provider_uploaded_cfdis`, `provider_uploaded_cfdi_blobs`, relaciones de complementos de pago y nuevas lecturas de registros históricos de `invoice`.
- Los registros históricos duplicados sólo se detectan y reportan; no se consolidan, borran ni sobrescriben en esta fase.

## Contract Confirmed in Task 1

### CFDI received definition

Un CFDI se considera **recibido** para una organización cuando el RFC de una empresa a la que la organización tiene acceso coincide con el RFC receptor del XML. Incluye los tipos `I`, `E`, `T`, `P` y `N` que cumplan esta condición.

Los CFDI recibidos nuevos se persistirán en `provider_uploaded_cfdis` con su blob cifrado, relaciones de complementos y datos de pago. La clave lógica será `(organizationId, uuid)`, usando el UUID normalizado en mayúsculas.

### CFDI that remains in Invoice

`Invoice` seguirá siendo el modelo de los CFDI **emitidos**, es decir, aquellos cuyo RFC emisor pertenece a una entidad fiscal de la organización. También conserva los CFDI históricos ya almacenados allí durante esta fase.

El endpoint legado `/api/v1/ingest` continúa fuera de la migración funcional inicial: sólo escribe `Invoice` y no identifica de forma confiable la organización ni la empresa receptora necesarias para un registro canónico multi-organización.

### Intercompany case

Cuando una empresa de la organización sea emisor y otra sea receptora del mismo XML, la clasificación será `BOTH`. En ese caso se conservan dos proyecciones con propósitos distintos:

- La proyección emitida en `Invoice`.
- La proyección recibida en `provider_uploaded_cfdis`.

No se considera un duplicado indebido, porque representa simultáneamente la venta de una empresa y la compra de otra empresa de la misma organización.

### Deduplication and tenant isolation

`provider_uploaded_cfdis` ya cuenta con la restricción única `(organization_id, uuid)`. Ésta será la regla de deduplicación de CFDI recibidos nuevos y permite que el mismo UUID se conserve de forma aislada en organizaciones diferentes.

`Invoice` tiene una restricción única global por UUID. Por ello, la migración no debe intentar usarlo como repositorio canónico de recibidos ni copiar un CFDI recibido nuevo hacia ese modelo.

### Current import paths

- El portal `/provider/cfdis-report` ya persiste recibidos mediante `persistProviderAcceptedCfdis`.
- Las descargas masivas y la API externa en cola ya clasifican el XML; para la dirección `RECEIVED` usan `persistReceivedImportRunItem`, que termina en `persistProviderAcceptedCfdis`.
- El JAR actual usa `POST /api/import`, que llama a `createInvoiceFromXml` y actualmente guarda todo en `Invoice`; es el canal que debe adaptarse en la Tarea 3.
- El endpoint legado `POST /api/v1/ingest` escribe directamente en `Invoice` y queda explícitamente fuera del primer cambio para no alterar contratos externos no confirmados.

### Consumer inventory

Los consumidores actuales se agrupan de la siguiente manera:

- **Recibidos canónicos:** `dashboard_recibidos`, sus descargas XML/PDF de workpaper, `/api/provider/cfdis-report`, `/api/external/provider-payments`, reglas de proveedor, resúmenes de pago y alertas de cancelación.
- **Lectura multi-origen:** `fiscal-control-conciliation-service` y las rutas de `/api/mass-downloads/fiscal-control`, que consultan tanto `Invoice` como `ProviderUploadedCfdi`.
- **Emitidos y analítica histórica en Invoice:** `dashboard_fiscal`, `dashboard_nomina`, `org/dashboard`, `billing-summary`, descargas de facturas, proyecciones de complementos, métricas y drilldowns fiscales.
- **Flujos que requieren revisión durante la Tarea 4:** las rutas antiguas de carga de `dashboard_recibidos`, el dashboard general y cualquier métrica de `Invoice` que hoy clasifique recibidos por RFC.

## ADDED Requirements

### Requirement: Canonical received CFDI record

El sistema SHALL tratar `provider_uploaded_cfdis` como la fuente canónica de un CFDI recibido identificado por `organizationId + uuid`.

#### Scenario: First import through any supported channel

- **WHEN** un CFDI recibido válido llega por el portal, el JAR o una descarga masiva
- **THEN** se crea un único registro canónico con su XML cifrado, organización, empresa receptora, proveedor, tipo y metadatos de validación.

#### Scenario: Same UUID through a second channel

- **WHEN** el mismo UUID llega posteriormente por otro canal dentro de la misma organización
- **THEN** se actualiza o complementa el registro canónico existente y no se crea una segunda copia lógica.

#### Scenario: Same UUID in different organizations

- **WHEN** el UUID existe en otra organización
- **THEN** no se reutiliza el registro de la otra organización y se conserva el aislamiento multi-organización.

### Requirement: Idempotent concurrent persistence

La persistencia SHALL usar una operación atómica y segura ante reintentos concurrentes, basada en la clave única de organización y UUID.

#### Scenario: Retry after timeout

- **WHEN** un canal reintenta la misma carga después de un timeout
- **THEN** el resultado final contiene una sola copia y el contador o auditoría refleja el reintento sin duplicar el CFDI.

#### Scenario: Concurrent portal and worker import

- **WHEN** el portal y un worker procesan el mismo UUID simultáneamente
- **THEN** sólo una operación crea el registro y la otra complementa o reutiliza el registro existente sin error de duplicidad visible al usuario.

### Requirement: Shared payment status resolver

El sistema SHALL calcular el estado de pago mediante un resolver común para el portal, el JAR, las descargas masivas, el workpaper y los reportes.

Los estados de negocio permitidos SHALL ser:

- `Pendiente`
- `Parcialmente cobrado`
- `Pagado`
- `Inicial`
- `En proceso`
- `Completo`

#### Scenario: PUE invoice

- **WHEN** un CFDI con método de pago `PUE` no tiene un estado manual distinto
- **THEN** su estado automático es `Pagado`.

#### Scenario: PPD without related payment

- **WHEN** un CFDI `PPD` no tiene REP relacionado
- **THEN** su estado automático es `Pendiente`.

#### Scenario: PPD partial or complete payment

- **WHEN** los REP relacionados cubren sólo una parte del total
- **THEN** el estado es `Parcialmente cobrado`.
- **WHEN** los REP relacionados cubren el total
- **THEN** el estado es `Pagado`.

#### Scenario: Manual override

- **WHEN** existe un estado manual válido registrado por la API externa
- **THEN** el estado manual tiene prioridad sobre el cálculo automático, incluyendo `Inicial`, `En proceso`, `Pagado` y `Completo`.

### Requirement: Import channel compatibility

El sistema SHALL conservar las capacidades actuales de cada canal, pero los CFDI recibidos deberán terminar en el registro canónico.

#### Scenario: JAR M2M import

- **WHEN** el endpoint utilizado por `cfdi-ingest` recibe un CFDI recibido
- **THEN** identifica la organización y empresa receptora, ejecuta las validaciones equivalentes al portal y persiste o complementa `provider_uploaded_cfdis`.

#### Scenario: Mass download processing

- **WHEN** un worker procesa XML recibidos de una descarga masiva
- **THEN** reutiliza la misma persistencia canónica y el mismo resolver de pagos.

#### Scenario: Emitidos and legacy flows

- **WHEN** un CFDI emitido o un flujo no perteneciente al portal de recibidos usa `Invoice`
- **THEN** conserva su almacenamiento actual y no se mezcla con el registro canónico de recibidos.

### Requirement: General dashboard compatibility

El dashboard general SHALL conservar sus flujos actuales y deberá resolver los CFDI recibidos desde el registro canónico cuando exista una copia en `provider_uploaded_cfdis`.

#### Scenario: New received CFDI in dashboard

- **WHEN** un CFDI recibido nuevo se importa por el JAR o una descarga masiva
- **THEN** el dashboard general puede consultarlo sin crear una copia adicional en `Invoice`.

#### Scenario: Existing legacy invoice

- **WHEN** un CFDI histórico sólo existe en `Invoice`
- **THEN** continúa visible en el dashboard general y se marca para diagnóstico si coincide con un registro del portal.

### Requirement: Historical duplicate detection

El sistema SHALL ofrecer un diagnóstico sólo de lectura para detectar UUID presentes en ambos modelos antes de activar la unificación.

#### Scenario: Matching historical records

- **WHEN** un UUID de `Invoice` coincide con uno de `provider_uploaded_cfdis` dentro de la misma organización
- **THEN** se genera un resultado de coincidencia con diferencias de campos, XML, empresa y estado de pago, sin modificar los registros.

#### Scenario: Conflicting historical records

- **WHEN** existen diferencias relevantes entre las dos copias
- **THEN** el sistema marca un conflicto para revisión y no elimina ni sobrescribe la información.

#### Scenario: Reconciliation rerun

- **WHEN** la reconciliación se ejecuta nuevamente
- **THEN** produce el mismo resultado para los mismos datos y no crea registros adicionales ni cambia datos.

### Requirement: Deferred historical reconciliation

La consolidación de CFDI históricos SHALL mantenerse fuera de este cambio y requerirá una especificación, respaldo y aprobación independientes.

#### Scenario: Proposed historical migration

- **WHEN** se proponga consolidar registros históricos
- **THEN** se deberá ejecutar primero un diagnóstico por organización, conservar un respaldo verificable y presentar una simulación de los cambios.
- **THEN** cualquier UUID con diferencias de empresa, importe, fecha o huella XML deberá detenerse para revisión manual.

## MODIFIED Requirements

### Requirement: Existing provider payment status behavior

El cálculo actual del portal de proveedores SHALL conservar sus reglas funcionales, pero deberá extraerse a un resolver reutilizable. El estado manual continuará teniendo prioridad y las asociaciones de REP seguirán basándose en `payment_links_json` o en la representación canónica equivalente.

## REMOVED Requirements

### Requirement: Independent payment state per ingestion channel

**Reason**: Mantener estados independientes permite que el mismo CFDI aparezca con estados diferentes según la pantalla utilizada.

**Migration**: Los datos históricos sólo se analizarán y reportarán en esta fase. Una eventual consolidación requerirá una especificación y aprobación separadas.
