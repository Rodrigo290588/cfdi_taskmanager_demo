# Guía de Pruebas — Portal de Recibos de Nómina para Empleados

## 1. Objetivo de esta Guía

Esta guía está pensada para que **cualquier persona** (por ejemplo, alguien de Recursos Humanos, Nómina o un usuario común) pueda probar paso a paso desde su navegador que el **Portal de Recibos de Nómina para Empleados** funciona correctamente.

Con estas pruebas comprobaremos cuatro cosas principales:
1. Que los empleados se pueden dar de alta por los 3 medios del sistema usando **solo correo corporativo** y su **RFC**, y que automáticamente reciben el rol **Empleado**.
2. Que al entrar con su correo corporativo, el empleado **solo ve sus propios recibos de nómina** (de cualquier empresa del grupo) y no puede entrar a pantallas administrativas.
3. Que los recibos **Cancelados** y sus **recibos sustitutos** se muestran con total claridad, sin sumarse al total del año y con su marca de agua en el PDF.
4. Que cada consulta o descarga queda registrada en la **Bitácora de Entrega de Recibos** para el Administrador de Nómina, y se puede exportar a Excel.

---

## 2. Qué necesitas antes de empezar

Antes de iniciar las pruebas, ten a la mano lo siguiente:

- **La aplicación abierta y funcionando** en tu navegador (por ejemplo Google Chrome o Microsoft Edge).
- **Dos ventanas del navegador:**
  - **Ventana normal:** donde iniciarás sesión como **Administrador / RH**.
  - **Ventana en modo incógnito** (`Ctrl + Shift + N` en Chrome/Edge): donde iniciarás sesión como **Empleado** para no mezclar cuentas.
- **Un usuario Administrador** que pueda crear usuarios y ver la nómina.
- **Datos de un empleado de prueba que ya tenga recibos de nómina cargados en el sistema**, por ejemplo:
  - Su **RFC de 13 caracteres** (por ejemplo `LOPM900101AB1`).
  - Un **correo corporativo de prueba** (por ejemplo `maria.lopez@tuempresa.com`).
  - Un **correo personal** (por ejemplo `prueba@gmail.com` o `prueba@hotmail.com`) para comprobar que el sistema lo rechaza.
  - *(Ideal)* Que ese empleado tenga recibos de más de una empresa de la organización y al menos **un recibo cancelado y sustituido por otro**, para poder probar todos los escenarios.
- **El Bloc de Notas de Windows** (para crear un archivo `.txt` sencillo y probar la carga masiva).

> **Tip:** Si pruebas las invitaciones por correo en un entorno local donde los correos llegan a un buzón de pruebas o prefieres no usar correo saliente, también puedes probar el alta con **Código de activación manual** (caso `TC-03`), que te muestra el código directo en pantalla para activar la cuenta del empleado al instante.

---

## 3. Pruebas de Alta de Empleados (Cómo registrar empleados)

Realiza estas pruebas en tu **ventana normal**, habiendo iniciado sesión como **Administrador**.

