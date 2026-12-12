# Portal de Recibos de Nómina para Empleados — Spec

## Por qué (Objetivo y Cumplimiento SAT / Laboral)

Todas las empresas en México están obligadas por la Ley del Impuesto sobre la Renta (LISR Art. 99, fracción III), el Código Fiscal de la Federación (CFF Art. 29) y la Ley Federal del Trabajo (LFT Art. 101) a expedir y entregar a sus trabajadores los comprobantes fiscales digitales (CFDI) de cada pago de nómina. Sin esta entrega y resguardo, la empresa corre el riesgo de perder la deducibilidad fiscal de su nómina o de no contar con evidencia suficiente ante una revisión del SAT o una aclaración laboral.

La **Regla 2.7.5.2 de la Resolución Miscelánea Fiscal (RMF)** establece expresamente que el patrón cumple con su obligación de entrega cuando pone a disposición del trabajador una **página web o portal seguro** desde el cual el empleado puede consultar y descargar por su propia cuenta tanto el archivo oficial **XML** como su representación impresa en **PDF**.

Este proyecto implementa un **Portal de Recibos de Nómina para Empleados** integrado a la plataforma actual, cumpliendo con los estándares vigentes del SAT (**CFDI 4.0 + Complemento de Nómina 1.2 Revisión E** y **Regla RMF 2.7.1.7** para la representación impresa), protegiendo la privacidad de la información salarial y dejando una **bitácora auditable** que comprueba cuándo y qué comprobantes consultó o descargó cada colaborador.

---

## Qué cambia en la aplicación

- **Acceso con correo corporativo:** Los empleados iniciarán sesión usando su **correo electrónico corporativo** y su propia contraseña (aprovechando el inicio de sesión y los flujos de activación ya existentes). No se permitirá dar de alta empleados con correos personales o comerciales (como Gmail, Hotmail, Outlook, Yahoo, iCloud, Proton, etc.).
- **Rol automático `Empleado` y acceso exclusivo:** Toda cuenta registrada como empleado recibirá automáticamente el rol **`Empleado`**, el cual **únicamente** le permite entrar al menú **Nómina → Mis Recibos de Nómina**. No podrá ver los demás submenús de Nómina ni reportes administrativos, facturación, egresos, descargas masivas o recibos de otras personas.
- **Respeto a los 3 canales de alta existentes:**
  1. **Alta individual (`/admin/users`):** Tanto por invitación por correo electrónico como por código de activación manual, solicitando el **RFC del empleado (13 caracteres)** y validando que su correo sea corporativo.
  2. **Carga masiva por archivo (`/admin/users-bulk`):** Conserva exactamente la misma estructura de **6 columnas** separadas por `|` (`Correo | Nombre | Rol | Empresas | RFC Proveedor / Empleado | Nombre Proveedor / Empleado`). Cuando el rol sea `Empleado`, el RFC del empleado se coloca en la **columna 5** y el **nombre del empleado en la columna 6**; al procesarse el alta, el sistema envía automáticamente el **correo de invitación** al colaborador para que active su cuenta y genere su nueva contraseña.
  3. **Servicio automático externo (`POST /api/external/users`):** Cuando el sistema externo envíe el rol `"Empleado"`, la plataforma asignará automáticamente el rol `Empleado` de la organización, validará el correo corporativo, exigirá su RFC de persona física y enviará automáticamente el **correo de invitación** para que pueda generar su nueva contraseña.
