# Modernizar la identidad visual global - Especificación

## Por qué
La aplicación ya cuenta con tokens de color y componentes reutilizables, pero mezcla colores fijos, degradados, radios y sombras de distintos estilos. Se busca una identidad profesional y legible sin alterar las reglas fiscales ni extender un cambio visual no validado a todas las pantallas.
Por tratarse de un cambio delicado, cada avance deberá poder revisarse en desarrollo y contar con aprobación expresa antes de continuar.

## Qué cambia
- Establecer una guía mínima de tokens semánticos para marca, superficies, texto, estados y gráficas, con variantes claras y oscuras; conservar Inter y Montserrat.
- Ajustar el aspecto común de botones, tarjetas, entradas y etiquetas con radios, bordes, jerarquía y sombras coherentes.
- Aplicar la identidad al encabezado, menú lateral y acceso; usar Control Fiscal como tablero piloto sin reorganizar su información ni alterar su comportamiento.
- Conectar y verificar la selección de tema claro, oscuro o sistema, respetando las preferencias existentes.
- Revisar contraste, foco visible, responsividad y regresiones funcionales antes de ampliar el cambio.
- No hay cambios **BREAKING** previstos en APIs, datos, permisos o contratos de componentes.

## Alcance y límites
- Incluye: identidad del shell compartido, inicio de sesión, componentes visuales comunes, página de Preferencias en lo relativo al tema y presentación visual de Control Fiscal.
- Excluye: migración exhaustiva de los colores fijos de todas las pantallas, rediseño de flujos, nuevos componentes de negocio, cambios en backend/BD y modificación de los significados de los colores CFDI.
- La extensión al resto de módulos se definirá después de evaluar el piloto. No se introducirán nuevas fuentes, librerías de UI o dependencias visuales sin necesidad demostrada.
- Los colores finales de marca y sus valores de contraste se decidirán al validar el piloto; los valores actuales no se sustituyen por una paleta arbitraria sin esa comprobación.
- Los cambios se preparan y muestran únicamente en la copia de trabajo/entorno de desarrollo, con una vista previa reproducible antes de cualquier decisión de despliegue. No se modifica el entorno de producción ni se publica, crea un commit o hace push por el solo hecho de aprobar una tarea.
- Tras **cada tarea**, se entrega un resumen de archivos afectados, resultado visible o capturas, verificaciones y riesgos pendientes; se solicita aprobación explícita del usuario y **no se inicia la tarea siguiente** hasta recibirla. Si se piden ajustes, se corrige y se vuelve a presentar la misma tarea para aprobación.
- La aprobación de una tarea permite solo avanzar a la siguiente en desarrollo. La aprobación final del piloto tampoco autoriza por sí sola despliegue a producción: eso requerirá una solicitud y autorización separadas.

## Impacto
- Capacidades afectadas: tema global, navegación visual, componentes UI compartidos, pantalla de acceso y tablero piloto de Control Fiscal.
- Código probable: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/layout/main-layout.tsx`, `src/components/layout/sidebar.tsx`, `src/components/ui/{button,card,input,badge,sonner}.tsx`, `src/app/auth/signin/page.tsx`, `src/app/preferences/page.tsx` y `src/app/mass-downloads/fiscal-control/page.tsx`.
- Pruebas existentes de Preferencias y Control Fiscal servirán como base de regresión. La guía de `AGENTS.md` sobre el comportamiento y colores semánticos de reportes prevalece sobre cualquier ajuste cosmético.

## Requisitos añadidos

### Requisito: Identidad visual coherente
El sistema DEBE usar tokens semánticos comunes para marca, fondo, superficies, texto, bordes y estados en el shell y los componentes compartidos; la jerarquía visual DEBE distinguir acción primaria, secundaria y destructiva sin depender solo del color.

#### Escenario: Navegación y controles
- **CUANDO** una persona navega por acceso, encabezado, menú y tablero piloto
- **ENTONCES** encuentra una paleta, una escala tipográfica, radios y tratamientos de superficie consistentes.

### Requisito: Temas operativos y accesibles
El sistema DEBE aplicar la elección claro/oscuro/sistema a los tokens y componentes del alcance, conservar el comportamiento esperado de la preferencia existente y mostrar foco visible. Los textos normales DEBEN alcanzar contraste WCAG AA de 4.5:1 y los textos grandes y límites/indicadores visuales relevantes, al menos 3:1, en los estados revisados.

#### Escenario: Selección y recarga del tema
- **CUANDO** se selecciona y guarda un tema en Preferencias y se recarga la aplicación
- **ENTONCES** se presenta el tema correspondiente, incluyendo el modo sistema, sin pérdida de legibilidad ni inconsistencias evidentes en el shell, acceso y piloto.

### Requisito: Semántica fiscal preservada
El sistema DEBE mantener el significado de los colores de tipos de CFDI: verde Ingreso, rojo Egreso, violeta Nómina, azul Pago y ámbar Traslado; las etiquetas o leyendas DEBEN permitir interpretar datos sin depender exclusivamente del color.

#### Escenario: Indicadores de Control Fiscal
- **CUANDO** se visualizan métricas y gráficas del tablero piloto en ambos temas
- **ENTONCES** el mismo tipo de CFDI conserva su significado y los valores, filtros y resultados permanecen sin cambios funcionales.

### Requisito: Revisión y aprobación por tarea
El trabajo DEBE ser incremental y revisable en desarrollo. Después de cada tarea terminada se DEBE presentar al usuario un resumen, evidencia de resultado y validaciones; el siguiente cambio DEBE esperar su aprobación explícita. Ninguna aprobación de tarea implica autorización de despliegue.

#### Escenario: Aprobación de un avance
- **CUANDO** concluye una tarea y se presenta su resultado visible y comprobaciones
- **ENTONCES** se detiene el avance hasta que el usuario apruebe o solicite correcciones; producción permanece intacta.

## Requisitos modificados

### Requisito: Presentación de componentes compartidos
Botones, tarjetas, entradas y etiquetas existentes DEBEN conservar sus props, variantes, tamaños, estados de interacción y semántica accesible actuales mientras adoptan las reglas visuales acordadas. Los diálogos de desglose conservan el comportamiento y tamaño de pantalla completa exigidos por `AGENTS.md`.

## Requisitos eliminados
Ninguno. Se reemplazarán solo estilos visuales inconsistentes dentro del alcance, sin retirar funcionalidades.