| ID | Qué vamos a probar | Pasos que debes seguir | Qué debes ver (Resultado esperado) | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Dar de alta un empleado desde **Usuarios** (con invitación por correo) | 1. En el menú lateral izquierdo, entra a **Administración de la Organización → Usuarios**.<br>2. En el formulario de invitación, escribe el **Nombre** del empleado.<br>3. En **Correo electrónico**, escribe un correo corporativo válido (ej. `empleado1@tuempresa.com`).<br>4. En **Rol**, selecciona **`Empleado`**.<br>5. Verás que aparece el campo **RFC del Empleado**: escribe el RFC de 13 caracteres.<br>6. Haz clic en el botón para enviar la invitación. | El sistema acepta el registro sin exigir seleccionar empresas manualmente, asigna automáticamente el rol **`Empleado`**, muestra un mensaje de éxito y el usuario aparece en la lista de **Invitaciones Pendientes**. | [ ] |
| **TC-02** | Bloqueo de correos personales (Gmail, Hotmail, etc.) | 1. En la misma pantalla de **Usuarios**, llena los datos para dar de alta a un empleado con rol **`Empleado`**.<br>2. En **Correo electrónico**, escribe `alguien@gmail.com` (y después prueba con `alguien@hotmail.com` o `alguien@outlook.com`).<br>3. Escribe un RFC válido y haz clic en enviar. | El sistema **NO deja crear el usuario** y muestra un mensaje claro indicando que para el rol **Empleado** solo se permiten correos corporativos (no dominios comerciales). | [ ] |
| **TC-03** | Dar de alta un empleado usando **Código de activación manual** | 1. En **Usuarios**, cambia el modo de alta a **Código manual (sin correo)**.<br>2. Escribe el nombre, un correo corporativo nuevo (ej. `empleado2@tuempresa.com`), elige el rol **`Empleado`** y escribe el **RFC de 13 caracteres** del empleado que sí tiene recibos cargados.<br>3. Envía el formulario.<br>4. Copia el código temporal que aparece en la ventana emergente.<br>5. Abre tu **ventana incógnito**, entra a la página de inicio de sesión, haz clic en **"¿Tienes un código de activación?"**, escribe `empleado2@tuempresa.com` y pega el código.<br>6. Crea una contraseña segura (mínimo 12 caracteres, mayúsculas, minúsculas, número y símbolo) y guárdala. | Se genera el código sin enviar correos. Al activar en la ventana incógnito y crear la contraseña, la cuenta queda aprobada y lista para entrar como **Empleado**. | [ ] |
| **TC-04** | Dar de alta empleados por **Carga Masiva** (archivo `.txt`) | 1. Abre el **Bloc de Notas** y pega esta línea (cambiando el dominio, RFC y nombre por los reales):<br>`empleado3@tuempresa.com \| Carlos Ruiz \| Empleado \| \| RUCJ880512HT4 \| Carlos Ruiz López`<br>2. Guarda el archivo como `empleados.txt`.<br>3. En el sistema ve a **Administración → Carga Masiva Usuarios**.<br>4. Sube `empleados.txt` y haz clic en procesar.<br>5. Revisa la bandeja de entrada de `empleado3@tuempresa.com` y haz clic en el enlace de invitación para crear la nueva contraseña.<br>6. *(Prueba negativa)* Repite con otro archivo poniendo `@gmail.com` en el correo o un RFC de 10 letras en la columna 5. | El archivo correcto se procesa sin pedir nuevas columnas (usa las mismas **6 columnas**, con el RFC en la **columna 5** y el **nombre del empleado en la columna 6**), da de alta al empleado con rol **`Empleado`** y le **envía el correo de invitación** para que pueda generar su nueva contraseña. El archivo con `@gmail.com` o RFC incompleto es rechazado indicando exactamente en qué fila está el error. | [ ] |
| **TC-05** | Alta automática desde el **sistema externo (Webservice)** | 1. Pide al encargado del sistema externo (o usa Postman con las credenciales configuradas) que envíe una petición de alta de usuario indicando `"rol_empresa": "Empleado"`, un `"correo"` corporativo, el `"rfc_empleado"` de 13 caracteres y su nombre.<br>2. Revisa la bandeja de entrada del correo corporativo del empleado para confirmar que llegó la invitación y abre el enlace para crear su contraseña.<br>3. Prueba también enviar un correo `@yahoo.com` o `@gmail.com` para confirmar que lo rechaza.<br>4. Entra a **Administración → Usuarios** para verificar al usuario creado. | Cuando el correo es corporativo y el RFC es válido, el sistema lo registra asignándole automáticamente el rol **`Empleado`** y **envía el correo de invitación** para que genere su nueva contraseña. Cuando el correo es comercial, lo rechaza con mensaje claro. | [ ] |
| **TC-06** | Revisar permisos en **Roles y Permisos** | 1. Entra a **Administración → Roles y Permisos**.<br>2. Busca el rol **`Empleado`** y haz clic en editar/ver.<br>3. Busca el rol **`Administrador`** (o tu rol personalizado de RH) y haz clic en editar. | En el rol **`Empleado`** verás encendido únicamente el permiso del **Portal de Empleados (Consultar Mis Recibos de Nómina)** y todos los demás módulos apagados. En **`Administrador`** verás el interruptor **Bitácora de Entrega de Recibos** dentro de la sección de Nómina. | [ ] |

