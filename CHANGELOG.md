# Changelog

Este archivo resume cambios relevantes por versión.
Para el historial técnico completo, ver `docs/changelog_detailed.md`.
Antes de publicar una nueva versión, seguir `docs/release_checklist.md`.

## Esquema de versiones

- **Histórico (hasta 0.0.930, inclusive):** no SemVer estricto. Se usó `0.0.XYY` como contador incremental de builds dentro del ciclo `0.0.X`.
- **Desde 0.1.0 en adelante:** SemVer estricto `MAJOR.MINOR.PATCH` (p. ej. `0.1.0`, `0.1.1`, `0.2.0`, `1.0.0`). Se prohíbe volver a usar `0.0.XYY` como contador de builds.
- **Pre-releases (cuando aplique):** `-alpha.N`, `-beta.N`, `-rc.N` sobre una base `MAJOR.MINOR.PATCH`.
- **Fuente de verdad:** la versión de la app proviene de `package.json` (`app.getVersion()`).
- **Tags de release (GitHub):** se publican como `vMAJOR.MINOR.PATCH` (p. ej. `v0.1.0`). El updater requiere el prefijo `v` (minúscula).

## [2.0.0] toT
- Fecha: `2026-12-27`

### Resumen de cambios

- toT admite una sola instancia por perfil. Una apertura posterior solicita mostrar la ventana existente. Cada perfil independiente puede mantener su propia instancia y sus ventanas auxiliares.
- Google OCR protege el token local mediante `safeStorage` asíncrono y reemplazo atómico. Cuando el sistema no puede ofrecer la protección requerida, OCR informa que no está disponible y conserva el token guardado.
- Las notificaciones distinguen los rechazos de acciones, los resultados no confirmados y los fallos de ejecución; varias comunicaciones no decisorias pasan de alertas a toasts. La carga truncada de snapshots produce un único aviso.
- Los presets solicitan consentimiento antes de sobrescribir otro personalizado; Reading Test y la biblioteca de Task Editor retiran información que no puede confirmarse como vigente.
- Autoría HTML y accesibilidad: se revisan las estructuras semánticas de la ventana principal, sus modales y las ventanas auxiliares, con landmarks, jerarquías de encabezados, agrupaciones, métricas y relaciones nativas ajustados a su función. Se formalizan los criterios en HTML Authoring Policy v1.0, sin convertir la revisión en una certificación integral de accesibilidad.
- Selectores renderer: se distingue la apertura visual del popup de la disponibilidad de opciones, se separan los mensajes de estado de la lista de selección y se precisa el contrato compartido de teclado, foco y actualización. Se corrigen el truncamiento de etiquetas largas y la recuperación de foco y visibilidad en la planificación batch.
- Editor Find diferencia una búsqueda pendiente, un resultado disponible y una búsqueda no disponible; conserva un resultado final coherente con la selección nativa al resincronizar después de cambios de texto. Los estados y la posición de coincidencia disponen de una representación accesible localizada.
- El corrector ortográfico queda excluido por defecto en los 14 documentos HTML; únicamente el textarea principal del Text Editor puede habilitarlo mediante su preferencia local y la disponibilidad efectiva del diccionario.

