# Pendientes para retomar la tarea 7

Estado al 03/12/2026: tareas 1 a 6 aprobadas; tarea 7 abierta. Todo el trabajo corresponde a desarrollo. No hay aprobacion final del piloto ni autorizacion para produccion o publicacion. El usuario autorizo por separado commit y push solo a `feat/identidad-visual-piloto`, incluidas las imagenes de evidencia.

## 1. Resolver primero el trazado del build (bloqueante)

- [ ] El usuario ejecuta **manualmente** `npm run build`, segun `AGENTS.md`. El agente no debe ejecutar ese comando.
- [ ] Revisar el resultado completo: las tres ejecuciones anteriores compilaron, pasaron TypeScript y generaron 83/83 paginas, pero conservaron la advertencia `Encountered unexpected file in NFT list` para la ruta de descarga de Control Fiscal.
- [ ] Inspeccionar el manifiesto nuevo `.next/server/app/api/mass-downloads/fiscal-control/export/[exportId]/download/route.js.nft.json` sin abrir ni publicar los archivos enumerados. El manifiesto anterior contenia 2,117 rutas, incluidas 22 bajo carpetas de respaldo; dos rutas fiscales comparables contenian 180-222 rutas y ningun respaldo.
- [ ] Dar por resuelto el bloqueo solo si desaparece el trazado amplio **y** el manifiesto deja de enumerar respaldos u otros archivos ajenos a la ruta. Que el build termine con codigo 0 no es suficiente. Si persiste, investigar el trazado de Turbopack y acordar una solucion independiente antes de cualquier despliegue; evitar pedir nuevas ejecuciones a ciegas.

Ultimo cambio aun no comprobado mediante build: `src/lib/fiscal-control-export-storage.ts` ya no construye los nombres de los archivos temporales con `path.join(root, ...)`; concatena un directorio absoluto y un identificador validado. Las anotaciones `turbopackIgnore` y el requisito de ruta absoluta, por si solos, **no** eliminaron la advertencia. Tras el ultimo ajuste pasaron lint, TypeScript y 17 pruebas de 3 suites. El manifiesto actual corresponde al build anterior a ese ultimo ajuste; no representa su resultado.

**No desplegar ni empaquetar el build afectado.** El hallazgo es un riesgo de inclusion de archivos en el artefacto, no evidencia de que ya se hayan publicado.

## 2. Completar la revision visual y de accesibilidad

- [ ] Revisar una sesion autenticada en un viewport de escritorio de al menos 1024 px: acceso, encabezado, menu lateral, Preferencias y Control Fiscal, en claro y oscuro; confirmar navegacion, ancho, tabla y dialogos.
- [ ] Ampliar la muestra movil mas alla de los 519 px ya probados (por ejemplo 375 y 768 px). Comprobar desbordamiento de pagina, desplazamiento interno de tablas y apertura/cierre del menu.
- [ ] Recorrer teclado y foco en los estados relevantes; medir contraste de texto normal (minimo 4.5:1), texto grande e indicadores (minimo 3:1) sobre las superficies revisadas. Marcar en `checklist.md` solo lo efectivamente comprobado.

Ya verificado: en movil de 519 px el foco queda dentro del menu, Tab/Shift+Tab ciclan, Escape lo cierra y el foco vuelve al boton del encabezado. Claro, Oscuro y Sistema se previsualizaron; `dark` y luego `light` persistieron tras recarga en la organizacion de desarrollo. **`light` quedo guardado**; el valor original vacio no se restauro.

## 3. Cierre de la tarea

- [ ] Actualizar `checklist.md` con las evidencias nuevas y cualquier limite que siga abierto. No marcar como completadas las comprobaciones sin evidencia.
- [ ] Entregar resumen de cambios, verificaciones y riesgos, y solicitar **aprobacion expresa de la tarea 7**. Mantenerla sin marcar en `tasks.md` hasta recibirla.
- [ ] Aclarar que aprobar el piloto **no autoriza produccion**. El despliegue queda fuera de este plan; el commit y push autorizados por separado a la rama de piloto no cierran la tarea 7.

Ya verificado: Control Fiscal con DMC y diciembre de 2024 mostro tabla y graficas pobladas, desgloses de vigentes/cancelados y confirmacion de descarga CSV. Las cuatro vistas de Ingresos con ODE y julio de 2026 cargaron datos al aplicar manualmente sus filtros. La suite visual focalizada paso 25 pruebas en 5 suites; Jest uso `--forceExit` por handles abiertos. `CHANGELOG.md` se actualizo para este commit por solicitud expresa; `$null` permanece fuera y no debe descartarse.

Documentos de referencia: `spec.md`, `tasks.md` y `checklist.md` en esta misma carpeta.