---

## 4. Pruebas del Portal de Empleados (Experiencia del Trabajador)

Realiza estas pruebas en tu **ventana incógnito**, iniciando sesión con el **correo corporativo y contraseña** del empleado que activaste en `TC-03` (el que tiene recibos reales cargados).

| ID | Qué vamos a probar | Pasos que debes seguir | Qué debes ver (Resultado esperado) | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **TC-07** | Ingreso directo al portal y menú limpio | 1. En la ventana incógnito, entra a la pantalla de inicio de sesión.<br>2. Escribe el **correo corporativo** y contraseña del empleado y presiona **Iniciar sesión**. | Entras automáticamente a **"Mis Recibos de Nómina"**. En el menú de la izquierda **solo** ves el menú **Nómina** con su único submenú **"Mis Recibos de Nómina"** (no aparecen Tablero RH, Reporte de Nómina, Tablero Fiscal, Directivo, Bitácora de Entrega, Ingresos, Egresos, Empresas ni Administración). | [ ] |
| **TC-08** | Bloqueo de pantallas ajenas al empleado | 1. Con la sesión del empleado abierta, ve a la barra de direcciones arriba en tu navegador.<br>2. Borra la ruta final y escribe `/admin/users` y presiona Enter.<br>3. Haz lo mismo escribiendo `/dashboard/rh` o `/dashboard_fiscal`. | El sistema **no te deja entrar** a ninguna de esas páginas y te regresa automáticamente a **Mis Recibos de Nómina**. | [ ] |
| **TC-09** | Solo ves tus recibos (multi-empresa por RFC) | 1. Revisa la lista de recibos que aparece en pantalla.<br>2. Si tu empresa tiene varias razones sociales que te han pagado nómina, verifica si aparecen ambas en la columna **Empresa Emisora**. | Ves recibos de todas las empresas de la organización que le timbraron a **tu RFC**, y **ningún recibo** de otro empleado o con otro RFC. | [ ] |
| **TC-10** | Usar los filtros de búsqueda | 1. Cambia el selector de **Año / Ejercicio**.<br>2. Cambia el filtro de **Tipo de Nómina** (Ordinaria / Extraordinaria).<br>3. Si tienes varias empresas emisoras, filtra por una en específico.<br>4. Escribe parte de un folio fiscal (UUID) o folio interno en el buscador. | La tabla se actualiza al instante mostrando únicamente los recibos que coinciden con lo que seleccionaste. | [ ] |
| **TC-11** | Comprobar el **Resumen Acumulado del Año** | 1. Selecciona un año en el que tengas varios recibos (y de preferencia al menos uno cancelado).<br>2. Mira las tarjetas de arriba: **Total Percepciones (Gravado / Exento)**, **ISR Retenido**, **Subsidio al Empleo** y **Neto Recibido**.<br>3. Filtra la tabla en **"Solo Vigentes"** y suma manualmente con una calculadora los netos de ese año. | Los montos de las tarjetas **coinciden exactamente** con la suma de los recibos **Vigentes**. Los recibos cancelados NO se suman. | [ ] |
| **TC-12** | Claridad en **Recibos Cancelados y Sustituciones** | 1. Pon el filtro de estatus en **Todos** (o **Solo Cancelados**) y ubica un recibo marcado como **`Cancelado`**.<br>2. Observa el texto debajo del estatus y haz clic en el enlace **"Sustituido por..."**.<br>3. Se abrirá el detalle del recibo nuevo vigente: revisa la sección de **Sustituciones / CFDI Relacionados**.<br>4. Haz clic de regreso en el recibo anterior si deseas navegar la cadena. | El recibo cancelado muestra su etiqueta roja **`Cancelado`**, su importe aparece atenuado/tachado, indica el motivo de cancelación y tiene un enlace directo al recibo nuevo. Al abrir el recibo nuevo, también te indica a qué recibo anterior sustituye. | [ ] |
| **TC-13** | Ver detalle y descargar **PDF** (Vigente y Cancelado) | 1. Haz clic en **Ver Detalle** de un recibo vigente y revisa que aparezcan tus datos, percepciones (gravado y exento), deducciones, subsidio, horas extra e incapacidades (si aplican) y tu CLABE parcialmente oculta (`****1234`).<br>2. Haz clic en **Descargar PDF** y abre el archivo descargado.<br>3. Repite el paso 2 descargando el **PDF de un recibo Cancelado**. | El PDF del recibo **Vigente** conserva la **misma representación gráfica de nómina que ya maneja el sistema** y muestra: tu nombre y RFC, RFC de la empresa, código QR, fechas de emisión y certificación, números de certificado del patrón y del SAT, régimen `605`, código postal, sellos digitales, cadena original, desglose de conceptos y la leyenda *"Este documento es una representación impresa de un CFDI"*.<br>El PDF del recibo **Cancelado** muestra además la marca de agua grande **`CANCELADO`** y el aviso con el folio que lo sustituye. | [ ] |
| **TC-14** | Descargar el archivo **XML** | 1. En cualquier recibo de la tabla (o dentro de su ventana de detalle), haz clic en **Descargar XML**.<br>2. Ve a tu carpeta **Descargas** de Windows y haz doble clic en el archivo `.xml` (puedes abrirlo con Edge, Chrome o el Bloc de Notas). | Se descarga un archivo `.xml` completo y legible que corresponde exactamente al recibo elegido. | [ ] |
| **TC-15** | Descarga masiva en archivo **ZIP** | 1. Haz clic en el botón **Descargar ZIP**.<br>2. Elige un año o periodo y selecciona formato **XML + PDF**, dejando **apagada** la casilla de *"Incluir recibos cancelados"*. Descarga el archivo y ábrelo en Windows.<br>3. Repite la descarga ahora **marcando** la casilla *"Incluir recibos cancelados"*. | En la primera descarga, el `.zip` trae únicamente tus recibos **Vigentes** (en `.xml` y `.pdf`).<br>En la segunda descarga, los recibos cancelados vienen claramente separados dentro de una carpeta llamada **`cancelados/`** (y sus PDFs llevan la marca de agua `CANCELADO`). | [ ] |

