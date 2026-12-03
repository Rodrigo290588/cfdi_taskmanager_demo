# Lista de comprobación

- [ ] Cada tarea aprobada tiene resumen, archivos afectados, evidencia revisable en desarrollo, validaciones y aprobación expresa registrada antes de iniciar la siguiente.
- [x] No se ha modificado ni desplegado en producción. El usuario autorizó por separado commit y push únicamente a `feat/identidad-visual-piloto`, sin aprobar la tarea 7 ni autorizar publicación o despliegue.
- [x] La identidad aprobada tiene tokens de marca, superficies, texto, bordes y estados en claro y oscuro; no se introducen nuevos colores fijos para marca en las vistas del alcance.
- [x] Inter y Montserrat mantienen usos y jerarquías legibles; Button, Card, Input y Badge conservan sus variantes, tamaños, props y estados.
- [ ] Encabezado, menú lateral y acceso comparten tratamiento de marca; funcionan en escritorio y móvil sin desbordes ni pérdida de navegación.
- [x] Preferencias alterna claro, oscuro y sistema; la elección guardada se refleja tras recargar y el Toaster responde al tema activo.
- [ ] Texto normal alcanza contraste 4.5:1 y texto grande/indicadores visuales relevantes 3:1 en superficies y estados probados; el foco por teclado es visible.
- [x] Control Fiscal mantiene verde Ingreso, rojo Egreso, violeta Nómina, azul Pago y ámbar Traslado, con leyendas o etiquetas comprensibles sin depender solo del color.
- [ ] Filtros, consultas, KPIs, exportaciones, tablas y diálogos de pantalla completa del tablero piloto funcionan igual que antes.
- [ ] Pruebas existentes de Preferencias y Control Fiscal y `npm run lint` terminan sin regresiones atribuibles al cambio; la revisión visual cubre escritorio, móvil y ambos temas.
- [x] Se comunica al usuario que debe ejecutar `npm run build` manualmente; no se ejecuta desde el agente.
- [x] Los módulos fuera del piloto que aún usan estilos fijos quedan registrados como trabajo posterior, sin presentarlos como migrados.
- [ ] La aprobación final del piloto se solicita con el resultado de las pruebas y no se interpreta como autorización de producción; cualquier despliegue queda fuera de esta especificación.

## Evidencia parcial de la tarea 7

- La organización de desarrollo conservó `dark` después de recargar; con autorización expresa se guardó `light` como estado final y también persistió tras recarga. El valor original vacío no se restauró.
- Control Fiscal con DMC y diciembre de 2024 mostró 50 filas por página y gráficas pobladas; se recorrieron los desgloses de vigentes y cancelados. El botón de exportación descargó el CSV y mostró confirmación, sin revisar ni publicar el contenido.
- En una vista móvil de 519 px se verificaron foco visible, ciclo de Tab/Shift+Tab dentro del menú, cierre con Escape y retorno del foco al encabezado, sin desbordamiento horizontal general. Falta una matriz más amplia de tamaños y escritorio autenticado.
- `npm run lint`, `npx tsc --noEmit` y 25 pruebas de 5 suites terminaron correctamente. Jest utilizó `--forceExit` por handles abiertos. El usuario ejecutó `npm run build` tres veces: las tres compilaron, terminaron TypeScript y generaron 83/83 páginas, pero Turbopack mantuvo la advertencia de trazado desde `fiscal-control-export-storage.ts`. El manifiesto de la ruta de descarga del ultimo build enumera 2,117 archivos, incluidos 22 bajo carpetas de respaldo; las rutas fiscales comparables enumeran 180–222 y ninguno de esos respaldos. La ruta absoluta y las anotaciones `turbopackIgnore` no bastaron. Se reemplazó el `path.join` dinámico por concatenación del directorio absoluto con un identificador validado; pasaron lint, TypeScript y 17 pruebas de 3 suites. Falta un nuevo build manual y revisar que la advertencia desaparezca y el manifiesto deje de incluir respaldos. No desplegar el build afectado.
- El usuario aplicó manualmente julio de 2026 en las cuatro vistas de Ingresos con ODE: el tablero cargó KPIs; el Reporte mostró 20 filas en la página de un total indicado de 19,124; Ingresos Cobrados / No Cobrados cargó resultados; Cancelaciones mostró 3 filas. Las tablas anchas mantienen desplazamiento propio sin desbordamiento horizontal general a 519 px. No se modificaron registros ni se desplegó en producción.
