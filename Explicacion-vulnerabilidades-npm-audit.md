# Explicacion del reporte npm audit

Fuente: `Vulnerabilidades.md` (reporte guardado el 25/11/2026). Analisis: 26/11/2026.

## Como leer las cifras

- `58 vulnerabilities (29 moderate, 24 high, 5 critical)` cuenta **paquetes afectados**, incluidos paquetes que solamente dependen de otro vulnerable. No significa 58 ataques independientes.
- El archivo contiene **107 avisos GHSA distintos**. Cinco lineas duplican un mismo GHSA porque afectan a dos rangos de versiones; aqui se explica cada GHSA una sola vez.
- La gravedad del encabezado corresponde al **peor aviso del paquete**. No todos los avisos listados bajo `Severity: critical` son criticos.
- `Depends on vulnerable versions of ...` indica una cadena transitiva, no una falla nueva. `fix available` significa que npm encontro alguna ruta de actualizacion, no que ya se haya aplicado ni que el cambio sea compatible.
- Una dependencia instalada no prueba que la aplicacion sea explotable. La exposicion depende de como se use, de las entradas controlables por terceros y del entorno donde se ejecute.
- Una auditoria adicional con `npm audit --omit=dev --json` encontro **29 paquetes afectados** en el arbol de produccion (4 criticos, 22 altos, 3 moderados). Ese filtro tampoco prueba por si solo que todos sean accesibles remotamente.

## Auth.js / next-auth / @auth/core

El aviso nace en `@auth/core` y se propaga a `next-auth` y `@auth/prisma-adapter`. El archivo guardado enumera estos tres avisos:

1. [GHSA-7rqj-j65f-68wh](https://github.com/advisories/GHSA-7rqj-j65f-68wh): el correo se valida antes de normalizar Unicode; un caracter parecido a `@` podria pasar una validacion y convertirse despues en otro correo, alterando decisiones de identidad/autorizacion.
2. [GHSA-xmf8-cvqr-rfgj](https://github.com/advisories/GHSA-xmf8-cvqr-rfgj): `getToken()` puede lanzar una excepcion no controlada ante un encabezado Bearer malformado; si el servidor lo procesa, el resultado potencial es denegacion de servicio.
3. [GHSA-x445-f3h2-j279](https://github.com/advisories/GHSA-x445-f3h2-j279): las cookies de comprobacion OAuth (`state`, `nonce`, PKCE) no quedan ligadas al proveedor que las creo; en flujos de varios proveedores podria confundirse una respuesta de autenticacion con otra.

## @xmldom/xmldom

Esta biblioteca si se importa en codigo del servidor para leer XML/CFDI. Los avisos de construccion de nodos requieren que se creen nodos a partir de nombres no confiables; los de parser o consumo de recursos requieren XML especialmente preparado.

1. [GHSA-6gmq-8vp8-gcm6](https://github.com/advisories/GHSA-6gmq-8vp8-gcm6): un nombre invalido de referencia de entidad puede serializarse como fragmento XML inyectado pese a `requireWellFormed`.
2. [GHSA-w2rr-34g9-rvrj](https://github.com/advisories/GHSA-w2rr-34g9-rvrj): `createElement()` acepta un nombre de elemento malicioso que luego se inserta en el XML serializado.
3. [GHSA-4w3w-2rp5-g8jm](https://github.com/advisories/GHSA-4w3w-2rp5-g8jm): `setAttribute()` permite un nombre de atributo malicioso que evade la comprobacion de XML bien formado.
4. [GHSA-c7q8-3ch8-vqpv](https://github.com/advisories/GHSA-c7q8-3ch8-vqpv): el `target` de una instruccion de procesamiento puede inyectar estructura XML pese a `requireWellFormed`.
5. [GHSA-27p8-2357-5qqv](https://github.com/advisories/GHSA-27p8-2357-5qqv): el nombre de un `DocType` se puede usar para inyectar contenido en la serializacion XML.
6. [GHSA-6h8r-xr42-gp59](https://github.com/advisories/GHSA-6h8r-xr42-gp59): el parser admite un cierre de etiqueta mal formado con salto de linea y texto posterior; otra herramienta podria interpretar ese XML de forma diferente.
7. [GHSA-8344-3jmq-59r6](https://github.com/advisories/GHSA-8344-3jmq-59r6): muchos atributos duplicados provocan trabajo cuadratico y pueden agotar CPU.
8. [GHSA-x4fp-j954-r2f4](https://github.com/advisories/GHSA-x4fp-j954-r2f4): ciertos cierres de etiqueta provocan retroceso excesivo en una expresion regular (`ReDoS`), bloqueando CPU.
9. [GHSA-965w-775f-mr7g](https://github.com/advisories/GHSA-965w-775f-mr7g): un XML preparado puede causar consumo de memoria cuadratico y tumbar el proceso.
10. [GHSA-93r5-fhx6-vmg9](https://github.com/advisories/GHSA-93r5-fhx6-vmg9): la recuperacion de XML mal formado y la union de nodos de texto pueden consumir tiempo cuadratico.

## baseline-browser-mapping

1. [GHSA-w5vr-8v7q-w6rv](https://github.com/advisories/GHSA-w5vr-8v7q-w6rv): una entrada invalida puede terminar el proceso; normalmente afecta a herramientas de compilacion o configuracion de navegadores, si reciben datos no confiables.

## basic-ftp y cadena de Puppeteer

`basic-ftp` llega aqui por `get-uri -> pac-proxy-agent -> proxy-agent -> @puppeteer/browsers -> puppeteer-core`. No significa que la aplicacion ofrezca un servidor FTP.

1. [GHSA-c475-qrg2-pj4r](https://github.com/advisories/GHSA-c475-qrg2-pj4r): un listado Unix FTP preparado hace que `Client.list()` consuma CPU cuadraticamente.
2. [GHSA-5pm8-86m8-9m6r](https://github.com/advisories/GHSA-5pm8-86m8-9m6r): un listado MLSD con una clave `__proto__` puede causar una excepcion y cortar la operacion.
3. [GHSA-r4jh-29pc-gfqr](https://github.com/advisories/GHSA-r4jh-29pc-gfqr): retornos de linea en contrasenas FTP o rutas de descarga reanudada pueden lanzar una excepcion que derribe el proceso.

## brace-expansion

La expansion de patrones se usa indirectamente por herramientas de busqueda, lint y pruebas. Las cinco fallas permiten denegacion de servicio si una aplicacion procesa patrones controlados por terceros.

1. [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg): una expansion sin limite crea demasiados resultados y agota memoria.
2. [GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895): incluso con la mitigacion anterior, arreglos intermedios gigantes pueden seguir agotando memoria.
3. [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr): una reescritura particular del patron consume CPU en tiempo cuadratico.
4. [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7): grupos de llaves muy anidados causan recursividad excesiva y desbordan la pila.
5. [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p): otra ruta recursiva del analizador (`parseCommaParts`) tambien puede desbordar la pila.

## browserslist

1. [GHSA-c83g-rgw3-j3cx](https://github.com/advisories/GHSA-c83g-rgw3-j3cx): consultas distintas se guardan sin desalojar la cache; muchas consultas pueden agotar memoria.
2. [GHSA-73wf-gq98-2v4g](https://github.com/advisories/GHSA-73wf-gq98-2v4g): estadisticas personalizadas no confiables pueden provocar un cierre inesperado o escritura de propiedades especiales del objeto.

## deepmerge-ts / Prisma

1. [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx): mezclar grafos de objetos recursivos agota la pila. La alerta se propaga por `@prisma/config` a `prisma`; hay que comprobar si se reciben configuraciones no confiables, especialmente durante tareas de desarrollo/despliegue.

## DOMPurify

Estos avisos requieren rutas y opciones concretas de saneamiento HTML; `dompurify` aparece instalado, pero el reporte no demuestra que cada opcion sea usada por la aplicacion.

1. [GHSA-55q2-fjhq-7xh7](https://github.com/advisories/GHSA-55q2-fjhq-7xh7): al sanear `IN_PLACE`, un hook puede dejar un subarbol separado cuyo codigo todavia se ejecuta (`XSS`).
2. [GHSA-6688-9rhm-gjv2](https://github.com/advisories/GHSA-6688-9rhm-gjv2): `IN_PLACE` puede devolver una raiz de texto sin sanear que, al reinterpretarse como HTML, ejecuta marcado malicioso.
3. [GHSA-c6gr-qvv4-5v3f](https://github.com/advisories/GHSA-c6gr-qvv4-5v3f): con modo XHTML puede omitirse una defensa para `href` en animaciones SVG/SMIL, permitiendo XSS.
4. [GHSA-cg2g-xh64-v4q7](https://github.com/advisories/GHSA-cg2g-xh64-v4q7): expresiones de plantilla partidas en contenido de shadow DOM pueden sobrevivir a `SAFE_FOR_TEMPLATES` y ejecutarse al renderizar.
5. [GHSA-mrv2-3pqr-j5jr](https://github.com/advisories/GHSA-mrv2-3pqr-j5jr): un hook que quita un padre o hermano deja manipuladores de eventos activos en el subarbol separado.

## effect / Prisma

1. [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw): expresiones regulares compiladas por `Schema.TemplateLiteral` pueden consumir demasiado CPU con entradas preparadas (`ReDoS`).

## extract-zip / Puppeteer

1. [GHSA-jmr9-qjv8-65gv](https://github.com/advisories/GHSA-jmr9-qjv8-65gv): una ruta de enlace simbolico dentro de un ZIP puede escapar del directorio de extraccion.
2. [GHSA-7pqw-9j4j-h8q3](https://github.com/advisories/GHSA-7pqw-9j4j-h8q3): entradas con enlaces simbolicos permiten escribir archivos fuera del destino esperado. El riesgo requiere extraer un archivo ZIP malicioso.

## fast-xml-parser

Esta dependencia es directa y el proyecto procesa XML/CFDI; conviene revisar si las rutas afectadas aceptan XML aportado por usuarios o proveedores.

1. [GHSA-8r6m-32jq-jx6q](https://github.com/advisories/GHSA-8r6m-32jq-jx6q): repetir declaraciones `DOCTYPE` reinicia el limite de expansion de entidades; un XML preparado puede inflar el trabajo y la memoria.
2. [GHSA-474x-hrwr-fgx4](https://github.com/advisories/GHSA-474x-hrwr-fgx4): etiquetas de nodo especial sin terminar pueden obligar a recorrer el texto repetidamente y agotar CPU.

## glob / minimatch y cadena de Jest

`jest`, `@jest/*`, `babel-jest`, `typescript-eslint` y otros paquetes listados en el archivo heredan estos avisos: no son 20 fallas adicionales.

1. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4): cancelar una busqueda `glob` con `AbortSignal` no detiene todas las visitas al sistema de archivos; un limite de tiempo puede no funcionar.
2. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249): patrones construidos para `minimatch` amplifican el numero de partes que se procesan y consumen recursos.

## handlebars

1. [GHSA-xw65-4hp5-5hc7](https://github.com/advisories/GHSA-xw65-4hp5-5hc7): incrustar plantillas precompiladas sin escape adecuado dentro de JavaScript puede permitir inyeccion; depende de como se inserten esas plantillas.
2. [GHSA-8r5x-fm3f-whwj](https://github.com/advisories/GHSA-8r5x-fm3f-whwj): un AST de plantilla manipulado puede confundir al compilador e inyectar JavaScript; es critico si se compilan estructuras no confiables.
3. [GHSA-p8wg-vrv2-v86f](https://github.com/advisories/GHSA-p8wg-vrv2-v86f): una comprobacion insuficiente de propiedades propias puede evadir las defensas del compilador y llevar a inyeccion de JavaScript.

## ip-address

Los primeros seis casos importan especialmente si esta biblioteca se usa como defensa para permitir/bloquear IP o impedir `SSRF` (peticiones del servidor a destinos internos).

1. [GHSA-mwp4-54f8-5fhr](https://github.com/advisories/GHSA-mwp4-54f8-5fhr): octetos IPv4 con ceros iniciales se interpretan distinto al resolverlos; un host privado podria pasar por publico.
2. [GHSA-4xrf-jv44-h6hh](https://github.com/advisories/GHSA-4xrf-jv44-h6hh): anadir un sufijo CIDR puede impedir reconocer una direccion especial o privada.
3. [GHSA-22jq-vg5j-6vgg](https://github.com/advisories/GHSA-22jq-vg5j-6vgg): representaciones IPv6 de IPv4/NAT64 se clasifican erroneamente y pueden evadir reglas de red.
4. [GHSA-rpw4-54j3-4h4q](https://github.com/advisories/GHSA-rpw4-54j3-4h4q): `isLinkLocal()` solo reconoce una fraccion del rango `fe80::/10`, dejando pasar hosts de red local.
5. [GHSA-2vr4-cq9g-pvrc](https://github.com/advisories/GHSA-2vr4-cq9g-pvrc): el rango NAT64 local `64:ff9b:1::/48` no se identifica como destino especial.
6. [GHSA-j6r3-76f7-8jcv](https://github.com/advisories/GHSA-j6r3-76f7-8jcv): comparar subredes de familias distintas (IPv4 e IPv6) puede aceptar una direccion fuera de la lista permitida.
7. [GHSA-h3mg-xc3c-68pw](https://github.com/advisories/GHSA-h3mg-xc3c-68pw): mensajes de error enormes al analizar IPv6 pueden consumir memoria/CPU y bloquear el proceso.
8. [GHSA-rxp7-6hxx-x8q5](https://github.com/advisories/GHSA-rxp7-6hxx-x8q5): un identificador de zona IPv6 muy largo se procesa en tiempo cuadratico antes de aplicar el limite.

## js-yaml

1. [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj): mapas ordenados YAML (`!!omap`) especialmente construidos consumen CPU cuadraticamente.
2. [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh): el limite de claves combinadas no frena ciertas combinaciones vacias, permitiendo trabajo de CPU excesivo.

## nanoid

1. [GHSA-2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8): generadores personalizados con tamano cero pueden entrar en un bucle infinito; no implica que el generador estandar falle en todos los usos.

## Next.js

El paquete es directo y ejecuta la aplicacion. Cada aviso tiene precondiciones diferentes; "critico" es la gravedad maxima del paquete, no de todos los 25 avisos.

1. [GHSA-6gpp-xcg3-4w24](https://github.com/advisories/GHSA-6gpp-xcg3-4w24): con App Router, Turbopack y una sola locale, ciertas peticiones pueden evitar Middleware/Proxy y saltarse una proteccion colocada solo alli.
2. [GHSA-m99w-x7hq-7vfj](https://github.com/advisories/GHSA-m99w-x7hq-7vfj): Server Actions pueden quedarse ocupadas procesando entradas preparadas y provocar denegacion de servicio.
3. [GHSA-89xv-2m56-2m9x](https://github.com/advisories/GHSA-89xv-2m56-2m9x): con un servidor personalizado y Server Actions, ciertas redirecciones pueden llevar al servidor a consultar destinos no previstos (`SSRF`).
4. [GHSA-68g3-v927-f742](https://github.com/advisories/GHSA-68g3-v927-f742): peticiones con cuerpo pueden confundirse en la cache y servir una respuesta incorrecta a otro usuario.
5. [GHSA-4633-3j49-mh5q](https://github.com/advisories/GHSA-4633-3j49-mh5q): una variante de confusion de cache usa bytes UTF-8 invalidos en el cuerpo de la peticion.
6. [GHSA-4c39-4ccg-62r3](https://github.com/advisories/GHSA-4c39-4ccg-62r3): en runtime Edge, cuerpos de Server Actions sin limite efectivo pueden agotar recursos.
7. [GHSA-p9j2-gv94-2wf4](https://github.com/advisories/GHSA-p9j2-gv94-2wf4): si el destino de una regla `rewrite` puede ser controlado por un atacante, el servidor podria solicitar servicios internos.
8. [GHSA-q8wf-6r8g-63ch](https://github.com/advisories/GHSA-q8wf-6r8g-63ch): SVG especiales en la API de optimizacion de imagenes pueden consumir CPU en exceso.
9. [GHSA-955p-x3mx-jcvp](https://github.com/advisories/GHSA-955p-x3mx-jcvp): pueden revelarse sin autenticacion nombres o detalles de endpoints internos de Server Functions; la divulgacion no equivale por si sola a ejecutar esas funciones.
10. [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36): en servidores que ejecutan Next.js sobre Windows, ciertas rutas pueden llevar a ejecucion remota de codigo sin autenticacion.
11. [GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4): procesar archivos AVIF en la API de imagenes puede habilitar ejecucion remota de codigo sin autenticacion.
12. [GHSA-vcvr-r3jv-pc5j](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j): generar imagenes mediante `next/og` `ImageResponse` puede permitir ejecucion de codigo bajo las condiciones del aviso.
13. [GHSA-4jqv-mc3x-m676](https://github.com/advisories/GHSA-4jqv-mc3x-m676): en despliegues propios, respuestas SSG/ISR pueden quedar contaminadas en cache y servirse posteriormente.
14. [GHSA-39w2-rjm5-chcv](https://github.com/advisories/GHSA-39w2-rjm5-chcv): el endpoint MCP del servidor de desarrollo puede revelar informacion; no es el mismo escenario que un servidor de produccion normal.
15. [GHSA-f87g-xv8r-7p7x](https://github.com/advisories/GHSA-f87g-xv8r-7p7x): rutas de imagen de metadatos App Router pueden exponer informacion al eludir `dynamicParams`.
16. [GHSA-mcj8-r9mp-w47p](https://github.com/advisories/GHSA-mcj8-r9mp-w47p): otra condicion de SSG/ISR permite sustituir contenido entre usuarios o mantener un fallo en la pagina almacenada.
17. [GHSA-cjq9-62q9-8jv4](https://github.com/advisories/GHSA-cjq9-62q9-8jv4): la optimizacion de imagenes puede solicitar una URL que termine apuntando a recursos internos (`SSRF`).
18. [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw): la API de optimizacion con SVG puede habilitar ejecucion remota de codigo sin autenticacion.
19. [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r): otra forma de sobrecargar Server Actions puede agotar recursos del servidor.
20. [GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr): funciones `use cache` que devuelven arreglos tipados pueden habilitar ejecucion remota de codigo sin autenticacion.
21. [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8): funciones `use cache` anidadas pueden mezclar respuestas de distintos valores de parametro raiz y filtrar datos.
22. [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2): puede eludirse una comprobacion que debia rechazar SVG en optimizacion de imagenes.
23. [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2): rutas Edge pueden exponer cookies `HttpOnly` mediante un encabezado interno, pese a que JavaScript no deberia leerlas.
24. [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385): aplicaciones alojadas por cuenta propia que reenvian respuestas de `fetch` pueden mezclar o inyectar respuestas entre clientes.
25. [GHSA-rhh4-g77r-r9qj](https://github.com/advisories/GHSA-rhh4-g77r-r9qj): claves de cache basadas en argumentos binarios pueden colisionar entre usuarios, revelando o contaminando datos.

## Nodemailer

La biblioteca es una dependencia directa: `src/lib/mail.ts` la usa para enviar correo. Varias fallas solo aplican cuando se aceptan destinatarios, encabezados, servidores SMTP o contenido controlado por terceros.

1. [GHSA-8m3c-c648-2xjj](https://github.com/advisories/GHSA-8m3c-c648-2xjj): una forma antigua de `resolveContent()` puede saltarse `disableFileAccess`/`disableUrlAccess` y leer archivos o URL no permitidos.
2. [GHSA-wmmp-3585-3rmp](https://github.com/advisories/GHSA-wmmp-3585-3rmp): diferencias entre dominios IDN/Punycode permiten eludir una lista de dominios autorizados y enviar correo a otro dominio.
3. [GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2): una lista de direcciones preparada fuerza trabajo cuadratico en `addressparser` y puede saturar CPU.
4. [GHSA-cc9r-2j5m-2m83](https://github.com/advisories/GHSA-cc9r-2j5m-2m83): comentarios RFC 5322 mal interpretados permiten que la validacion del dominio vea un destinatario distinto del destino real.
5. [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v): una cache DNS global puede reutilizar indebidamente el nombre TLS de otro transporte y exponer credenciales SMTP entre inquilinos.
6. [GHSA-8vvx-rff5-p5rq](https://github.com/advisories/GHSA-8vvx-rff5-p5rq): arreglos de destinatarios extremadamente anidados pueden superar el limite de profundidad y agotar la pila.
7. [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j): texto libre en direcciones provoca retroceso cuadratico del parser y denegacion de servicio.
8. [GHSA-39m8-27wv-hr27](https://github.com/advisories/GHSA-39m8-27wv-hr27): un encabezado DKIM largo y plegado puede consumir CPU cuadraticamente al firmar un mensaje.
9. [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8): un comentario anidado se cierra antes de tiempo y el texto sobrante puede convertirse en destinatario real.
10. [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w): un `;` dentro de comillas/comentarios cierra prematuramente un grupo y convierte texto visible en destinatario.
11. [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h): un `>` dentro de la parte local entre comillas puede alterar el destinatario real frente al encabezado aparente.
12. [GHSA-4ffr-jq9g-5ffx](https://github.com/advisories/GHSA-4ffr-jq9g-5ffx): expresiones regulares al identificar mecanismos SMTP AUTH pueden saturar CPU antes de autenticar.
13. [GHSA-g73g-hqqh-jr95](https://github.com/advisories/GHSA-g73g-hqqh-jr95): un comentario RFC 5322 dentro de una direccion entre `<>` no se elimina correctamente, cambiando su interpretacion.
14. [GHSA-4g23-2xm8-66gc](https://github.com/advisories/GHSA-4g23-2xm8-66gc): un servidor SMTP malicioso o intermediario puede mandar respuestas que tardan tiempo cuadratico en analizarse.

## PostCSS

1. [GHSA-fxqj-rqcc-2cmp](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp): un `sourceMappingURL` controlado por un tercero puede leer archivos `.map` locales cuando `from` no esta definido. La alerta se propaga a Tailwind y Next.js.

## qs

1. [GHSA-x5fp-wj9c-mxmx](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx): ciertas claves entre corchetes con comas evaden el limite de elementos de arreglo y consumen recursos.
2. [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g): un `isBuffer` controlado por el atacante puede lanzar una excepcion durante el procesamiento.
3. [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw): `qs.stringify` con `arrayFormat: 'comma'` falla si un elemento define un `toString` que no es funcion.

## sharp

`sharp` procesa imagenes y tambien puede estar instalado bajo Next.js. Los siguientes avisos proceden de bibliotecas nativas incluidas; el alcance concreto depende del formato de imagen que se permita procesar.

1. [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj): varias fallas heredadas de `libvips` afectan el manejo de imagenes; revisar los CVE enlazados para sus precondiciones individuales.
2. [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c): fallas de `libheif` afectan imagenes HEIF/AVIF; una imagen maliciosa puede comprometer la seguridad del procesamiento nativo.
3. [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w): una falla de uso de memoria despues de liberarla (`use-after-free`) en `librsvg` afecta el procesamiento SVG.

## source-map-js

1. [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q): desplazamientos preparados en secciones de source maps pueden bloquear el event loop; normalmente importa si se procesan mapas de terceros.

## undici

`undici` es un cliente HTTP; no implica automaticamente que cada peticion entrante pase por el codigo vulnerable.

1. [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685): un flujo EventSource malicioso puede hacer que el parser acumule memoria sin limite.
2. [GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472): algoritmos de integridad con mayusculas/minusculas inesperadas pueden evadir la comprobacion Subresource Integrity.
3. [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c): demasiadas codificaciones de contenido provocan un error no controlado y denegacion de servicio.
4. [GHSA-4w7w-5xrc-9h26](https://github.com/advisories/GHSA-4w7w-5xrc-9h26): redirecciones entre origenes pueden contaminar la cache y exponer respuestas de un usuario a otro.
5. [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx): opciones TLS descartadas por `Agent` pueden omitir la validacion esperada del certificado y facilitar suplantacion.
6. [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm): renegociaciones TLS 1.2 con cambio de certificado pueden disparar excepciones y derribar el cliente.
7. [GHSA-9fm3-97px-rjf6](https://github.com/advisories/GHSA-9fm3-97px-rjf6): un servidor WebSocket puede provocar acumulacion sin limite de respuestas `PONG` automaticas.
8. [GHSA-55wc-3pg8-jfw6](https://github.com/advisories/GHSA-55wc-3pg8-jfw6): respuestas comprimidas preparadas pueden lanzar excepciones no controladas en el interceptor de descompresion.

## zod

1. [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5): colecciones gigantes sometidas a ciertas validaciones con limites pueden agotar memoria; el riesgo aumenta si una API acepta grandes cuerpos sin restringir tamano. Tambien se propaga a `chromium-bidi` y `puppeteer-core`.

## Orden sugerido para investigar

1. **Inmediato:** `next` (servidor, imagenes, acciones y cache), `next-auth`/`@auth/core` (identidad) y procesamiento XML (`@xmldom/xmldom`, `fast-xml-parser`). Confirmar version instalada, configuracion y rutas expuestas antes de asignar un impacto definitivo.
2. **Alto:** `nodemailer` (se usa en `src/lib/mail.ts`), `sharp` (bibliotecas nativas de imagen), `zod`, `undici` y funciones de red o carga de ZIP si reciben datos de terceros.
3. **Condicionado al uso:** `handlebars`, `dompurify`, `ip-address`, `basic-ftp`, `extract-zip`, `qs`. Verificar primero si la aplicacion emplea la API y la entrada que activa cada aviso.
4. **Herramientas y compilacion:** `glob`, `minimatch`, `brace-expansion`, `browserslist`, `js-yaml`, `source-map-js`, Jest, ESLint y config de Prisma. Evitar llamarlos "seguros" solo por ser transitivos: afectan especialmente CI, build y procesamiento de archivos externos.

No se instalaron paquetes ni se modifico el archivo de auditoria. **No ejecutar `npm audit fix --force` sin revisar cambios mayores y pruebas**, porque el propio reporte advierte saltos de version en `puppeteer-core`, `prisma` y `jest`. Validar las versiones resueltas despues de cualquier actualizacion y volver a ejecutar `npm audit`, pruebas y build.