---

## 5. Pruebas de la Bitácora de Entrega (Experiencia del Administrador de Nómina / RH)

Vuelve a tu **ventana normal** donde tienes la sesión del **Administrador**.

| ID | Qué vamos a probar | Pasos que debes seguir | Qué debes ver (Resultado esperado) | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **TC-16** | Pantalla inicial limpia (bajo el menú **Nómina**) | 1. En el menú lateral izquierdo, abre el menú **Nómina** y haz clic en su submenú **Bitácora de Entrega de Recibos**. | La pantalla abre limpia sin cargar miles de registros de golpe, pidiéndote seleccionar **Fecha Inicio** y **Fecha Fin** para consultar. | [ ] |
| **TC-17** | Verificación de registros de entrega | 1. Selecciona la fecha de hoy en **Fecha Inicio** y **Fecha Fin** y haz clic en **Consultar / Aplicar filtros**.<br>2. Revisa la tabla y las tarjetas de resumen. | Aparecen registradas todas las acciones que acabas de hacer en la ventana incógnito (`Ver Detalle`, `Descarga XML`, `Descarga PDF` y `Descarga ZIP`), mostrando el correo del empleado, su RFC, el RFC de la empresa emisora, fecha y hora exacta, folio fiscal (UUID) y cantidad de recibos. | [ ] |
| **TC-18** | Filtrar por empleado, empresa emisora y fechas | 1. Ajusta el **rango de fechas de búsqueda**.<br>2. En el campo **RFC del Empleado**, escribe el RFC de tu empleado de prueba.<br>3. En el campo **RFC de la Empresa Emisora**, escribe el RFC de una de tus empresas.<br>4. Cambia el filtro de **Acción** (por ejemplo **Descarga PDF**) y haz clic en aplicar filtros. | La tabla y los indicadores se actualizan rápidamente mostrando únicamente las entregas que coinciden con ese rango de fechas, empleado, empresa emisora y acción. | [ ] |
| **TC-19** | Exportar evidencia a Excel (CSV) | 1. Con tus filtros aplicados en la bitácora, haz clic en **Exportar a Excel (CSV)**.<br>2. Abre el archivo descargado haciendo doble clic para verlo en **Microsoft Excel**. | Excel abre el archivo correctamente mostrando acentos y la letra `ñ` sin símbolos raros, y los renglones del archivo coinciden exactamente con los registros filtrados en pantalla. | [ ] |