- **Consulta multi-empresa limitada estrictamente a su RFC:** Si una organización agrupa varias razones sociales (empresas), el empleado podrá ver y descargar todos sus recibos de nómina de cualquiera de esas empresas, siempre y cuando el RFC del empleado registrado en su cuenta coincida exactamente con el RFC del receptor en el recibo timbrado.
- **Transparencia total en recibos cancelados y sustituciones:**
  - El empleado podrá ver tanto sus recibos **Vigentes** como los **Cancelados** (y los pendientes de verificación ante el SAT si existiera alguno), con un filtro rápido para elegir qué desea ver.
  - Si un recibo fue cancelado y reemplazado por otro nuevo, el sistema mostrará claramente el enlace al **recibo sustituto vigente**; y en el recibo nuevo mostrará a qué recibo anterior sustituye (incluso si hubo varias correcciones seguidas).
  - Los recibos cancelados **nunca se suman** en los totales ni en el resumen anual, y su PDF incluirá una marca de agua grande **`CANCELADO`** junto con el aviso del motivo y el folio que lo sustituye.
- **Resumen acumulado anual:** Tarjetas informativas con los totales del ejercicio seleccionado (únicamente de recibos vigentes): percepciones gravadas, percepciones exentas, total de percepciones, ISR retenido, otras deducciones, subsidio para el empleo causado, otros pagos y neto recibido, para facilitar al trabajador su declaración anual.
- **Descarga individual (XML y PDF) y descarga masiva en ZIP:**
  - Descarga individual del archivo **XML original** y de su **PDF** conservando la **representación gráfica actual de nómina del proyecto** (leyenda oficial, código QR de verificación SAT, números de serie de los certificados del patrón y del SAT, fechas de emisión y certificación, sellos digitales, cadena original, régimen fiscal `605`, código postal del empleado y desglose completo de percepciones, deducciones, otros pagos, subsidio, horas extra e incapacidades bajo **RMF 2.7.1.7** y **Nómina 1.2 Revisión E**).
  - Descarga masiva en un archivo **ZIP** por año o rango de fechas (solo XML, solo PDF o ambos). Por seguridad, el ZIP incluye por defecto únicamente recibos vigentes, con una casilla opcional para incluir los cancelados en una carpeta separada (`cancelados/`).
- **Bitácora de entrega y descargas para Administradores de Nómina / RH:** Cada vez que un empleado abre el detalle de un recibo, descarga un XML, descarga un PDF o genera un ZIP, queda registrada una evidencia con fecha, hora, correo, RFC del empleado, RFC de la empresa emisora, folio fiscal (UUID), formato y dirección IP. Los administradores de nómina contarán con una pantalla dedicada dentro de **Nómina → Bitácora de Entrega de Recibos** con filtros rápidos por **rango de fechas de búsqueda**, **RFC del empleado**, **RFC de la empresa emisora**, correo, UUID y tipo de acción, además de exportación a Excel (CSV).
- **Permisos configurables (`/admin/roles`):** Se agregan dos interruptores en la gestión de roles para controlar quién puede entrar al **Portal de Empleados** y quién puede consultar la **Bitácora de Entrega de Recibos**.
- **Origen de la información:** El portal lee directamente los recibos de nómina y sus archivos XML resguardados de forma segura en la plataforma (sin duplicar cargas ni alterar los procesos de timbrado o importación existentes).

---

## Flujo Funcional (Cómo lo vivirán los usuarios)

1. **Alta del empleado (RH / Administrador):**
   - Da de alta al colaborador desde **Usuarios (`/admin/users`)**, mediante **Carga Masiva (`/admin/users-bulk`)** o desde el sistema de nómina conectado al servicio externo.
   - Captura su nombre, correo corporativo, rol `Empleado` y su RFC de 13 caracteres. Si por error intenta usar un correo personal como `@gmail.com` o `@hotmail.com`, el sistema lo detiene y le indica que debe usar un correo corporativo.
2. **Activación e inicio de sesión (Empleado):**
   - El empleado recibe su invitación por correo (o su código de activación manual cuando aplique), crea su nueva contraseña personal y entra a la plataforma con su correo corporativo.
   - Al entrar, el sistema lo lleva **directamente a "Mis Recibos de Nómina"** (ubicado como único submenú hijo visible dentro de **Nómina**) y oculta los demás submenús de Nómina y de otras áreas.