- El manual incorpora botones nativos para ampliar sus imágenes en Info, con nombres accesibles que combinan la acción traducida y el texto alternativo de cada imagen; la vista ampliada conserva el idioma del documento servido.
- Navegación de ventanas: Main bloquea la navegación entre documentos iniciada por contenido, las nuevas ventanas solicitadas por el renderer y las redirecciones; cada ventana verifica que la protección se haya establecido antes de cargar su documento. Los enlaces de la aplicación conservan la activación primaria y por teclado, sin apertura mediante clic central.
- Apertura de recursos: el renderer principal comparte la solicitud e interpretación de aperturas externas y documentos de aplicación mediante ResourceOpeners; Questions reutiliza la operación de apertura externa. Se conservan la admisión y presentación de cada owner. Los destinos fijos de la tienda, Drive, privacidad y feedback se declaran en sus enlaces; Questions solicita la apertura de correo mediante su bridge y conserva el cuestionario si esa integración no está disponible.
- Fundamento visual CSS (Issue #329): se completa la revisión y normalización de los 15 stylesheets de producción bajo `public/`, con `style.css` como referencia de diseño y ownership local de los valores por ventana. Botones, comboboxes y feedback visual consolidan su presentación compartida; se armonizan tipografía, colores, radios, dimensiones, espaciado, foco y estados de interacción sin introducir theming runtime ni rediseñar integralmente la interfaz.
- Cierre de la aplicación: cerrar Main o solicitar Quit inicia la misma secuencia interactiva en todas las plataformas. Task Editor conserva su decisión de cierre; después se coordinan la extracción, Reading Test y las ventanas dependientes antes de terminar el proceso. Minimizar u ocultar la aplicación conserva la sesión.
- Autoridad del estado persistente: Settings, preferencias de etiquetas de snapshots y estados de presentación de Text Editor y Task Editor mantienen un caché main-owned durante toda la sesión tras su admisión inicial. La persistencia conserva contratos específicos por operación; catálogos configurables, documentos, snapshots, selectores de archivos y credenciales OCR mantienen la adquisición desde disco en los límites de sus comandos.
- Menú nativo: se refuerzan los contratos de construcción y reconstrucción y el bloqueo de acciones ante resultados inválidos de sus callbacks. Un fallo al reconstruir el menú durante un cambio de idioma conserva la selección persistida y su publicación, y advierte al usuario que reinicie la aplicación.
- Presets predeterminados configurables: los JSON de `config/presets_defaults/` pasan a ser la fuente efectiva de lectura; los archivos empaquetados solo inicializan archivos ausentes. Se validan las entradas individuales y se unifica la precedencia por nombre, mientras las operaciones de edición, eliminación y restauración evitan persistir cambios si el directorio configurable resulta inaccesible.
- Las operaciones de presets refuerzan la autorización de sus IPC, preservan el éxito del guardado ante fallos posteriores de notificación y evitan que una confirmación pendiente sobrescriba cambios de configuración realizados desde otras ventanas. El aviso de catálogo incompleto o indisponible deja de interponerse entre la resolución de selección y el consumo de su resultado funcional.
- Google OCR coordina las solicitudes de activación desde Preferencias y recuperación de extracción con la desconexión: una operación concurrente se rechaza con un aviso localizado para que el usuario vuelva a intentarla cuando termine la operación en curso.
- Extracción por lotes: el planificador permite recuperar Google OCR desde Continuar con los mismos criterios que la extracción individual, sin abandonar el plan. Tras recuperar OCR conserva las elecciones válidas y solicita una nueva confirmación si la preparación actualizada cambia el plan o deja una entrada sin preparar.
- Google OCR reconoce el rechazo de la renovación del token con `invalid_grant` como un fallo de autenticación recuperable, de modo que la extracción individual y por lotes ofrecen iniciar sesión nuevamente en lugar de informar una indisponibilidad genérica.
- Extracción nativa de PDF (Issue #338 — migración del motor): la integración con `pdf-parse@1.1.1` y su PDF.js antiguo se reemplaza por el uso directo de `pdfjs-dist@6.4.299` en Electron Main. Un adaptador dedicado atiende tanto el sondeo de texto seleccionable como la extracción efectiva, sin introducir un parser alternativo ni modificar la selección de páginas mediante `pdf-lib` o los contratos externos de extracción.
- Snapshots de texto / etiquetas múltiples por categoría (Issue #339): `language`, `type` y `difficulty` admiten cero, una o varias etiquetas independientes por categoría, con representación canónica exclusivamente mediante arrays. El guardado manual, las unidades batch, los snapshots generados y los filtros del pool de Reading Test conservan las asignaciones completas; el modal incorpora chips removibles y un selector de adición consecutiva, con mejoras de distribución, scroll y foco.
- Extracción de texto (Issue #338, F-01): las extracciones NATIVE/OCR completadas correctamente distinguen texto aplicable de resultados vacíos o de solo espacios; estos últimos no pueden modificar el texto actual, reciben un modal informativo en el flujo individual y el sufijo «Sin texto» en el informe batch. Los splits de PDF pesado exigen éxito técnico de todos sus hijos antes de aplicar un agregado.
- Cancelación de extracción OCR: la cancelación deja de depender exclusivamente de comprobaciones entre etapas y llega al transporte de Google Drive y a las solicitudes de renovación OAuth. Se interrumpe la exportación de inmediato y se conceden períodos de gracia diferenciados a la creación y eliminación del documento temporal, sin confundir la interrupción local con la confirmación de limpieza remota.
- Extracción de texto / comunicación de resultados: las notificaciones individuales, la planificación batch y el informe final distinguen los fallos según su etapa y naturaleza mediante mensajes y descripciones localizados, sin exponer códigos técnicos en los sufijos de resultado. Las advertencias de limpieza diferencian recursos locales y remotos, y el informe batch reúne ambas categorías sin repetirlas por input.
- Arranque global (Issue #354): se refuerzan la inicialización de Main y del renderer principal, el tratamiento de fallos requeridos y la validación inicial de configuración; las preferencias globales reciben respaldos y los fallos recuperables del catálogo de presets conservan su aviso. La preparación renderer tiene fronteras comunes, READY sigue una secuencia explícita y los fallos iniciales de i18n utilizan la misma disposición terminal de arranque, sin exigir la liquidación especial del procesamiento inicial del texto.
- Persistencia JSON: el guardado ordinario mediante reemplazo protege el contenido previo ante fallos de preparación o sustitución del archivo; los estados de presentación de ambos editores conservan la escritura directa para no añadir latencia a sus actualizaciones frecuentes.
- Ventanas secundarias / fallos terminales tempranos (Issue #335): ocho superficies —Text Editor, Task Editor, Calculadora rápida, Preset, selector de idioma, Cronómetro Flotante, Editor Find y Reading Test Result/Questions— refuerzan el tratamiento de fallos requeridos de bootstrap, preload, DOM y documento inicial. Cada owner conserva diagnóstico, aviso y disposición según su lifecycle; se corrige el cierre local temprano de Calculadora rápida y del selector de idioma posterior al arranque, y Result/Questions reportan la causa específica del fallo del listener de init.
- El `Info Modal` de la ventana principal deja de concentrar estado, DOM, render asíncrono, foco, carga de documentos y presentación de About en `public/renderer.js`: `public/js/info_modal.js` pasa a ser su owner renderer dedicado, mientras el entrypoint conserva únicamente inicialización, coordinación de bloqueo, delegación de menú y notificación de idioma sin cambiar la ruta de fallback de `RendererI18n`, los enlaces/capturas de `InfoModalLinks` ni el comportamiento observable del modal.
- La ventana principal suma una calculadora rápida de lectura como ventana secundaria no modal: un nuevo botón icon-only en `RESULTS` abre una herramienta auxiliar para derivar `words`, `time` o `WPM` a partir de los otros dos valores, reutilizando la gramática `H+:MM:SS` del cronómetro y manteniendo el feature fuera del menú nativo.
- Los selects nativos de las superficies renderer convergen en un único `RendererCombobox` production-owned con modos fijo y editable: presets, planificación batch, calculadora rápida y tags de snapshots comparten desde ahora la misma semántica ARIA/teclado/hover, apertura debajo del trigger y popup scrolleable; el CSS conserva los límites de altura específicos de cada feature.
- La migración integral de semántica accesible y tooltips renderer (Issue #332) separa nombre, descripción y ayuda visual como contratos explícitos: retira `title` como transporte de controles, conserva solo las ayudas visuales justificadas y deja sus nombres y descripciones bajo ownership directo de cada feature.
- Los toasts renderer dejan de definir su presentación en JavaScript: CSS controla su tipografía, fondo amarillo de advertencia, modelo de caja, posición, estados y movimiento reducido.
- Notificaciones renderer (Issue #353): `window.Notify` unifica las alertas, confirmaciones y toasts en tres métodos independientes de la ventana y estandariza las duraciones de los toasts en 4,5 y 9 segundos.
- `window.Notify` recupera ownership único también para los prompts custom pendientes de `text extraction`: los 7 modales renderer que aún publicaban `window.Notify.prompt*` desde su archivo feature pasan a registrarse vía `registerCustomPrompt(...)`, sin cambiar la surface pública consumida por el resto del flujo.
- Los 20 modales de aplicación convergen en una política de foco accesible y verificable: cada apertura usa un target inicial revisado, `Tab` / `Shift+Tab` permanecen dentro del modal activo, los hijos nested toman precedencia y cada cierre restaura el foco de esa apertura cuando el opener continúa disponible.
- Admisión de modales de la ventana principal: las aperturas independientes respetan el modal existente y la continuidad de una extracción ya admitida. Info conserva la navegación entre sus páginas y los anidamientos deliberados; Reading Test Entry, guardado manual de snapshots y activación de Google OCR desde Preferencias comprueban de nuevo la admisión tras su preparación y permiten reintentar las aperturas rechazadas.
- `public/js/snapshot_save_tags_modal.js` deja de imponer un guard bootstrap local de `window.Notify` que no existía en ningún otro archivo del repo; el modal vuelve a alinearse con el patrón renderer vigente, donde `notify.js` sigue siendo el owner del contrato y los consumers no duplican checks de disponibilidad.
- El cronómetro de la ventana principal deja de mezclar tamaños de icono entre `play/pause` y `stop/reset`: los dos botones vuelven a compartir la escala compacta del `Floating Stopwatch`, y el glyph `stop` recupera peso visual suficiente dentro de ese mismo tamaño reducido.
- Cronómetro y texto vigente (Issue #373): la WPM real utiliza el recuento del texto vigente, sin volver a contarlo ni mostrar mediciones obsoletas. Los cambios de formato pueden recuperar la presentación de una medición numérica todavía válida. Vaciar el texto conserva el tiempo y la marcha o pausa y deja la WPM real en blanco. La edición manual del tiempo espera la publicación autoritativa de Main y distingue rechazos de resultados no confirmados.
- Procesamiento del texto vigente (Issue #374): si un procesamiento completo no puede mostrar ni los resultados ni su estado de indisponibilidad, Main Renderer intenta advertir al usuario y solicita el cierre nativo ordinario de la ventana principal, sin simular la finalización del procesamiento. La restauración irrecuperable de i18n durante el funcionamiento utiliza también el cierre nativo coordinado, sin cierre DOM subsidiario.
- El cronómetro adopta una fuente temporal monotónica para que los ajustes abruptos del reloj del sistema no distorsionen el tiempo transcurrido ni las mediciones de WPM que dependen de él.
- Sincronización de escritura del Text Editor: una escritura ya despachada por el Editor no puede reemplazar una actualización canónica más nueva de un origen no-Editor; las escrituras consecutivas del Editor y sus ecos conservan su flujo normal.
- Text Editor / preferencias locales (Issue #354, F-08): `spellcheckEnabled` y `editorFontSizePx` pasan a pertenecer a `editor_state.json`, junto a la geometría y presentación del Editor. El toggle modifica solo el `textarea` del Editor; la sesión compartida de Electron conserva exclusivamente la configuración de diccionario/capacidad y deja de recibir una preferencia global de usuario.
- La ventana flotante mejora el diagnóstico de apertura y cierre y consume las publicaciones autoritativas del cronómetro; la extracción de texto comprueba las precondiciones antes de abrir el selector de archivos.
- El `Task Editor` deja de depender exclusivamente de tipeo manual para poblar `Link or local path` cuando la fila apunta a archivos locales: la toolbar agrega una entrada batch `Add files` con picker multi-select y cada fila suma un picker local dedicado, sin romper el escape hatch de edición libre para `https:` y rutas pegadas.
- La nueva acción local por fila del `Task Editor` se integra al mismo sistema compartido de iconos renderer y deja de verse como un control textual aislado: el botón browse converge en el asset canónico `folder.svg` y recupera el mismo lenguaje monocromo/outline ya usado por `open-target`, biblioteca y snapshot dentro de la tabla.
- `language_window` y `preset_modal` dejan de ser excepciones estructurales dentro de las ventanas renderer top-level: sus estilos salen del HTML inline y convergen en archivos CSS dedicados; además, la ventana de idioma formaliza su rol fijo bilingüe de bootstrap/recuperación, independiente del idioma activo y sin alterar su layout visible.
- La planificación batch corrige el modelo lógico de los PDFs pesados: el PDF fuente conserva membresía, nombre y orden de unidad normales junto a inputs ordinarios, mientras sus PDFs generados permanecen hijos internos del source tanto en ejecución como en el reporte final.
- El `Task Editor` reemplaza el reparto implícito de ancho del navegador por un layout de columnas exacto y responsive: `texto` absorbe el ancho utilizable real, las seis columnas de utilidad conservan un modelo de resize predecible y accesible, y solo esa configuración controlada por el usuario se conserva entre aperturas.
- Las preferencias recuperables de presentación del `Task Editor` se consolidan en `config/task_editor_state.json`: geometría, maximizado y anchos de columnas comparten un snapshot main-owned completo, con validación por campo y escrituras best-effort. Los fallos automáticos solo dejan diagnóstico; un resize explícito de columna conserva el toast no bloqueante para avisar que el ajuste podría no sobrevivir la próxima apertura.
- El `Task Editor` unifica la validación de Tiempo y Porcentaje con su presentación accesible, y completa el cutover radical de sus listas: cada documento identifica su tipo, deja trazabilidad de su productor y conserva el resumen derivado de estimación total/restante cuando corresponde; los archivos que no satisfacen el schema canónico completo se rechazan sin reparación, migración ni reescritura.
- La estimación de lectura deja de repartirse entre fórmulas de punto flotante: ventana principal, snapshots, calculadora rápida, multiplicador y `Task Editor` comparten un modelo exacto de palabras/WPM; las tareas conservan segundos enteros y derivan el restante por fila y agregado sin discrepancias de un segundo entre la UI y el resumen persistido.
- Los snapshots del texto vigente, incluido el pool bundled de Reading Test, convergen en un documento canónico identificado, fechado y trazable; `name`, `sourceComment`, `readingTest` y las métricas opcionales de recuento/lectura son extensiones validadas, y desaparece la aceptación de shapes históricos.
- El `Task Editor` incorpora una decisión explícita al asociar un snapshot de texto: al guardar `Comentario`, compara el `name` y la estimación de lectura canónicos del snapshot con `Lectura` y `Tiempo` de la fila, muestra solo los valores que cambiarían y permite aplicar uno o ambos sin impedir la asociación; conservar, cerrar o pulsar Escape mantiene los valores actuales.
- El picker local por fila del `Task Editor` ahora puede mostrar el `sourceComment` del snapshot asociado antes de abrir el diálogo nativo, para recordar el origen del texto y facilitar la selección del archivo correcto sin alterar la edición libre de `Link or local path`.
- La internacionalización deja de resolverse solo al abrir cada superficie: los recursos HTML localizados completos pasan a pertenecer a infraestructura i18n, los diálogos nativos toman su copy desde main y las ventanas/prompt activos actualizan idioma, dirección, semántica y valores formateados sin cerrar ni reiniciar la sesión del usuario.
- La resolución de idioma deja de derivar parentesco, rutas, locales o preferencias desde un tag: un grafo explícito declara las identidades de aplicación, recursos, scopes y locales que consumen main y renderer.
- Kiswahili (`sw`) se incorpora como idioma raíz distribuido: el selector de idioma muestra su autónimo, los bundles main/renderer/formato numérico entran al paquete y los tags de snapshot lo reconocen como idioma predeterminado.
- Selector de idioma (Issue #365): la búsqueda admite nombres alternativos en español e inglés, variantes útiles y romanizaciones seleccionadas, con coincidencia parcial insensible a mayúsculas/minúsculas y diacríticos latinos y equivalencia canónica Unicode. Se conservan la búsqueda por ID, los autónimos, el orden, la selección canónica y el shell bilingüe de arranque y recuperación.
- Reading Test mantiene Questions y Result como consumers vivos de `settings-updated` durante toda la vida real de sus `BrowserWindow`; el cambio de idioma conserva respuestas, resultado y estado de sesión.
- toT migra a Electron 45.8.2 y requiere macOS 13 Ventura o posterior en Apple Silicon. Sobrescribir y añadir desde el portapapeles conservan su comportamiento con la lectura asíncrona del nuevo runtime.

### Resumen de cambios

## [1.5.0] toT
- Fecha: `2026-06-21`

### Resumen de cambios

- Primer release que incluye artefacto para Linux.
- La app deja de depender de glyphs Unicode como controles funcionales en sus superficies principales y pasa a un sistema compartido de SVGs canónicos generados para renderer.
- La ventana principal incorpora un botón de icono dedicado para el `Reading speed test` y alinea toolbar, presets, cronómetro y marcador del `Floating Stopwatch` bajo la misma familia visual funcional.
- El `Text Editor`, la barra de búsqueda/reemplazo, el `Floating Stopwatch`, el `Task Editor` y los modales batch/info migran sus acciones funcionales al mismo modelo de iconos compartidos, reduciendo drift visual y de wiring entre superficies estáticas y controles generados por JS.
- El modal de entrada del `Reading speed test` corrige la semántica de habilitación de filtros: cada opción vuelve a deshabilitarse cuando no existe ninguna entrada real compatible bajo las otras categorías activas, sin reactivarse por la unión accidental con valores ya marcados de la misma categoría.
- La documentación y el copy i18n relacionados con estos controles se ajustan para nombrar la acción o el rol del control cuando la referencia histórica por glyph ya no era la guía más precisa.
- El flujo de tags de snapshots deja de depender de un catálogo fijo: el modal buscable ahora permite crear tags personalizados inline y abre un gestor compartido para administrar `language` / `type` / `difficulty`, reutilizado también por los tags de unidades batch sin cambiar el contrato `{ tags } | null`.
- La ruta nativa de extracción de texto agrega soporte local para `.epub`, resolviendo el orden de lectura desde `container.xml` + OPF/spine y manteniendo el mismo flujo existente de prepare/execute/apply sin una UI especial.
- La extracción EPUB promueve `@xmldom/xmldom@0.8.13` a dependencia runtime directa, añade su licencia redistribuida y actualiza manual/QA para incluir `.epub` dentro de los formatos nativos soportados.
- La extracción OCR agrega soporte para `.jp2` como input solo-imagen dentro del mismo flujo compartido de picker, drag/drop, prepare y ejecución ya existente, sin abrir una ruta ni una UI separadas.
- El soporte JP2 se implementa con normalización local a PNG antes del upload OCR, usando un runtime OpenJPEG WASM vendorizado dentro del árbol `electron/` y documentación explícita de licencia/provenance en las superficies legales ya existentes de la app.
- La normalización JP2 deja de producir uploads OCR desproporcionados para escaneos válidos pequeños: el input efectivo que llega al provider queda reducido a una materialización PNG más acotada y evita rechazos `413 Request Too Large` en casos representativos que antes fallaban.
- La persistencia JSON local deja de mezclar operaciones best-effort y verified-write bajo el mismo éxito aparente: el storage compartido explicita `saveJson(...)` como write best-effort y agrega `saveJsonStrict(...)` para owners cuyo `ok: true` ahora sí implica escritura confirmada bajo el contrato del repo.

## [1.4.1] toT
- Fecha: `2026-06-07`

### Resumen de cambios

- La barra de menú nativa se normaliza entre plataformas: `Enlaces de interés` deja de ser una acción top-level inválida y pasa a un submenu propio, mientras macOS recupera un menú de aplicación dedicado sin mezclar el idioma del sistema con el idioma elegido dentro de toT.
- El Task Editor deja de verse como una superficie visual separada: su ventana y sus modales locales pasan a usar la misma familia de colores y el mismo chrome base que la ventana principal.
- Limpieza interna mínima: se eliminan dos residuos sin uso que solo dejaban warnings de lint en el wiring del Text Editor find y en la cobertura unitaria de `preset_modal`, sin cambiar comportamiento ni contratos.

## [1.4.0] toT — Industrial
- Fecha: `2026-06-04`

- La extracción de texto desde PDFs agrega un paso previo de opciones que permite elegir entre `Todas las páginas` y un `Rango de páginas` contiguo antes de continuar con la extracción.
- Cuando se elige un rango, tanto la ruta nativa como la ruta OCR trabajan sobre ese subconjunto real de páginas, no sobre el PDF completo.
- Si la extracción por rango genera un PDF local y el usuario decide conservarlo, la UI permite revelarlo directamente tanto desde el modal final de aplicación como desde el reporte final batch cuando corresponde.
- La selección múltiple desde picker y drag/drop deja de tratarse como un caso inválido de “single file” y pasa a abrir un planificador de extracción por lotes con unidades, rutas, rangos y política de fallos.
- Los PDFs que exceden el límite de entrada del proveedor OCR dejan de caer en un fallo genérico: ahora la app ofrece volver a páginas, usar ruta nativa si existe o derivar al split automático del PDF completo.
- La ejecución batch añade progreso contextual (`unidad/archivo/ruta`), snapshots JSON automáticos por unidad cuando aplica y un reporte final con copy/export de resultados.
- La activación de Google OCR deja de depender solo de un fallo durante la extracción y pasa a poder iniciarse explícitamente desde `Menú > Preferencias`, reutilizando el mismo disclosure y la misma secuencia OAuth que usa la recuperación automática.
- Abortar una extracción deja de devolver inmediatamente la ventana principal a idle: la UI entra en un estado explícito de `cancelación pendiente`, conserva el contexto visible del archivo/tiempo y mantiene bloqueadas las interacciones hasta que el cierre real del flujo termina.
- El manejo de dirección de texto se normaliza en preview, editor, presets y disclosure OCR para que contenido RTL o mixto no quede visualmente invertido ni mal alineado respecto de la UI efectiva.
- El Text Editor deja de inicializar el texto por dos caminos competidores (`push` desde main + `pull` desde renderer) y pasa a un único arranque renderer-owned vía `getCurrentText()`, evitando re-inicializaciones al reabrir una ventana ya viva, preservando borradores locales no sincronizados y desacoplando el primer show visible de una señal de ready demasiado temprana.
- La apertura del Text Editor deja de depender de un `editor-ready` genérico para limpiar el loader de la ventana principal: el primer show ahora espera una confirmación explícita de presentación base desde el renderer, mientras una ventana ya viva simplemente se revela y enfoca sin rebootstrap.
- El contrato activo de `set-current-text` deja de preservar payloads legacy string y queda canonizado a `{ text, meta }` tanto en la ventana principal como en el Text Editor.
- La ventana principal deja de rehacer recuentos completos del texto vigente cuando un cambio solo afecta `WPM`, formateo numérico visible o la resolución efectiva del preset; ahora clasifica esos refreshes y reutiliza stats/cache cuando el texto no cambió, y cuando sí hace falta un recuento completo muestra un estado pending/recount explícito hasta que se asiente la corrida autoritativa más reciente, incluido un kickoff diferido en startup para no disparar ese settle antes de que la UI salga realmente del bloqueo inicial.
- El núcleo de conteo deja de depender de recorridos/materializaciones redundantes y pasa a contadores streaming para `simple` y para el fallback de `preciso`; cuando `Intl.Segmenter` está disponible, el modo preciso conserva la semántica visible de whitespace, grafemas y segmentación de palabras, pero separa los pases de grafemas y palabras para reducir trabajo intermedio sobre textos grandes.
- Los artefactos temporales locales de runtime dejan de dispersarse en `%TEMP%`: subsets PDF, normalización OCR y copias temporales de app-docs/licencias pasan a centralizarse bajo un root app-owned con limpieza best-effort al cierre normal.
- Las alerts del renderer dejan de concentrarse en los owners planos `renderer.alerts`, `renderer.editor_alerts` y `renderer.preset_alerts`, y pasan a namespaces por feature (`renderer.main.alerts`, `renderer.text_extraction.alerts`, `renderer.editor.alerts`, `renderer.snapshots.alerts`, `renderer.reading_test.alerts`, `renderer.modal_preset.alerts`, `renderer.presets.alerts`, `renderer.browser_extension.alerts`) alineados con el código, los bundles locales y la guía de traducción.

## [1.3.0] toT — Internacional
- Fecha: `2026-05-06`

- La app amplía su superficie multiidioma de `7` idiomas raíz a `30`, y ese catálogo pasa a reflejarse también en etiquetas de snapshots, dirección RTL y formateo numérico de ventanas auxiliares.
- El corrector ortográfico deja de depender de una tabla corta de equivalencias y pasa a resolverse contra los diccionarios que Electron reporta realmente disponibles, exponiendo además su disponibilidad efectiva hacia el editor.
- La ventana principal suma una entrada fija para la extensión del navegador, reordena parte de sus controles compactos y cambia la forma de renderizar el preview del texto actual para manejar mejor bidi/RTL.
- La superficie histórica `import/extract` queda consolidada como `text extraction` en UI, preload, IPC y storage relacionado.
- El editor de tareas deja de ser una ventana fija y pasa a admitir `resize` / maximizado con persistencia de estado válida entre sesiones.
- El editor de tareas elimina el campo/columna `Tipo` de su UI, estado runtime, persistencia de filas y traducciones propias.
- La entrada del reading speed test deja de tratar los starter files integrados como siempre visibles: ahora expone una preferencia persistida para mostrarlos/ocultarlos, recalcula elegibilidad sobre el subconjunto visible y distingue explícitamente el caso “pool visible vacío por integrados ocultos” del agotamiento real del pool.
- La ayuda contextual deja de quedar acotada a `7` tips y pasa a un catálogo unificado de `54`.

## [1.2.0] toT - Coffee table
- Fecha: `2026-04-22`

- Branding/support links: la superficie fija de sponsorship de la ventana principal deja Patreon y pasa a Ko-fi (`https://ko-fi.com/cibersino/`), manteniendo el bloque compacto de branding y actualizando el asset runtime, el wiring renderer/i18n y la allowlist acotada de enlaces externos.
- Google OCR / OAuth segura (Issue #229): la activación OCR deja de depender de `@google-cloud/local-auth` y pasa a usar un helper propio loopback + navegador del sistema + `state` + PKCE, manteniendo el modelo de dos fases IPC ya existente (`prepare` sin navegador, `launch` con OAuth) y sin introducir churn en la superficie renderer/main ni en i18n.
- Follow-up de robustez sobre ese mismo flujo: el listener loopback queda acotado por timeout y el bind del host IPv6 bracketed (`[::1]`) se normaliza explícitamente antes de `server.listen(...)`, evitando dependencia implícita del tratamiento de hostnames bracketed por el runtime.
- Limpieza del flujo legado: `@google-cloud/local-auth` sale del grafo runtime redistribuido, desaparece de `Acerca de` y de los docKeys/licencias públicas actuales del producto; el contrato histórico queda preservado solo en documentos versionados de releases anteriores.
- Packaging runtime OCR: el artefacto empaquetado deja de depender de un `asarUnpack` amplio para `sharp`/`@img` y pasa a desempaquetar solo los runtimes nativos de `sharp` por plataforma, manteniendo operativa la normalización OCR de `.webp` / `.tif` / `.tiff` en build distribuido sin arrastrar módulos JS ajenos fuera de `app.asar`.
- Packaging UX del release portable: el `.zip` distribuido deja de extraerse con archivos sueltos en la raíz y pasa a quedar reenvuelto bajo una carpeta superior única `toT-<version>/`, alineando el nombre visible del contenedor extraído con la versión publicada.
- Main window / selector section: la zona del texto vigente deja de repartir ownership entre `public/renderer.js` y wiring local disperso; ahora el renderer usa un owner dedicado `public/js/current_text_selector_section.js`, y esa misma sección agrega un checkbox `Spoiler` junto a `Reading speed test` para ocultar el segmento final del preview sin mostrar el separador `... | ...`.
- Reading speed test / start flow: la sesión guiada deja de autoarrancar tras una cuenta regresiva renderer-owned y pasa a abrir editor + ventana flotante en estado `arming`; la medición comienza solo cuando el usuario pulsa `Play`, el pool se consume recién en ese momento y el flujo muestra además una ventana dedicada de resultado antes de preguntas/preset.
- Editor manual / layout y replace follow-up: el editor deja de concentrar UI, layout y mutación del `textarea` en un solo archivo; gana un layout maximizado centrado con gutters arrastrables y ancho persistido, agrega progreso de lectura vivo en la barra inferior y amplía `Replace All` desde el viejo gate del small-document path a todo el rango permitido por `MAX_TEXT_CHARS`, usando el threshold solo para elegir el mecanismo final de commit.
- Web/docs/legal follow-up: `PRIVACY.md` y el sitio público se reescriben para describir con más precisión la postura local-first + Google OCR vigente, la web agrega páginas bilingües de `Terms of Service` y el CTA de descarga abre un modal post-click con instrucciones de instalación/extracción por plataforma y copy de soporte hacia Ko-fi.

## [1.1.0] toT - Testing
- Fecha: `2026-04-12`

- Reading speed test (Issue #52): el botón `Test de velocidad de lectura` deja de ser un aviso WIP y pasa a abrir un flujo guiado real con modal de entrada/configuración, selección por combinaciones reales del pool y una segunda acción explícita `Start with current text`; según la ruta elegida, la sesión usa texto aleatorio del pool o reutiliza directamente el current text ya cargado, manteniendo cálculo autoritativo de WPM en main, paso opcional de preguntas de comprensión y handoff final al modal de presets con payload prellenado.
- Pool del reading speed test (Issue #209): se agrega un subárbol runtime `config/saved_current_texts/reading_speed_test_pool/`, sincronizado al arranque desde archivos versionados en `electron/reading_test_pool/` mediante hashes de contenido bundled; los archivos del pool siguen siendo snapshots JSON ordinarios con payload opcional `readingTest`, mientras que el estado mutable (`used` y `managedBundledHash`) pasa a `config/reading_test_pool_state.json`, permitiendo refresco y prune de starter files gestionados sin mezclar estado inline.
- Adquisición/import del pool (Issue #208): el modal del pool agrega un link oficial a Google Drive y una acción nativa `Import files...` para instalar `.json` y `.zip`; el importador recuerda la última carpeta usada, resuelve duplicados por nombre de destino dentro del pool runtime y refresca el estado del modal abierto tras cada operación. Esto introduce `adm-zip@0.5.16` como nueva dependencia runtime redistribuida para inspección local de archivos comprimidos y, por tanto, amplía el inventario de terceros redistribuidos del release.
- Snapshots del texto vigente (Issue #201): el botón `💾` de la ventana principal deja de abrir inmediatamente el diálogo nativo y pasa a mostrar primero un modal renderer con tags opcionales `language`, `type` y `difficulty`; al confirmar, recién entonces se abre el save dialog nativo.
- Persistencia de snapshots: el formato deja de ser únicamente `{ "text": "<string>" }` y pasa a aceptar también snapshots etiquetados `{ "text": "<string>", "tags"?: { "language"?, "type"?, "difficulty"? } }`; además, la carga normal tolera payload opcional `readingTest` cuando existe.
- Catálogo compartido de tags de snapshot: los valores permitidos y la canonización de `language` / `type` / `difficulty` dejan de estar duplicados entre renderer y main y pasan a centralizarse en un módulo shared/importable único para evitar drift futuro.
- Corrector ortográfico del editor (Issue #211): la ventana editor agrega un checkbox persistente, habilitado por defecto, y el spellcheck de Electron deja de depender implícitamente del locale del sistema; ahora sigue el idioma activo de la app cuando existe diccionario soportado y se deshabilita explícitamente en tags UI sin diccionario válido (p.ej. `arn`, `es-cl`).
- Tamaño de texto del editor (Issue #212): la ventana editor agrega controles locales `A-` / indicador / `A+` / reset para escalar solo el `textarea`, persiste `editorFontSizePx`, soporta `Ctrl/Cmd +`, `Ctrl/Cmd -` y `Ctrl/Cmd 0`, y mueve su orquestación main-owned a `electron/editor_text_size.js` para no seguir inflando `electron/main.js`.

## [1.0.0] toT - Sofías fármakon
- Fecha: `2026-04-03`

- Importación/extracción/OCR: la ventana principal incorpora un flujo único por `📥` y drag/drop para importar texto desde archivos de texto/documento (`.txt`, `.md`, `.html`, `.htm`, `.docx`, `.rtf`, `.odt`), extraer desde imágenes (`.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.tif`, `.tiff`) y procesar PDFs con elección entre ruta nativa u OCR cuando el PDF tiene texto seleccionable.
- Sitio web de la app: se agrega una landing pública mínima en `https://totapp.org/` y una página dedicada `https://totapp.org/app-privacy/` para la política de privacidad general de la app y del OCR con Google.
- Delta legal del release `1.0.0`: se explicita la postura de import/extract + Google OCR (OCR opcional, OAuth desktop en navegador externo, envío solo de archivos elegidos por el usuario y opción de desconexión), se actualizan las licencias redistribuidas de `@google-cloud/local-auth@3.0.1` y `googleapis@171.4.0`, y `Acerca de` pasa a enumerar los artefactos versionados efectivamente redistribuidos para import/extract.
- Delta de seguridad del release `1.0.0`: se introduce la nueva superficie `import/extract` + OCR opcional con bridges preload/IPC explícitos y enforcement en main, persistencia app-owned bajo `config/import_extract_state.json` y `config/ocr_google_drive/*`, OAuth Google en navegador del sistema con scope fijo `drive.file`, restricciones de sender/límites para presets, Task Editor e import/extract, y sanity post-packaging del runtime de producción sin vulnerabilidades reportadas por `npm audit --omit=dev`.
- Hardening de seguridad/consistencia en `set-current-text`: ahora valida sender IPC en main y deja de confiar `meta.source` proveniente del renderer.
- Selector de texto: la repetición de pegado se unifica para ambos flujos de portapapeles (`📋↺` overwrite y `📋+` append) y se agrega estado visual de advertencia cuando `N > 1`.
- Resultados del conteo (Issue #178): se agrega un multiplicador de tiempo en la ventana principal, debajo del tiempo estimado, para proyectar la misma estimación base `N` veces sin introducir una segunda ruta canónica de cálculo.
- Branding/header principal (Issue #174): el logo de Cibersino pasa a ser clickeable hacia `https://totapp.org/`, se agrega un logo de Patreon clickeable hacia `https://www.patreon.com/Cibersino`, ambos clicks se enrutan por la misma pasarela segura de enlaces externos ya existente y el bloque fijo de branding se reubica a la esquina inferior derecha de la ventana principal en orden visual `Patreon | Cibersino | toT`, eliminando la reserva superior que quedó obsoleta.
- Info modal / links (Issue #165): los fallos al abrir links externos y `appdoc:` desde el info modal dejan de quedar solo en logs y pasan a mostrarse al usuario con una taxonomía final explícita de notificaciones alineada con los reasons reales del runtime.
- Modal de presets / WPM: se corrige la discrepancia entre el mensaje de validación y el rango realmente aceptado al guardar; el warning renderer deja de hardcodear `50..500`, se alinea con el rango operativo vigente `10..700` y main agrega una validación server-side equivalente para persistencia.
- Límite del texto vigente: `MAX_TEXT_CHARS` aumenta de `10_000_000` a `50_000_000` y el límite seguro IPC derivado (`MAX_IPC_CHARS`) aumenta en la misma proporción, de `40_000_000` a `200_000_000`.
- Reading tools / test de velocidad de lectura: la ventana principal deja atrás la noción de “available/spare section”, renombra esa zona como `reading tools` y agrega un botón centrado `Test de velocidad de lectura` que por ahora muestra un aviso WIP bloqueado por los mismos gates de startup/processing de la ventana principal.
- Preload listener APIs (Issue #161): se completa una auditoría repo-wide de preloads y se normalizan los listeners driftados al estándar `onX(cb) -> unsubscribe`, dejando explícitos los casos válidos de replay/buffer sin cambiar canales, payloads ni timing saludable.
- Testing automatizado / CI (Issue #193): el repo deja de tener `npm test` como placeholder y pasa a contar con una baseline automatizada real basada en `node --test`, cobertura inicial de contratos en `electron/**`, extracción de núcleos puros para `count`/`format`, smoke local mínimo de arranque Electron y workflow Windows en GitHub Actions para ejecutar la suite estable.
- Runtime / packaging baseline del release `1.0.0`: se actualiza el runtime a `electron@39.8.6` y el pipeline de empaquetado a `electron-builder@26.8.1`.
- Nota conocida: persiste una advertencia `DEP0040` (`punycode`) asociada al path de `@google-cloud/local-auth`; no aparece en el audit de producción y se deja como deuda técnica separada.

## [0.1.6] toT - Iteraciones
- Fecha: `2026-02-19`

- Selector de texto (Issue #131): nuevo flujo de append iterado con `N` repeticiones en un solo clic de `📋+` (lectura única de portapapeles, normalización/clamp de `N`, validación previa de tamaño y una sola escritura IPC).
- Velocidad de lectura (WPM): el slider de la ventana principal pasa a mapeo no lineal suave (exponencial leve) sin saltos de enteros; se amplía el rango operativo a `10..700` en slider e inputs numéricos.
- Rendimiento/sincronización: corregida la demora de actualización de la ventana principal cuando el editor la cubre completa (`backgroundThrottling:false` en `mainWin`).
- Canonicalización de texto vigente: `electron/text_state.js` normaliza saltos de línea a `LF` (`\n`) tanto en bootstrap como en `set-current-text`, y persiste la versión normalizada cuando corresponde.
- Estado de texto vigente: `public/renderer.js` elimina la doble autoridad local y usa `current-text-updated` como fuente única de sincronización UI.
- Editor manual: endurecimiento de límites de entrada (`beforeinput`) y del pipeline `paste`/`drop` para evitar overshoot/truncado reactivo y ecos locales.

## [0.1.5] toT - reemplazo find/search editor
- Fecha: `2026-02-18`

- Editor (Find/Search): reemplazo del sistema de búsqueda manual embebido por una ventana dedicada, controlada desde main y basada en `webContents.findInPage`.
- Superficie de búsqueda: la UI de búsqueda dejó de coexistir en el mismo DOM del editor; además se redujo exposición de textos de la barra inferior del editor moviendo labels a `data-label` + pseudo-elementos CSS.
- Snapshots: endurecimiento de validaciones y normalización del flujo de selección/carga por ruta relativa (`snapshotRelPath`) para uso desde Task Editor.
- UI/i18n: ajustes de títulos de ventanas (`toT — ...`), nuevas claves de snapshot en tareas y limpieza de textos hardcodeados en inglés en el editor de tareas.
- Cleanup policy gate (Issue #127, Nivel 3): cierre de auditoría bridge file-by-file con foco principal en renderer (`public/**`), más ajustes complementarios en main (`electron/**`), manteniendo intacto el contrato healthy-path.

## [0.1.4] toT - nuevo editor de tareas y snapshots
- Fecha: `2026-02-16`

- Snapshots del texto vigente (Issue #50): controles **Cargar/Guardar** con diálogos nativos para guardar el texto vigente como snapshot y cargar uno sobrescribiendo el texto vigente (con confirmación).
- Tareas (Issue #50): nueva ventana para gestionar listas de lectura (tiempo estimado, % completado, tiempo restante, enlaces y comentarios), con controles **Nueva/Cargar** en la ventana principal y persistencia bajo `config/tasks/`.

## [0.1.3] toT - nueva columna vertebral
- Fecha: `2026-02-11`

- Repo-wide cleanup execution (Issue #64): ejecución del protocolo `docs/cleanup/cleanup_file_by_file.md` a lo largo del repo (`/electron`, `/public` y preloads):
  - mejoras de estructura/logging/comentarios/coherencia sin cambios de contrato/timing observables;
  - evidencia consolidada por archivo en `docs/cleanup/_evidence/issue64_repo_cleanup.md` (incluye checklists L7).
- Arranque (Issue #102): rediseño a un modelo con **splash bloqueante** y un **único punto de habilitación de interactividad**, eliminando estados visibles “a medio inicializar” y reduciendo carreras de timing.
- Arranque (Issue #102): el renderer no queda utilizable hasta que:
  - el renderer completa prerrequisitos internos,
  - el main **autoriza** el desbloqueo, y
  - el renderer **confirma** el retiro del splash (handshake explícito).
- Arranque (Issue #102): se consolidó el bootstrap del renderer en **un solo orquestador** (config → settings → idioma/traducciones → texto vigente → presets) y se removieron arranques duplicados.
- Dev-only (Issue #94): atajos de desarrollo ahora operan sobre la ventana enfocada (fallback: ventana principal):
  - `Ctrl+Shift+I` → abre/cierra DevTools de la ventana enfocada.
  - `Ctrl+R` / `Ctrl+Shift+R` → recarga la ventana enfocada (normal / ignorando caché).
- Dev-only (Issue #94): menú **Development → Toggle DevTools** ahora aplica a la ventana enfocada (fallback: ventana principal), facilitando inspección de logs por ventana/renderer.
- Docs (Issue #94): README incorpora nota para desarrolladores sobre niveles de log del renderer y cómo habilitar el menú de desarrollo (`SHOW_DEV_MENU=1`) en corridas de desarrollo; además aclara que en builds empaquetados DevTools no es accionable (sin menú/atajos dev).

## [0.1.2] Con instrucciones
- Fecha: `2026-01-20`

### Added
- Manual de uso (Issue #85): contenido real con **3 secciones fijas** (`#instrucciones`, `#guia-basica`, `#faq`), versión **ES/EN** y **assets locales** (PNG/GIF).
- Info modal **“Links de interés”** (Issue #83): página dedicada con referencia + DOI (apertura externa allowlisted).
- Editor manual: búsqueda **Ctrl+F / Cmd+F** con barra de búsqueda, navegación (Enter/Shift+Enter, F3/Shift+F3), **modo modal no destructivo** (no modifica el texto; no afecta undo/redo) y **resaltado visible** del match aunque el foco quede en el input del buscador.

### Changed
- Cronómetro (Issue #84): se ajusta la semántica de reset por cambios de texto:
  - **No** se resetea si el texto resultante queda **no vacío**.
  - Se resetea **solo** cuando el texto vigente queda **vacío** (overwrite/append/vaciar/editor).
- Refactor del cronómetro para reducir acoplamiento y duplicación de wiring/estado en renderer.
- Selector de texto: íconos de overwrite/append del portapapeles actualizados a **`📋↺`** y **`📋+`**.

### Fixed
- Conteo (modo **Preciso**, Issue #85): compuestos con guion sin espacios (`e-mail`, `co-operate`, etc.) pasan a contar como **1 palabra**.
- Cronómetro (Issue #84): se evita pérdida de tiempo acumulado en ediciones no vacías y se garantiza reset completo y consistente al quedar el texto vacío.

## [0.1.1] Nuevos idiomas
- Fecha: `2026-01-16`

### Added
- Idiomas UI añadidos: Mapudungun (`arn`), Français (`fr`), Deutsch (`de`), Italiano (`it`), Português (`pt`).
- (Docs) `docs/test_suite.md` para correr pruebas manuales de la app (Issue #65), incorporado al flujo pre-release vía `docs/release_checklist.md`.

### Changed
- `README.md` reestructurado y ahora bilingüe (ES/EN).
- Ajuste de preview para textos cortos:
  - `PREVIEW_INLINE_THRESHOLD`: `200` → `1200`
  - `PREVIEW_START_CHARS`: `350` → `275`
  - `PREVIEW_END_CHARS`: `230` → `275`
- UX:
  - Nota de la ventana de idioma actualizada (mensaje de contribución ES/EN).
  - Botón de Editor manual pasa a símbolo `⌨`.
- Menú/acciones:
  - Acción alineada: `contador_imagen` → `cargador_imagen` + actualización de textos i18n asociados.
- Refactor de `public/editor.js` (mejor manejo de selección/caret y robustez en inserciones).
- Comentarios añadidos en constantes:
  - `electron/constants_main.js`
  - `public/js/constants.js`

### Fixed
- Editor: el caret ya no salta al final del documento después de pegar texto (Issue #77).

## [0.1.0] Primer release público
- Fecha: `2026-01-14`

### Added
- Primer build distribuible para usuarios finales: **Windows x64 portable `.zip`** (sin instalador) vía `electron-builder` (scripts `dist` / `dist:win`, output `build-output/`, `artifactName` versionado).
- **Apertura de enlaces endurecida** para releases:
  - URLs externas solo vía IPC `open-external-url` y **allowlist de hosts GitHub**.
  - Docs locales vía IPC `open-app-doc` y claves allowlisted consumidas como `appdoc:<key>` desde páginas info.
- **Logging “no silencios”** (main + renderer): loggers dedicados con helpers `warnOnce/errorOnce` para evitar spam y registrar fallas reales.
- **Ventana de idioma** dedicada (reemplaza el modal anterior): selector con búsqueda/filtro y navegación por teclado; manifiesto `i18n/languages.json`.
- Nuevo locale: **es-CL** (Spanish, Chile).
- Licencia redistribuible de la fuente incluida: `public/fonts/LICENSE_Baskervville_OFL.txt`.
- Ayuda contextual: botón **“?”** (`btnHelp`) entrega tips aleatorios usando el sistema de notificaciones.

### Changed
- **Seguridad del renderer**: ventanas corren con `webPreferences.sandbox: true`; acciones privilegiadas pasan a IPC explícitos (p. ej. abrir enlaces/docs, clipboard).
- **Persistencia**: el estado deja de vivir junto a la app y se mueve a `app.getPath('userData')/config` (I/O JSON más robusto, con guardrails y logging de estados missing/empty/failed).
- **Updater**: cambia backend a **GitHub Releases API** (`/releases/latest`) y comparación SemVer desde `tag_name` (requiere tags `vMAJOR.MINOR.PATCH`); política se mantiene: informar y abrir navegador (sin auto-instalar).
- **Rework de ventanas/UX**:
  - “Manual” pasa a **Editor** (nuevo renderer + preload dedicado; IPC `manual-*` → `editor-*`).
  - “Timer” pasa a **Crono** (rename a `crono` y estandarización de canales `crono-*`).
  - “Floating” pasa a **Flotante** (IPC `floating-*` → `flotante-*`).
- **Menú y acciones**: router de acciones en renderer se consolida en `menu_actions`; el infomodal deja de soportar la key `readme`.
- **i18n en renderer**: pasa a modelo base + overlay (soporte de overlay regional como `es-CL` sobre `es`) con fallback/logging consistente.
- **Presets/settings**:
  - Defaults pasan de **JS a JSON** (`defaults_presets*.json`).
  - Settings y presets se **bucketizan por idioma base** (presets/selección/disabled defaults); nuevo IPC `set-selected-preset`.
  - Sanitización/validación más estricta de presets antes de persistir y antes de emitir eventos.
- **Límites de payloads IPC**:
  - `get-app-config` expone `maxTextChars` y `maxIpcChars`.
  - `set-current-text` endurece validación (rechaza payloads demasiado grandes), aplica hard cap y sanitiza `meta`.
- Notificaciones: `notify.js` evoluciona a sistema de **toasts** (contenedor DOM + autocierre).

### Fixed
- Eliminación sistemática de fallas silenciosas (`try/catch noop`) reemplazadas por logging controlado (incluye envíos `webContents.send()` best-effort durante shutdown/races).
- Robustez de init en preset modal: `onInit(cb)` re-emite último payload si el listener se registra después del `preset-init` (evita race).
- Conteo/constantes: `applyConfig(cfg)` deja de mutar global y retorna límite efectivo; simplificación del conteo “simple” con default de idioma consolidado.
- Sandbox compatibility: lectura de clipboard movida a main vía `clipboard-read-text` (con restricción por sender y límites).

### Removed
- Feature completa **in-app README**: `public/info/readme.html` + entrypoints (menú/action key/router/i18n) asociados.
- Artefactos legacy reemplazados por el rework:
  - `public/manual.js` + `electron/manual_preload.js`
  - `public/language_modal.html`
  - defaults presets en JS
  - templates `.default` en `config/`
- Asset obsoleto: `public/assets/logo-tot.ico`.

## [0.0.930] - 2025-12-11
### Changed
- Modularización del proceso principal (Electron): `main.js` pasa a orquestación; lógica delegada a módulos (`fs_storage`, `settings`, `text_state`, `modal_state`, `presets_main`, `menu_builder`, `updater`).

## [0.0.920] - 2025-12-09
### Added
- Modularización de renderer: módulos dedicados (`constants`, `count`, `format`, `timer`, `presets`, `notify`, `i18n`) y `CONTRACTS.md`.

### Changed
- i18n unificado en modales; reducción de duplicación y fallbacks.
- Limpieza de duplicados/vestigios y mejoras de coherencia interna.

## [0.0.910] - 2025-12-07
### Added
- Arquitectura multi-lenguaje: UI principal y modales traducidos; páginas informativas cargan contenidos vía i18n con `data-i18n`.
- Carga de `numberFormat` por idioma desde i18n (con overrides de usuario cuando corresponda).

### Fixed
- Ajustes menores de coherencia i18n/UX (varios).

## [0.0.901] - 2025-12-06
### Changed
- Guía básica / Instrucciones / FAQ consolidadas en un único HTML con secciones.
- Mejoras de diseño en el infomodal (compartido con Readme y Acerca de).
- Ajustes tipográficos y refinamientos visuales menores.

## [0.0.9] - 2025-12-05
### Added
- Ventana flotante del cronómetro (VF).
- Cronómetro autoritativo en `main` con sincronización por IPC a ventana principal y VF.

### Changed
- Refactor del cronómetro (migración desde renderer a main) para mayor fiabilidad y consistencia.

## [0.0.8] - 2025-12-03
### Added
- Modo de conteo “preciso” vs “simple” (toggle en UI), con persistencia en settings.
- Conteo preciso basado en `Intl.Segmenter` (con fallbacks compatibles).

### Changed
- El conteo se recalcula automáticamente al cambiar modo; sincronización de cambios vía IPC.

## [0.0.7] - 2025-12-02
### Added
- Límite máximo de texto vigente (`MAX_TEXT_CHARS = 10_000_000`) y truncado automático para robustez.
- Mejor interoperabilidad entre ventana principal y editor (payloads con metadata y respuestas con estado de truncado).

### Changed
- Estándar de payload para “set current text” y mejoras de sincronización/UX del editor (undo/redo preservado cuando aplica).

## [0.0.6] - 2025-11-28
### Added
- Botones informativos del menú habilitados funcionalmente (Guía / Instrucciones / FAQ / Readme / Acerca de) vía un infomodal compartido.
- Acción “Presets por defecto”: apertura de carpeta de presets por defecto para edición segura por el usuario.

### Changed
- Ajustes menores de diseño.
- Actualización del preset default general (wpm y descripción).

## [0.0.5] - 2025-11-27
### Added
- Menú/barra superior de la aplicación y flujo de acciones (main → preload → router en renderer).
- Selector de idioma en primer arranque.

### Changed
- Optimización del sistema de presets (sin cambios funcionales buscados).
- Rango de WPM ajustado (50–500).
- Actualizaciones visuales (logos y consistencia).

## [0.0.4] - 2025-11-24
### Added
- Renovación de diseño en ventana principal, editor y modales (layout flexible).
- Nuevos botones/controles en UI (incluye acceso a editor de texto completo y controles adicionales en secciones principales).

### Changed
- Reorganización y estandarización visual de componentes (consistencia general).

## [0.0.3] - 2025-11-22
### Added
- Botón “Editar” con confirmación nativa.

### Changed
- Consolidación de flujos de presets (Nuevo / Borrar / Restaurar) y handlers IPC asociados.

## Before [0.0.3]
- Tempus edax rerum