---

## 6. Verificación de Seguridad Básica (Comprobaciones Clave)

Estas 5 pruebas rápidas confirman que la información salarial de tus colaboradores está bien protegida:

| ID | Qué vamos a probar | Cómo hacerlo fácilmente | Resultado esperado | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | No puedes descargar un recibo de otra persona | 1. Como Administrador en la ventana normal, anota el folio fiscal (UUID) del recibo de nómina de **otro empleado distinto** al de tu prueba.<br>2. En la ventana incógnito (donde está logueado el Empleado A), pega en la barra de direcciones:<br>`<URL_DEL_SISTEMA>/api/employee/receipts/<UUID_DEL_OTRO_EMPLEADO>/pdf` y presiona Enter. | El sistema **bloquea la descarga** y muestra un mensaje de acceso no autorizado / no encontrado. Nunca descarga ni muestra datos del otro empleado. | [ ] |
| **SEC-02** | Sin sesión iniciada no hay acceso | 1. En la ventana incógnito (del Empleado), haz clic en **Cerrar sesión**.<br>2. Presiona el botón **Atrás** del navegador o intenta entrar directo a `/employee/receipts`. | El sistema te envía de regreso a la pantalla de **Iniciar sesión** y no muestra ningún recibo. | [ ] |
| **SEC-03** | Un empleado no puede ver la bitácora de RH | 1. Con la sesión del Empleado abierta en incógnito, escribe `/dashboard/nomina/delivery-audit` en la barra de direcciones y presiona Enter. | El sistema bloquea el acceso y te devuelve a **Mis Recibos de Nómina**. | [ ] |
| **SEC-04** | Un usuario interno sin permiso no ve la bitácora | 1. En `/admin/roles`, crea o edita un rol apagando el interruptor **Bitácora de Entrega de Recibos**.<br>2. Inicia sesión con un usuario que tenga ese rol. | La opción **Bitácora de Entrega de Recibos** no aparece en su menú de Nómina, y si intenta abrir la ruta manualmente, el acceso es denegado. | [ ] |
| **SEC-05** | Límites sanos en descarga masiva ZIP | 1. Intenta solicitar un ZIP en formato PDF de un rango muy amplio (si tienes más de 60 recibos en un mismo año, selecciona todo el año). | Si supera el límite permitido para generar PDFs en un solo archivo, el sistema muestra un aviso amigable sugiriendo descargar por trimestre o mes (o en formato Solo XML), sin trabar la aplicación. | [ ] |

---

## 7. Registro de Ejecución y Aprobación QA

- **Responsable de las pruebas:** `____________________________________`
- **Fecha de ejecución:** `____ / ____ / 202__`
- **Pruebas de Alta (`TC-01` a `TC-06`):** `[ ] Aprobado` `[ ] Con observaciones`
- **Pruebas del Portal de Empleados (`TC-07` a `TC-15`):** `[ ] Aprobado` `[ ] Con observaciones`
- **Pruebas de Bitácora para RH (`TC-16` a `TC-19`):** `[ ] Aprobado` `[ ] Con observaciones`
- **Pruebas de Seguridad (`SEC-01` a `SEC-05`):** `[ ] Aprobado` `[ ] Con observaciones`
- **Observaciones o comentarios:**
  - `_________________________________________________________________`
  - `_________________________________________________________________`