3. **Consulta, revisión de cancelaciones y descargas (Empleado):**
   - En su pantalla principal ve el resumen acumulado de su año (solo recibos vigentes), filtros por año, fechas, empresa emisora, tipo de nómina (Ordinaria/Extraordinaria) y estatus (Todos / Vigentes / Cancelados).
   - Puede abrir el detalle completo de cualquier recibo, navegar entre recibos cancelados y sus sustitutos vigentes, descargar el **XML** o el **PDF** individual, o descargar todos los comprobantes de un periodo en un archivo **ZIP**.
4. **Control y auditoría de entrega (Administrador de Nómina / RH):**
   - Entra al menú **Nómina → Bitácora de Entrega de Recibos** (hijo del menú **Nómina** existente), selecciona un rango de fechas de búsqueda (por ejemplo, la quincena o el mes) y, si lo requiere, filtra rápidamente por **RFC del empleado**, **RFC de la empresa emisora**, correo o folio fiscal para consultar qué empleados visualizaron o descargaron sus recibos.
   - Si necesita respaldo para una auditoría fiscal o laboral, descarga el reporte en Excel (CSV).

---

## Requerimientos Funcionales y Reglas de Negocio

### Requerimiento 1: Validación de correo corporativo y RFC del empleado

Al registrar un empleado, el sistema debe validar que el correo pertenezca a un dominio corporativo (no comercial/gratuito) y que el RFC corresponda a una persona física válida en México (13 caracteres).

- **Escenario: Correo personal bloqueado en alta de empleado**
  - **CUANDO** un administrador o sistema externo intenta dar de alta un usuario con rol `Empleado` usando un correo `@gmail.com`, `@hotmail.com`, `@outlook.com`, `@yahoo.com`, `@icloud.com`, `@proton.me` o similar
  - **ENTONCES** el sistema rechaza el registro e informa claramente que el rol `Empleado` requiere una cuenta de correo corporativo.
- **Escenario: Formato de RFC inválido**
  - **CUANDO** se omite el RFC o se captura un RFC que no corresponde a persona física (13 caracteres)
  - **ENTONCES** el sistema impide el alta y solicita un RFC válido de 13 posiciones.

### Requerimiento 2: Rol automático `Empleado` y acceso restringido

Toda organización dispondrá automáticamente del rol estándar `Empleado`, diseñado exclusivamente para consultar los recibos propios del trabajador.

- **Escenario: Asignación automática y menú aislado**
  - **CUANDO** un usuario inicia sesión con una cuenta de rol `Empleado`
  - **ENTONCES** el sistema lo redirige automáticamente a **Nómina → Mis Recibos de Nómina** y oculta tanto los demás submenús de Nómina como cualquier otro módulo (Ingresos, Egresos, Tableros de RH/Contabilidad/Directivo, Bitácora de Entrega, Proveedores, Bóveda Fiscal, Descargas Masivas y Administración).
- **Escenario: Intento de acceso a rutas administrativas**
  - **CUANDO** un empleado intenta abrir manualmente en el navegador una dirección de administración o de otro tablero
  - **ENTONCES** el sistema bloquea el acceso y lo devuelve a su portal de recibos.

### Requerimiento 3: Alta por los 3 canales existentes (`/admin/users`, `/admin/users-bulk` y servicio externo)

Los tres mecanismos actuales de alta deben soportar empleados sin romper el funcionamiento previo de usuarios internos y proveedores.

- **Escenario: Alta individual en `/admin/users` (invitación por correo o código manual)**
  - **CUANDO** el administrador selecciona el rol `Empleado` en `/admin/users`
  - **ENTONCES** se muestra el campo obligatorio de RFC del empleado, no se exige seleccionar empresas manualmente (podrá ver recibos de cualquier empresa de su organización) y al enviar se asigna automáticamente el rol `Empleado`.
- **Escenario: Carga masiva en `/admin/users-bulk` con 6 columnas**
  - **CUANDO** se sube un archivo `.txt` separado por `|` manteniendo las 6 columnas actuales y la columna `Rol` indica `Empleado`
  - **ENTONCES** el sistema toma el RFC del empleado desde la **columna 5** y el **nombre del empleado desde la columna 6**, valida el correo corporativo y el RFC fila por fila, da de alta a los empleados válidos con el rol `Empleado` y **les envía el correo de invitación** para que generen su nueva contraseña.
- **Escenario: Alta automática desde el webservice externo**
  - **CUANDO** el servicio externo envía un registro con `rol_empresa` igual a `"Empleado"`
  - **ENTONCES** la plataforma asigna automáticamente el rol `Empleado` de la organización, exige el RFC del empleado, valida que su correo sea corporativo y **le envía el correo de invitación** para que active su cuenta y genere su nueva contraseña.

### Requerimiento 4: Aislamiento estricto por RFC del receptor

Un empleado jamás podrá consultar, previsualizar ni descargar recibos que pertenezcan a otro trabajador o a otra organización.

- **Escenario: Consulta multi-empresa del mismo trabajador**
  - **CUANDO** el empleado tiene recibos emitidos por dos empresas distintas dentro de su misma organización y entra a su portal
  - **ENTONCES** visualiza los recibos de ambas empresas únicamente donde el RFC del receptor en el CFDI coincida con el RFC registrado en su cuenta.
- **Escenario: Intento de consultar un recibo ajeno**
  - **CUANDO** se solicita el detalle, XML o PDF de un folio fiscal cuyo RFC receptor no coincide con el del empleado autenticado
  - **ENTONCES** el servidor niega el acceso sin entregar ningún archivo ni dato del comprobante.

### Requerimiento 5: Transparencia de recibos cancelados y relaciones de sustitución

El empleado debe distinguir de inmediato qué recibos son válidos ante el SAT y cuáles fueron cancelados o sustituidos.

- **Escenario: Recibo cancelado y vínculo con su sustituto**
  - **CUANDO** un recibo tiene estatus `Cancelado` ante el SAT
  - **ENTONCES** aparece en el listado con una etiqueta clara de `Cancelado`, su importe neto se muestra atenuado/tachado y **no se suma** en los totales; además muestra el motivo de cancelación y un enlace directo para abrir el recibo vigente que lo sustituye (si existe).
- **Escenario: Recibo vigente que sustituye a uno anterior**
  - **CUANDO** un recibo vigente sustituye a uno o más recibos cancelados previos (relación tipo `04`)
  - **ENTONCES** muestra la referencia al recibo sustituido y, en la ventana de detalle, despliega la cadena completa de sustituciones para evitar confusiones.

### Requerimiento 6: Representación impresa PDF conforme al SAT (RMF 2.7.1.7 y Nómina 1.2 Rev. E)

El PDF descargado desde el portal debe conservar la **representación gráfica actual de recibos de nómina del proyecto** y servir como representación impresa válida para el trabajador.

- **Escenario: Descarga de PDF de recibo vigente o cancelado**
  - **CUANDO** el empleado descarga el PDF de un recibo
  - **ENTONCES** el sistema utiliza la representación gráfica de nómina existente en la plataforma (conservando su diseño visual) e incluye la leyenda *"Este documento es una representación impresa de un CFDI"*, código QR de verificación ante el SAT, folio fiscal (UUID), RFC del patrón y del trabajador, números de serie de los certificados del patrón y del SAT, fechas y horas de emisión y certificación, régimen `605`, código postal del trabajador, sellos digitales, cadena original y el desglose completo de percepciones (gravadas/exentas), deducciones, otros pagos, subsidio causado, horas extra e incapacidades. Si el recibo está cancelado, muestra además una marca de agua **`CANCELADO`** y el aviso con el folio sustituto.

### Requerimiento 7: Resumen acumulado anual y descarga masiva en ZIP

El portal debe facilitar al colaborador la preparación de su declaración anual y el resguardo de sus comprobantes.

- **Escenario: Resumen acumulado del ejercicio**
  - **CUANDO** el empleado selecciona un ejercicio fiscal (año)
  - **ENTONCES** las tarjetas de resumen calculan percepciones gravadas, percepciones exentas, ISR retenido, otras deducciones, subsidio al empleo causado y neto recibido tomando **exclusivamente** recibos vigentes.
- **Escenario: Descarga masiva en archivo ZIP**
  - **CUANDO** el empleado solicita descargar en ZIP los recibos de un periodo o año eligiendo XML, PDF o ambos
  - **ENTONCES** el sistema genera un archivo `.zip` ordenado con todos los recibos vigentes seleccionados; si el usuario marca explícitamente la casilla para incluir cancelados, estos se agregan separados dentro de una subcarpeta `cancelados/`.

### Requerimiento 8: Bitácora auditable de entregas y consulta para Administradores de Nómina

La empresa debe contar con evidencia verificable de cumplimiento ante el SAT y autoridades laborales.

- **Escenario: Registro automático de actividad del empleado**
  - **CUANDO** un empleado abre el detalle de un recibo o descarga su XML, PDF o archivo ZIP
  - **ENTONCES** el sistema registra automáticamente la evidencia con fecha, hora, correo, RFC, acción realizada, formato, folio fiscal e IP de origen.
- **Escenario: Consulta y exportación por el Administrador de Nómina**
  - **CUANDO** un usuario autorizado entra a **Nómina → Bitácora de Entrega de Recibos**, define un **rango de fechas de búsqueda** y opcionalmente filtra por **RFC del empleado**, **RFC de la empresa emisora**, correo, UUID o tipo de acción
  - **ENTONCES** visualiza los indicadores y el detalle de entregas del periodo y puede exportarlos a Excel (CSV con codificación UTF-8 para conservar acentos y `ñ`).

### Requerimiento 9: Gestión dinámica de permisos (`/admin/roles`)

Todo módulo nuevo debe poder habilitarse o restringirse desde la administración de roles.

- **Escenario: Configuración de interruptores en Roles y Permisos**
  - **CUANDO** un administrador abre `/admin/roles`
  - **ENTONCES** encuentra disponibles el rol `Empleado`, el interruptor para acceder al **Portal de Empleados** y el interruptor para consultar la **Bitácora de Entrega de Recibos**.

---

## Alcance de Áreas Impactadas

- **Administración de usuarios y roles:** Pantallas de alta individual (`/admin/users`), carga masiva (`/admin/users-bulk`), gestión de roles (`/admin/roles`) y servicio externo de alta de usuarios (`/api/external/users`).
- **Seguridad y navegación:** Control de inicio de sesión, permisos, protección de rutas y menú lateral para aislar al empleado exclusivamente dentro de su portal.
- **Generación de recibos PDF:** Plantilla de nómina actual del proyecto, conservando su representación gráfica y ajustando únicamente los campos SAT RMF 2.7.1.7, Nómina 1.2 Revisión E y avisos visuales de cancelación/sustitución.
- **Nuevas pantallas (ambas ubicadas como hijos del menú `Nómina` existente):**
  - Portal del Empleado: **Nómina → "Mis Recibos de Nómina"** (`/employee/receipts`).
  - Portal de RH / Administrador de Nómina: **Nómina → "Bitácora de Entrega de Recibos"** (`/dashboard/nomina/delivery-audit`).
- **Base de datos:** Campo de RFC de empleado en la membresía del usuario y nueva tabla para almacenar la bitácora de consultas y descargas de recibos.

---

## Fuera de Alcance (Primera Versión)

- Timbrado, emisión o cancelación directa de CFDI de nómina desde el portal (el portal es exclusivamente de consulta y descarga de recibos ya timbrados).
- Inicio de sesión mediante RFC en lugar de correo electrónico (se definió utilizar correo electrónico corporativo).
- Envío automático de notificaciones por correo cada vez que se carga un recibo nuevo o solicitudes de trámites de RH (vacaciones, cartas laborales), los cuales pueden incorporarse en una segunda etapa.
