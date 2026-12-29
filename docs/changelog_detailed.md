# Changelog (detallado)

Historial técnico y narrativo por versión. Incluye decisiones, notas de implementación y contexto.
Orden: versiones más recientes primero.
Antes de publicar una nueva versión, seguir `docs/release_checklist.md`.

---

## Política

### 1) SemVer estricto
- Formato obligatorio: `MAJOR.MINOR.PATCH` (tres componentes), por ejemplo `0.1.0`, `0.1.1`, `0.2.0`, `1.0.0`.
- Regla de incremento (SemVer):
  - **MAJOR**: cambios incompatibles (breaking) en contratos/UX/datos persistidos.
  - **MINOR**: nuevas capacidades **compatibles** (features) o ampliaciones de contratos sin romper.
  - **PATCH**: fixes compatibles, ajustes menores y refactors sin impacto contractual.
- Pre-releases permitidos cuando aplique: `-alpha.N`, `-beta.N`, `-rc.N` (manteniendo `MAJOR.MINOR.PATCH` base).

### 2) Fuente de verdad y tags
- Fuente de verdad única de versión: `package.json` (`app.getVersion()`).
- Tag de release obligatorio en GitHub: `vMAJOR.MINOR.PATCH` (p. ej. `v0.1.0`) o `vMAJOR.MINOR.PATCH-rc.N` (p. ej. `v0.2.0-rc.1`).
- Regla estricta: el updater requiere prefijo `v` (minúscula) en el `tag_name` de la latest release.

### 3) Formato mecánico
Cada versión nueva debe usar este esqueleto (secciones en este orden; **omitir** las que no apliquen):

- `## [TAG] (opcional: título de la versión)`
- `### Fecha release y último commit`
- `### Resumen de cambios` (opcional: organizar según relevancia)
- `### Agregado`
- `### Cambiado`
- `### Arreglado`
- `### Removido`
- `### Migración` (obligatoria si hay acciones requeridas por el usuario o por la persistencia)
- `### Contratos tocados` (IPC/storage/IDs; obligatoria si se tocó algún contrato)
- `### Archivos` (opcional; solo si aporta trazabilidad)
- `### Issues conocidos` (opcional)
- `### Notas` (opcional)

Reglas:
- Un bullet = una idea. Sub-bullets solo para precisar.
- Contratos deben escribirse con precisión (canal IPC, shape de payload, key de storage, filename).
- Si la versión cambia contratos o persistencia, **no basta** con “refactor”: debe quedar explícito en `### Contratos` y, si aplica, `### Migración`.

---

## Unreleased

---

## [2.0.0] toT

### Fecha release y último commit

- Fecha: `2026-12-27`
- Último commit: `bfb0cd51b2be0a2a4937728c2e7808fb1a504707`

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

### Agregado

- `npm run electron:provision` instala la distribución local de Electron y ejecuta su binario con `--version` para verificar la versión fijada en el lockfile.
- Autoría HTML: `tools_local/coding_rules/html_authoring_policy.md` establece la policy v1.0 ratificada, con criterios de estructura documental, elementos interactivos, enlaces y navegación, estados nativos y ARIA, spellcheck y autoría estática/dinámica. Incluye la comunicación accesible de resultados y estados según su función, sin prescribir un mecanismo universal de anuncios. La distribución normativa se revisa junto con Accessibility Semantics, Focus, and Visual Tooltip Policy v1.1 e i18n Language Policy v1.2.
- Apertura de recursos y protección de navegación:
  - `public/js/resource_openers.js` incorpora `window.ResourceOpeners`, con dos operaciones explícitas de apertura externa y de documentos de aplicación. Centraliza solicitud, validación del resultado, diagnóstico y selección de la clave de fallo, sin adquirir el proveedor del preload por su cuenta ni presentar notificaciones.
  - `electron/navigation_protection.js` instala los guards de `will-frame-navigate`, `setWindowOpenHandler` y `will-redirect` antes de crear las ventanas de aplicación. El constructor compartido acredita el establecimiento completo antes de entregar o mostrar la instancia; contiene los fallos de construcción y escala a terminación si no puede garantizar la disposición de una ventana fallida.

- Fundamento visual CSS (Issue #329):
  - `public/buttons.css` incorpora la presentación compartida de `btn-standard`, sus variantes de dimensiones, visibilidad y estados de interacción para Main, Task Editor, Text Editor, Find, Preset, Reading Test Questions y Reading Test Result; cada documento carga esta hoja antes de su CSS local. Floating Stopwatch conserva su implementación específica;
  - `tools_local/coding_rules/css_authoring_policy.md` consolida los criterios permanentes de autoría CSS: selección y ownership semántico de tokens, dependencias dimensionales, cascada, límites de carga, componentes compartidos, estados y verificación de consumidores reales.
- `electron/main_entry.js` incorpora protección ante excepciones sincrónicas al cargar Main, con diagnóstico, aviso nativo y salida con código de error (Issue #354).
- Los respaldos `user_settings.json.backup.N` conservan hasta tres generaciones de los bytes originales de preferencias admitidas, antes de su primera normalización y escritura; pueden restaurarse manualmente (Issue #354).
- Integración directa con PDF.js (Issue #338):
  - `electron/text_extraction_platform/pdfjs_direct_text_engine.js` incorpora el adaptador compartido para preparación y ejecución: importación ESM dinámica, lectura del PDF como `Uint8Array` propio mediante `FileHandle.read()` hasta completar los bytes, configuración de recursos para fuentes estándar y ciclo de vida delimitado con `page.cleanup()` y `loadingTask.destroy()`;
  - el adaptador proporciona primitivas separadas para detectar texto seleccionable y serializar texto nativo por página, sin hacerse cargo de la inspección/materialización con `pdf-lib`, de la selección de ruta ni de la aplicación del texto;
  - se incorpora cobertura automatizada del adaptador y una prueba smoke dedicada a cargar y ejecutar PDF.js dentro de Electron Main; se amplía la cobertura existente de preparación, extracción, selección de páginas, clasificación de errores y limpieza del ciclo de vida.
- Selección múltiple de etiquetas de snapshots (Issue #339):
  - el modal compartido de guardado manual y edición de tags de unidades batch muestra las asignaciones de cada categoría como una lista semántica de chips individuales, con botón de eliminación y nombre accesible localizado; cada eliminación afecta solo al valor elegido y retirar el último deja la categoría sin asignación;
  - los chips se distribuyen centrados sobre el label y el combobox de su categoría, ocupan el ancho disponible con wrapping y no reservan espacio cuando la lista está vacía; su presentación final es compacta, plana y de extremos redondeados, con tipografía, color e icono `close` dimensionados mediante tokens existentes y sin crear un modificador global de `btn-standard`;
  - el `RendererCombobox` compartido sigue seleccionando un único candidato por operación: el estado multivalor pertenece al modal, que permite incorporar etiquetas consecutivas sin cerrar el desplegable, evita ofrecer asignaciones ya elegidas y conserva etiquetas válidas aunque no figuren en el catálogo editable;
  - la creación inline de tags personalizados conserva su persistencia asíncrona y coordina las acciones de confirmar, cancelar y abrir el gestor con las escrituras pendientes, sin duplicar asignaciones ni comprometer un borrador incompleto ante un fallo.

- Kiswahili (`sw`) como idioma de interfaz distribuido:
  - `i18n/languages.json` registra el autónimo `Kiswahili`; `i18n/sw/` aporta `main.json`, `renderer.json` y `numberFormat.json`, y el bundle renderer declara su propia opción de tag de snapshot;
  - `SnapshotTagCatalog` incorpora `sw` al catálogo de idiomas predeterminados y las etiquetas baseline `es` / `en` lo resuelven sin introducir una cadena de fallback adicional;
  - la cobertura unitaria verifica que el manifiesto, el catálogo de tags, el autónimo y las etiquetas baseline permanezcan sincronizados.
- Búsqueda de idiomas (Issue #365):
  - `i18n/languages.json` incorpora 65 términos alternativos distribuidos entre las 31 opciones seleccionables, con arrays vacíos cuando el autónimo ya proporciona la cobertura necesaria y para el overlay no seleccionable `es-CL`. Los términos compartidos `mandarín` y `Zhōngwén`, junto a los nombres genéricos en español e inglés, permiten encontrar ambas opciones chinas; sus denominaciones calificadas distinguen las escrituras simplificada y tradicional;
  - `public/language_window.js` normaliza cada campo y la consulta mediante NFD, elimina únicamente marcas con propiedad Unicode `Diacritic` asociadas a una base latina y recompone mediante NFC. La comparación literal por subcadena utiliza una expresión regular escapada con flags `iu`, compilada una vez por consulta; conserva las marcas no latinas, examina cada campo por separado y no incorpora búsqueda aproximada, transliteración automática ni ranking;
  - la búsqueda filtra la lista seleccionable existente sin cambiar sus etiquetas, IDs, orden ni interacción por teclado o puntero; una consulta vacía restaura el listado completo y las coincidencias en varios campos no duplican opciones;
  - `tools_local/coding_rules/i18n_language_policy.md` e `i18n/TRANSLATION_GUIDE.md` documentan el ownership y la autoría de los términos de búsqueda, separados de los alias de identidad y de las claves de traducción.
- Métricas opcionales de snapshots del texto vigente (Issue #331):
  - el modal de guardado manual agrega `Include word count` e `Include reading estimate and WPM`, ambos activos al abrir; lectura solo puede solicitarse junto al recuento, y las elecciones siguen siendo propias de cada guardado, sin convertirse en preferencias persistidas;
  - `metrics.count` persiste el número de palabras calculado para el texto exacto escrito y el modo `simple` / `preciso`; solo `preciso` agrega el locale canónico solicitado para esa operación de conteo. `metrics.reading` agrega el tiempo estimado en segundos enteros y el WPM activo únicamente cuando se solicita junto al recuento, calculados desde la misma relación exacta palabras/WPM de la ventana principal;
  - el cálculo y la validación pertenecen al save handler main-owned, que no recibe cifras derivadas desde renderer; el batch de extracción solicita y guarda solo `metrics.count`, sin WPM ni estimación de lectura;
  - la validación compartida admite el nuevo bloque opcional solo en sus shapes exactos, y las pruebas cubren los límites numéricos, las elecciones del modal, el guardado main-owned y el contrato batch count-only.
- Metadatos opcionales de snapshots del texto vigente:
  - el modal manual de guardado incorpora inputs nativos de una sola línea para `name` y `sourceComment`; ambos son opcionales, permanecen editables solo antes de guardar y se validan con límites independientes de `120` y `65536` caracteres, respectivamente;
  - un `name` manual no vacío propone el filename inicial del diálogo nativo sin imponerlo, mientras que los nombres deterministas de snapshots batch conservan su base de archivo actual;
  - cada snapshot automático batch conserva el título de su unidad como `name` y registra en `sourceComment` todos los nombres de inputs fuente planificados, en orden y sin incluir los child PDFs producidos por un split de un PDF pesado;
  - una unidad lógica única, incluido un split completo de PDF, sigue sin crear snapshot automático; la condición existente continúa siendo que el batch tenga más de una unidad con texto producido.
- Task Editor / nombre y tiempo estimado desde snapshot asociado:
  - al guardar el `Comentario` después de cambiar a un snapshot no vacío, el editor inspecciona el documento canónico antes de persistir la asociación y compara su `name` opcional y su `metrics.reading` con `texto` y `tiempoSeconds` de la fila; si ninguno cambiaría, completa la asociación sin abrir un prompt;
  - la confirmación renderer muestra únicamente el nombre y/o la estimación que difieren. Con ambos cambios disponibles permite elegirlos de forma independiente mediante casillas; con uno solo oculta la casilla y ofrece `Aplicar` directamente. La comparación de nombre muestra `Nombre actual`, incluido `(vacío)` atenuado cuando corresponde, y `Nombre del snapshot`; la de tiempo conserva el tiempo actual, la estimación y el `WPM` de cálculo;
  - `Aplicar` actualiza solo los datos elegidos; `Conservar valores actuales`, el cierre, el backdrop y `Escape` mantienen `texto` y `tiempoSeconds` existentes y finalizan el mismo guardado de comentario/asociación;
  - si el snapshot ya no existe, no cumple el schema canónico o no puede leerse, no se persiste ningún cambio del borrador y el modal `Comentario` permanece abierto con la alerta localizada correspondiente;
  - los 31 bundles renderer raíz distribuidos y el overlay `es-cl` definen el grupo exacto y no vacío `renderer.tasks.comentario_modal.snapshot_details_confirm`, con copy localizado para título, decisión, valores, acciones y cierre accesible; la cobertura unitaria verifica además la inspección estricta de `name` y del par estimación / `WPM`, el bridge, la aplicación individual o combinada, la conservación, el guardado sin diferencias, el borrador inválido y el markup accesible del modal.
- Task Editor / recordatorio de origen al elegir archivo local:
  - al usar el picker local de una fila asociada a un snapshot, el editor inspecciona su `sourceComment`; si existe, abre un recordatorio renderer localizado con el comentario y permite continuar al diálogo nativo o cancelar sin modificar la fila;
  - un snapshot sin comentario, ausente, inválido o no legible conserva el picker directo, de modo que el recordatorio no convierte la inspección en un requisito para elegir un archivo.
- Calculadora rápida de lectura (Issue #325):
  - `public/index.html`, `public/style.css`, `public/js/text_time_calculator_launcher.js`, `electron/preload.js` y `electron/main.js` agregan un launcher icon-only en `RESULTS`, inmediatamente a la izquierda del `?`, y un nuevo bridge main-window-only `window.electronAPI.openTextTimeCalculator()` / `text-time-calculator-open` para abrir una ventana secundaria reutilizable;
  - `public/text_time_calculator.html`, `public/text_time_calculator.css`, `public/text_time_calculator.js` y `electron/text_time_calculator_preload.js` agregan la ventana dedicada de cálculo rápido, con combobox explícito de target, dos inputs editables + un único resultado derivado, estado inicial en `WPM` y validación inline sin toasts;
  - `public/js/lib/stopwatch_time_core.js` y `public/js/lib/text_time_calculator_core.js` agregan helpers puros compartidos para parsear `H+:MM:SS`, formatear tiempo derivado y resolver la matemática/validación del cálculo sin acoplarla al DOM o al lifecycle de ventanas;
  - la cobertura unitaria suma tests enfocados para el core de stopwatch/calculadora, el launcher renderer, la nueva ventana, el preload dedicado y las precondiciones main-owned que ahora tratan la calculadora como ventana secundaria abierta.
- Combobox compartido del renderer:
  - `public/js/combobox.js` agrega la superficie production-owned `window.RendererCombobox.create(config)` con modos `select` y `editable`, opciones de valor/acción y un controller común para update, lectura, apertura, cierre, foco y teardown;
  - `public/combobox.css` centraliza la estructura del trigger/listbox, distingue la selección committed del active state transitorio por hover/teclado mediante fondo sutil, peso y acento lógico, y mantiene la apertura absoluta debajo del host con scroll vertical; la extracción posterior de la presentación común conserva los límites de altura y excepciones propios de cada feature;
  - `test/unit/shared/combobox.test.js` cubre el contrato real de ambos modos, incluyendo ARIA, navegación y activación por teclado, active state por hover, type-ahead, opciones deshabilitadas, acciones no commit, cierre externo, exclusión entre instancias, updates y destrucción.
- Semántica accesible y tooltips authored compartidos del renderer (Issue #332):
  - `public/tooltips.css` y `public/js/tooltips.js` reemplazan el transporte nativo por `title` con una superficie exclusivamente visual para valores explícitos y ya localizados de `data-tot-tooltip`; la burbuja usa colores propios, permanece dentro del viewport, responde a hover y foco, y el primer `Escape` visible la descarta sin mover el foco;
  - el presenter delegado no escanea, observa, copia ni elimina `title`, no resuelve i18n y no crea o modifica `aria-label`, `aria-labelledby` ni `aria-describedby`; su burbuja es no interactiva, queda `aria-hidden="true"`, no recibe `role="tooltip"` y conserva refresh del valor activo, cleanup de targets desconectados e inicialización idempotente;
  - las ayudas materiales agregan nodos de descripción estables y visualmente ocultos en los stylesheets existentes de la ventana principal, Editor, Find y Task Editor; cada control real los referencia mediante `aria-describedby`, mientras el tooltip visual recibe el mismo texto solo cuando el inventario declara expresamente ese uso compartido; Find conserva sus descripciones, pero queda excluida por completo del presenter visual;
  - la cobertura enfocada ejecuta los contratos reales del presenter, `RendererIcons`, ventanas principal/Editor/Find/Task Editor, modales y controles dinámicos, además de la ventana de idioma; `docs/test_suite.md` incorpora las comprobaciones manuales de teclado, lector de pantalla, idioma y dirección pendientes de sign-off.
- Recursos i18n de documento completo:
  - `public/js/i18n.js` agrega el resolver production-owned `loadLocalizedDocument(...)` para recursos HTML completos; recorre el nodo solicitado, sus padres declarados y `DEFAULT_LANG`, registra los fallos por candidato y devuelve el descriptor efectivo junto con el HTML resuelto;
  - `renderer.info.instructions` formaliza el manual localizado como recurso HTML por idioma, sin convertirlo en fragmentos de claves renderer ni trasladar la cadena de fallback al modal consumidor;
  - `tools_local/coding_rules/i18n_language_policy.md` incorpora los recursos de documento completo localizados como categoría legítima, con ownership, fallback y semántica de idioma explícitos.

### Cambiado

- Toolchain de desarrollo: electron-builder pasa a 26.18.1 y el lockfile resuelve `cross-spawn` 7.1.2 y `tar` 7.5.24 dentro de los rangos de sus consumidores. Electron 45.8.2, Node.js 26.15.1, npm 12.2.3 y las denegaciones de scripts de instalación se mantienen.
- Lint: ESLint 10.17.0 adopta `eslint.config.cjs` con el mismo alcance JavaScript, globals y reglas vigentes. `npm run lint` conserva las 21 advertencias preexistentes del bundle OpenJPEG.
- Packaging Windows: el ZIP usa el `tar.exe` del sistema con encabezados UTF-8 y reemplaza el archivo al finalizar el reempaquetado. Conserva el layout `toT-<version>/toT-app/`, `INSTALL.txt` y la distribución sin firma.
- Packaging Linux: el AppImage usa `toT` como nombre del ejecutable interno y conserva el nombre de distribución del artefacto.

- Electron se fija en `45.8.2`. El flujo de CI aprovisiona el binario después de `npm ci` y antes de las pruebas unitarias. El arranque desde código fuente admite la descarga en el primer uso.
- El entorno de desarrollo y CI de Windows usa Node.js 26.15.1 y npm 12.2.3. La instalación aplica `--strict-allow-scripts` y deniega explícitamente los scripts de `sharp` y `electron-winstaller`.
- Comunicación de resultados y notificaciones:
  - las guardas de procesamiento, reconteo y cancelación pendiente de Main usan toasts largos; las funciones de menú aún no disponibles usan toasts normales. Los fallos de apertura de enlaces de Main e Info y de la carpeta de presets se comunican sin bloquear la interacción;
  - la carga de snapshots distingue éxito completo y truncamiento mediante un único toast; los fallos genéricos de carga y guardado usan alerta. Los avisos de truncamiento de texto usan duración larga; los rechazos ordinarios de adición usan duración normal;
  - Text Editor muestra alerta ante un fallo inmediato de envío y toast largo cuando el ancho aplicado no puede persistirse. Un fallo del aviso de truncamiento no invalida el texto inicial aplicado ni impide la sincronización posterior de una inserción;
  - los fallos de solicitud de Editor, Calculator y Cronómetro Flotante se distinguen de los que comunica el ciclo nativo y de las respuestas no confirmadas. La consulta de actualizaciones y la apertura de la página de descarga tienen avisos de fallo independientes.
- Extracción de texto y Google OCR:
  - los rechazos de precondición identifican ventanas secundarias abiertas o cronómetro en marcha. La cancelación individual comunica la aceptación tras establecer el estado pendiente y la finalización tras la limpieza; Batch conserva la finalización en su informe;
  - el informe batch comunica el resultado de copiar y los fallos al abrir la carpeta de snapshots o revelar un PDF generado. Los diálogos individuales mantienen su acción de revelado. El fallo de un aviso de activación OCR no impide reintentar la preparación;
  - la desconexión OCR distingue una revocación no confirmada, un fallo de limpieza local posterior a la revocación y un resultado no confirmado. La carga y la persistencia del catálogo de etiquetas de snapshots también tienen avisos diferenciados.
- Tareas y presets:
  - Task Editor rechaza íntegramente las adiciones que superarían 200 filas. La confirmación de borrado de una tarea explica que la tarea abierta se vaciará y sus cambios se descartarán;
  - la biblioteca de lecturas presenta carga, disponibilidad o indisponibilidad; la lista anterior no se puede usar mientras su vigencia no esté establecida. Tras una solicitud de eliminación fallida o no confirmada vuelve a consultar; una eliminación confirmada conserva ese resultado aunque falle el refresco;
  - la apertura de enlaces y la persistencia de confianza en un host se informan por separado. Solo una selección explícita autoriza guardar la confianza y el fallo de esa escritura no cancela la apertura autorizada;
  - crear un preset con el nombre de otro personalizado requiere confirmación. Al editar con colisión, una sola confirmación identifica el reemplazo del original y la sobrescritura del otro; la cancelación es la opción predeterminada. Tras confirmar se comprueban la ventana, el ámbito y los presets afectados antes de guardar;
  - los errores de nombre y WPM se presentan junto a sus campos. Si el nombre está vacío, al confirmar un WPM válido se puede generar un nombre con el valor redondeado. La selección efectiva y el WPM se aplican antes de informar un fallo de persistencia.
- Reading Test:
  - el resultado de restablecer, importar o cambiar la visibilidad del pool se separa de la consulta posterior. Si el pool no puede confirmarse como disponible, el diálogo oculta filtros y contador anteriores y deshabilita el inicio aleatorio; el inicio con texto actual conserva su comprobación independiente;
  - Result distingue datos pendientes, válidos e inválidos y explica el ajuste del WPM inicial del preset cuando difiere del resultado mostrado. Questions retira la evaluación y la comparación asociada con el azar cuando cambian las respuestas, manteniendo la línea base independiente;
  - la cancelación voluntaria informa cuando el texto del pool permanece marcado como usado. Las excepciones de finalización distinguen si la medición llegó a calcularse; la alerta de WPM inválido conserva su formulación genérica.
- Idioma y cronómetro:
  - el selector de idioma distingue una selección no confirmada del fallo de cierre tras una selección confirmada. El aviso de fallo de terminación no presupone que todas las ventanas u operaciones sigan abiertas;
  - Real WPM retira la cifra que ya no puede presentar como vigente, con indicación de indisponibilidad ante fallo de formato o de recuento al medir en detención; la medición numérica que sigue siendo válida puede volver a presentarse tras un fallo exclusivamente de formato. Las preferencias restituidas de vista previa y conteo usan toast normal. Preset y Result disponen de más altura para los mensajes integrados.

- Autoría de controles y restricciones nativas:
  - se explicita el tipo de los botones de acción en los documentos afectados y se conserva `submit` donde corresponde al envío de formulario. Se eliminan mirrors ARIA redundantes de `disabled`, `checked` y `hidden` cuando el estado nativo satisface el contrato, manteniendo las declaraciones con responsabilidad independiente;
  - las raíces `html` de los 14 documentos declaran `spellcheck="false"`; desaparecen las exclusiones locales redundantes de Find y Replace. El textarea principal de Editor conserva su excepción controlada por la preferencia y la disponibilidad del corrector;
  - se declaran los `maxlength` fijos de Find y Replace (512 cada uno), nombre y comentario de Task Editor (50 y 1200), y nombre y comentario de origen de snapshot (120 y 65536). Se conservan las restricciones efectivas programáticas y la validación funcional; no se modifican los límites canónicos de datos.
- Estructura semántica y presentación renderer:
  - Main reúne el contenido dominante en `main` con sus secciones principales; separa el título de la sección de texto y herramientas del texto introductorio del preview. Los modales quedan fuera del landmark principal y utilizan jerarquías propias de encabezados. Las estructuras de documentos informativos incorporados dejan de introducir landmarks `main` adicionales en About y Enlaces de interés; Info delimita su contexto de lectura con `role="document"` en el contenido, no en el panel operativo, y localiza el nombre del diálogo directamente;
  - los modales de extracción, snapshots y Reading Test Entry organizan títulos y subdivisiones conforme a su función, incluidos los encabezados de unidades del reporte batch y categorías de etiquetas/filtros. Se retira el rol documental de los paneles operativos afectados y se ajusta CSS sin trasladar la semántica al estilo;
  - Main representa los recuentos mediante pares `dt`/`dd` y el tiempo estimado mediante `output`; Task Editor representa los tiempos total y restante mediante `dl` y separa su título y región de lecturas de los diálogos auxiliares. Reading Test Result presenta WPM, tiempo y palabras mediante pares de etiqueta y valor, conservando la disposición visual y las necesidades bidi. Questions conserva un `fieldset` por pregunta con su enunciado como `legend`, dentro de la tarjeta visual, y usa secciones para sus grupos de contenido;
  - Text Editor reúne el área de edición y su barra inferior en `main`, con título accesible localizado; mantiene la superposición de preinicio fuera del landmark. El estado `inert` abarca la superficie operativa y `aria-busy` representa su disponibilidad de inicialización. El tamaño de texto se presenta como `output` asociado a su label y el porcentaje leído como par de descripción y valor consultable, sin región viva que anuncie continuamente el avance;
  - Find usa `search`, una relación `aria-controls`/`aria-expanded` para el botón de reemplazo y `hidden` para su fila, sin mantener un segundo estado de expansión en `body`. Los inputs de consulta y reemplazo resuelven su dirección de manera independiente a partir de su contenido;
  - los cronómetros principal y flotante conservan nombres accesibles de inicio o pausa según el estado y el icono. El flotante utiliza `main` y `role="timer"` sin anunciar cada tick; Main conserva su campo de tiempo editable cuando procede y representa la velocidad real mediante `output`;
  - Preset utiliza `main` y un formulario con `novalidate`: Guardar y el envío implícito utilizan el mismo handler de `submit`, preservando la validación funcional y las guardas de inicialización; Cancelar sigue siendo una acción ordinaria. El contador de caracteres es un `output` asociado a la descripción, consultable mediante `aria-describedby`, con `aria-live="off"`;
  - la Calculadora rápida asocia cada input a su mensaje de validación y cada `output` a los dos inputs que producen el cálculo y al mensaje de fórmula. El `for` del label cambia al input u output efectivo según el target, sin alterar las fórmulas;
  - Language Window usa `main`, un label nativo bilingüe visualmente oculto para el filtro y un párrafo para la nota; conserva la presentación bilingüe independiente de la selección de idioma y su arquitectura de selección propia.
- Enlaces, integración y autoría de destinos:
  - Cibersino y Ko-fi utilizan anchors con destino real en Main; el logo de Browser Extension conserva su función de botón. MainLogoLinks y BrowserExtensionModal se establecen como integraciones requeridas en Main; desaparecen sus estados de indisponibilidad estructural particulares, sin eliminar los locks funcionales;
  - los destinos fijos de Chrome Web Store, la carpeta de Reading Test y `appdoc:privacy-policy` del disclosure OCR pasan a sus anchors HTML; el correo de Questions permanece en el HTML y deja de viajar como dato de sesión. Los handlers consumen el destino declarado y mantienen la autorización independiente en Main;
  - los owners de logos, extensión, Drive, Info, privacidad OCR y Questions utilizan ResourceOpeners con el proveedor correspondiente; conservan admisión, vigencia y presentación local. Questions adquiere solo la capacidad adicional de apertura externa en su preload y mantiene utilizable el cuestionario ante indisponibilidad localizada de feedback; OCR conserva su aviso genérico y la comprobación de vigencia del prompt;
  - Info establece `InfoModalLinks` una sola vez al inicializarse y conserva la integración adquirida para los documentos y las traducciones. Si falla su establecimiento, utiliza la presentación existente de documento no disponible durante esa sesión del renderer; no continúa con enlaces o capturas parcialmente integrados ni depende de un binding por cada documento;
  - Info envuelve las imágenes ampliables en botones nativos durante su preparación: el nombre accesible deriva del texto de acción localizado y del `alt` de la imagen, sin identificadores auxiliares. El foco de apertura y restauración corresponde al botón; la imagen ampliada conserva `lang` y `dir` efectivos del documento fuente. Se mantienen los recorridos internos del índice del manual.
- Selectores compartidos y consumidores:
  - `RendererCombobox` fija `mode` al crear la instancia; select usa `input type="button"` con rol combobox y editable conserva `input type="text"`. Se preservan la selección comprometida y el estado activo transitorio como responsabilidades distintas;
  - el shell visual `.renderer-combobox__popup` posee el borde, la altura máxima y el scroll; contiene el listbox y un estado visual separado, y puede abrir aun sin opciones ni mensaje. `aria-expanded` representa la apertura de un popup de selección con opciones; el listbox se oculta en vacío. La región `role="status"` independiente recibe únicamente los cambios de mensaje y se limpia al cerrar, mientras la copia visual se excluye del árbol accesible;
  - el teclado de select distingue Space de confirmación y Space dentro de type-ahead, mantiene Enter como apertura/confirmación y limpia el buffer al cerrar. Se conserva el scroll nativo del popup y se cierra al trasladar el foco a otro control; el estado transitorio no se compromete al abandonar la selección;
  - Snapshot Save Tags utiliza el controller para consultar apertura, acceder a input/popup y restablecer la consulta de forma integrada, conservando el filtrado, la persistencia, la selección consecutiva y el scroll contextual. Batch Planning identifica y restaura sus triggers desde el controller, sin depender de la estructura incidental del markup.

- Auditoría y normalización del fundamento visual renderer (Issue #329):
  - `public/style.css` establece la referencia de roles visuales, paleta, escala tipográfica, alturas de línea, dimensiones de controles y radios; las demás ventanas alinean los valores que cumplen el mismo rol sin depender de que Main cargue sus tokens. Los parámetros significativos se exponen al comienzo de su stylesheet owner; los valores directos y las propiedades locales de implementación se conservan cuando no justifican una abstracción. La igualdad de valores no implica identidad semántica;
  - Main y Task Editor revisan la presentación de campos, tablas, secciones y modales; se armonizan los tratamientos de botones, iconos, placeholders, bordes y radios, y se conservan las excepciones y dependencias propias de cada feature. Los resizers expresan sus relaciones dimensionales localmente;
  - `public/combobox.css` pasa a concentrar tanto la estructura como la presentación común de triggers y popups; las hojas locales conservan sus tokens, alturas máximas y excepciones de feature. Se normalizan también las variantes editables y de selección, incluidos los modales de tags de snapshots;
  - Text Editor adopta el fondo de escritura `#fafafa`, texto `#2f2a20`, altura de línea `1.4` y la fuente empaquetada Baskervville. Main y Editor definen localmente `--font-reading: 'Baskervville', var(--font-ui)`, con `Arial, sans-serif` como familia de UI; Main conserva este rol en preview, Info y Browser Extension. Editor mantiene su tamaño de escritura configurable (20 px por defecto, 12–36 px, pasos de 2 px). Las dos declaraciones `@font-face` de `public/fonts/Baskervville.css` se conservan sin cambios;
  - la revisión de Editor y Find clarifica el ownership de fondos, gutters, dimensiones, filas de controles y dependencias de layout. La presentación maximizada del Editor mantiene el ajuste simétrico del ancho de escritura; Find conserva su distribución de controles y sus variantes de búsqueda/reemplazo. La reconciliación de `html` y `body` elimina restricciones redundantes sin romper las cadenas de altura ni el flujo de contenido de las ventanas;
  - Calculadora rápida, Preset, selector de idioma y Reading Test Questions/Result completan la revisión de sus shells, campos, grupos, tipografía, acciones, estados y layout local. Preset adopta un área de contenido de 460 × 445 px y el selector de idioma una de 420 × 400 px; las superficies conservan sus contratos funcionales independientes;
  - `public/tooltips.css` conserva la presentación compartida y expone el límite de 320 px junto con la restricción de viewport. `public/toasts.css` concentra el modelo de caja, posición superior derecha, límite de ancho, tipografía, superficie, sombra, apilamiento y transiciones; desaparecen los selectores de posición sin consumidores. Los avisos multilinea respetan los saltos de línea y el movimiento reducido elimina el desplazamiento no esencial;
  - los botones migrados a `public/buttons.css` comparten estados habilitados de hover/active, tratamiento disabled (`opacity: 0.5`, `cursor: not-allowed`) y supresión de la transformación de active con movimiento reducido, sin eliminar las transiciones no posicionales. Las dimensiones contextuales y el indicador de foco conservan ownership local. Floating Stopwatch conserva su superficie transparente y sus controles específicos, con tratamiento explícito de foco y movimiento reducido;
  - los indicadores visuales de foco se organizan según los contratos locales de foco visible, incluidos los controles que representan visualmente un target de foco distinto. Se acepta el tratamiento actual en las superficies revisadas, sin certificar conformidad formal de contraste con WCAG.
- Terminación interactiva y ventanas dependientes:
  - `electron/application_termination.js` coordina el cierre de Main y Quit después de READY, agrupa solicitudes repetidas y mantiene Main hasta completar los owners y comprobar el cierre efectivo de las ventanas secundarias. Cerrar una ventana auxiliar por sí sola no inicia la terminación; minimizar, Hide y Hide Others conservan sus funciones de visibilidad;
  - al iniciar un intento se suprimen las nuevas comunicaciones de extracción y se cierran sus elecciones y reportes renderer. Task Editor decide mediante su contrato de cierre existente: una negativa restablece la comunicación y no solicita cancelar la extracción en ejecución ni Reading Test, aunque las elecciones ya descartadas no se recrean. Una aprobación requiere observar también el cierre real de Task antes de admitir la terminación;
  - tras la admisión se impiden nuevas acciones ordinarias que interfieran y se solicita la cancelación de extracción activa. Se espera la finalización del flujo renderer, la limpieza de sus rutas y el snapshot automático de una unidad batch que ya produjo texto; los resultados tardíos cancelados no se aplican y los avisos o reportes de extracción no requieren confirmación. Si se omite el reporte batch, también se libera su estado de finalización de aborto y se actualiza el bloqueo de Main;
  - la recuperación de activación Google OCR en curso se cancela durante la terminación admitida y cierra su listener loopback; un intercambio de token ya iniciado se deja finalizar sin aplicar credenciales tardías. Reading Test invalida sus continuaciones: para texto del pool limpia el texto vigente en `arming` o `running`, pero lo conserva en `result`, `questions` o `preset` sin avanzar a etapas posteriores;
  - si falla un owner requerido o una ventana dependiente no cierra, no se autoriza el handoff a `app.quit()`: se registra el fallo y se intenta avisar y restablecer la interacción para un nuevo intento. Si Task ya cerró tras la autorización del usuario, su descarte no se revierte.
- Settings, Snapshot Tags y texto vigente / autoridad del estado:
  - `electron/settings.js` convierte `currentSettings` en la única fuente de lectura runtime tras la inicialización. `getSettings()` deja de releer y renormalizar `user_settings.json`; `saveSettingsStrict(candidate)` persiste un candidato independiente antes de sustituir el caché y conserva el estado anterior cuando falla una escritura estricta;
  - `electron/snapshot_tag_settings.js` mantiene autoritativas las preferencias admitidas de `snapshot_tags.json`: las consultas ordinarias, el bridge directo y la composición de settings dejan de recargar ese archivo; las mutaciones continúan siendo estrictas y publican solo el resultado confirmado;
  - `electron/text_state.js` elimina la lectura y eventual recreación de `user_settings.json` durante `before-quit`, así como la inyección de su ruta. El guardado propio de `current_text.json` permanece en su límite anterior de ciclo de vida.
- Agregado de preferencias e inicialización renderer:
  - `get-settings` y `settings-updated` componen el payload desde los cachés admitidos de Settings y Snapshot Tags, más la capacidad ortográfica evaluada por separado. La ausencia de cualquiera de los dos componentes requeridos rechaza la adquisición: no se sustituye el agregado por `{}` ni por preferencias predeterminadas fabricadas;
  - una excepción inesperada al determinar la disponibilidad del corrector queda contenida exclusivamente en esa capacidad opcional: se conserva el agregado requerido, se representa el corrector conservadoramente como no disponible y se comunica un aviso independiente a la ventana principal. La indisponibilidad ordinaria del diccionario no produce dicho aviso;
  - Main trata el fracaso inicial del agregado requerido como fallo terminal antes de READY. Reading Test Questions, Reading Test Result y Calculadora rápida usan sus rutas terminales directas de `settings-bootstrap`; Text Editor, Task Editor, Editor Find, Floating Stopwatch y Preset Modal conservan únicamente sus continuaciones de presentación sin un snapshot de preferencias ficticio. El Editor no presupone disponibilidad ortográfica sin un agregado válido;
  - la ventana principal queda limitada a una única instancia por proceso: su cierre no habilita recreación mediante `activate`, y se conserva la ruta de terminación gestionada de los fallos requeridos.
- Estado persistente del Text Editor:
  - `electron/editor_state.js` admite `editor_state.json` solo al inicializar su propietario. La lectura IPC, setters, atajos y eventos nativos consultan el mismo caché durante toda la sesión, incluso al cerrar y reabrir la ventana;
  - los cambios de preferencia de spellcheck y tamaño de fuente mantienen escritura estricta, rollback del renderer y aviso por fallo; los atajos nativos de tamaño notifican su fallo mediante una vía acotada, sin convertir `editor-state-changed` en un canal de errores;
  - el ancho maximizado del texto (`maximizedTextWidthPx`) conserva el valor aceptado en memoria si falla la escritura, distingue la persistencia fallida en la respuesta y avisa sin revertir el layout; permite reintentos con el mismo valor. Si el aviso de no persistencia arroja, el renderer registra el fallo de comunicación y conserva tanto el ancho aceptado como el resultado exitoso de la modificación. Geometría y maximización también retienen el estado runtime y registran fallos de durabilidad sin rollback ni toast;
  - `saveReducedState()` mantiene la protección del primer estado maximizado sin geometría reducida establecida: los eventos `resize`/`move` prematuros no convierten `maximized: true, reduced: null` en límites reducidos antes de la desmaximización legítima, sin volver a consultar el disco.
- Estado persistente del Task Editor:
  - `electron/task_editor_state.js` inicializa `activeState` una sola vez y `loadInitialState()` devuelve después una copia defensiva del caché, también en las reaperturas de ventana. No incorpora cambios externos del archivo durante la sesión;
  - se conservan los contratos existentes: el ancho de columnas aceptado permanece en memoria si falla la persistencia y mantiene su aviso; geometría y maximización conservan el estado observado, con diagnóstico técnico pero sin reversión ni notificación al usuario. No se cambian schemas ni interfaces IPC/preload.
- Integración de i18n con la autoridad de Settings:
  - los consumidores Main de snapshots, tareas, presets, Reading Test y selectores de archivos dejan de transformar fallos de la adquisición runtime de Settings en selecciones locales de `DEFAULT_LANG`; reciben el idioma admitido y dejan la recuperación de recursos al propietario del grafo i18n;
  - se conservan la eliminación de parámetros de fallback de `resolveMenuLabel` / `resolveDialogText` y la separación de adquisición de preferencias frente a resolución de textos nativos. La selección inicial aún no establecida y los avisos nativos previos a ella mantienen sus excepciones explícitas; la primera presentación del Preset Modal puede continuar con idioma de presentación predeterminado y las retransmisiones posteriores reutilizan su contexto ya establecido.
- Menú nativo / construcción y composición:
  - `electron/menu_builder.js` exige el idioma y las dependencias de construcción explícitas antes de resolver recursos o instalar el menú; elimina la alternativa de una referencia estática a Main Window y las dependencias opcionales de interacción y apertura del selector de idioma, conservando la resolución dinámica de la ventana y el envío best-effort de `menu-click`;
  - en macOS, el nombre del menú de la aplicación se obtiene exclusivamente de `app.name`; si no es una cadena no vacía tras comprobar espacios, se utiliza `toT` con diagnóstico deduplicado. La resolución del nombre queda limitada a esa plataforma;
  - `electron/settings.js` valida las dependencias de reconstrucción antes de registrar los handlers IPC y exige una decisión booleana antes de persistir un cambio de idioma: la primera selección difiere la instalación a Main y las selecciones posteriores reconstruyen el menú desde Settings.
- Arranque global (Issue #354): se establece el orden de preparación de almacenamiento, recursos de idioma, preferencias, etiquetas y pool de Reading Test antes del registro de IPC y de `textState.init()`; el menú inicial se instala después de resolver el idioma y antes de crear la ventana principal.
- Preferencias y etiquetas al iniciar (Issue #354): `user_settings.json` y `snapshot_tags.json` se validan antes de normalizarse; sus escrituras iniciales son estrictas. Los archivos inválidos y los fallos de lectura, respaldo o escritura reciben un aviso y detienen el arranque.
- Selección inicial de idioma (Issue #354): el cierre sin selección persiste estrictamente el idioma predeterminado; los fallos de establecimiento del selector se comunican a Main para resolver el arranque.
- Persistencia JSON en `electron/fs_storage.js`:
  - las escrituras ordinarias preparan un archivo temporal exclusivo en el mismo directorio y reemplazan el destino solo después de completar y cerrar la escritura; ante un fallo se intenta eliminar el temporal cuando se ha creado, sin recurrir a escritura directa después de una preparación o un reemplazo fallidos;
  - para el reemplazo de archivos existentes se comprueba el acceso de escritura y se conservan los bits ordinarios de permisos POSIX. Los enlaces simbólicos y hard links, las entradas no regulares, los archivos con permisos especiales y los destinos existentes cuyo directorio no supera la comprobación de acceso conservan la escritura directa por compatibilidad, con diagnóstico del fallback;
  - `editor_state.json` y `task_editor_state.json` mantienen la escritura directa síncrona, incluidos sus cambios de preferencias, sin modificar la frecuencia de persistencia ni la organización de los datos.
- Grafo de recursos de idioma:
  - `i18n/languages.json` pasa de una lista de tags a la fuente de verdad de IDs de aplicación, raíces/overlays, padres, directorios de recursos, `localeTag`, `ocrLocaleTag`, `preferenceScopeId`, visibilidad y etiquetas; `zh-Hans` y `zh-Hant` son raíces independientes y `es-CL` conserva su overlay no seleccionable de `es` en `i18n/es-cl/`;
  - `electron/language_resources.js` y `public/js/lib/language_resource_graph.js` validan y resuelven el mismo grafo para main y renderer. Los bundles `main.json` y `renderer.json` se fusionan en el orden declarado; `numberFormat.json` toma el recurso completo válido más cercano. Solo `DEFAULT_LANG` debe proveer los tres recursos finales y su `main.json` deja de tener recuperación cuando no puede establecerse;
  - presets, formato numérico y refresco del texto actual se indexan por scope declarado. Los límites de `Intl`, spellcheck, OCR, snapshots y conteo preciso reciben los locales declarados, no IDs de aplicación;
  - la ventana de idioma solo muestra nodos seleccionables y el renderer conserva/restaura su estado establecido ante un fallo recuperable de transición. La cobertura focalizada verifica el grafo, las cadenas de recursos, las identidades separadas y los fallos terminales del recurso predeterminado.
- Text Editor / ownership de preferencias (Issue #354, F-08):
  - `electron/editor_state.js` normaliza y notifica el estado específico del Editor —geometría, maximizado, `maximizedTextWidthPx`, `spellcheckEnabled` y `editorFontSizePx`—; los setters de preferencias usan write estricto y las escrituras de cualquier propiedad conservan las demás;
  - el bootstrap y las actualizaciones vivas del renderer consumen el estado unificado del Editor; idioma y disponibilidad efectiva del diccionario continúan llegando por `settings-updated`, pero ya no reemplazan la preferencia local de spellcheck ni el tamaño de texto;
  - `electron/spellcheck.js` sigue resolviendo y aplicando el diccionario compatible al `session.defaultSession`, pero no usa el toggle del Editor para habilitar o deshabilitar esa sesión compartida. Los atajos de tamaño del Editor y Find delegan en el owner `editor_state`.
- Presets / autoridad y resolución del catálogo configurable:
  - los archivos empaquetados `electron/presets/defaults_presets*.json` se utilizan para copiar archivos de configuración ausentes durante la inicialización, sin reemplazar en las lecturas runtime los JSON configurables faltantes, vacíos, ilegibles o inválidos; `[]` conserva su significado de catálogo deliberadamente vacío;
  - los arreglos JSON configurables se validan entrada por entrada con las mismas reglas de forma, nombre, descripción y WPM utilizadas para los presets recibidos por IPC: se conservan las entradas válidas, se descartan las inválidas con advertencia y los archivos ilegibles, mal formados o cuyo JSON no sea un arreglo se interpretan como listas vacías, sin recurrir a los presets empaquetados;
  - las operaciones internas resuelven los predeterminados generales y los del idioma activo con la misma precedencia por nombre que el renderer: el predeterminado específico del idioma reemplaza al general homónimo, y los presets personalizados mantienen su prioridad sobre los predeterminados al construir la lista efectiva;
  - el catálogo distingue fallos de lectura parciales o completos de un resultado vacío válido; la ventana principal avisa de estos fallos y conserva los presets obtenidos correctamente.
- Coordinación de conexión Google OCR:
  - el flujo renderer compartido pasa a `public/js/text_extraction_ocr_connection_flow.js` y admite una sola activación o desconexión a la vez, desde antes de la preparación y el disclosure hasta la finalización del flujo correspondiente; las solicitudes rechazadas no se encolan;
  - `electron/text_extraction_platform/ocr_google_drive_operation.js` coordina los handlers main de lanzamiento y desconexión durante OAuth, escritura y validación del token o confirmación, revocación y borrado, respectivamente. La admisión main permanece activa si se recarga el renderer mientras una operación IPC sigue pendiente y se libera al finalizar o fallar;
  - la activación conserva el disclosure previo a OAuth y la recuperación vuelve a preparar las entradas afectadas tras una activación exitosa; si encuentra otra operación activa, informa el conflicto y no reintenta automáticamente;
  - las cadenas ES/EN y `i18n/TRANSLATION_GUIDE.md` incorporan el aviso de operación en curso; la cobertura unitaria verifica conflictos en ambos órdenes, admisión durante validación/revocación, cancelación y fallos.
- Extracción nativa de PDF / sustitución del parser (Issue #338):
  - `native_pdf_selectable_text_probe.js` y `native_extraction_route.js` delegan sus operaciones PDF en el adaptador directo de PDF.js, conservando los límites de preparación/ejecución, el manejo de cancelación y los resultados estructurados de cada etapa; los demás formatos nativos no cambian de parser;
  - la extracción serializa los ítems textuales de `getTextContent()` en el orden recibido, agrega saltos de línea conforme a `hasEOL`, separa páginas mediante dos saltos y entrega el resultado al `normalizeTextPipeline()` existente; no se incorpora reconstrucción editorial de columnas, tablas ni tarjetas;
  - el flujo mantiene la materialización de rangos y la inspección PDF mediante `pdf-lib`, procesa el PDF efectivo para la extracción nativa y conserva el diagnóstico `pdf_pages:<n>` referido a las páginas de esa entrada efectiva;
  - `package.json` y `package-lock.json` incorporan `pdfjs-dist@6.4.299` como dependencia runtime directa y mantienen `pdf-lib`; las formas de error reconocidas del parser nuevo se tratan en las fronteras de preparación y ejecución, sin trasladar esa responsabilidad al adaptador;
  - `public/info/acerca_de.es.html`, `electron/link_openers.js` y `public/third_party_licenses/` actualizan el componente PDF mostrado y las licencias/avisos de `pdfjs-dist`, sus recursos distribuidos y la dependencia opcional `@napi-rs/canvas`, conservando el enlace público `appdoc:license-text-extraction-pdf` y la documentación de `pdf-lib`.
- Extracción OCR / cancelación y limpieza:
  - `text_extraction_processing_mode_ipc.js` crea un `AbortController` por lock de procesamiento; la solicitud de cancelación libera el lock y señala al controller de esa ejecución, sin transferir la cancelación a otra sesión posterior. El core conserva la comprobación de ownership y transmite la señal a la ruta OCR individual y a los hijos del split pesado;
  - `ocr_google_drive_route.js` conecta esa señal a las operaciones de Google Drive y al transporte del cliente OAuth, incluida la renovación del token durante esas operaciones. Cada etapa instala su señal de interrupción y restaura el transporte al terminar;
  - al solicitar cancelación, la creación/conversión en curso dispone de `60 s` para recibir el ID del documento temporal, la exportación se interrumpe de inmediato y la eliminación dispone de un período de gracia independiente de `30 s`; si llega un ID después de solicitar cancelación, se omite la exportación y se intenta eliminar el documento;
  - durante la cancelación se detienen los reintentos de creación/exportación y, tras interrumpir la eliminación, los de limpieza; el stream de upload se destruye y se espera su cierre antes de finalizar la ruta de cancelación. Los períodos de gracia determinan cuándo se solicita la interrupción, no un plazo máximo garantizado de finalización;
  - se conserva el resultado cancelado y se registra el fallo real del proveedor cuando procede; una creación interrumpida o de resultado ambiguo sin ID disponible y una eliminación interrumpida pueden dejar incierto el estado remoto. La limpieza continúa siendo best-effort, sin afirmar que cancelar la solicitud elimine el documento en Google Drive.
- Extracción de texto / clasificación y comunicación:
  - preparación, ejecución y aplicación distinguen sus propios fallos genéricos y las causas específicas de formato, legibilidad, PDF protegido, páginas, generación de PDF, disponibilidad/configuración OCR, comunicación, restricciones del proveedor, solicitud preparada inválida, determinación de ruta y límites de entrada. La clasificación de cara al usuario depende de la etapa y, cuando corresponde, de la ruta; conserva códigos y detalles técnicos para diagnóstico;
  - los mensajes OCR de conectividad incluyen fallos de comunicación con el proveedor y no atribuyen necesariamente el problema a la conexión del usuario; el aviso de cuota/límite deja de presumir temporalidad y el de indisponibilidad genérica deja de prescribir una causa concreta;
  - Batch Planning muestra descripciones breves localizadas de los fallos de preparación junto al filename; Batch Final y su copia textual muestran la descripción correspondiente para cada fallo, conservan los estados ordinarios de éxito, ausencia de texto, truncamiento, límites, omisión y cancelación, y muestran el fallo de creación de snapshot sin interpolar su código técnico;
  - las notificaciones individuales de cancelación solicitada y completada se conservan; batch y split mantienen el aviso de solicitud y comunican la finalización en el informe, sin una segunda notificación de cancelación completada;
  - las advertencias de limpieza se clasifican en el productor según su origen local (normalización de imágenes y PDFs temporales generados) o remoto (documentos temporales en Google Drive). La extracción individual conserva la notificación inmediata; batch y split agregan cada categoría presente una sola vez, local primero, en una lista sin encabezado después de todas las unidades y sus líneas de snapshot. La copia reproduce las mismas advertencias antes de la indicación final sobre el texto vigente;
  - `i18n/TRANSLATION_GUIDE.md` y los 31 bundles renderer raíz más el overlay `es-cl` incorporan la clasificación, descripciones, avisos y formatos del informe correspondientes; se conserva el diagnóstico técnico sin traducirlo como parte del resultado visible.
- Snapshots / representación y propagación de conjuntos de tags (Issue #339):
  - `SnapshotTagCatalog` valida cada categoría presente como un array no vacío de identificadores canónicos distintos; omite las categorías sin asignaciones, conserva valores válidos externos al catálogo visible y rechaza por la vía normal las formas escalares, arrays vacíos, elementos inválidos y duplicados tras normalización;
  - el guardado/carga/inspección de snapshots, el estado y los resúmenes de unidades batch, los snapshots automáticos y los metadatos del pool Reading Test transportan todas las etiquetas de cada categoría, también cuando existe una sola; los snapshots bundled incluidos en el repositorio y la cobertura correspondiente utilizan la nueva representación;
  - Reading Test reúne opciones desde todos los tags asignados y evalúa sus filtros con `OR` dentro de cada categoría y `AND` entre categorías activas, sin cambiar esas reglas ni el criterio de elegibilidad; la carga de un snapshot continúa aplicando únicamente su texto al estado vigente;
  - el panel de edición de tags admite crecimiento vertical y mantiene los desplegables anclados debajo del selector, con una lista de opciones de hasta `134px` y desplazamiento automático del panel cuando es necesario mostrarla completa.

- Internacionalización runtime, ownership de texto y actualización viva:
  - `Info Modal` deja de mantener una cadena local de filenames para el manual: conserva el modal abierto ante `settings-updated`, vuelve a cargar el documento equivalente desde el resolver i18n, conserva scroll cuando corresponde y aplica `lang` + dirección del recurso efectivamente servido; si el contenido enfocado se reemplaza, usa el fallback normal `Close` sin reconstruir el target exacto;
  - la ventana principal invoca el refresco feature-owned de los prompts custom aún activos. Snapshot Save/Tag Manager, PDF Options, Route Choice, Apply, Batch Planning, Batch Final, PDF pesado y OCR Disclosure actualizan solo su copy y mantienen su promise, elecciones, borradores, valores tipeados y scroll según la superficie;
  - los selectores nativos de archivo para importación del pool Reading Test y text extraction toman título, filtros, confirmaciones y decisiones de conflicto desde `menu_builder` + catálogos `main` localizados. Renderer deja de enviar copy de conflicto al main process, de modo que el owner real del diálogo también es owner de su idioma y fallback;
  - las nuevas claves de diálogo nativo se alojan en `i18n/*/main.json`; `summary_aria` de Questions y Result permanece renderer-owned porque nombra regiones HTML renderer, no diálogo nativo.
- Reading Test / ventanas vivas y render incremental:
  - el controller registra Questions y Result al crearse la `BrowserWindow` y los desregistra solo desde `closed`; el broadcast de settings las incluye mientras sigan vivas, incluso si `clearSession()` ya liberó el estado de la sesión;
  - Questions serializa bootstrap, init y settings en la misma cola. Un cambio de idioma reconstruye copy y formulario conservando respuestas; los snapshots de settings que no afectan esa superficie no reconstruyen sus controles interactivos;
  - Result se vuelve consumer vivo de settings y re-renderiza sus valores con el estado de resultado ya recibido. Ambas ventanas mantienen la semántica de región localizada después de cada actualización.
- Semántica renderer de ownership preciso:
  - el resumen de Reading Test sustituye los `aria-label` iniciales hardcodeados por `summary_aria` renderer-owned; la región se nombra explícitamente porque no existe un heading visible correcto que pueda convertirse en `aria-labelledby`;
  - `preset_modal` deja de localizar labels por heurística de texto y actualiza sus nodos label identificados, preservando inputs y estructura; la ventana principal mantiene oculto el combobox de presets hasta que recibe su nombre accesible localizado;
  - los prompts que reconstruyen contenido aplican la regla común de foco: no mueven un nodo que sobrevive a la traducción y, si el nodo enfocado se reemplaza, usan el fallback seguro existente. Batch Planning conserva su restauración previa solo para sus rerenders de acción, no para el refresh de idioma.

- Migración de selectores renderer al combobox compartido:
  - el selector de presets de la ventana principal reemplaza el `<select>` nativo por modo `select` sin alterar persistencia, rollback, dirección de la descripción, sincronización WPM ni estado de botones;
  - los selectores dinámicos de ruta y unidad de destino del batch planner pasan al mismo modo `select`, destruyen sus instancias en cada rerender y restauran el foco sobre el trigger reemplazado;
  - la Calculadora rápida construye y retraduce sus tres opciones mediante el controller compartido, preservando recálculo inmediato y retención del input raw al cambiar el target;
  - los tres campos del modal de tags de snapshot pasan a modo `editable`; el componente común absorbe DOM/listbox, ARIA, foco y teclado genéricos, mientras el feature conserva filtrado de catálogo, normalización e inline-create con commit solo después de persistencia exitosa; el estado multivalor y la eliminación individual son responsabilidad del modal;
  - `Snapshot Tag Manager` y la ventana especializada de idioma conservan su estructura propia; la migración elimina los sitios productivos restantes de `<select>` nativo sin convertir esas dos superficies en comboboxes.
- Accesibilidad renderer y retiro de `title` (Issue #332):
  - todos los controles renderer inventariados dejan de depender de `title` o de una burbuja para recibir su nombre: los controles icon-only obtienen nombres explícitos, los controles con texto o `<label>` conservan esa fuente visible y se eliminan ARIA redundantes, mientras los `<title>` de documento y SVG continúan intactos y fuera de esta migración;
  - ventana principal, Editor, Find, Floating Stopwatch, Task Editor, snapshots, Reading Test, text extraction y calculadora rápida aplican sus contratos semánticos desde sus owners reales y en sus rutas normales de cambio de idioma; los tooltips redundantes se eliminan, incluidos los de los botones de iniciar/pausar y reiniciar el cronómetro, sin retirar sus nombres accesibles;
  - Spoiler, modo preciso, las acciones materiales de Reading Test y Apply/Auto/Spellcheck exponen la ayuda estable en el control mediante `aria-describedby` y, donde el inventario conserva ayuda visual, comparten deliberadamente el mismo source con `data-tot-tooltip` sin sincronización genérica; Replace/Replace all mantienen sus descripciones accesibles, pero la ventana Find elimina los atributos, wiring y recursos del sistema de tooltips visuales;
  - `public/js/renderer_icons.js` deja de inferir `aria-label` desde un valor semejante a `title` o de fabricar tooltips desde ARIA: solo aplica el `ariaLabel` entregado explícitamente por el caller y mantiene el SVG clonado como decorativo;
  - `i18n/es/renderer.json` e `i18n/en/renderer.json` reorganizan los sources semánticos en familias `names`, `help` y `descriptions`, incorporan los nombres faltantes y conservan paridad de paths/placeholders; los demás roots y overlays quedan como deuda de traducción permitida vía fallback español, y `i18n/TRANSLATION_GUIDE.md` documenta consumers, categorías y valores técnicos.
- Notificaciones / diálogos renderer (Issue #320):
  - `public/js/text_extraction_apply_modal.js`, `public/js/text_extraction_batch_final_modal.js`, `public/js/text_extraction_batch_planning_modal.js`, `public/js/text_extraction_ocr_activation_disclosure_modal.js`, `public/js/text_extraction_pdf_options_modal.js`, `public/js/text_extraction_route_choice_modal.js` y `public/js/text_extraction_single_file_heavy_pdf_modal.js` dejan de asignar `window.Notify.prompt* = ...` directamente;
  - esos owners mantienen la implementación del prompt en el mismo módulo feature, pero delegan el registro público final a `window.Notify.registerCustomPrompt(...)`, alineándose con `public/js/notify.js` y con el criterio del repo para ownership de diálogos renderer.
- Toasts authored del renderer:
  - `public/toasts.css` pasa a ser el owner de tokens, superficie, posición y estados visuales de los toasts, con `Arial` como familia de UI; el modelo de caja y las transiciones siguen el contrato visual compartido descrito en Issue #329;
  - `public/js/notify.js` conserva creación, timing y autocierre de los nodos, pero expresa el lifecycle mediante `data-state` en lugar de asignar estilos inline; la posición corresponde directamente a CSS, sin `data-position`;
  - `public/index.html`, `public/editor.html` y `public/task_editor.html` cargan la hoja compartida; Find presenta los avisos de timeout mediante `Notify.alert` y no necesita la hoja. Las ventanas que solo consumen otras partes de `window.Notify` tampoco la requieren;
  - `test/unit/shared/notify.test.js` cubre el contrato de estado semántico, el ownership visual CSS, los valores acordados y la carga limitada a las ventanas renderer que emiten toasts.
- Consolidación de notificaciones renderer (Issue #353):
  - `public/js/notify.js` reúne las cinco entradas ordinarias anteriores en `window.Notify.alert`, `window.Notify.confirm` y `window.Notify.toast`; los consumidores usan claves i18n, parámetros de interpolación y decisiones síncronas según sus contratos;
  - los toasts comparten un único contenedor `totToastContainer` por documento, con posición superior derecha y el lifecycle existente, sin agregar opciones visuales a la API pública;
  - los toasts usan `short` (4500 ms, default) o `long` (9000 ms). El aviso de persistencia de columnas de Task Editor es largo; la carga de snapshots usa toast normal por éxito completo o un único toast largo por truncamiento;
  - el fallback de presentación de toast a alerta bloqueante se conserva con el texto ya resuelto, sin volver a traducirlo ni perder parámetros. Reading Test mantiene su selección de modalidad a partir de `notice.type` recibido por IPC, independiente de la desaparición del tipo cosmético del toast;
  - las pruebas y harnesses existentes se adaptan a la API compartida y cubren resolución e interpolación, confirmación síncrona, duraciones y diagnóstico de entradas inválidas, fallback, selección de modalidad de Reading Test y concurrencia de avisos de snapshots. No se modifican el registro de prompts custom ni los mecanismos de foco modal.
- Cronómetro / iconografía renderer:
  - la ventana principal alinea los botones `play/pause` y `stop/reset` con la escala compacta `md` del `Floating Stopwatch`;
  - `public/js/crono.js` deja de reinyectar el toggle del cronómetro con un tamaño hardcodeado ajeno al markup y pasa a respetar `data-tot-icon-size` del botón owner, evitando que futuras reasignaciones de icono vuelvan a romper la coherencia entre `play` y `pause`.
- Cronómetro / estado, medición, entrada manual y ventana flotante:
  - la transición del texto vigente a vacío deja de ejecutar `resetCrono()` en Main y de reiniciar el estado local del renderer; conserva `elapsed` y `running`, limpia solo la WPM real y mantiene su recálculo acumulativo al volver a disponer de texto;
  - `electron/stopwatch_main.js` reemplaza `Date.now()` por `performance.now()` de `node:perf_hooks` y trunca cada lectura a milisegundos enteros mediante `Math.floor()` antes de calcular la diferencia. Se conserva la acumulación del tiempo por segmentos de marcha y la independencia respecto de los ticks, que continúan limitados a la publicación de estado;
  - la edición manual del tiempo en `public/js/crono.js` deja de aplicar un fallback local o anticipar el tiempo y la WPM real solicitados. Al finalizar la edición, el campo recupera el último tiempo conocido de Main; las modificaciones admitidas se reflejan mediante `crono-state`, sin que la confirmación de la solicitud vuelva a aplicar el estado o recalcular la WPM real;
  - si la entrada no cambió respecto del inicio de la edición, no se envía una solicitud ni se descartan los milisegundos subyacentes del tiempo detenido; el baseline de foco ya no puede sobrescribir un estado autoritativo más reciente. Las confirmaciones tardías tampoco sobrescriben una nueva edición en curso; `StopwatchTimeCore` conserva la validación mediante `BigInt` antes de convertir el tiempo a milisegundos representables;
  - los rechazos de edición manual usan toast normal y los resultados indeterminados, toast largo. La indisponibilidad del método tiene un aviso largo específico. Los rechazos por cronómetro en marcha o valor numérico inválido pasan de `log.warnOnce` a `log.warn`, con diagnóstico por intento;
  - el control de la ventana flotante registra los resultados de apertura y cierre; su tiempo y estado se actualizan mediante las publicaciones autoritativas de Main, sin una consulta de refresco al abrirla; los diagnósticos del cronómetro se precisan;
  - `test/unit/electron/stopwatch_main.test.js` adapta las pruebas a la fuente monotónica y verifica la independencia respecto de cambios del reloj civil y retrasos de los ticks, la cuantización de las lecturas y la acumulación tras pausa y reanudación;
  - las pruebas de Main IPC, preload y `crono_manual_elapsed` cubren la confirmación separada del estado, la actualización autoritativa del tiempo y la WPM real, la preservación del estado más reciente al cerrar una edición sin cambios, los rechazos sin publicación adicional, los resultados indeterminados (incluida una excepción de notificación posterior a la mutación), la protección de una nueva edición ante un rechazo tardío y la validación previa al envío.
- Extracción de texto / precondiciones de inicio:
  - `canStartTextExtraction()` reutiliza la comprobación existente antes del selector de archivos y de la preparación; las precondiciones main-owned no cambian.
- Task Editor / input asistido de rutas locales:
  - `public/task_editor.html` y `public/task_editor.js` agregan la acción de toolbar `Add files`, que abre un picker nativo multi-select y crea una fila por archivo elegido;
  - las filas nuevas creadas desde ese flujo siguen persistiendo el mismo campo plano `enlace`, pero ahora se inicializan con la ruta absoluta seleccionada y con `texto` derivado del nombre base del archivo, dejando la fila usable sin tipeo adicional;
  - la celda `Link or local path` suma un picker local por fila que reutiliza el mismo modelo de storage string-only; si la fila todavía no tenía `texto`, el nombre visible se completa desde el archivo elegido, pero el usuario conserva edición manual libre para URLs `https:` y rutas pegadas;
  - el control browse por fila deja de renderizarse como botón textual ad hoc y pasa a consumir el icono compartido `folder`, alineado con el helper `RendererIcons` y con el catálogo generado desde `assets/icons/`.
- Task Editor / validación de entradas:
  - `Tiempo` reutiliza `StopwatchTimeCore` con la gramática `H+:MM:SS`, se presenta de forma canónica como `HH:MM:SS` y se conserva como segundos enteros seguros sin conversión intermedia a milisegundos; `Porcentaje` acepta `N` o `N%`, exige un entero `0..100` y se presenta como `N%`;
  - Tiempo y Porcentaje muestran `.is-invalid` / `aria-invalid` mientras se edita un valor inválido y, si sigue inválido al salir del campo o pulsar Enter, restauran el valor canónico previo; Nombre y Lectura requeridos se señalan al intentar guardar sin valor;
  - los inputs editables de cada fila toman su nombre accesible del header de columna traducido mediante `aria-labelledby`; los headers declaran `scope="col"`, sin una key i18n especial para Porcentaje.
- Task Editor / persistencia canónica de listas:
  - `task-list-save` escribe documentos con `type: "task"` y un `meta` exacto que incorpora `createdAt`, `updatedAt` y el productor fijo `toT (totapp.org)`; ambos timestamps se siguen generando en ISO 8601 UTC canónico;
  - cuando el resumen de la lista tiene tiempo total estimado mayor que cero, el mismo documento incorpora `summary.estimatedTotalSeconds` y `summary.estimatedRemainingSeconds`, derivados autoritativamente de las filas mediante aritmética entera exacta; el porcentaje se acumula en centésimos y el resumen trunca una sola vez al segundo entero, mientras que el faltante visible por fila conserva su propio truncado al segundo; cuando el total es cero, `summary` no se serializa;
  - la lectura, la biblioteca y los paths de save dejan de reconocer documentos anteriores o parcialmente compatibles: validan el documento completo antes de consumirlo y no lo reinterpretan, migran ni reescriben.
- Snapshots del texto vigente / schema canónico:
  - `electron/current_text_snapshot_schema.js` pasa a ser el owner compartido de la validación de snapshots para el guardado/cargado del texto vigente, el descubrimiento e importación del pool de Reading Test y la validación de sus tags;
  - cada snapshot serializado declara `type: "text snapshot"` y `meta.savedAt` / `meta.savedWith`, con timestamp ISO 8601 UTC y productor fijo `toT (totapp.org)`; los 13 JSON bundled del pool adoptan ese mismo sobre canónico;
  - el documento solo admite `type`, `meta`, `text`, `tags` y, opcionalmente, `name`, `sourceComment`, `readingTest` y `metrics`; `name` y `sourceComment` son strings no vacíos de una sola línea, con máximos de `120` y `65536` caracteres respectivamente, `readingTest` reutiliza la validación de preguntas existente y `metrics` valida de forma exacta el contexto de recuento y, si existe, su estimación de lectura consistente; cualquier campo extra, ausencia, tipo distinto o payload histórico se rechaza sin normalización.
- Cronómetro / calculadora rápida de lectura:
  - `public/js/lib/reading_duration_core.js` pasa a ser el owner de la duración estimada: representa palabras/WPM como segundos racionales exactos, redondea al segundo más cercano con mitades hacia arriba al cruzar al dominio entero y aplica el multiplicador antes de ese redondeo; ventana principal, snapshots, calculadora y multiplicador consumen esa misma semántica;
  - `public/js/crono.js` y `electron/main.js` dejan de mantener parse/format duplicados del tiempo de cronómetro y pasan a reutilizar `public/js/lib/stopwatch_time_core.js`, que preserva el floor-to-seconds del cronómetro principal / `Floating Stopwatch` y agrega parse/format directo de segundos enteros para los dominios que no son cronómetro;
  - `public/js/lib/task_duration_core.js` centraliza los segundos enteros y el porcentaje del `Task Editor`; main y renderer derivan desde allí faltantes y resúmenes, mientras la calculadora rápida conserva `timeSeconds` como valor canónico y obtiene sus tres fórmulas inversas desde el core de lectura, sin el antiguo recorrido segundos → milisegundos → segundos;
  - `electron/settings.js` y las precondiciones main-owned pasan a integrar `textTimeCalculatorWin` / `text_time_calculator` en el broadcast de settings y en el inventario compartido de ventanas secundarias abiertas.
- Ventanas auxiliares / estilos renderer y selección de idioma:
  - `public/language_window.html` y `public/preset_modal.html` dejan de mantener bloques `<style>` inline y pasan a cargar `public/language_window.css` y `public/preset_modal.css`, alineándose con el patrón de stylesheet dedicado que ya usaban las demás ventanas top-level de `public/`; `preset_modal` conserva su layout, copy y comportamiento;
  - la ventana de idioma permanece como superficie fija español/inglés para funcionar antes de la primera selección y como recuperación desde Preferences cuando el idioma activo no resulta comprensible; el heading, los nombres ocultos del filtro/listbox, la nota y los estados live se definen de antemano en HTML con fragmentos `lang`, sin cargar bundles renderer ni agregar label visible o tooltip;
  - el filtro conserva el placeholder `Buscar / Search`, controla el listbox mediante `aria-controls` y devuelve el foco después del bootstrap; el listado separa la selección persistida (`aria-selected`) del foco roving, admite flechas, Home/End y Enter/Space, identifica solo un tag persistido exacto y mantiene autónimo/dirección propios con el tag técnico aislado en LTR;
  - cero coincidencias conserva el recuadro visual sin exponer semántica de listbox y presenta un estado bilingüe externo en vez de crear una opción falsa; los fallos de manifest conservan el fallback local ES/EN diagnosticado y un fallo al aplicar mantiene la ventana abierta con estado bilingüe, sin agregar estilo visual de selección ni cambiar dimensiones, padding, gaps o altura del listado.
- Task Editor / layout exacto de columnas (Issue #330):
  - `public/js/task_editor_column_layout.js` pasa a ser el owner del modelo de ancho, del cálculo responsive, de los dividers y de la cola de persistencia; `task_editor.js` queda como bootstrap y boundary de cierre del editor;
  - la tabla mantiene el `<table>` / `<colgroup>` existente, pero cada `<col>` y la tabla reciben el ancho explícito resultante en lugar de combinar `width: 100%` con un `min-width` redistribuible por Chromium; `texto` se recalcula desde el `clientWidth` vivo del wrapper, incluso al aparecer o desaparecer el scrollbar vertical, con una reserva de seguridad subpíxel de 1 px;
  - las seis columnas de utilidad adoptan mínimos que también son sus defaults frescos (`88`, `63`, `65`, `250`, `82` y `124` px), mientras `texto` conserva un mínimo de `250` px y absorbe en exclusiva cualquier diferencia de ancho;
  - seis separadores, uno antes de cada columna de utilidad y ninguno después de `acciones`, usan Pointer Events y teclado (`Arrow` / `Shift+Arrow`), modifican solo su columna objetivo frente a `texto`, se cancelan sin persistir ante interrupciones y se deshabilitan cuando el wrapper ya necesita overflow horizontal;
  - los commits de resize se persisten inmediatamente mediante snapshots serializados y coalescidos; los cambios causados solo por el tamaño de la ventana no se guardan, y un fallo de escritura conserva el layout de sesión, deja diagnóstico y muestra una advertencia renderer no bloqueante por episodio de fallo.
- Documentación viva del repo:
  - `docs/tree_folders_files.md` se sincroniza con el layout real de `public/`, incorporando `language_window.css`, `preset_modal.css`, `combobox.css`, `js/combobox.js` y la omisión previa de `text_time_calculator.html` / `text_time_calculator.css` en el árbol resumido;
  - `docs/test_suite.md` registra la cobertura automatizada del contrato compartido y agrega smoke manual para apertura debajo del trigger, límite fijo, scroll, teclado, RTL y presentación por tema en los consumers migrados.

### Arreglado

- Importación de Reading Test. Los nombres que el sistema de archivos resuelve al mismo destino cuentan como un solo conflicto y prevalece el primer candidato. Reemplazar se limita a los destinos identificados antes de la confirmación.
- Google OCR. Main lee el cliente OAuth directamente de los recursos de la app y deja de crear una copia en el perfil. Los diagnósticos del lector se limitan a la categoría del fallo para proteger el contenido del archivo.
- Extracción de texto. Main autoriza el acceso solo a archivos elegidos en el selector nativo o capturados por el preload aislado en un evento de drop confiable. La preparación rechaza formatos y rangos de PDF inválidos que pueden detectarse sin acceder al archivo.
- Seguridad de build: se resuelven los hallazgos críticos de `cross-spawn` y `tar`. El audit completo registra 11 hallazgos de desarrollo, cinco altos y seis moderados. `npm audit --omit=dev` registra cero hallazgos en Windows y WSL.
- AppImage: el launcher actualizado evita componentes vacíos en la ruta de búsqueda de bibliotecas al arrancar sin `LD_LIBRARY_PATH` o al heredar un directorio absoluto.
- Remediación de dependencias de producción (`@xmldom/xmldom` 0.9.12, `adm-zip` 0.6.1, `mammoth` 1.13.1, `sharp` 0.35.6, `qs` 6.17.2 mediante Google APIs y `semver` 7.8.6 mediante sharp). EPUB adapta el callback del parser y conserva sus errores por documento. El DMG desempaqueta libvips junto al binding de sharp y «Acerca de» actualiza las licencias y avisos redistribuidos.
- Los botones de sobrescribir y añadir desde el portapapeles quedan temporalmente deshabilitados durante la lectura y aplicación del texto. Una lectura anterior que tarde en completarse ya no puede deshacer una operación posterior de portapapeles.
- La verificación del binario de Electron en Linux permite hasta 90 segundos para completar la primera ejecución de `--version`.
- El AppImage de Linux x64 desempaqueta libvips junto al binding de sharp para que la normalización local de imágenes pueda cargar la biblioteca distribuida.
- Autoría HTML / visibilidad e interacción:
  - CSS respeta `hidden` en las secciones de filtros de Reading Test sin opciones, la cuadrícula de intervalo de páginas de Batch Planning y las acciones de revelación de PDF generado de Heavy PDF, sin perder el layout visible correspondiente;
  - «Obtener más archivos» de Reading Test deja de quedar bloqueado por las operaciones del pool o de la sesión: abrir la carpeta externa no modifica esos estados;
  - las diez fábricas de BrowserWindow usan la construcción protegida; se bloquean navegación entre documentos iniciada por contenido, nuevas ventanas solicitadas por el renderer y redirecciones, conservando las cargas directas de Main y la navegación interna admitida. Los enlaces interceptan el clic central sin solicitar apertura; la activación primaria y por teclado sigue su mecanismo previsto.
- Selectores renderer:
  - Main presenta un mensaje localizado cuando no existen presets; los selectores sin coincidencias dejan de representar ese mensaje como opción deshabilitada. Language Window retira el rol, nombre y estado `aria-disabled` del listbox vacío y la relación de control del filtro, y los restablece al disponer de opciones. Al llegar coincidencias después de la carga del catálogo se limpia el estado vacío anterior; «Sin coincidencias / No matches» adopta `--warning-text`;
  - las etiquetas largas de select se truncan con ellipsis y reservan espacio a la derecha para el chevron; `dir="auto"` conserva la dirección del contenido y se mantiene el centrado específico del selector de unidad de Batch Planning;
  - Batch Planning normaliza de manera coherente los identificadores ausentes al capturar y recuperar foco tras un rerender. Restaura el scroll antes del foco y asegura la visibilidad del nuevo trigger en su contenedor sin desplazar innecesariamente un control ya visible.
- Calculadora rápida: `renderer.text_time_calculator.validation.formula` deja de atribuir todo fallo de cálculo a WPM con tiempo cero y comunica que no se puede obtener un resultado válido con los valores ingresados. Los 31 bundles raíz y el overlay `es-cl` contienen la nueva formulación.
- Editor Find:
  - distingue resultado pendiente, disponible e indisponible; no presenta cero coincidencias durante una búsqueda pendiente ni inventa una posición activa cuando solo se conoce el total. La UI muestra la posición compacta y ofrece un mensaje accesible localizado, con actualización solo cuando cambia el contenido;
  - descarta eventos `found-in-page` que no correspondan a la solicitud activa, compromete recuento y ordinal en la actualización final, marca indisponibilidad ante fallo o timeout de espera y condiciona los comandos a un resultado disponible;
  - antes de una resincronización que invalida resultados por cambio del texto, limpia la selección de búsqueda nativa con `stopFindInPage('clearSelection')` antes de volver a buscar. Evita la discrepancia entre la coincidencia resaltada y el ordinal utilizado para reemplazar, sin reiniciar la búsqueda en cada navegación ordinaria.

- Correcciones de interacción y presentación (Issue #329):
  - los botones deshabilitados dejan de recibir los tratamientos hover/active propios de controles habilitados; el movimiento reducido evita transformaciones y desplazamientos no esenciales. La presentación de placeholders sigue el color del campo con opacidad `0.5` en los consumidores revisados;
  - Find muestra los timeouts de reemplazo mediante `window.Notify.alert('renderer.editor.editor_find.replace_timeout')` en lugar de un toast de duración limitada. Conserva el guard de i18n y el diagnóstico de errores;
  - Floating Stopwatch usa `Ctrl+Shift+P` para iniciar/pausar y `Ctrl+Shift+Backspace` para reiniciar, con guards de modificadores y estado; deja de tratar `R` sin modificadores como reinicio y conserva la activación nativa de botones con Enter/Space;
  - los tests de Floating Stopwatch y Task Editor se actualizan al contrato aprobado de teclado y a la ubicación compartida del estado disabled, incluido el orden de carga de `buttons.css` antes de la hoja local.
- Contratos de persistencia y recuperación de preferencias:
  - el fallback automático de conteo Preciso a Simple compromete el modo Simple en el caché aunque falle su escritura; el recuento de snapshots y el flujo de Reading Test continúan con Simple, y el aviso existente `precise-counting-fallback` diferencia la falta de durabilidad mediante `persistenceFailed`, sin confundirla con un fallo del conteo recuperado;
  - un fallo al persistir una selección voluntaria de preset conserva la semántica de fallo de la operación sin asegurar en el mensaje que siempre exista una selección anterior restaurable; el aviso de excepción de disponibilidad ortográfica tampoco afirma desactivación durante toda la sesión;
  - el modal de etiquetas deja de interpretar una respuesta no válida del bridge de preferencias como un documento vacío: informa su indisponibilidad y no habilita una escritura posterior que pudiera sobrescribir etiquetas admitidas;
  - la actualización de geometría del Text Editor vuelve a proteger el estado maximizado inicial sin límites reducidos definidos frente a eventos prematuros de movimiento y redimensionamiento.
- Arranque global (Issue #354):
  - los fallos requeridos de recursos de idioma, registros estructurales, menú, ventana principal, documento inicial y bootstrap renderer reciben diagnóstico, intento de aviso y solicitud de terminación gestionada; el owner terminal deja de liquidar especialmente `initial_load` antes de solicitar `app.quit()`, conservando la terminación, la persistencia ordinaria del texto canónico y los settlements normales;
  - `startRendererBootstrap()` reúne la preparación síncrona requerida en una frontera común y solo inicia el orquestador si esta preparación termina correctamente. La validación explícita de `BrowserExtensionModal` precede a `bindSpeedControls()` sin cambiar el orden de configuración de las integraciones; se conservan las clasificaciones de MainLogoLinks y BrowserExtensionModal y la tolerancia localizada del establecimiento de InfoModalLinks;
  - la preparación asíncrona requerida de `runMainStartup()` usa una frontera común: el fallo escapado de la aplicación inicial de Preview Spoiler y las excepciones de transición de idioma no marcadas como `rendererI18nTransition` llegan a `required-initialization`. Se conservan las recuperaciones locales legítimas y el fallback de configuración opcional;
  - los fallos iniciales de adquisición de la API de i18n y de inicialización de las traducciones de Main se reportan por la ruta requerida de arranque, con su aviso nativo específico. Si el método de reporte falta o arroja, se intenta el cierre local de arranque; una transición de idioma irrecuperable utiliza el reporte terminal ordinario, sin cierre DOM subsidiario;
  - `maybeUnblockReady()` establece READY local, sincroniza incondicionalmente la interacción, retira el splash, envía su acuse y programa el settlement inicial diferido antes de invocar los avisos ortográfico y de catálogo, en ese orden. Si falla la sincronización, registra el diagnóstico específico, intenta reportar `renderer-core-ready` y retorna sin retirar el splash ni enviar el acuse. No cambia la autorización de Main, la habilitación del menú tras el acuse ni la condición de admisión independiente del término del cálculo derivado inicial.
- Texto vigente (Issue #354): si `current_text.json` contiene un campo `text` que no es una cadena, se registra el error y se utiliza texto vacío.
- Avisos y fallos de preferencias (Issue #354):
  - el fracaso del agregado requerido de Settings y Snapshot Tags deja de continuar tras READY con un payload fabricado y pasa a la ruta terminal de arranque. Una excepción inesperada al determinar disponibilidad ortográfica se notifica a Main Renderer sin impedir la entrega de las preferencias requeridas;
  - el aviso ortográfico diferido registra las excepciones escapadas de `Notify.toast(...)` y permite continuar al aviso de catálogo; el directo conserva el aislamiento de su callback en preload. Se mantienen sus modalidades y la recuperación propia de Notify, sin reintentos ni disposición terminal por fracaso de comunicación;
  - los fallos parciales o completos del catálogo predeterminado conservan los presets válidos y el aviso específico. `loadPresets()` retorna su resultado sin presentar ese aviso; startup consume el resultado de selección antes de READY y conserva el aviso pendiente, settings/idioma comunica después del refresh combinado y la operación pertinente de cronómetro, y la reconciliación por creación, eliminación o restauración comunica después de despachar el resultado de selección;
  - el owner común de comunicación del catálogo contiene y diagnostica las excepciones de `Notify.alert(...)`, sin revertir el resultado, clasificar como fallida una mutación ya realizada ni introducir reintentos, una cola nueva de avisos o un canal alternativo. El alert conserva su modalidad bloqueante dentro de la operación.
- Presets / persistencia, autorización y notificaciones:
  - crear, editar, eliminar y restaurar presets usan copias independientes de los ajustes y guardado estricto (`saveSettingsStrict`) antes de publicar las modificaciones, evitando que una escritura fallida deje la caché de ajustes actualizada como si la operación hubiera tenido éxito;
  - editar, eliminar y restaurar distinguen un catálogo accesible pero vacío de la imposibilidad de enumerar el directorio configurable: ante esta última devuelven `DEFAULT_CATALOG_UNAVAILABLE` sin modificar ni guardar los ajustes, en lugar de clasificar incorrectamente los presets existentes;
  - los cuatro IPC de mutación rechazan también solicitudes si la ventana propietaria esperada o la ventana emisora no pueden resolverse, cerrando los casos en que una identidad ausente podía superar la autorización;
  - la notificación `preset-created` posterior al guardado de un preset se ejecuta como efecto secundario best-effort para creación y edición: un fallo al resolver o notificar a Main no transforma una persistencia exitosa en un resultado fallido;
  - eliminar, restaurar y editar presets vuelven a consultar el caché autoritativo de Settings después de confirmar y verificar la disponibilidad del catálogo, antes de construir el candidato y guardarlo; así preservan las actualizaciones independientes admitidas mientras el diálogo estaba abierto. La edición no guarda si el ámbito o los presets afectados cambiaron durante la confirmación. Las pruebas con confirmación diferida cubren cambios intermedios de vista previa y de idioma.
- Modal de tags de snapshots / disposición y desplazamiento (Issue #339):
  - las listas de chips sin selecciones dejan de ocupar una fila invisible dentro del grid; la alineación de labels y comboboxes y la separación respecto de metadatos y checkboxes se ajustan sin alterar los controles compartidos;
  - al cerrar y reabrir el modal en la misma sesión, el panel vuelve al inicio en ambas modalidades (`promptSnapshotSave` y `promptSnapshotTags`), sin restablecer el scroll durante una interacción activa ni al volver del gestor de etiquetas;
  - la visibilidad de las opciones del combobox sigue resolviéndose dentro del panel scrolleable, incluso con varias filas de chips, sin recortar el desplegable inferior.

- Extracción sin texto aplicable y agregación de PDF pesado (Issue #338, F-01):
  - las extracciones técnicamente exitosas con `text.trim() === ''` se clasifican como `no_text`, sin recortar los textos aplicables ni prohibir el vaciado intencional del texto vigente por otras funciones; los resultados nominalmente exitosos que incumplen el contrato se rechazan de forma segura con diagnóstico técnico;
  - en la extracción individual, el modal existente presenta un mensaje informativo específico traducido, deshabilita reemplazar, agregar y repeticiones, mantiene el foco inicial en Cerrar y conserva la acción condicional de mostrar PDFs generados retenidos, sin aplicar texto ni generar una notificación rutinaria de error;
  - el procesamiento por lotes omite la aplicación de resultados no aplicables sin alterar la secuencia de reemplazo/anexado, los separadores, `hadOutput` ni la creación de snapshots; el informe final y su versión copiada identifican con «Sin texto» a los inputs y los hijos/padres técnicamente exitosos correspondientes;
  - un split de PDF pesado terminado solo produce padre exitoso cuando todos los hijos previstos tuvieron éxito técnico; un hijo fallido u omitido por fallo impide aplicar cualquier agregado parcial, mientras la cancelación y la política de continuación/cierre siguen diferenciadas;
  - el informe batch conserva estados de los hijos y referencias de PDFs generados incluso cuando falla la posterior aplicación canónica del agregado del padre; los sufijos de estado fallido o truncado mantienen `--warning-text`, mientras «Sin texto» usa `--text-soft`, igual que cancelado/omitido;
  - las cadenas del estado informativo y del estado breve del reporte están disponibles en los idiomas distribuidos y documentadas en `i18n/TRANSLATION_GUIDE.md`; el smoke manual cubre extracción nativa, sin texto, batch mixto, OCR y PDF por rango con conservación/revelación.

- Extracción de texto / diagnósticos, informes y limpieza:
  - los fallos al obtener la huella del archivo durante preparación se comunican como archivo ilegible o corrupto, sin confundirlos con la invalidación posterior de una solicitud preparada; un fallo genérico del sondeo de texto seleccionable se clasifica como preparación, no como ejecución nativa;
  - los fallos del mecanismo de ejecución y de adquisición/actualización de la sesión batch dejan de confundirse con preparación; `ALREADY_ACTIVE` usa el aviso global de operación en curso. Los resultados nominalmente exitosos que incumplen el contrato, incluidos los hijos de split, se presentan como fallos de ejecución de la ruta correspondiente, no como fallos de aplicación del texto;
  - el rechazo de renovación OAuth con HTTP 400 y `error: "invalid_grant"` se clasifica como fallo de autenticación en la validación de disponibilidad y la ejecución de OCR; la preparación individual y el preflight batch ofrecen la recuperación existente. Los demás HTTP 400 conservan su tratamiento;
  - el preflight OCR de batch resuelve las claves bajo `renderer.text_extraction.alerts.ocr.batch_ocr` y distingue activación requerida, credenciales ausentes/inválidas, token inválido, comunicación, restricciones de uso e indisponibilidad genérica; los avisos de activación y token inválido no remiten a Preferencias ni requieren reiniciar la extracción;
  - se distinguen los fallos de presentación de los modales de opciones PDF, elección de ruta, resultado/aplicación, recuperación de PDF pesado (casos A y B), planificación e informe final, sin confundirlos con fallos de la operación subyacente. La ausencia de elementos DOM requeridos en el informe final deja de retornar silenciosamente y llega al tratamiento específico de fallo de presentación; no se reconstruye el informe ni se abren advertencias alternativas de limpieza;
  - cuando un PDF fuente falla por sus hijos de split, el informe conserva el fallo global sin repetir la causa de un hijo; cada hijo fallido conserva su descripción y los fallos propios del padre sí muestran su causa. Si una cancelación sucede después de un fallo de un hijo, se conserva ese fallo anterior y se distinguen la cancelación y las omisiones posteriores;
  - los fallos de limpieza local durante normalización o materialización, incluidos los que acompañan un fallo de preparación del artefacto efectivo, se propagan junto al resultado. El split conserva advertencias locales y remotas de sus hijos en resultados de éxito, fallo, cancelación y rutas de excepción, sin reducir los diagnósticos a categorías deduplicadas;
  - batch reúne los orígenes de limpieza antes de las ramas de fallo, cancelación, resultado inválido o aplicación, evitando perder advertencias al omitir o terminar trabajo posterior. El fallo de snapshot conserva su código en el log y no cambia la política de continuación;
  - la cobertura automatizada amplía los contratos de cancelación, clasificación por etapa, propagación de advertencias y presentación localizada, incluidos fallos de modales, reportes visuales/copiables, snapshots e hijos de split. Las pruebas de transporte OCR incluyen las dependencias Google instaladas contra servidores HTTP locales controlados para renovación OAuth y upload multipart bloqueados; no constituyen una comprobación contra Google Drive real.
- Extracción por lotes / recuperación de Google OCR:
  - Continuar permanece disponible cuando el plan es válido e incluye entradas con OCR recuperable, incluso si ninguna entrada está lista para ejecutarse. Se comprueba la disponibilidad actual de OCR antes de procesar cualquier archivo, también en lotes mixtos; la activación requerida, el estado local inválido del token y los fallos de autenticación reconocidos ofrecen el mismo flujo de recuperación que la extracción individual. Si la comprobación actual detecta una indisponibilidad OCR no recuperable, no se inicia el lote ni se solicita activación;
  - cancelar o fallar la activación conserva el plan y no inicia procesamiento. Si OCR ya está disponible, se actualizan solo las preparaciones bloqueadas por su estado previo y no se solicita iniciar sesión;
  - una activación exitosa actualiza las preparaciones de las entradas OCR conservando la identidad de los inputs, las unidades, su orden, nombres, etiquetas, política de fallo y las elecciones de ruta, páginas y conservación de PDF que siguen siendo válidas. Si cambia el alcance del plan, sus opciones o alguna entrada sigue sin estar preparada, el planificador muestra el plan actualizado y espera otra confirmación; de lo contrario, vuelve a comprobar OCR y continúa por la confirmación ordinaria de sobrescritura cuando corresponda;
  - cerrar el planificador durante la autorización en el navegador lo oculta sin iniciar procesamiento; la extracción mantiene su admisión hasta que concluya la recuperación y descarta la continuación del plan cerrado. La terminación de la aplicación cancela la recuperación admitida y dispone sus modales sin iniciar el lote.
- Ventanas secundarias / fallos terminales tempranos (Issue #335):
  - se corrigen los fallos terminales tempranos de las ocho superficies afectadas, con diagnóstico, aviso donde corresponde y disposición según el lifecycle de cada owner, sin imponer un coordinador de cierre común;
  - Text Editor y Task Editor ya no pueden quedar visibles/inertes por los fallos tempranos aprobados sin renderer utilizable; Task Editor mantiene intacta la protección de draft y deduplica preload/document failure dentro de su lifecycle existente;
  - Calculadora rápida, Preset, selector de idioma, Cronómetro Flotante y Editor Find corrigen sus fallos de establecimiento aprobados sin extender el manejo a navegación posterior; cuando corresponde, el owner del `loadFile()` inicial conserva diagnóstico, disclosure localizado y cierre o invalidación de la instancia fallida, mientras los aborts renderer no-state usan fail-close local;
  - en Reading Test Result/Questions, los abortos directos intentan cerrar el modal no-state y preservan el throw original; un fallo del DOM requerido conserva el diagnóstico y el cierre local mediante el `closed` ordinario, sin reporte causal cross-process ni settlement especial;
  - Calculadora rápida intenta el cierre local ante fallos tempranos de dependencias requeridas, incluido el establecimiento del logger, las factories y los guards DOM afectados. En Language Window posterior al arranque, el fracaso del establecimiento requerido solicita cierre local; el fallo accesorio de foco con el catálogo establecido solo deja diagnóstico. El primer selector conserva su reporte y cierre en ese orden, y Floating y Find mantienen sus owners vigentes;
  - Result y Questions homologan el tratamiento de ausencia o excepción de registro de `onInitData` con el de `onSettingsChanged`: un estado terminal por renderer impide admitir nuevas actualizaciones, el nuevo `kind: 'init-listener'` identifica la causa sin confundirla con i18n, y Main intenta presentar un aviso localizado y cerrar la instancia correspondiente. El cierre local queda como disposición subsidiaria si el reporte está ausente o arroja; se conservan el tratamiento local del required-DOM failure, los demás abortos directos y el settlement ordinario del workflow.
- Fallbacks y continuidad durante actualización de idioma:
  - los diálogos nativos de Reading Test import y text extraction separan la lectura del idioma admitido desde Settings de la resolución de texto en `menu_builder`; se eliminan las recuperaciones locales de una falla de lectura mediante `DEFAULT_LANG`, ya innecesarias con el propietario cache-authoritative. La recuperación de recursos del grafo i18n se mantiene;
  - las acciones del menú solo se despachan cuando `isMenuEnabled()` retorna `true`; un resultado no booleano impide el despacho con diagnóstico y sin consultar la razón de bloqueo. Ante `false`, una razón inválida de `getMenuBlockReason(actionId)` se sustituye por `interaction_locked` con diagnóstico, sin presumir un bloqueo de arranque o procesamiento ni emitir su aviso específico;
  - si falla la construcción o instalación del menú durante un cambio de idioma posterior al arranque, se conserva el idioma persistido y la publicación ordinaria de Settings; después de publicar, Main intenta mostrar una advertencia nativa localizada en la Language Window, indicando la posible indisponibilidad de opciones del menú o atajos y recomendando reiniciar. Se espera la finalización del aviso antes de responder al selector; la ausencia de esa ventana o un fallo del aviso solo dejan diagnóstico, sin destinatarios alternativos, rollback ni terminación. La instalación inicial conserva su tratamiento terminal.
  - Batch Planning ya no convierte un límite de página vacío e inválido en el máximo al retransmitir idioma; el borrador local conserva tanto entradas válidas como incompletas, mantiene scroll y cae a `Close` solo si destruye el control enfocado;
  - Snapshot Tag Manager ya no vuelve a enfocar de forma incondicional el input de nueva etiqueta al cambiar idioma: conserva el borrador y el foco de `Done`/`Close` si sobreviven, o usa `Close` cuando el input reconstruido era el foco activo;
  - Batch Final recompone también el texto que se copiará y conserva scroll al actualizar idioma; PDF Options conserva rango, checkbox y valores de página tipeados. Las pruebas enfocadas cubren esos contratos observables, además de la propagación de settings a Questions/Result y del porcentaje probabilístico normalizado.

- Semántica accesible renderer (Issue #332):
  - el indicador de apertura del Editor deja de ser una región live vacía cuyo `title` podía convertirse accidentalmente en nombre y pasa a publicar y limpiar texto de estado traducido sin alterar el spinner visible;
  - los filenames técnicos elididos de text extraction dejan de depender de `title`: conservan el valor íntegro, se vuelven alcanzables por teclado cuando necesitan mostrarlo y aíslan filenames/paths de dirección mixta sin traducirlos ni reordenarlos;
  - el lightbox de capturas de Info deja atrás nombre de diálogo y cierre hardcodeados en inglés; los cierres faltantes del Task Editor se traducen, el input de nueva etiqueta y los controles repetidos del batch reciben nombres estables, y los headers de tareas actualizan solo su span de label para no borrar los separadores de resize;
  - la ventana Find deja de cargar el presenter visual y ninguno de sus controles publica datos de tooltip; `Escape` cierra la ventana inmediatamente mediante su ruta renderer existente, sin alterar los shortcuts main-owned de apertura, navegación o reemplazo.
- Accesibilidad de teclado y ownership de foco en modales (Issue #329):
  - `public/js/notify.js` incorpora un owner stack-aware compartido que recalcula los controles secuenciales en cada pulsación, contiene `Tab` / `Shift+Tab` dentro del modal renderer superior y conserva la precedencia de los nested modals sin absorber `Escape` ni las semánticas feature-owned;
  - M01–M16 integran ese lifecycle común en sus boundaries reales de apertura/cierre, eliminan restauraciones locales duplicadas y recuperan por apertura el opener válido; `Snapshot Tag Manager` y el lightbox de Info restauran primero dentro de su modal padre antes de reactivar su containment;
  - los targets iniciales se vuelven explícitos según la acción revisada de cada superficie; en particular, Batch Planning y Batch Final Report conservan el foco en su botón `Close` superior para no desplazar el viewport inicial, mientras Task Comment, Task Library e Include Comment dejan de retener foco fuera del modal;
  - las capturas del manual dentro de Info son activables con `Enter` / `Space` mediante sus botones nativos de ampliación, abren el lightbox sobre `Close preview` y recuperan el foco en el botón invocador al cerrarlo;
  - las ventanas modales nativas Preset, Reading Test Questions y Reading Test Result reciben foco inicial explícito en `Save`, la primera respuesta y `Continue`, respectivamente; la verificación runtime confirmó el wrapping forward/reverse propio de Chromium/Electron, por lo que no se agrega un trap redundante a nivel de documento.
- Ventana principal / coordinación de admisión modal:
  - `public/renderer.js` combina el predicado existente de modales bloqueantes con `TextExtractionEntry.isOperationActive()` para admitir nuevas aperturas independientes. Las cinco acciones de menú de Info excluyen al propio Info de esa comprobación, conservando el cambio de página; Browser Extension, Reading Test Entry, guardado manual de snapshots y activación OCR desde Preferencias respetan la nueva admisión, sin bloquear indiscriminadamente el menú ni los controles de Main;
  - la extracción ya admitida conserva prioridad desde la selección y preparación hasta la finalización del flujo, incluido el informe final batch. Se mantienen sus comprobaciones de entrada frente a modales abiertos y sus prompts propios, incluidos Batch Planning → Snapshot Tags → Tag Manager y la recuperación OCR, sin añadir cancelaciones en cada presentación ni modificar el stack de foco;
  - Reading Test Entry comprueba la admisión después de obtener los datos y antes de presentarse. Snapshot Save comprueba también después de cargar preferencias: conserva el resultado en una variable local y solo modifica el estado, copy, campos y listeners compartidos tras admitir el prompt, evitando que una solicitud tardía rechazada altere el borrador de Snapshot Tags activo;
  - la activación OCR desde Preferencias vuelve a comprobar la admisión inmediatamente antes del disclosure y, si queda bloqueada, termina sin abrirlo ni iniciar OAuth. Las preparaciones breves no reservan la interfaz: si otro contexto adquiere prioridad, el usuario puede reintentar la solicitud; no se añade una cola de presentación;
  - las nuevas rutas de rechazo usan un toast informativo localizado; Browser Extension conserva su aviso y ajusta el diagnóstico a diálogos u operaciones bloqueantes. Se preservan la navegación interna de Info, el lightbox, los anidamientos de snapshots, los contratos de terminación de extracción y la secuencia de persistencia de etiquetas.
- Consistencia de bootstrap renderer:
  - `public/js/snapshot_save_tags_modal.js` elimina el guard local que abortaba si `window.Notify` no exponía `confirmMain`, `notifyMain` o `registerCustomPrompt`;
  - el modal deja de introducir un failure-path exclusivo y no reutilizado en el resto de `public/**`, evitando drift respecto del patrón repo de consumo directo de `window.Notify`.
- Cronómetro principal:
  - `play/pause` deja de renderizarse más angosto que `stop/reset` por una mezcla accidental entre re-render runtime en tamaño `md` y markup estático en tamaño `xl`;
  - el glyph `stop` deja de verse subdimensionado una vez alineados ambos botones al tamaño pequeño, porque su SVG canónico amplía el cuadrado útil dentro del mismo `viewBox` y recupera masa visual comparable con `play`.
- Current text / bootstrap:
  - el bootstrap de texto vigente deja de sustituir una lectura fallida por texto vacío o un estado de procesamiento inactivo: las lecturas preload `getCurrentText()` y `getCurrentTextProcessingState()` son dependencias requeridas, los envelopes explícitos `{ ok: false, code }` preservan su código diagnóstico y los envelopes malformados siguen siendo distinguibles de una respuesta válida; las actualizaciones pre-READY y READY comparten la misma validación de `current-text-updated`, y el portapapeles exige un éxito explícito `{ ok: true, text }`.
- Texto vigente / recuento, resultados y cronómetro (Issues #373 y #374):
  - `CurrentTextRuntime` es la fuente del recuento utilizado por los resultados y la WPM real: el recuento completo publica sus métricas antes del formato y de la escritura de resultados. Un fallo de recuento invalida las métricas; un fallo de presentación no invalida por sí mismo un recuento válido. La elegibilidad para refrescar los resultados se mantiene separada de la validez del recuento;
  - el cronómetro deja de contar palabras por separado: la medición numérica conserva la identidad del recuento, las palabras y el tiempo transcurrido que la sustentan. Un cambio de formato numérico o idioma puede volver a formatear una medición válida sin recalcularla; el cambio de texto o contexto de recuento invalida una medición obsoleta, y la velocidad preferida solo afecta el tiempo estimado. La WPM real conserva su cálculo con el cronómetro detenido y no se vuelve a medir por cada tick de marcha;
  - el settlement local de una solicitud vigente cuenta, formatea y aplica los resultados en un único recorrido síncrono antes de invocar el resolver. Durante la espera de ese IPC se conserva el refresh pendiente de mayor alcance (recuento completo, presentación de estadísticas o solo tiempo); se transfiere una sola vez al confirmar la inactividad correspondiente, por respuesta aceptada del resolver o evento autoritativo, sin admitir respuestas tardías de otra solicitud ni presumir inactividad ante una respuesta indeterminada;
  - el recuento completo diferido conserva su propio owner y toma las preferencias de formato y WPM vigentes al ejecutarse, sin encolar por separado los refreshes parciales ya cubiertos por ese recuento. Un callback reemplazado no libera el lock del nuevo owner; una excepción de preparación libera el lock propio y un fallo del refresh transferido no impide publicar una inactividad confirmada a los controles y al estado;
  - un fallo de recuento, construcción o aplicación de los resultados de un procesamiento completo intenta presentar el estado de indisponibilidad. Si lo logra, la solicitud autoritativa concluye por su resolver ordinario con `ok: false`, o se libera el pendiente local del recuento independiente, según corresponda. Si tampoco puede presentar la indisponibilidad, el owner vigente diagnostica ambos fallos, intenta la alerta localizada y solicita el cierre nativo de Main aun si la alerta arroja; no simula un settlement ni duplica la advertencia con un diálogo nativo. La terminación interactiva conserva las protecciones de Task Editor, extracción y ventanas dependientes.
- Text Editor / escritura canónica:
  - una escritura del Editor cuyo IPC fue despachado antes de una actualización canónica posterior de Main u otro origen no-Editor ya no puede reemplazar ese texto más nuevo cuando Main procesa ambas: el Editor adjunta la revisión no-Editor que conoce y Main la compara con la última aceptada;
  - las escrituras consecutivas del Editor sobre la misma revisión no-Editor siguen siendo válidas; los ecos con `meta.source: 'editor'` no adelantan esa base, y una respuesta `STALE_EDITOR_WRITE` se descarta intencionalmente sin convertirla en un fallo de Auto, Apply o Clear.
- Duración estimada / Task Editor:
  - el tiempo restante mostrado por cada fila y el resumen agregado dejan de depender de multiplicación flotante renderer; ambos paths usan el mismo dominio exacto de segundos enteros y centésimos que valida y persiste `tasks_main`, eliminando la discrepancia visible de un segundo que podía existir antes de guardar;
  - una edición, adición, carga de biblioteca o inicialización que no produce un resumen representable se rechaza antes de materializar o mutar la sesión del `Task Editor`; los datos canónicos provenientes de main/bridge ya no se reparan por coerción a strings vacíos, cero o `null`.
- Text extraction / agrupación batch de PDFs pesados:
  - cada PDF fuente con split automático recibe y conserva un `groupKey` normal; los presets `All together` y `One file per unit`, el combobox de unidad, el rename, los tags y el reordenamiento operan sobre él con las mismas reglas que sobre cualquier otro input;
  - cambiar la ruta de extracción ya no reemplaza ni descarta la pertenencia de unidad, mientras la selección de páginas sigue fija al source completo y las partes generadas continúan sin controles de edición o agrupación propios;
  - el preview de split pasa a renderizarse debajo de su PDF fuente, por lo que una unidad mixta o una unidad con varios PDFs pesados conserva una lista independiente de partes por cada input;
  - la ejecución mantiene las partes como hijos internos procesados en orden y agrega su texto combinado en la posición del source dentro de la unidad, sin crear unidades sintéticas ni alterar overwrite/append, failure policy, cancelación o snapshots;
  - el reporte final conserva una fila para cada source y anida sus estados de partes generadas bajo `generatedInputs`, con códigos de diagnóstico en el modelo interno, descripciones localizadas de fallo y artefactos retenidos, sin duplicarlas como inputs peer; la copia textual reproduce la misma jerarquía por indentación.
- Task Editor / iconografía de acciones locales:
  - el nuevo botón browse por fila deja de desentonar visualmente con el resto de acciones de la tabla: `assets/icons/folder.svg` abandona el fallback genérico `currentColor` y converge en el mismo contrato outline con `var(--tot-icon-*, #5f6f82)` que ya usaban `open-target`, `task-row-load`, `task-row-save` y `task-text-snapshot-load`;
  - la semántica visual final deja de mezclar un icono cálido/relleno ajeno al set del `Task Editor` y vuelve a una lectura monocroma coherente con las demás acciones compactas del grid.
- Calculadora rápida de lectura:
  - la ventana deja de presentar un layout ambiguo donde input y output parecían duplicarse dentro de la misma fila; el resultado derivado ahora se lee como valor único y la composición final converge en la dirección issue-owned de dos inputs + un resultado;
  - el tamaño fijo de la ventana deja de requerir scroll para el flujo nominal, porque las validaciones inline ocultas ya no reservan altura cuando no hay error y la densidad visual de la superficie se ajusta al contenido real;
  - renderer y core dejan de divergir cuando el target llega inválido: ambos normalizan el fallback efectivo a `wpm` en vez de mezclar defaults distintos según la capa.
- Task Editor / columnas:
  - las columnas dejan de diferir entre el ancho configurado y el ancho realmente renderizado, eliminando el surplus que Chromium repartía y el scrollbar horizontal inesperado en el layout nominal;
  - `comentario` y `acciones` recuperan mínimos suficientes para que sus controles sigan en una sola línea sin expansión intrínseca, clipping ni solapamiento.
- Task Editor / estado de validación:
  - al reutilizar la misma ventana para una tarea nueva o cargada, y después de borrar con éxito la tarea actual, Nombre deja de conservar el estado inválido de una sesión anterior; un payload de inicialización inválido continúa sin modificar la sesión activa.

### Removido

- Se retiran Depcheck, Madge y Knip del grafo de desarrollo, al carecer de consumidores en los flujos de diagnóstico y mantenimiento revisados.
- Lecturas y fallbacks obsoletos de Settings: se elimina `saveSettings()` como escritor genérico, la variante sin candidato de `saveSettingsStrict()`, las recargas runtime en los getters de Settings y Snapshot Tags y la recreación lateral de `user_settings.json` desde `text_state.js`. También desaparecen los objetos de preferencias fabricados para continuar ante el fallo del agregado requerido.
- Se retira el aviso diferido `renderer.main.alerts.settings_payload_unavailable` asociado a esa continuación ficticia. La nueva advertencia `spellcheck-availability-failed` tiene una causa y un tratamiento independientes.
- Arranque global: se eliminan `settleInitialCurrentTextProcessingForStartupFailure()`, su invocación en la disposición terminal y los caminos selectivos de captura sustituidos por la frontera común de preparación; no se incorpora otro protocolo de settlement o supervisión.
- Cronómetro: se retiran el getter preload `getCronoState()` y su IPC `crono-get-state`, sin ruta de consulta alternativa para el cronómetro flotante; Reading Test mantiene el acceso main-owned al cronómetro.
- La capa de diálogos nativos deja de aceptar los parámetros de fallback textual de `resolveMenuLabel` y `resolveDialogText`, y los consumidores de Settings dejan de mantener sus sustituciones locales de idioma por fallos de adquisición ya eliminados.
- Text Editor / preferencias:
  - `electron/editor_text_size.js` y su suite dedicada dejan de existir; sus setters y acciones de atajo pasan al owner persistente `editor_state`;
  - `spellcheckEnabled` y `editorFontSizePx` dejan de formar parte del schema normalizado, los defaults y los IPC de `user_settings.json`; se retira `set-spellcheck-enabled` y `settings-updated` ya no difunde esas preferencias del Editor.
- Extracción de texto / recursos de comunicación obsoletos: se retiran las variantes de aviso de archivo ilegible/corrupto y PDF protegido redundantes por ruta, `alerts.generated_pdf_cleanup_warning` y `alerts.ocr.cleanup_warning`, y los formatos de informe `failed_with_code`, `cancelled_with_code` y `snapshot_creation_failed`. Se conservan las claves generales que todavía tienen otros consumidores, incluido `alerts.start_error`.
- Notificaciones renderer (Issue #353): se retiran `notifyMain`, `confirmMain`, `toastMain`, `notifyEditor` y `toastEditorText` de `window.Notify`, sin aliases de compatibilidad; desaparecen el parámetro `type` de los toasts, su atributo `data-type`, los contenedores específicos por familia y el fallback secundario del Editor que podía volver a resolver una clave sin sus parámetros. La lógica de Reading Test que calculaba un tipo de toast sin efecto visual también se elimina.
- Extracción nativa de PDF (Issue #338):
  - se retiran `pdf-parse@1.1.1`, su carga directa y la importación profunda al PDF.js antiguo usado por el sondeo de texto seleccionable; `pdf-parse` deja de formar parte del manifiesto y del grafo resuelto en `package-lock.json`;
  - se eliminan la licencia pública y las referencias vigentes a `pdf-parse` que correspondían al componente sustituido, sin conservar rutas de ejecución ni fallbacks hacia el parser anterior.

### Migración

- Google OCR en Linux requiere un almacén de claves compatible. Si el token está protegido por un formato rechazado, configure el almacén seguro y active Google OCR desde Preferencias para guardar una credencial nueva.
- La distribución macOS arm64 requiere Ventura 13 o posterior. En un checkout nuevo, ejecutar `npm run electron:provision` después de `npm ci` antes de las pruebas o de una comprobación que requiera el binario local.
- Idioma, presets y formato numérico: el almacenamiento adopta los campos por scope del grafo. No se convierten ni interpretan configuraciones con formas o IDs ajenos al contrato actual; una instalación que los conserve debe volver a seleccionar idioma y reconstruir sus preferencias con la aplicación.
- Text Editor / preferencias: corte de ownership sin migración ni compatibilidad legacy. El modelo canónico trata `spellcheckEnabled` y `editorFontSizePx` como campos de `config/editor_state.json` desde el inicio; valores heredados de `user_settings.json` no determinan el comportamiento del Editor.
- Tags de snapshots (Issue #339): corte de compatibilidad sin migración automática. En el documento canónico, toda categoría `language`, `type` o `difficulty` presente dentro de `tags` debe contener un array no vacío, incluso si tiene un único valor. Los snapshots previos con categorías escalares o arrays vacíos son inválidos bajo la validación normal; no se convierten, reparan, deduplican ni reinterpretan al cargar o importar. Los archivos externos al repositorio que se quieran conservar deben adaptarse fuera de la app; los recursos bundled del repositorio se actualizan al formato canónico.

- Task Editor / listas y biblioteca: la persistencia adopta un cutover radical sin migración, parser legacy, fallback de compatibilidad ni reparación. Una lista existente que no incluya `type: "task"`, el `meta` trazable y, cuando aplica, el resumen canónico, o una entrada de biblioteca que no satisfaga su schema completo, se rechaza y el archivo original permanece intacto; debe corregirse o recrearse fuera de la app antes de poder usarse.
- Snapshots del texto vigente y pool de Reading Test: el formato anterior se corta de forma radical. Un snapshot guardado, bundled o importado que no cumpla el documento canónico completo —incluidos tipo, metadata de guardado y, si existen, `name`, `sourceComment`, `readingTest` y `metrics` válidos— se rechaza tal como está; no hay parser legacy, fallback, reparación, migración ni reescritura. Los snapshots canónicos sin los campos opcionales siguen siendo válidos, sin un path especial de compatibilidad.

### Contratos tocados

- Perfil de Electron: Main carga el estado de `userData` únicamente tras obtener el bloqueo de instancia. Las solicitudes posteriores solo afectan la presentación de una ventana y respetan el arranque y el cierre en curso.
- `config/ocr_google_drive/token.json` conserva su objeto `{ "enc": "<base64>" }`. En Linux se acepta el formato `v11` del proveedor Freedesktop. La rotación de cifrado del mismo token conserva la identidad de la credencial para las lecturas en curso.
- Los resultados de preparación, ejecución y activación de Google OCR distinguen `platform_runtime_failed` por almacenamiento indisponible de `ocr_token_state_invalid` por datos locales inválidos. La indisponibilidad no solicita reactivación automática. La desconexión elimina el archivo solo después de confirmar la revocación.
- `clipboard-read-text` espera la lectura nativa y vuelve a verificar que el solicitante siga siendo la ventana Main activa. Conserva las respuestas IPC existentes y comprueba de nuevo la admisión en el renderer antes de aplicar el texto.
- Resultados de operaciones:
  - `open-editor`, `text-time-calculator-open`, `flotante-open` y `flotante-close` distinguen los bloqueos, fallos de solicitud y resultados asignados al ciclo nativo. La aceptación de apertura de Calculator no confirma su carga posterior; la aceptación de cierre del flotante no confirma el evento `closed`;
  - `check-for-updates` devuelve `disposition: 'native-owner' | 'request-failed' | 'suppressed'`; el resultado identifica quién tiene a cargo la comunicación o si se suprimió;
  - `task-open-link` puede incluir `trustPersisted: true | false` cuando se solicitó guardar confianza. La apertura y esa escritura mantienen resultados independientes;
  - `reading-test-reset-pool` y `reading-test-set-show-bundled-entries` devuelven el resultado de la mutación; el segundo incluye `showBundledEntries` tras escritura confirmada. `reading-test-start` puede incluir `poolUnavailable: true` ante un fallo de lectura;
  - `reading-test-import-pool-files` puede incluir `stateCleanupFailed: true` cuando no se pudo actualizar el estado de uso de archivos escritos. `reading-test-notice` admite `duration` para toasts informativos;
  - los datos de Result pueden incluir `adjustedPresetWpm` y los del preset posterior `readingTestMeasuredWpm`, para comunicar el ajuste del valor inicial.

- Apertura de recursos / integración renderer: `window.ResourceOpeners.openExternalUrl(api, url)` y `openAppDoc(api, docKey)` reciben el proveedor autoritativo de la superficie y devuelven una promesa con `{ ok: true }` o `{ ok: false, notificationKey }`. La ausencia de método, excepción/rechazo y respuesta inválida se diagnostican como error; una denegación explícita o un documento no disponible conserva su clave específica. El resultado público no transporta `kind` ni `reason`; esos detalles permanecen en el contrato IPC/diagnóstico correspondiente. La presentación no forma parte del módulo y la autorización en Main no se modifica.
- Construcción de ventanas / contrato interno de Main: `navigationProtection.install({ app, log })` establece el hook común, y `createWindow(BrowserWindow, options)` entrega únicamente una instancia viva con protección acreditada, o dispone de ella y propaga el fallo. El intervalo de disposición de una construcción fallida no activa el cierre ordinario por `window-all-closed`.

- Questions / preload: `readingTestQuestionsAPI.openExternalUrl(url)` invoca el canal existente `open-external-url` y conserva su validación y resultado `{ ok, reason? }` en Main. No se amplían los destinos autorizados. El payload `reading-test-questions-init` contiene `questions` y deja de transportar `developerEmail`; el enlace HTML es la fuente del correo de feedback.
- Editor Find / preload: `editorFindAPI.onInit` y `onState` entregan solo eventos recibidos después de la suscripción; dejan de conservar y reproducir snapshots previos. Main sigue publicando init y estado después de cargar la ventana. Cada registro tiene su propia desuscripción, incluso si se repite el mismo callback; los fallos de registro IPC se propagan al suscriptor. `onFocusTarget` reenvía el payload sin sustituir valores falsy; Main continúa enviando `{ target, selectAll }`. Los canales y el aislamiento síncrono no cambian.
  - el estado público de Find incorpora `resultAvailability: 'pending' | 'available' | 'unavailable'`, separado de `finalUpdate` y `busy`; `matches` y `activeMatchOrdinal` se comprometen con el resultado final de la solicitud vigente. Los consumers deben distinguir disponibilidad de resultado de ausencia de coincidencias.
- Terminación interactiva / IPC y preload:
  - Main envía `application-termination-command` con `{ id, command }`, donde `command` es `begin`, `admit`, `settle` o `release`; el renderer responde por `application-termination-response` con `{ id, ok }` mediante `window.electronAPI.onApplicationTerminationCommand(callback) -> unsubscribe` y `respondToApplicationTermination(payload)`. Main correlaciona la respuesta con la solicitud y el `webContents` esperado; el envío por sí solo no certifica que la extracción haya terminado;
  - durante una terminación admitida, `text-extraction-enter-processing-session` y `text-extraction-execute-prepared` rechazan nuevos inicios autorizados con `{ ok: false, code: 'TERMINATION_ACTIVE' }`. La entrada a Reading Test también se bloquea con ese código; el guardado de `current_text.json` permanece en `before-quit`, incluida la emisión autorizada final;
  - el aviso nativo por fallo de cierre incorpora `main.dialog.termination_failure_title` y `main.dialog.termination_failure_message` en los bundles ES/EN y en el inventario de `i18n/TRANSLATION_GUIDE.md`.
- Propietarios de preferencias persistentes:
  - `config/user_settings.json`, `config/snapshot_tags.json`, `config/editor_state.json` y `config/task_editor_state.json` conservan sus schemas y sus límites de admisión inicial. Después de inicializados, `getSettings()`, `getSnapshotTagPreferences()` y los getters/operaciones de ambos estados de Editor consumen exclusivamente los cachés de sus respectivos propietarios hasta terminar el proceso, aun si sus archivos se modifican o eliminan externamente;
  - `saveSettingsStrict(candidate)` exige candidato, escribe antes de admitirlo y conserva el caché anterior ante un fallo ordinario; `saveSettings()` deja de estar disponible. La recuperación automática Preciso→Simple es un contrato especializado que conserva la modificación runtime ante un fallo de persistencia;
  - el bridge `get-snapshot-tag-preferences` mantiene `{ ok: true, snapshotTags }` y, ante un fallo real, `{ ok: false, error }`, sin fabricar preferencias vacías. `set-snapshot-tag-preferences` conserva el guardado estricto y la publicación tras éxito;
  - la consulta de artefactos permanece por operación en `get-default-presets`, Reading Test pool, tareas, snapshots, pickers y validación de credenciales/tokens OCR; estos recursos no pasan a ser cachés de sesión.
- IPC de settings, disponibilidad y recuperación:
  - `get-settings` devuelve un agregado plano de `currentSettings` con `snapshotTags` y capacidad ortográfica derivados de los propietarios correspondientes; `settings-updated` publica el mismo modelo efectivo. El fracaso de Settings o Snapshot Tags rechaza la adquisición requerida, sin payload `{}` de éxito;
  - `spellcheck-availability-failed` es una notificación Main→renderer sin payload de settings, emitida best-effort solo tras componer el agregado requerido cuando ocurre una excepción inesperada de determinación de disponibilidad; no representa los fallos posteriores de `applySpellCheckerSessionConfig()`;
  - el evento existente `precise-counting-fallback` conserva su finalidad e incorpora `persistenceFailed: true` cuando el fallback a Simple se admite pero su escritura falla; las operaciones consumidoras continúan usando Simple;
  - Main Renderer reporta un fallo inicial del agregado mediante `reportRendererStartupFailure({ kind: 'required-initialization' })`; Questions, Result y Calculadora rápida conservan su disposición terminal específica ante `settings-bootstrap`. El cierre de Main no produce una nueva instancia mediante `activate`.
- Arranque global (Issue #354): `package.json.main` apunta a `electron/main_entry.js`. `window.electronAPI.reportRendererStartupFailure({ kind })` emite `startup:renderer-failed`; Main valida origen y fase. `required-initialization`, `i18n-api` e `i18n-initialization` se admiten antes de READY; `renderer-core-ready` se admite también durante la espera del acuse de retirada del splash, y `splash-removal` y `splash-removed-send` durante esa espera. Los fallos iniciales de i18n conservan el aviso nativo específico. No se permite revocar READY mediante reportes posteriores al acuse procesado. `window.languageAPI.reportBootstrapFailure()` conserva `language-chooser-bootstrap-failure` exclusivamente para el selector inicial.
- Storage de arranque (Issue #354): `loadJsonWithStatus(filePath, fallback, { includeRawBytes })` permite recuperar los bytes originales; `createJsonStrict(filePath, obj, { ensureParent })` crea un JSON de forma exclusiva, y `createSettingsStartupBackup(settingsFile, originalBytes)` gestiona los respaldos numerados de `user_settings.json`.
- Storage / persistencia JSON: `saveJson(filePath, obj)` y `saveJsonStrict(filePath, obj)` usan el reemplazo como mecanismo preferente; `saveJsonDirect(filePath, obj)` y `saveJsonDirectStrict(filePath, obj)` conservan la escritura directa para los owners de los estados de los editores. Ambas modalidades mantienen la creación del directorio padre, la serialización y la distinción entre best-effort con diagnóstico y propagación estricta. No cambian los schemas, IPC, la creación exclusiva ni los respaldos de arranque; el reemplazo no añade recuperación automática ni garantías de durabilidad ante pérdida de energía.
- Grafo de idioma, selector y settings:
  - `i18n/languages.json` usa `{ schemaVersion, languages }`; cada nodo declara `id`, `kind`, `parentId`, `resourceDirectory`, `localeTag`, `ocrLocaleTag`, `preferenceScopeId`, `selectable`, `label`, `aliases` y `searchTerms`. Los IDs de aplicación son exactos y no se infieren desde subtags o rutas;
  - `searchTerms` (Issue #365) es un array requerido de strings no vacíos tras `trim()`; el grafo valida el campo y conserva una copia recortada e inmutable, admite `[]` y términos compartidos entre descriptores, y no impone unicidad normalizada. Se conserva `schemaVersion: 1`, sin migración ni fallback de compatibilidad del catálogo. Los términos no intervienen en la resolución de IDs, alias, recursos, locales, parentage o preferencias;
  - `get-available-languages` devuelve solo `{ id, label, localeTag, searchTerms }` de nodos seleccionables; `window.languageAPI.getAvailableLanguages()` transmite ese resultado sin reformatearlo y el selector exige el array válido, sin sustituir una lista o términos inválidos por datos locales; `get-current-language` devuelve el ID admitido en caché o `""` durante la selección inicial, sin recargar `user_settings.json`; `set-language(id)` acepta un ID declarado y devuelve `{ ok: true, language }`, o `{ ok: false, code: 'UNSUPPORTED_LANGUAGE' }` sin mutar settings;
  - `user_settings.json` usa `presetsByScope`, `selectedPresetByScope`, `disabledDefaultPresetsByScope` y `numberFormattingByScope`, indexados por `preferenceScopeId`. los archivos configurables específicos se nombran `defaults_presets_<preferenceScopeId>.json`.
- Menú nativo / contratos internos de Main y Settings:
  - Main Renderer requiere registrar `onMenuClick` al inicio de su bootstrap; si falta o falla el registro, reporta `required-initialization` y no alcanza READY. Se elimina el reintento al `DOMContentLoaded`;
  - se eliminan Reload y Force Reload del menú Development y de los atajos globales de desarrollo; Toggle DevTools conserva su resolución de destino existente: ventana enfocada y, si no hay una válida, Main Window;
  - `menu_builder.buildAppMenu(lang, opts)` requiere un `lang` de tipo string no vacío tras `trim()` y un objeto `opts` no nulo ni array, con las funciones `resolveMainWindow`, `isMenuEnabled`, `getMenuBlockReason`, `onOpenLanguage` y `toggleDevTools`. `isMenuEnabled()` debe retornar un booleano y `getMenuBlockReason(actionId)`, una cadena no vacía cuando se consulta por un bloqueo; los incumplimientos no habilitan acciones ordinarias. El atajo global y el menú Development comparten la acción DevTools de Main, independiente de los bloqueos funcionales y con destino vivo;
  - `settings.registerIpc(ipcMain, menuDependencies)` requiere las funciones `buildAppMenu`, `shouldRebuildAppMenu` y `onMenuRebuildFailure`. `shouldRebuildAppMenu()` debe retornar un booleano antes de persistir la selección: `false` difiere la reconstrucción y `true` la ejecuta. `onMenuRebuildFailure(language)` se invoca y espera best-effort después de la publicación únicamente si falla la reconstrucción runtime; no cambia el resultado `{ ok: true, language }` de `set-language` ni añade canales IPC o campos persistidos.
- Cronómetro / texto vigente: se elimina el callback interno `onCurrentTextDidBecomeEmpty` de `textState.init`, sin cambiar por ello `current-text-updated` ni los formatos persistidos. La extracción conserva sus precondiciones main-owned.
- Texto vigente / contrato interno renderer: `CurrentTextRuntime.getCurrentCount()` entrega `{ stats, inputVersion, failed }` al cronómetro; `stats` puede ser `null` cuando no hay recuento vigente. Los IPC de texto vigente y de resolución de procesamiento conservan sus payloads; no se agrega un canal IPC para el recuento ni cambia el almacenamiento.
- Cronómetro / contrato temporal: los ajustes abruptos del reloj civil dejan de alterar la medición de una marcha en curso. Se conserva la representación de `elapsed` en milisegundos enteros y el shape del estado `{ elapsed, running, display }` publicado por `crono-state`, tanto para Main como para Floating. Reading Test conserva su acceso al cronómetro en Main y la fórmula de WPM. La contabilización del tiempo durante la suspensión del sistema puede diferir entre plataformas.
- Cronómetro / IPC de edición manual:
  - `window.electronAPI.setCronoElapsed(ms)` pasa de `ipcRenderer.send` a `ipcRenderer.invoke` sobre el canal existente `crono-set-elapsed`. Main usa `ipcMain.handle` y devuelve `{ status: 'accepted' | 'rejected' | 'indeterminate' }`, sin snapshot del cronómetro;
  - `stopwatch.setElapsed(ms)` devuelve `true` tras completar normalmente la transición y `false` si rechaza el valor por cronómetro en marcha o entrada numérica inválida; conserva la restricción de edición en pausa/detención y la cuantización a segundos. Main devuelve `rejected` también cuando su guard no admite la acción; una excepción en la operación devuelve `indeterminate`, sin afirmar que la mutación no ocurrió;
  - `accepted` confirma la aceptación de la edición, no la entrega de `crono-state`. La publicación ordinaria sigue siendo independiente y best-effort; no se agrega una publicación de refresco ante el rechazo ni se alteran en este cambio la propagación de excepciones de notificación o el orden de limpieza del intervalo;
  - los avisos distinguen `renderer.main.alerts.crono_edit_rejected` y `renderer.main.alerts.crono_edit_indeterminate`; este último aclara que el tiempo mostrado corresponde al último estado conocido.
- `set-current-text` / Text Editor:
  - para un sender autorizado del Editor, el payload canónico requiere `{ text, baseNonEditorRevision, meta }`; `baseNonEditorRevision` debe ser un entero seguro dentro de la revisión canónica actual. Un valor ausente, inválido o futuro devuelve `{ ok: false, error: 'invalid editor base revision' }`;
  - si la base es anterior a la última actualización canónica no-Editor, Main devuelve `{ ok: false, code: 'STALE_EDITOR_WRITE' }` y no modifica el texto canónico. Los writes de los otros senders autorizados conservan su contrato actual.
- Text Editor / estado y preferencias:
  - `config/editor_state.json` incorpora `spellcheckEnabled:boolean` y `editorFontSizePx:number` junto a `maximized`, `reduced` y `maximizedTextWidthPx`; sus defaults son `true` y `20`, y el tamaño queda normalizado/clamp-eado a `12..36` por Main. `user_settings.json` ya no es owner ni fuente de comportamiento para esos dos campos;
  - `get-editor-window-state` y el push `editor-window-state-changed` se sustituyen por `get-editor-state` y `editor-state-changed`. La lectura autorizada devuelve `{ ok: true, maximized, spellcheckEnabled, editorFontSizePx, maximizedTextWidthPx }`; el push entrega el mismo estado sin el envelope `ok`;
  - `set-editor-spellcheck-enabled(boolean)` es el setter autorizado del toggle y devuelve `{ ok, enabled, error? }`. `set-editor-font-size-px(number)` conserva su canal y devuelve `{ ok, editorFontSizePx, error? }`, pero ahora persiste en `editor_state.json`; `set-editor-maximized-text-width-px(number)` conserva su canal y distingue en su resultado el cambio runtime aceptado pero no durable mediante `persisted: false`, conservando la notificación ordinaria de estado. El consumidor renderer conserva el éxito de `{ ok: true, persisted: false }` ante una excepción del aviso de no persistencia; no se altera el resultado IPC;
  - `window.editorAPI.getWindowState()` y `onWindowStateChanged(cb)` se reemplazan por `getEditorState()` y `onEditorStateChanged(cb) -> unsubscribe`. `window.editorAPI.setSpellcheckEnabled(enabled)` conserva su nombre renderer, pero invoca `set-editor-spellcheck-enabled`;
  - `settings-updated` conserva `spellcheckAvailable` como capacidad derivada de idioma + diccionarios para el renderer, pero deja de transportar la preferencia local de spellcheck o el tamaño de texto. La configuración de `session.defaultSession` deja de depender de ambas preferencias.
- Presets predeterminados / configuración e IPC:
  - `config/presets_defaults/defaults_presets.json` y `defaults_presets_<preferenceScopeId>.json` son la fuente efectiva en runtime; los archivos empaquetados solo sirven para la inicialización de archivos ausentes. Los JSON configurables siguen usando arreglos de presets y no se introduce una conversión automática;
  - `get-default-presets` devuelve `{ catalogResources, general, defaultPresetsByScope }` con entradas validadas. `catalogResources` identifica los recursos configurados y sus resultados de lectura, o es `null` si el catálogo no está disponible. El renderer determina los fallos pertinentes al ámbito efectivo;
  - `request-delete-preset`, `request-restore-defaults` y `edit-preset` agregan el error estructurado `{ ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' }` cuando el directorio del catálogo no puede enumerarse. Las mutaciones de presets usan `saveSettingsStrict` y no publican un éxito antes de una escritura válida;
  - `create-preset`, `request-delete-preset`, `request-restore-defaults` y `edit-preset` requieren que el emisor corresponda a la ventana propietaria esperada; si cualquiera de esas ventanas no puede resolverse, mantienen la respuesta de rechazo `{ ok: false, code: 'UNAUTHORIZED' }`;
  - `create-preset` y `edit-preset` conservan el evento `preset-created` y su payload como notificación posterior al guardado, sin supeditar el resultado del IPC a su entrega; las mutaciones de `request-delete-preset`, `request-restore-defaults` y `edit-preset` basan la escritura en una nueva copia del caché autoritativo consultado después de la confirmación, sin añadir IPC ni modificar el schema de `user_settings.json`. La edición comprueba además que sigan vigentes el ámbito y los presets afectados.
- Google OCR / activación y desconexión:
  - los canales existentes `text-extraction-launch-ocr-activation` y `text-extraction-disconnect-ocr` agregan el resultado de conflicto `ok: false`, `code: 'ocr_operation_in_progress'` y `alertKey: 'renderer.text_extraction.alerts.ocr.operation_in_progress'`; el resultado de lanzamiento mantiene además `state: 'failure'` y ambos mantienen `detailsSafeForLogs`. El lanzamiento acepta el payload opcional `{ source }`; `source: 'text_extraction_recovery'` identifica la activación de recuperación que puede cancelarse durante la terminación;
  - el flujo renderer expone `window.TextExtractionOcrConnectionFlow` en lugar de `window.TextExtractionOcrActivationFlow` y comparte la admisión entre `startActivationFlow(...)` y `runDisconnectFlow(...)`. Si el flujo de conexión no está disponible, la desconexión renderer se bloquea con su alerta de fallo;
  - `window.TextExtractionOcrActivationRecovery` expone `needsSetupRecovery({ preparation, routePreference, availability })` y `activateForRecovery({ canContinue, successKey })` como operaciones compartidas por los flujos individual y batch. La recuperación individual conserva `recoverAfterSetupFailure({ preparation, retryPrepare, routePreference })`;
  - `parseGoogleProviderFailure(...)` conserva el código OAuth de tipo cadena en `oauthErrorCode`. El rechazo HTTP 400 con `invalid_grant` produce `auth_failed`, con `detailsSafeForLogs.reasonCode: 'invalid_grant'` y, en validación de disponibilidad, `detailsSafeForLogs.issueSubtype: 'refresh_token_rejected'`;
  - no se agregan canales IPC ni cambia el formato del token persistido. La exclusión main está limitada al proceso de la app; no coordina procesos de app independientes.
- Extracción OCR / contrato interno de cancelación:
  - el controlador de procesamiento expone `getCancellationSignal(lockId)`, que entrega la señal correspondiente al lock conocido o `null`; la ejecución OCR requiere una señal válida y `runGoogleDriveOcrRoute(...)` recibe `cancellationSignal` junto a `isAborted`. El `AbortSignal` permanece interno a Main y no se serializa por IPC;
  - `OCR_CANCEL_CREATE_GRACE_MS = 60_000` y `OCR_CANCEL_DELETE_GRACE_MS = 30_000` en `electron/constants_main.js` definen los períodos de gracia de creación y eliminación. La solicitud de aborto conserva su resultado `{ ok: true, cancelled: true, state }` y el cambio de processing mode no certifica que la ruta haya terminado.
- Selección de archivos para extracción. `text-extraction-open-picker` y `text-extraction-claim-drop` devuelven `{ selectionId, filePaths }` al admitir archivos. `text-extraction-inspect-selected-file` y `text-extraction-prepare-selected-file` requieren `{ selectionId, filePath }`. `text-extraction-execute-prepared` revalida la selección asociada al `prepareId`. `text-extraction-release-selection` recibe el `selectionId`. Una nueva solicitud de selección reemplaza la selección anterior si falló su liberación.
- Extracción de texto / contratos de resultados y presentación:
  - los resultados de ejecución pueden incorporar `cleanupWarnings: [{ origin: 'local' | 'remote', warningCode }]`, además de los códigos técnicos de `warnings[]`; los avisos de resultado `warningAlertKeys` se resuelven desde ese origen explícito, no mediante inferencia por prefijo. La limpieza remota incierta incorpora `cleanup:ocr_create_outcome_unknown` y `cleanup:ocr_delete_outcome_unknown`;
  - `text-extraction-execute-prepared` diferencia la determinación fallida de ruta (`route_resolution_failed`) del fallo de presentación del modal (`route_choice_error`); los fallos de preparación de fingerprint conservan `unreadable_or_corrupt` y su aviso específico;
  - en el modelo renderer, los inputs de planificación usan `failureDescriptionKey` en lugar de `alertCode`; los registros fallidos del informe pueden incorporar `failureDescriptionKey` conservando `code` para diagnóstico. El fallo global derivado de los hijos se identifica mediante `heavySplitExecution.failureOrigin: 'children'`; el informe no repite su categoría en el padre;
  - `finalReport.cleanupWarnings` agrega los orígenes `local` / `remote` presentes en los resultados; un `snapshotResult` fallido conserva `state: 'failed'` y su mensaje se resuelve desde `batch_report.snapshot_failed`. El texto visible y el copiable se componen desde el mismo modelo;
  - `renderer.text_extraction.failure_descriptions.*` define las descripciones breves compartidas. `batch_report.failed_with_description` recibe `{description}` en vez de `{code}`; `batch_report.cancelled_fallback` se usa sin código y `batch_report.snapshot_failed` no recibe placeholder. Los avisos de limpieza usan `alerts.cleanup_local_warning` y `alerts.cleanup_remote_warning`, y el preflight OCR usa `alerts.ocr.batch_ocr.*`, incluida `review_plan` para solicitar una nueva confirmación del plan actualizado. No se agregan canales IPC, métodos preload ni formatos de persistencia.
- Extracción nativa de PDF / continuidad contractual (Issue #338 — migración del motor):
  - `probeNativePdfSelectableText(...)` y `runNativeExtractionRoute(...)` conservan sus interfaces y sus fronteras de resultado/error; la detección de texto seleccionable opera sobre el PDF de origen y la extracción sobre el archivo efectivo, incluido el subset materializado por rango;
  - no se agregan canales IPC, métodos preload, opciones de interfaz ni formatos de persistencia por el reemplazo del motor; las reglas de F-01/F-02, el comportamiento NATIVE/OCR, el diagnóstico `pdf_pages:<n>` y la normalización/aplicación del texto permanecen bajo sus owners existentes.
- Issue #339 / `tags` en snapshots y datos asociados:
  - la representación canónica es `tags: { language?: string[], type?: string[], difficulty?: string[] }`, con un subconjunto de claves conocidas; una categoría sin asignaciones se omite y un snapshot sin asignaciones conserva `tags: {}`. Cada array presente tiene al menos un identificador válido, normalizado y único; los valores escalares, arrays vacíos, duplicados tras normalización, identificadores inválidos y categorías desconocidas son errores ordinarios de schema;
  - el mismo contrato multivalor atraviesa el catálogo normalizador, los borradores renderer, el payload de los prompts de guardado/edición, la persistencia y validación de snapshots, el batch de extracción y el pool de Reading Test. `window.Notify.promptSnapshotSave(...)` y `promptSnapshotTags(...)` conservan sus entrypoints y resultados generales, pero el objeto `tags` contiene arrays en lugar de valores escalares;
  - la selección de filtros del Reading Test continúa expresándose mediante arrays y mantiene `OR` intra-categoría / `AND` inter-categoría; sus entradas y opciones consideran todas las etiquetas asignadas, no solo una por categoría. No se agregan categorías, canales IPC, claves de storage ni una API multiselect al `RendererCombobox` compartido.

- F-01 / resultado de extracción y reporte renderer (Issue #338):
  - los resultados de ejecución técnicamente exitosos incorporan `textApplicability: 'applicable' | 'no_text'` (`text.trim() === ''`), incluidos el padre exitoso y los hijos exitosos de `heavySplitExecution.generatedInputs[]`; los estados no exitosos no se convierten en `no_text`;
  - el resultado técnico de un padre heavy completado exige éxito de **todos** los hijos previstos. El reporte de cada input mantiene `state` como estado final y añade, donde corresponde, `executionState`, `textApplicability` y `textApplication: 'applied' | 'not_applied_no_text' | 'failed'`; los hijos no registran aplicaciones independientes; el fallo posterior de aplicación conserva los hijos/artefactos del padre y se distingue por su código;
  - el prompt renderer `window.Notify.promptTextExtractionApplyChoice(...)` mantiene su API y acepta el campo aditivo `textApplicability`, con un estado informativo sin aplicación. `finalReport` sigue siendo el único modelo del informe visible y copiable, sin cambiar el árbol de unidades/inputs/hijos ni la política de fallo basada en el padre;
  - nuevas claves renderer `renderer.text_extraction.apply_modal.no_text_message` (ES: «La extracción finalizó correctamente, pero no se obtuvo texto para aplicar.»; EN: “Extraction completed successfully, but no text was obtained to apply.”) y `renderer.text_extraction.batch_report.no_text` (ES: «Sin texto»; EN: “No text”), localizadas también en los otros idiomas distribuidos; sin nuevo IPC, API preload, ajuste persistido o prohibición general de escribir `''`.

- Issue #335 / Cronómetro Flotante:
  - `flotante-open` endurece la semántica de su resultado: una apertura ordinaria solo conserva `{ ok: true }` cuando el documento inicial requerido logra establecerse; un fallo genuino de esa carga devuelve `{ ok: false }`, y el renderer principal usa ese resultado para no dejar activado el toggle del Floating tras una apertura fallida.
- Recursos i18n y superficies vivas de Reading Test:
  - `window.RendererI18n.loadLocalizedDocument(documentId, languageId)` es el resolver de recursos HTML completos permitidos por el catálogo i18n. Devuelve `{ html, descriptor }`, donde `descriptor` es el nodo efectivo tras recorrer el ID solicitado, sus padres declarados y `DEFAULT_LANG`; si ningún candidato sirve, devuelve `{ html: null, descriptor: null }`.
  - `window.readingTestQuestionsAPI.onSettingsChanged(cb)` y `window.readingTestResultAPI.onSettingsChanged(cb)` escuchan `settings-updated`, entregan el snapshot de settings y devuelven `unsubscribe`. Questions y Result pasan a ser targets del broadcast mientras su `BrowserWindow` siga abierta; no cambia ningún schema persistido de Reading Test;
  - los reportes terminales de las superficies renderer que los utilizan exponen `reportRendererTerminalFailure({ kind })` y envían `renderer-terminal-failed` sin esperar acuse. Main valida la ventana viva y la causa; rechaza categorías desconocidas, excluye Task Editor (owner propio) y no admite `startup` ni `startup-api` de Main en ese canal;
  - `init-listener` identifica un fallo de registro requerido de `onInitData` solo para las instancias Result/Questions del owner de Reading Test; `notify-bootstrap` solo se admite desde Questions. Se conservan `settings-listener`, los avisos nativos específicos y los cierres ordinarios, incluido el settlement por `closed`; el envío sin excepción no garantiza entrega;
  - `current-text-presentation` solo se admite desde Main Renderer y solicita el cierre nativo sin duplicar la alerta intentada en renderer. La clave `renderer.main.alerts.current_text_results_terminal` («No se pudieron mostrar los resultados del texto actual. toT intentará cerrarse.») figura en los recursos ES/EN y en `i18n/TRANSLATION_GUIDE.md`. La entrega del reporte y la aceptación del cierre no están garantizadas.
  - `reading-test-import-pool-files` conserva su resultado y autorización main-owned, pero ya no acepta copy renderer como parte de su payload: main resuelve títulos, filtros y confirmaciones con `menu_builder`. El picker de text extraction conserva su IPC existente y adopta el mismo ownership de copy main-owned.
- Refresco de prompts custom activos:
  - `window.SnapshotSaveTagsModal`, `window.TextExtractionPdfOptionsModal`, `window.TextExtractionRouteChoiceModal`, `window.TextExtractionApplyModal`, `window.TextExtractionBatchPlanningModal`, `window.TextExtractionBatchFinalModal`, `window.TextExtractionSingleFileHeavyPdfModal` y `window.TextExtractionOcrActivationDisclosureModal` exponen `applyTranslations()` para la ventana principal; este refresco no modifica por sí mismo los nombres, firmas ni resultados de los `window.Notify.prompt*` públicos.
  - el refresh es feature-owned: no se agrega un retranslator DOM genérico ni storage/IPC nuevos. Cada owner retiene su estado de prompt y cleanup propios hasta que la promise activa se resuelve.

- Surface pública renderer `window.RendererCombobox`:
  - nuevo contrato requerido `window.RendererCombobox.create(config)` para los consumers migrados, con `mode: 'select' | 'editable'`, opciones de valor o acción, resolución editable y callbacks separados `onChange(...)` / `onAction(...)`;
  - el controller devuelto expone `update(...)`, `getValue()`, `open()`, `close()`, `focus()`, `destroy()` e `isOpen()`, y las referencias explícitas `input` y `popup`. El modo se fija en `create(config)` y no se modifica mediante `update(...)`; `update({ resetQuery: true })` permite restablecer la consulta editable durante una actualización. Los updates programáticos no emiten `onChange`;
  - no se agregan canales IPC ni schemas persistidos para esta revisión del componente; los mensajes de ausencia de opciones se suministran desde sus consumidores, incluido el nuevo mensaje localizado de presets en Main.
- Contratos de semántica accesible y tooltip renderer (Issue #332):
  - `data-tot-tooltip="<texto ya localizado>"` pasa a ser el único input declarativo del presenter visual; modificarlo solo actualiza la burbuja y nunca crea, repara o sincroniza nombres/descripciones, mientras `title` deja de ser API de controles de aplicación;
  - una descripción existe únicamente cuando el feature mantiene un nodo estable y el control real lo referencia por `aria-describedby`; la burbuja singleton no puede ser ese target, permanece `aria-hidden`, no publica `role="tooltip"` y no forma parte del árbol accesible;
  - `RendererIcons.createIconButton({ ariaLabel })` conserva solo el nombre entregado explícitamente; el helper deja de aceptar/inferir un contrato title↔ARIA y los callers declaran por separado cualquier ayuda visual;
  - las familias renderer `names`, `help` y `descriptions` en `i18n/es/renderer.json` e `i18n/en/renderer.json` reemplazan los sources legacy clasificados en el inventario; no cambia el merge chain, `DEFAULT_LANG` ni el scope de locales.
- IPC / preload de la ventana de idioma (Issue #332):
  - el handler settings-owned `get-current-language`, sin payload, devuelve el ID admitido por el owner de Settings —incluido `""` en first run— sin lectura runtime del JSON; un fallo de su caché requerido se propaga. `get-available-languages` toma sus opciones del grafo requerido, sin una lista local alternativa;
  - `window.languageAPI.getCurrentLanguage()` expone únicamente esa lectura al renderer de idioma; `getAvailableLanguages()` devuelve la proyección `{ id, label, localeTag, searchTerms }` de los descriptores seleccionables y `setLanguage(id)` reenvía el ID exacto, persiste solo una selección aceptada y entonces emite `language-selected`;
  - el schema actual de `user_settings.json` usa preferencias por scope; `electron/main.js` inicializa el grafo antes de los consumers de idioma.
- Surface pública renderer `window.Notify` / prompts y foco modal:
  - sin cambios de nombres, firma ni consumers para `promptTextExtractionApplyChoice(...)`, `promptTextExtractionBatchFinalReport(...)`, `promptTextExtractionBatchPlan(...)`, `promptTextExtractionOcrActivationDisclosure(...)`, `promptTextExtractionPdfOptions(...)`, `promptTextExtractionRouteChoice(...)` y `promptTextExtractionSingleFileHeavyPdf(...)`;
  - cambia solo el path interno de registro: la publicación final de esos prompts ahora ocurre a través de `window.Notify.registerCustomPrompt(...)` en vez de asignación directa desde cada módulo feature;
  - agrega `activateModalFocus(modal, { initialFocus, fallbackFocus })` y `deactivateModalFocus(modal)` como contrato requerido por los modales renderer M01–M16; la implementación captura el opener por apertura, mantiene un stack in-page y no expone lectores de estado ni seams exclusivos para tests;
  - no cambia IPC, preload, storage ni claves i18n como parte del ownership de foco.
- API ordinaria de notificaciones renderer `window.Notify` (Issue #353):
  - `alert(key, params = {})` presenta un mensaje bloqueante y retorna `undefined`; `confirm(key, params = {})` devuelve un booleano síncrono. Ambos resuelven la clave renderer al invocarse y propagan los fallos de resolución o del diálogo;
  - `toast(key, { duration = 'short', params = {} } = {})` presenta un mensaje transitorio sin bloquear ni mover el foco en su recorrido normal y retorna `undefined`. `duration` admite `short`, `long` o una excepción numérica positiva y finita de hasta `2147483647` ms; los valores inválidos se diagnostican mediante warning y se normalizan a `short` sin coerción;
  - las tres entradas reciben claves i18n y parámetros de interpolación, no texto ya resuelto. Si falla sincrónicamente la presentación del toast, el owner registra el fallo e intenta mostrar una alerta con el mensaje resuelto; un fallo de esa alerta se registra. Los fallos de resolución quedan fuera de esa ruta de degradación;
  - no cambian los canales ni payloads IPC/preload, los formatos persistidos o las claves y recursos i18n; el cutover afecta a los consumidores internos de la API renderer y no requiere migración de datos.
- Admisión modal independiente / contratos internos renderer:
  - `hasBlockingMainWindowModalOpen({ excludeInfo = false } = {})` conserva por defecto su consulta anterior; `isIndependentModalAdmissionBlocked(...)` añade la consulta de operación de extracción activa. El callback `hasBlockingModalOpen` de `BrowserExtensionModal.configure(...)` pasa a representar esa admisión ampliada;
  - `ReadingSpeedTestUi.configure(...)` requiere `canOpenEntry` y `TextExtractionOcrActivation.configure(...)` requiere `canPresentDisclosure`, ambos callbacks de admisión suministrados por Main Renderer;
  - `CurrentTextSnapshots.saveSnapshot({ canPresent } = {})` transmite el callback opcional a `window.Notify.promptSnapshotSave({ canPresent })`; un rechazo de admisión devuelve `{ modalAdmissionBlocked: true }` desde el prompt y se convierte en `{ ok: false, code: 'MODAL_BUSY' }` antes de guardar, distinto de `CANCELLED`. `promptSnapshotTags(...)` mantiene su contrato de anidamiento;
  - `TextExtractionOcrConnectionFlow.startActivationFlow({ source, canPresentDisclosure })` acepta la comprobación opcional utilizada desde Preferencias; un rechazo antes del disclosure devuelve el resultado estructurado con `ok: false`, `state: 'unavailable'`, `stage: 'disclosure'` y `code: 'modal_busy'`, sin confundirlo con `ocr_activation_disclosure_declined`. La recuperación de extracción conserva la admisión de su propio flujo;
  - `renderer.main.alerts.modal_action_blocked` se incorpora a los bundles ES/EN y a `i18n/TRANSLATION_GUIDE.md`. No cambian canales ni payloads IPC/preload, formatos persistidos, arquitectura del menú nativo ni API de foco de `window.Notify`.
- Modelo renderer interno de planificación y reporte batch:
  - `units[].inputs[]` vuelve a representar únicamente inputs fuente lógicos con membresía normal de unidad; los PDFs derivados del split automático no reciben identidad de unidad ni se publican como peers;
  - cada registro fuente de `unitReport.inputs[]` puede incluir `generatedInputs[]` con los estados y artefactos de sus partes, eliminando el workaround de metadata heavy a nivel de unidad y de filas generadas planas;
  - no cambian los canales IPC, preload ni storage por esta agrupación; `heavySplitExecution.generatedInputs[]` conserva los hijos, con la clasificación y metadata de resultado descritas en los contratos de extracción de esta versión.
- IPC / preload del Task Editor y snapshots asociados:
  - nuevo IPC `task-files-select` en `electron/tasks_main.js`, invocado desde `window.taskEditorAPI.selectTaskFiles()`, que devuelve `{ ok: true, filePaths }` para selección multi-file desde la toolbar;
  - nuevo IPC `task-file-select` en `electron/tasks_main.js`, invocado desde `window.taskEditorAPI.selectTaskFile()`, que devuelve `{ ok: true, filePath }` para selección single-file desde una fila;
  - ambos canales heredan el mismo ownership main-owned del picker nativo y el mismo sender guard del `Task Editor`; no introducen un cambio adicional del schema de filas más allá del cutover de validación documentado a continuación, y `enlace` sigue siendo string libre.
- `window.taskEditorAPI.inspectTaskRowSnapshot(snapshotRelPath)` invoca `current-text-snapshot-inspect` con `{ snapshotRelPath }`; un éxito devuelve exactamente `{ ok: true, name: <string no vacío de una sola línea, máximo 120> | null, sourceComment: <string no vacío de una sola línea, máximo 65536> | null, estimatedSeconds: <entero seguro no negativo> | null, wpm: <entero 10..700> | null }`, con estimación y `WPM` ambos presentes o ambos `null`; el handler solo inspecciona el snapshot canónico bajo la raíz autorizada, sin cargar ni modificar el texto actual;
  - la ruta debe ser el `snapshotRelPath` canónico exacto. La inspección valida contención, existencia y schema antes de devolver la métrica; rutas no canónicas, archivos ausentes, JSON inválido, schema inválido o lectura fallida devuelven el envelope estructurado `{ ok: false, code, ... }` y no habilitan un path legacy.
- Persistencia del Task Editor / validación radical:
  - una lista de tareas persistida es exactamente `{ type, meta, rows }` cuando su tiempo estimado total es cero, o `{ type, meta, rows, summary }` cuando es mayor que cero; `type` debe ser `"task"` y `meta` es exactamente `{ name, createdAt, updatedAt, savedWith }`, con nombre no vacío, timestamps ISO canónicos, `savedWith: "toT (totapp.org)"` y sin propiedades adicionales;
  - el `summary` requerido para listas con total positivo es exactamente `{ estimatedTotalSeconds, estimatedRemainingSeconds }`, ambos enteros seguros no negativos derivados por `TaskDurationCore` con la acumulación exacta de los centésimos restantes antes de truncar al segundo; no se permite `summary` cuando el total es cero;
  - cada fila persistida es exactamente `{ texto, tiempoSeconds, percentComplete, enlace, comentario, snapshotRelPath }`, con segundos enteros seguros no negativos, Porcentaje entero `0..100`, texto requerido y ruta de snapshot canónica;
  - cada entrada de `config/tasks/library.json` es exactamente `{ texto, tiempoSeconds, enlace }`, con `comentario` y `snapshotRelPath` opcionales solo cuando son no vacíos y canónicos. La carga, guardado y borrado de biblioteca validan todas las entradas y no coercen tipos ni descartan propiedades desconocidas.
- Persistencia de snapshots del texto vigente / cutover canónico:
- un snapshot es exactamente `{ type, meta, text, tags }` con `name`, `sourceComment`, `readingTest` y `metrics` opcionales; `type` debe ser `"text snapshot"`, `meta` es exactamente `{ savedAt, savedWith }` con timestamp ISO 8601 UTC canónico y `savedWith: "toT (totapp.org)"`, `name` y `sourceComment` son strings no vacíos de una sola línea con máximos de `120` y `65536` caracteres respectivamente, y `tags` conserva exclusivamente los tags normalizados de idioma, tipo y dificultad;
  - `readingTest` debe ser un payload de preguntas válido. Si existe, `metrics` es exactamente `{ count }` o `{ count, reading }`: `count` conserva `{ words, mode }` en modo `simple` y `{ words, mode, locale }` en modo `preciso`, con locale canónico solicitado; `reading`, cuando se solicita, conserva `{ estimatedSeconds, wpm }` consistente con ese recuento. Los snapshots ordinarios no necesitan ninguna de esas extensiones y, al cargarse como texto vigente, se aplica únicamente su `text` validado;
- `current-text-snapshot-save` acepta `name` y `sourceComment` opcionales, los flags explícitos `includeCount` / `includeReading` y un `wpm` entero válido solo cuando lectura fue solicitada; el batch no interactivo usa los mismos flags con `includeCount: true` e `includeReading: false`, más el título de unidad y los inputs fuente planificados para sus metadatos;
  - `current-text-snapshot-*`, incluida la inspección del snapshot asociado desde el Task Editor, y el pool de Reading Test comparten ese mismo contrato estricto para guardar, cargar, inspeccionar, descubrir e importar; no se publica compatibilidad para documentos preexistentes con otra forma.
- Calculadora rápida de lectura:
  - nuevo bridge de la ventana principal `window.electronAPI.openTextTimeCalculator()`, que invoca `ipcMain.handle('text-time-calculator-open', ...)` y queda autorizado solo para senders de `mainWin`;
  - nuevo preload surface `window.textTimeCalculatorAPI` en la ventana dedicada, con `getSettings()` y `onSettingsChanged(cb) -> unsubscribe` como contrato requerido de bootstrap;
  - `getSecondaryWindowOpenStates()` agrega `{ id: 'text_time_calculator', label: 'text_time_calculator', isOpen }`, por lo que las precondiciones main-owned que ya bloqueaban con ventanas secundarias abiertas pasan a incluir también la calculadora rápida.
  - el launcher, como funcionalidad auxiliar, conserva `window.TextTimeCalculatorLauncher` aunque falte `btnTextTimeCalculator`: registra ese fallo local y omite las operaciones dependientes del botón sin interrumpir la inicialización del renderer principal; si falta `onOpenCalculator`, advierte y permite reintentar la vinculación.
- IPC / preload del Task Editor — layout de columnas:
  - `window.taskEditorAPI.getColumnWidths()` / `saveColumnWidths(widths)` se sustituyen por `getColumnLayout()` / `saveColumnLayout(record)` sobre los canales existentes `task-columns-load` y `task-columns-save`;
  - `getColumnLayout()` devuelve `{ ok: true, record: { widths } }` o `{ ok: false, code: 'UNAUTHORIZED' | 'READ_FAILED' }`; `saveColumnLayout(record)` devuelve exactamente `{ ok: true }` o `{ ok: false, code: 'UNAUTHORIZED' | 'INVALID_SCHEMA' | 'WRITE_FAILED' }`;
  - `config/task_editor_state.json` contiene `{ maximized, reduced, columnWidths }`; `columnWidths` conserva los seis enteros seguros de `comentario`, `tiempo`, `percent`, `falta`, `enlace` y `acciones` dentro de sus mínimos y del máximo de `100000`. `texto` y el ancho del wrapper son estado derivado de runtime y no se persisten.

### Issues conocidos

- `tar` 7.5.24 conserva hallazgos de severidad alta en el grafo de empaquetado. Se acepta provisionalmente esta línea hasta que la cadena de dependencias admita `tar` 8. Se mantiene la revisión de seguridad de release.
- Linux: `Sharp` 0.35.6 advierte de una posible incompatibilidad entre Electron y GLib ([Electron #46323](https://github.com/electron/electron/issues/46323)). Las pruebas automatizadas y manuales de extracción de texto y procesamiento de imágenes en WSL fueron satisfactorias. No se han constatado fallos funcionales atribuibles al conflicto. Queda pendiente la validación en Linux nativo.
- Linux: el selector nativo de archivos de Electron 45.8.2 cancela la selección al hacer doble clic sobre un archivo o presionar Enter. El comportamiento se reprodujo en WSL tanto en toT como en una ejecución aislada de Electron y coincide con el defecto documentado en [Chromium #562509446](https://issues.chromium.org/issues/562509446). Como solución temporal, seleccionar el archivo y pulsar el botón Abrir.

### Notas

- Autoría HTML / alcance y verificación: HTML Authoring Policy v1.0 queda ratificada. Las comprobaciones no constituyen una validación exhaustiva de tecnologías de asistencia. En particular, Narrator no anunció los mensajes de ausencia de presets de Main y de resultados de Snapshot Save Tags durante las pruebas registradas; se conserva la región de anuncio, sin dar por determinada la causa ni por resuelto el problema. La vocalización efectiva podrá investigarse por separado.

- Fundamento visual CSS (Issue #329) / verificación y alcance: la revisión cubre los 15 stylesheets de producción y la comprobación estática de custom properties no identifica defectos accionables. No se introduce theming runtime ni configuración de colores por el usuario.
- Fundamento visual CSS / límites de validación: la revisión manual de fuentes en Main y Text Editor muestra renderizado de todos los sistemas de escritura probados; se acepta la diferencia de grosor de ciertos caracteres vietnamitas, ausentes del mapa Unicode de las dos fuentes Baskervville empaquetadas, sin identificar la fuente alternativa efectiva. La presentación del foco se acepta sin certificación WCAG; la revisión de toasts queda cerrada con las comprobaciones manuales de ancho en Editor y alerta de timeout en Find no realizadas. Las verificaciones efectuadas no constituyen una matriz exhaustiva de estados, idiomas, plataformas o tecnologías de asistencia; la contención/restauración del foco modal se distingue de la presentación CSS.
- Coordinación modal de Main / verificación: las pruebas unitarias cubren admisión de Info y Browser Extension, prioridad de extracción sin bloqueo general, rechazo de Reading Test tardío, conservación del prompt de tags activo ante un guardado manual tardío y rechazo del disclosure OCR sin lanzamiento ni falsa cancelación. Queda pendiente la comprobación en Electron del menú, foco, feedback y anidamientos; las intercalaciones automatizadas no establecen su frecuencia en uso real.
- Terminación interactiva / límites y verificación: un alert o confirmación síncronos de extracción ya abiertos pueden requerir que el usuario los cierre, y un selector nativo puede permanecer pendiente hasta que el usuario o la plataforma lo cierre. La espera de la extracción no introduce un watchdog ni garantiza completar una operación subyacente que no se resuelva. Las pruebas cubren admisión, espera y fallos entre owners; los probes aislados de Windows ejercitaron `app.quit()` y `main.close()` con un Editor abierto. Los controles nativos y las acciones de visibilidad de macOS, junto con el resto de la matriz manual multiplataforma, siguen pendientes de verificación.
- Presets / publicación entre ventanas tras creación o edición: el guardado estricto del preset, la publicación best-effort de `settings-updated` y la notificación `preset-created` mantienen un contrato no transaccional. No se identificó un recorrido ordinario de pérdida de la última notificación con Main todavía operativa; si se perdiera excepcionalmente, el preset permanecería guardado y sería recuperable en el catálogo, aunque la selección automática no se reproduzca al recargar.
- Presets / selección persistida con catálogo incompleto: la reconciliación puede persistir otro preset cuando una lectura fallida deja fuera de la lista al que estaba seleccionado.
- Notificaciones renderer (Issue #353) / verificación y alcance: fixtures aislados de Electron comprueban CSS efectivo, conservación de foco, apilamiento y autocierre simultáneo de avisos de éxito y truncamiento de snapshots. No equivalen a verificar los flujos completos en ventanas reales, los anuncios de lectores de pantalla, la restauración del foco tras el fallback a alerta o la interacción con preferencias de movimiento reducido; esas comprobaciones quedan pendientes.
- Selector de idioma (Issue #365) / verificación y alcance: la comprobación en Electron con selector y preload reales usa un handler de Settings simulado; la comprobación manual confirma el funcionamiento en el flujo ordinario desde Preferences, incluida la recuperación desde un idioma desconocido, y en la selección inicial con un perfil aislado. No constituye una matriz exhaustiva de accesibilidad con lectores de pantalla. No cambian los datos de usuario persistidos ni se introducen dependencias nuevas.

- Arranque, fallos terminales y texto vigente / verificación: las pruebas unitarias cubren los abortos requeridos, READY con procesamiento inicial activo/inactivo, orden de programación y avisos, consumo funcional de catálogo, cierres auxiliares, reportes de Result/Questions, identidad del recuento, refresco de WPM, orden de resolución/inactividad, toma de ownership y fallo de presentación ordinaria y degradada. La última verificación integral de los cambios de Issues #373 y #374 registra 1851 pruebas unitarias pasadas, 4 omitidas y 0 fallos; ESLint registra 0 errores y 21 advertencias preexistentes del bundle OpenJPEG. `git diff --check` pasa.
- Arranque y terminación / comprobaciones nativas: en Windows, las pruebas de aborto requerido con procesamiento inicial activo y de fallo del listener de init de Result verifican la disposición nativa correspondiente y, para Result, el avance a preset. Los probes de los fallos terminales de Main verifican la ruta de arranque sin comandos de terminación interactiva y la solicitud de cierre interactivo aun si arroja la alerta renderer, incluida la negativa y aprobación de cierre por Task Editor. Las tres comprobaciones manuales de Issues #373 y #374 fueron satisfactorias. No se acredita entrega IPC universal, cierre garantizado ni cobertura nativa independiente de Questions o de todas las plataformas; programar el settlement antes de los avisos tampoco garantiza ejecución o paint antes de un alert bloqueante.

---

## [1.5.0] toT

### Fecha release y último commit

- Fecha: `2026-06-21`
- Último commit: `a4ae6c1985403a3024ab9328299193dc531e1720`

### Resumen de cambios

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

### Agregado

- Pipeline compartido de iconos funcionales del renderer:
  - `assets/icons/` como fuente canónica de SVGs aprobados para los controles migrados;
  - `tools/generate_renderer_icons.js` para generar el catálogo runtime;
  - `public/js/generated_icons.js` como artefacto renderer autogenerado;
  - `public/js/renderer_icons.js` como helper común para aplicar iconos a markup estático y a controles creados por JS.
- Helper compartido `saveJsonStrict(...)` en `electron/fs_storage.js` para writes JSON sin suppress/catch interno, reutilizando la serialización y la creación de parent dir del owner de storage ya existente.
- Botón iconográfico dedicado de `Reading speed test` en el toolbar de la ventana principal, integrado al mismo sistema compartido de iconos funcionales.
- Catálogo editable de tags de snapshot persistido en un archivo dedicado de config, con:
  - creación de tags personalizados por categoría;
  - gestor renderer compartido para `language` / `type` / `difficulty`;
  - soporte para orden visible persistido, `Sort A-Z` como reorder real y `Restore hidden defaults` por categoría;
  - reutilización del mismo catálogo efectivo desde el modal de save de snapshots y desde el tagging de unidades batch.
- Soporte OCR para `.jp2` dentro del flujo compartido de text extraction, con normalizador dedicado `ocr_jp2_normalization.js`, wrapper local `openjpeg_wasm_runtime.js` y bundle runtime vendorizado bajo `electron/text_extraction_platform/vendor/`.
- Superficies legales/provenance de app-doc para el runtime JP2 redistribuido y para el paquete fuente del que se tomó el artefacto vendorizado, reutilizando `public/third_party_licenses/`, `electron/link_openers.js` y `public/info/acerca_de.html`.

### Cambiado

- Packaging de release:
  - los `.zip` de Windows pasan a distribuir `INSTALL.txt` en la raíz visible del artefacto y la app bajo `toT-<version>/toT-app/`;
  - el DMG de macOS pasa a mostrar `INSTALL.txt` junto a la app y el acceso directo a `Applications`.
- Superficies funcionales migradas al sistema compartido de iconos:
  - ventana principal (`text extraction`, clipboard overwrite/append, `Text Editor`, snapshots, tareas, `Reading speed test`, presets, cronómetro, close buttons repetidos y marcador del `Floating Stopwatch`);
  - `Text Editor` y barra `find/replace`;
  - `Floating Stopwatch`;
  - `Task Editor` estático y controles generados de filas, biblioteca, comentario y apertura de destino;
  - modales batch (`planning` y `final`) e info lightbox close control.
- La acción reveal/open del reporte final batch converge en la semántica visual compartida `open-target`, en lugar de mantener una excepción separada para “reveal folder”.
- El copy de ayuda, instrucciones e i18n de `es`/`en` para snapshots y `reading speed test` deja de depender exclusivamente de referencias históricas por glyph cuando el control migrado ya se describe mejor por nombre o función.
- El modal renderer previo al guardado de snapshots reemplaza los `<select>` nativos de `language` / `type` / `difficulty` por selectores buscables con create inline, manteniendo el contrato `{ tags } | null`, los valores canónicos del catálogo compartido, la prevención de duplicados por normalización y una apertura explícita del selector solo por interacción directa del usuario.
- El catálogo efectivo de tags de snapshot deja de tratar los defaults como una lista cerrada e inmutable:
  - los tags personalizados pasan a persistirse fuera de i18n y del catálogo base;
  - ocultar un default lo remueve solo del catálogo visible y `Restore hidden defaults` lo repone al final de la categoría, conservando el orden base cuando se restauran varios;
  - el orden visible por categoría pasa a ser el mismo entre el modal de save, el gestor de tags y el tagging de unidades batch, sin reshuffles silenciosos al cambiar de idioma más adelante.
- El contrato compartido de formatos soportados pasa a incluir `.jp2` solo en la familia OCR/imagen; el picker nativo, drag/drop, prepare y route selection lo heredan desde los owners ya existentes en lugar de abrir wiring especial.
- `ocr_image_normalization.js` conserva el ownership del contrato de normalización OCR, pero delega la decodificación/materialización de `.jp2` a `ocr_jp2_normalization.js` para mantener aislada la dependencia runtime específica.
- El runtime JP2 empaquetado deja de arrastrar el árbol completo de dependencias de build del paquete npm original (`tsup`/`esbuild`/`rollup`) y pasa a redistribuir solo el artefacto runtime vendorizado más su documentación legal/provenance asociada.
- El contrato de persistencia JSON compartido deja de ser implícito:
  - `saveJson(...)` queda documentado como write best-effort para runtime/config state que puede seguir ejecutándose con el estado en memoria actualizado;
  - `saveJsonStrict(...)` pasa a ser la ruta explícita para owners donde el resultado visible debe significar write confirmado o mapping de fallo en el boundary.
- Los owners persistidos que ya no pueden publicar un falso committed state pasan a verified-write semantics:
  - `user_settings.json` para `set-language`, `set-mode-conteo`, `set-selected-preset`, `set-spellcheck-enabled` y `set-editor-font-size-px`;
  - `snapshot_tags.json` para `set-snapshot-tag-preferences`;
  - snapshots guardados bajo `config/saved_current_texts/*.json`;
  - task lists bajo `config/tasks/lists/*.json`;
  - `config/tasks/library.json` para `task-library-save` y `task-library-delete`;
  - `reading_test_pool_state.json` para `mark used`, reset explícito del pool y cleanup post-import.
- Los owners confirmados como best-effort quedan explícitos en lugar de seguir ambiguos:
  - `current_text.json` mantiene semántica restore-only para `set-current-text` / quit persistence, sin re-clasificarse como durable working document;
  - `tasks/allowed_hosts.json` sigue siendo memoria de conveniencia para `task-open-link`;
  - `reading-test-set-show-bundled-entries` mantiene semántica reread/revert best-effort: el payload exitoso describe el estado recomputado devuelto al renderer, no una confirmación de durabilidad del toggle.

### Arreglado

- Filtros del modal de entrada del `Reading speed test` (`public/js/lib/reading_test_filters_core.js`, `public/js/reading_speed_test.js`):
  - el estado enabled/disabled de cada checkbox deja de evaluarse como suma `OR` dentro de la misma categoría al probar opciones nuevas y pasa a calcularse contra combinaciones reales compatibles con las otras categorías activas;
  - casos como `language=en` + `difficulty=normal` ya no reactivan `difficulty=hard` cuando no existe ninguna entrada `en + hard` en el pool visible;
  - al refrescar el pool o cambiar la visibilidad de bundled entries, la selección renderer deja de conservar valores obsoletos invisibles y pasa a reconciliarse con el universo actual de opciones disponibles.
- Compatibilidad de tags de snapshot (`public/js/lib/snapshot_tag_catalog.js`, `electron/current_text_snapshots_main.js`):
  - la normalización de `language` deja de comportarse como catálogo cerrado durante save/load y vuelve a aceptar valores válidos ya existentes fuera del set default, como `es-cl` o `fr-CA`;
  - la carga de snapshots del texto actual ya no invalida metadata solo porque un tag permitido sea custom, desconocido para la sesión actual o ya no esté visible en el catálogo editable.
- OCR JP2 (`electron/text_extraction_platform/ocr_jp2_normalization.js`, `electron/text_extraction_platform/ocr_google_drive_route.js`):
  - un `.jp2` válido deja de caer en el fallo provider-side `ocr_conversion_failed` por `413 Request Too Large` causado por una materialización PNG local demasiado pesada para el upload OCR efectivo;
  - la normalización JP2 ahora reduce el output al shape usado realmente por OCR antes del chequeo de tamaño del provider, y la ruta OCR pasa a bloquear antes del upload cualquier imagen efectiva `>= 10 MB`, manteniendo el límite existente de `50 MB` para PDFs y otros inputs no-imagen;
  - el soporte runtime queda desacoplado del paquete npm original para evitar shipping innecesario de dependencias de build en la app empaquetada.
- Persistencia JSON local y rollback UI (`electron/settings.js`, `electron/snapshot_tag_settings.js`, `electron/tasks_main.js`, `electron/reading_test_pool*.js`, `public/renderer.js`, `public/js/presets.js`, `public/js/wpm_controls.js`, `public/js/reading_speed_test.js`):
  - cambios renderer como `modeConteo` y selección de preset dejan de quedarse en estado optimista si falla la persistencia strict y pasan a revertirse al estado visible anterior;
  - `settings-updated` y el publish derivado de snapshot tags dejan de emitirse después de un write fallido, evitando payloads renderer que aparenten persistencia confirmada cuando el archivo no se escribió;
  - el `Reading speed test` deja de continuar como si el progreso del pool hubiera quedado comprometido cuando falla `mark used` o el reset explícito del pool;
  - el import del `Reading speed test` deja de reportar éxito limpio cuando los archivos se escribieron pero falla el cleanup de `reading_test_pool_state.json`, y pasa a devolver `partialSuccess` + `warningGuidanceKey`.

### Contratos tocados

- Helper compartido de storage (`electron/fs_storage.js`):
  - `saveJson(filePath, obj)` queda definido como write best-effort con logging interno y sin throw/result de éxito;
  - `saveJsonStrict(filePath, obj)` agrega el contrato complementario de verified write: misma serialización/parent-dir, pero throw en fallo para que el caller haga catch/log/mapping en el boundary correcto.
- IPC/settings (`electron/settings.js`):
  - `set-language`, `set-mode-conteo`, `set-selected-preset`, `set-spellcheck-enabled` y `set-editor-font-size-px`: `ok: true` pasa a significar que `user_settings.json` ya fue escrito con éxito;
  - el publish `settings-updated` para esas mutaciones se emite solo después del save confirmado.
- IPC/snapshot tags (`electron/snapshot_tag_settings.js`):
  - `set-snapshot-tag-preferences`: `ok: true` pasa a significar que `snapshot_tags.json` ya fue persistido;
  - si el save falla, no se ejecuta el publish derivado hacia settings.
- IPC/tasks (`electron/tasks_main.js`, `electron/current_text_snapshots_main.js`):
  - `task-list-save`, `task-library-save` y `task-library-delete`: `ok: true` queda atado a write confirmado de `config/tasks/lists/*.json` o `config/tasks/library.json`;
  - el save de snapshots del texto actual bajo `config/saved_current_texts/*.json` conserva la misma superficie funcional, pero el resultado exitoso ya depende de `saveJsonStrict(...)`.
- IPC/reading test (`electron/reading_test_pool.js`, `electron/reading_test_pool_import.js`, `electron/reading_test_session.js`):
  - `reading-test-reset-pool` deja de reportar éxito si falla la persistencia de `reading_test_pool_state.json`;
  - `reading-test-import-pool-files` puede devolver `{ ok: true, partialSuccess: true, warningGuidanceKey }` cuando los archivos del pool sí se escribieron pero falla el cleanup post-import del state file;
  - `reading-test-set-show-bundled-entries` mantiene su semántica best-effort y no se reinterpreta como durable toggle confirmation.
- Storage deliberadamente no endurecido:
  - `config/tasks/allowed_hosts.json` y `config/current_text.json` permanecen en semántica best-effort por contrato de conveniencia / restore-only, sin cambio de formato ni de ownership visible.

---

## [1.4.1] toT

### Fecha release y último commit

- Fecha: `2026-06-07`
- Último commit: `29921a471bf8445c14d13dc0c102c09dedf5cede`

### Resumen de cambios

- La barra de menú nativa se normaliza entre plataformas: `Enlaces de interés` deja de ser una acción top-level inválida y pasa a un submenu propio, mientras macOS recupera un menú de aplicación dedicado sin mezclar el idioma del sistema con el idioma elegido dentro de toT.
- El Task Editor deja de verse como una superficie visual separada: su ventana y sus modales locales pasan a usar la misma familia de colores y el mismo chrome base que la ventana principal.
- Limpieza interna mínima: se eliminan dos residuos sin uso que solo dejaban warnings de lint en el wiring del Text Editor find y en la cobertura unitaria de `preset_modal`, sin cambiar comportamiento ni contratos.

### Cambiado

- Menú nativo (`electron/menu_builder.js`, `i18n/*/main.json`):
  - macOS deja de reutilizar el primer menú funcional de la app como menú de aplicación y vuelve a mostrar un bloque dedicado `toT` con acciones nativas `Services` / `Hide` / `Hide Others` / `Show All` / `Quit`;
  - esas etiquetas del menú de aplicación de macOS dejan de depender del idioma del sistema y pasan a resolverse desde `main.menu.mac`, siguiendo el idioma elegido por el usuario dentro de la app;
  - `Enlaces de interés` deja de insertarse como acción top-level inválida y pasa a un submenu explícito `Enlaces generales` / `General links`, manteniendo la misma acción `links_interes` y la misma superficie de contenido;
  - Windows/Linux conservan la misma estructura funcional que macOS para `¿Cómo usar la app?`, `Preferencias`, `Enlaces de interés` y `?`, con la única diferencia deliberada del menú de aplicación nativo prepend-only en Darwin.
- Task Editor (`public/task_editor.css`):
  - la ventana deja la paleta blanca/gris propia y adopta los tonos cálidos base de la app para fondo, paneles, tabla, inputs y botones;
  - los modales locales de comentario, biblioteca y guardado en biblioteca alinean backdrop, panel, bordes, sombra y estados de foco con el lenguaje visual ya usado por los modales principales;
  - la superficie mantiene el mismo scope funcional; el ajuste es deliberadamente visual y de consistencia, sin cambiar flujos ni contratos.

### Removido

- Cleanup técnico menor:
  - `electron/editor_find_main.js`: se elimina el wrapper local sin uso `rerunCurrentQueryOnCurrentText`, dejando el rerun real encapsulado solo en `editor_find_session.js`, que sigue siendo su owner funcional.
  - `test/unit/shared/preset_modal.test.js`: se elimina el helper `tick()` no utilizado, que había quedado como residuo de scaffolding de test.
  - Resultado: `npm run lint` deja de reportar los dos warnings `no-unused-vars` asociados, sin cambios de UX, IPC ni contratos de persistencia.

---

## [1.4.0] toT — Industrial

### Fecha release y último commit

- Fecha: `2026-06-04`
- Último commit: `b5ca4d7f8e2120d7ce144b9435375466feffaa03`

### Resumen de cambios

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

### Agregado

- Modal `PDF extraction options` previo a `prepare`, con:
  - selección `All pages` / `Page range`
  - validación inline del rango
  - opción para conservar el PDF local generado cuando se procesa un rango
- Paso main-owned de inspección PDF antes de `prepare`, usado para detectar que el archivo es PDF, obtener `totalPages` y bloquear de forma temprana PDFs ilegibles, corruptos o protegidos.
- Acción `Reveal saved PDF` en el modal final de aplicación cuando la extracción conserva un PDF generado por rango.
- Planificador shared `Plan batch extraction` / `Plan automatic PDF split`, con:
  - entrada por multi-selección desde picker
  - entrada por multi-file drag/drop
  - agrupación en unidades, renombre y tags por unidad
  - edición inline de ruta, rango y política `keep/delete` para inputs PDF ordinarios
  - preview de generated inputs cuando el plan corresponde a split automático de PDF pesado
- Reporte final batch / single-file-split con:
  - estados por unidad e input (`success` / `failed` / `omitted`)
  - reveal de artefactos PDF retenidos
  - acción `Copy report`
  - acción `Open snapshots folder`
- Modal dedicado `single-file heavy PDF` para los casos OCR “full source too large” y “generated range too large”.
- Helper main-owned `text_extraction_heavy_pdf_split_core.js` para detectar PDFs pesados por tamaño de origen y construir el plan de split usando `OCR_PROVIDER_LIMIT_MB = 50` y `HEAVY_SPLIT_SAFETY_FACTOR = 0.75`.
- Snapshots automáticos no interactivos por unidad desde la ejecución batch multi-unidad, con naming determinista y colisión segura bajo `config/saved_current_texts/`.
- Carpeta app-owned para PDFs retenidos explícitamente por el usuario: `app.getPath('userData')/tot-generated-pdfs/`.
- Dependencia runtime directa `pdf-lib@^1.17.1` para materializar localmente los subsets PDF usados por el modo `Page range`.
- Entrada `Enable Google OCR` / `Activar Google OCR` / `Enchufar Google OCR` en `Menú > Preferencias` para iniciar la conexión OCR desde la ventana principal sin esperar a que una extracción la requiera.
- Módulos renderer shared `text_extraction_ocr_activation_flow.js` y `text_extraction_ocr_activation.js` para centralizar la secuencia `prepare` → disclosure → `launch` y exponerla tanto al menú de preferencias como a la recuperación de extracción.
- Helpers renderer shared `RendererI18n.getUiLanguageDirection()` y `RendererI18n.resolveUserTextDirection(value)` para derivar la dirección efectiva del contenido y reutilizarla en preview, editor, presets y disclosure OCR.
- Superficie shared de pending del texto vigente, con controlador main-owned `current_text_processing_state_ipc.js`, owner renderer `current_text_runtime.js` y wiring del status shell para reflejar `updating current text`, `settling current text`, `syncing Text Editor changes` y `recalculating current-text results` sin dejar el área como ya asentada.
- Módulo renderer shared `current_text_refresh_policy.js` para clasificar refreshes del texto vigente entre `full`, `stats_display` y `time_only`, priorizar la recalculación mínima suficiente y mantener esa taxonomía fuera de `public/renderer.js`.
- Módulo renderer shared `editor_startup_presentation.js` para parsear el contexto de primer show del Text Editor, mantener bloqueada su presentación inicial y aplicar el estado real de ventana solo cuando el bootstrap base ya quedó listo.
- Helper main-owned `electron/app_temp_paths.js` para centralizar paths temporales de runtime y separar explícitamente runtime (`%TEMP%/tot-temp/`) de tests (`%TEMP%/tot-temp-test/`).
- Cobertura unitaria dedicada para activación OCR desde menú, flujo compartido y recuperación (`text_extraction_ocr_activation*.test.js`).
- Cobertura unitaria adicional para el estado `cancellation pending` y para políticas de dirección de texto en preview/editor/presets/disclosure (`text_extraction_status_ui.test.js`, `text_extraction_entry.test.js`, `text_extraction_batch_flow.test.js`, `current_text_selector_section.test.js`, `editor_text_direction_policy.test.js`, `renderer_i18n_text_direction.test.js`, `preset_modal.test.js`, `presets_description_direction.test.js`, `wpm_controls_preset_description.test.js`, `text_extraction_ocr_activation_disclosure_modal.test.js`).
- Cobertura unitaria adicional para el bootstrap single-path, el primer show diferido y la coordinación de reapertura del Text Editor (`editor_preload.test.js`, `preload.test.js`, `editor_window_lifecycle.test.js`, `reading_test_session_windows.test.js`, `editor_startup_presentation.test.js`), más ampliación de `editor_text_direction_policy.test.js` para cubrir `getCurrentText()` como arranque único, fallo bootstrap explícito y orden `config → seed inicial`.
- Cobertura unitaria adicional para la nueva política de refresh del texto vigente, el runtime derivado y los outcomes efectivos de presets/WPM (`current_text_refresh_policy.test.js`, `current_text_runtime.test.js`, `wpm_controls_refresh_outcome.test.js`), incluyendo el arranque diferido del settle bootstrap y su cancelación/once-semantics cuando el request inicial deja de ser vigente antes del kickoff.
- Cobertura manual adicional en `docs/test_suite.md` para honestidad del pending del current text al arranque y durante mutaciones runtime grandes (`EDGE-01A`, `EDGE-05A`), más cobertura unitaria de `count_core` sobre whitespace mixto en `simple` y sobre el fallback de `preciso` sin `Intl.Segmenter` (`count_core.test.js`).

### Cambiado

- El flujo de `text extraction` para PDFs deja de pasar directamente de la selección del archivo a la elección de ruta; primero resuelve opciones de páginas y luego, si corresponde, la elección `native` / `ocr`.
- La preparación de extracción para PDFs ahora conserva de forma canónica la selección de páginas y la política del artefacto generado, y esa misma intención se reutiliza después en ejecución.
- La disponibilidad de la ruta nativa para PDFs deja de evaluarse solo contra el documento completo y pasa a considerar también el rango efectivamente seleccionado.
- En modo rango, el estado de procesamiento y el contexto posterior muestran el nombre efectivo del input procesado (`*_pages_<from>_<to>.pdf`) en lugar de presentar solo el basename del PDF original.
- Los controles exclusivos del modo `Page range` en el modal PDF quedan ocultos cuando está activa la opción `All pages`.
- Las strings del modal PDF dejan de convivir con los alerts globales y pasan a su namespace dedicado `renderer.text_extraction_pdf_options`.
- El picker de `text extraction` pasa a abrir con `multiSelections` y, cuando vuelve más de un path válido, deriva al planner batch en vez de forzar el flujo single-file.
- El drag/drop de `text extraction` deja de bloquear el caso multi-file y reutiliza el mismo planner batch que la multi-selección desde picker.
- El `processing mode` de extracción amplía su estado visible: además del lock global, ahora puede transportar progreso de `unitIndex/unitCount`, `inputIndex/inputCount`, `selectedRoute` y `processingInputFileName`.
- La barra de procesamiento deja de mostrar solo “waiting + basename” en todos los casos y pasa a exponer `unidad/archivo/ruta` durante ejecución batch, manteniendo el basename efectivo como filename visible.
- Los archivos temporales locales de runtime dejan de escribirse cada uno en namespaces top-level separados de `%TEMP%` y pasan a resolverse desde un helper compartido; los PDFs retenidos siguen fuera de `%TEMP%` bajo storage persistente.
- La preparación batch para PDFs deja de hacer triage solo contra el rango actualmente elegido y puede forzar explícitamente el análisis/split del PDF fuente completo cuando el input se convierte en unidad heavy-split.
- La elección `keep/delete` de PDFs generados sigue siendo intención por corrida/planner abierto; lo que persiste entre sesiones es el artefacto retenido, no una preferencia global de usuario.
- El guardado de snapshots del texto actual amplía su misma superficie IPC para soportar saves no interactivos con `autoFileBaseName`, reutilizados ahora por la ejecución batch en vez de abrir un segundo flujo de persistencia paralelo.
- La UI principal incorpora los scripts/modales shared del planner batch, del reporte final batch y del recovery modal para PDF pesado.
- El manual/instrucciones públicas de la app incorporan el nuevo paso de opciones PDF y la posibilidad de conservar localmente el PDF generado por rango.
- La recuperación de setup OCR deja de reimplementar por su cuenta `prepare`, disclosure y `launch`, y pasa a delegar en un flujo compartido de activación que devuelve resultados estructurados y mantiene `renderer.js` como wiring de alto nivel.
- `Menú > Preferencias` deja de ofrecer solo la desconexión OCR y pasa a exponer también la activación explícita desde la misma superficie.
- Las alertas de activación OCR distinguen ahora el contexto `activar desde menú` del contexto `recuperar extracción`, con copy específico para éxito, cancelación y fallo cuando la acción nace en preferencias.
- Tras `Abort extraction`, la superficie de estado deja de desmontarse apenas cae el lock main-owned y pasa por una fase visible de `cancellation pending` con elapsed congelado, filename retenido y botón de abort oculto hasta que el modal final single-file o el reporte final batch quedan realmente resueltos.
- El guard global de acciones de la ventana principal extiende el lock de extracción para cubrir también la finalización post-aborto, incluyendo picker, drag/drop, presets, WPM y demás controles interactivos.
- El disclosure modal de activación OCR adopta `dir` efectivo de la UI y propiedades CSS lógicas (`text-align: start`, `padding-inline-start`, `margin-inline-start`) para espejar correctamente listas y acciones cuando el idioma activo es RTL.
- El preview del texto vigente deja de mantener un probador de dirección propio y pasa a reutilizar la resolución shared de `RendererI18n`, aplicando la dirección efectiva del contenido también al modo truncado/sin spoiler.
- El editor completo deja de depender de `dir="auto"` hardcodeado en HTML y recalcula la dirección del `textarea` en bootstrap, escritura local, sync externa y cambios de idioma; además, el botón `clear` del editor pasa a usar el mismo pipeline de commit del editor: siempre limpia el `textarea` local, solo sincroniza `clear` cuando `Auto` está activo y con `Auto` desactivado deja intacto el `current text` de la ventana principal.
- El arranque del Text Editor deja de combinar `editor-init-text` con un fetch paralelo y pasa a un único bootstrap renderer-owned vía `getCurrentText()`, aplicado después de resolver el `maxTextChars` efectivo del editor.
- `open-editor` deja de resembrar una ventana del Text Editor ya viva; al reabrirla ahora solo la muestra/enfoca sin tocar el borrador local, y cuando necesita crear una nueva ventana pasa por un primer show oculto con handshake `editor-first-show-state` para limpiar el loader solo después de que la presentación base quede realmente lista.
- Las descripciones de presets en main window y en `preset_modal` dejan de renderizarse como texto neutro fijo y pasan a actualizar `dir` según el contenido efectivo del campo.
- Los cambios de settings/preset en la ventana principal dejan de resolver siempre `startPreviewAndResultsUpdate(...)` como refresh genérico; ahora distinguen `full`, `stats_display` y `time_only`, de modo que cambios de idioma simple o separadores reformatean resultados sin recontar y cambios de `WPM` recalculan solo el tiempo estimado.
- La resolución de presets (`loadPresets`, `handlePresetCreated`, restore/delete) deja de limitarse a recargar el catálogo y pasa a devolver el outcome efectivo de selección (`previous/next preset`, `previous/next WPM`, `wpmChanged`) para que la UI decida el refresh mínimo correcto incluso cuando hubo fallback de preset.
- El `current text` deja de depender de updates optimistas locales del renderer y pasa a un settle lifecycle main-owned con `requestId`, placeholders explícitos, elapsed propio y bloqueo homogéneo de controles/menú tanto en startup como en clipboard, snapshots, sync del Editor de Texto y recuentos standalone disparados por cambios de modo/settings; en startup, el settle bootstrap ya no arranca inline durante la sincronización inicial, sino diferido hasta después del desbloqueo/salida del splash para evitar trabajo pesado antes de que la ventana principal quede realmente lista.
- `public/js/lib/count_core.js` deja de construir arrays completos para los caminos frecuentes de conteo y pasa a contar en streaming tanto en `simple` como en el fallback de `preciso`; el modo preciso con `Intl.Segmenter` conserva la lógica de compounds con guion, pero computa grafemas/no-whitespace y segmentación de palabras en iteraciones separadas para recortar materialización intermedia sin alterar el contrato visible.
- La extensión Chrome `reading-time` alinea su path de conteo con la optimización aplicable del algoritmo nuevo de Desktop para texto ya normalizado: evita re-normalizar y deja de usar `split(/\s+/)` en el umbral mínimo del overlay sin cambiar la semántica visible de la selección.
- La taxonomía de alerts renderer deja de mezclar avisos de ventana principal, extracción, editor, snapshots, reading test, modal de presets, presets y extensión bajo owners globales; el contrato i18n activo pasa a agruparlos por superficie funcional y el runtime deja de referenciar las rutas legacy `renderer.alerts.*`, `renderer.editor_alerts.*` y `renderer.preset_alerts.*`.

### Arreglado

- Un rango elegido en el modal PDF deja de degradar silenciosamente a procesamiento del PDF completo por pérdida del estado en el puente `prepare`.
- Una extracción abortada durante la fase local previa a la ruta deja de poder continuar bajo el lock de procesamiento de una extracción posterior.
- Si falla la limpieza del directorio temporal después de un fallo de materialización del subset PDF, ese fallo secundario deja diagnóstico técnico en vez de quedar completamente silencioso.
- El modal final de aplicación deja de mostrar un bloque vacío para PDFs guardados cuando no existe ningún artefacto retenido.
- Un OCR sobre PDF cuyo source completo supera el límite del proveedor deja de caer directamente en error runtime y pasa por una recuperación explícita hacia `volver a páginas` / `usar nativa` / `split automático`.
- Un OCR cuyo subset PDF por rango queda demasiado grande deja de intentar continuar con upload inválido y pasa a una recuperación explícita que también puede revelar el artefacto retenido si existe.
- Las copias temporales de app-docs/licencias y otros artefactos locales de runtime dejan de quedar sueltos directamente bajo `%TEMP%`, y el cierre normal de la app intenta limpiar el root temporal app-owned completo.
- La ejecución batch deja de depender de diálogos nativos manuales para guardar snapshots por unidad y evita colisiones sobre nombres repetidos mediante sufijos deterministas (`_2`, `_3`, ...).
- El botón `clear` del Text Editor deja de quedar desacoplado del modo `Auto`: ahora, cuando `Auto` está activo, limpia el `textarea` local y sincroniza `clear` con main; con `Auto` desactivado, la limpieza sigue siendo solo local.
- El pipeline `paste`/`drop` del Text Editor deja de aplicar siempre el `current text`: ahora conserva la inserción local/nativa como owner del cambio y solo sincroniza con main cuando `Auto` está activo.
- Rechazar el disclosure de activación OCR desde `Menú > Preferencias` o desde la recuperación de extracción deja de disparar avisos de fallo genéricos y pasa a tratarse como cancelación explícita del usuario.
- La activación OCR lanzada desde preferencias deja de colapsar fallos heterogéneos en un mensaje único y pasa a distinguir credenciales ausentes/inválidas, token inválido, falta de conectividad, cuota/rate limit y cancelación del OAuth.
- Si la recuperación automática no dispone de los bridges IPC de activación OCR, deja de consumir el flujo como fallo manejado y vuelve al fallback no recuperado en vez de mostrar diagnóstico engañoso.
- Abortar una extracción deja de desbloquear prematuramente la main window antes de que el flujo single-file o batch termine de cerrar su UI final; además, la notificación al usuario ahora distingue `cancelación solicitada` de `cancelación completada`.
- El disclosure de activación OCR, el preview del texto vigente y las descripciones de presets dejan de presentar dirección/alineación inconsistente cuando el contenido del usuario o la UI efectiva trabajan en RTL o bidi mixto.
- El Text Editor deja de poder aplicar el seed inicial por dos rutas de bootstrap distintas o de sobrescribir el `textarea` local al reabrirse desde `open-editor`; el arranque inicial ahora ocurre una sola vez desde `getCurrentText()` y una ventana ya viva conserva su draft no sincronizado.
- Si el `maxTextChars` efectivo del editor difiere del fallback renderer, el seed inicial deja de poder aplicarse contra el límite por defecto antes de que llegue la configuración real.
- La apertura del Text Editor desde la ventana principal, incluida la variante oculta/maximizada que reutiliza `reading test`, deja de poder quedar con loader colgado, ventana intermedia o cierre silencioso cuando el bootstrap base no termina a tiempo; ahora el primer show usa generación explícita, fallo reportado y timeout productizado de `60s` con aviso diferenciado para timeout vs. fallo de arranque.
- El `Replace` del find del Text Editor deja de poder perder la coincidencia activa al re-sincronizar el query y deriva en dos fallos visibles del flujo single-step: reemplazar una ocurrencia posterior a la enfocada o caer en un no-op sobre coincidencias no iniciales; ahora el refresh conserva la coincidencia vigente y el replace se aplica sobre el match literal correcto, dejando además de depender de la selección nativa incidental del `<textarea>`.
- Ajustar `WPM`, cambiar separadores numéricos del idioma activo o resolver un fallback de preset deja de disparar recuentos completos redundantes del texto vigente y rerenders innecesarios del preview cuando bastaba reutilizar `currentTextStats` para refrescar tiempo o formato visible; cuando el cambio sí obliga a un recount standalone, la UI ya no aparenta estado asentado antes de que ese recálculo termine o degrade explícitamente.
- Los refreshes `stats_display` / `time_only` que llegan mientras hay una derivación standalone o un settle pendiente dejan de perderse o filtrarse sobre una corrida posterior de otro texto; ahora quedan acotados a la secuencia activa y no contaminan un `current text` más nuevo.
- Un arranque con current text grande, una mutación runtime superpuesta o un sync tardío del Editor de Texto dejan de poder mostrar resultados “finales” viejos o desbloquear interacciones antes de tiempo; solo la última corrida autoritativa puede resolver el pending del texto vigente, y el settle bootstrap ya no se dispara prematuramente antes de que el renderer abandone el bloqueo inicial.
- El conteo `simple` sobre whitespace mixto y el fallback de `preciso` sin `Intl.Segmenter` dejan de depender de recorridos inconsistentes para caracteres/palabras; ahora preservan explícitamente la semántica esperada de whitespace JS y de grafemas visibles sin inflar trabajo intermedio.
- Editor de Tareas: descartar cambios no guardados al abrir/cargar otra tarea deja de dejar la nueva tarea en un estado donde algunos inputs visibles no aceptaban escritura hasta cambiar de ventana y volver.

### Migración

- Sin acción manual obligatoria.
- Si el usuario elige conservar un PDF generado por rango, ese archivo pasa a quedar guardado bajo `app.getPath('userData')/tot-generated-pdfs/`.
- Si una ejecución batch multi-unidad produce snapshots automáticos, esos JSON también quedan bajo `config/saved_current_texts/`; no reemplazan snapshots previos con el mismo basename.

### Contratos tocados

- Preload `window.electronAPI`:
  - agrega `inspectTextExtractionSelectedFile(payload)` → `ipcRenderer.invoke('text-extraction-inspect-selected-file', payload)`
  - agrega `revealTextExtractionGeneratedPdf(payload)` → `ipcRenderer.invoke('text-extraction-reveal-generated-pdf', payload)`
  - agrega `enterTextExtractionProcessingSession(payload)` → `ipcRenderer.invoke('text-extraction-enter-processing-session', payload)`
  - agrega `updateTextExtractionProcessingSession(payload)` → `ipcRenderer.invoke('text-extraction-update-processing-session', payload)`
  - agrega `exitTextExtractionProcessingSession(payload)` → `ipcRenderer.invoke('text-extraction-exit-processing-session', payload)`
  - agrega `openCurrentTextSnapshotsFolder()` → `ipcRenderer.invoke('current-text-snapshot-open-folder')`
  - agrega `getCurrentTextProcessingState()` → `ipcRenderer.invoke('current-text-processing-get-state')`
  - agrega `resolveCurrentTextProcessing(payload)` → `ipcRenderer.invoke('current-text-processing-resolve', payload)`
  - agrega `onCurrentTextProcessingStateChanged(cb)` ← evento `current-text-processing-state-changed`
  - agrega `onEditorFirstShowState(cb)` ← evento `editor-first-show-state`
  - remueve `onInitText(cb)` ← evento `editor-init-text`
  - `onCurrentTextUpdated(cb)` deja de emitir solo `text:string` y pasa a entregar `{ text, requestId, meta }`
- Preload `window.editorAPI`:
  - agrega `reportBasePresentationState(payload)` → `ipcRenderer.send('editor-report-base-presentation-state', payload)`
- Preload `window.taskEditorAPI`:
  - agrega `setDirtyState(dirty:boolean)` → `ipcRenderer.send('task-editor-dirty-state', { dirty })`
- IPC renderer ↔ main:
  - nuevo canal `text-extraction-inspect-selected-file`
  - nuevo canal `text-extraction-reveal-generated-pdf`
  - nuevos canales `text-extraction-enter-processing-session`, `text-extraction-update-processing-session` y `text-extraction-exit-processing-session`
  - nuevo canal `current-text-snapshot-open-folder`
  - nuevos canales `current-text-processing-get-state` y `current-text-processing-resolve`
  - nuevo evento `current-text-processing-state-changed`
  - nuevo canal `editor-report-base-presentation-state`
  - nuevo evento `editor-first-show-state`
  - el evento interno main → editor `editor-replace-request` amplía su payload con `activeMatchOrdinal:number` para que `Replace` del find del Text Editor apunte a la coincidencia activa explícita durante el re-sync del query
  - se remueve `editor-init-text` del contrato activo de arranque del Text Editor; `editor-text-updated` queda como único push main → editor post-bootstrap
  - `current-text-updated` y `editor-text-updated` pasan a transportar payload objeto con `{ text, requestId, meta }`
  - `text-extraction-open-picker` puede devolver `filePaths[]` además de `filePath` cuando el picker vuelve múltiples archivos válidos
  - nuevo canal `task-editor-dirty-state`
  - `open-editor` puede devolver `launchDisposition: 'first-show-pending' | 'reused-visible'` cuando la apertura fue aceptada
  - `open-task-editor` puede devolver `code: 'CONFIRM_DENIED'` cuando el usuario cancela el descarte nativo de cambios no guardados del Editor de Tareas ya abierto
- `set-current-text`:
  - deja de aceptar payload string; el shape canónico requerido pasa a ser `{ text, meta }`
  - la respuesta puede incluir `requestId:number|null` además de `ok`, `truncated`, `length` y `text`
- Preload `window.electronAPI.setCurrentText(payload)` y `window.editorAPI.setCurrentText(payload)`:
  - el argumento activo/documentado deja de ser genérico y pasa a requerir el payload canónico `{ text, meta }`
- `text-extraction-prepare-selected-file`:
  - el payload acepta `pdfPageSelection`, `generatedPdfArtifactPolicy`, `planningMode` y `forceHeavySplitFullSource`
  - la respuesta preparada puede incluir `planningMode`, `forceHeavySplitFullSource`, `pdfPageSelection`, `generatedPdfArtifactPolicy` y `processingInputFileName` canonizados
  - `routeMetadata` puede ampliar su shape con `sourceFileSizeBytes`, `sourceFileSizeMB`, `pdfTotalPages`, `ocrProviderLimitBytes`, `heavySplitEligible` y `heavySplitPreview`
- `text-extraction-execute-prepared`:
  - el payload acepta `processingContext`, `reuseActiveProcessingLock` y `heavySplitFailurePolicy`
  - el resultado puede incluir `generatedPdfArtifact` cuando la ejecución usa un PDF materializado por rango
  - el resultado puede incluir `heavySplitExecution.generatedInputs[]` cuando la ejecución resuelve un heavy split OCR como secuencia de child PDFs
- `current-text-snapshot-save`:
  - el payload acepta `nonInteractive:boolean` y `autoFileBaseName:string`
- I18n renderer:
  - nuevo namespace `renderer.text_extraction_pdf_options.*` para título, copy, labels, botones, `close_aria` y validación inline del modal PDF
  - nuevos namespaces `renderer.text_extraction.batch_plan.*`, `renderer.text_extraction.batch_report.*` y `renderer.text_extraction.single_file_heavy.*`
  - nuevas strings `renderer.main.processing.text_extraction_unit_progress`, `text_extraction_input_progress`, `text_extraction_route_native` y `text_extraction_route_ocr`
  - nuevas strings `renderer.main.results.value_pending`, `renderer.main.results.value_unavailable`
  - nuevas strings `renderer.main.processing.current_text_waiting`, `current_text_waiting_startup`, `current_text_waiting_editor`, `current_text_recount_waiting` y `current_text_elapsed`
  - el contrato activo de alerts del renderer deja de usar `renderer.alerts.*`, `renderer.editor_alerts.*` y `renderer.preset_alerts.*` como owners globales y redistribuye esas keys bajo `renderer.main.alerts.*`, `renderer.text_extraction.alerts.*`, `renderer.editor.alerts.*`, `renderer.snapshots.alerts.*`, `renderer.reading_test.alerts.*`, `renderer.modal_preset.alerts.*`, `renderer.presets.alerts.*` y `renderer.browser_extension.alerts.*`
  - nuevas strings `renderer.main.alerts.current_text_processing_locked` y `renderer.main.alerts.current_text_recount_locked`
  - nuevas strings `renderer.editor.alerts.start_failed` y `renderer.editor.alerts.start_timeout`
- Storage / filesystem:
  - el runtime temp app-owned se centraliza bajo `os.tmpdir()/tot-temp/`
  - los subsets temporales en política `delete` se materializan bajo `os.tmpdir()/tot-temp/generated-pdf-subsets/`
  - los temporales de normalización OCR y las copias temporales de app-docs/licencias también quedan bajo `os.tmpdir()/tot-temp/`
  - los subsets retenidos en política `keep` se guardan bajo `app.getPath('userData')/tot-generated-pdfs/`
  - los temporales de tests usan un root separado `os.tmpdir()/tot-temp-test/`
  - los snapshots batch auto-creados reutilizan `config/saved_current_texts/` con nombres normalizados y colisión segura

---

## [1.3.0] toT — Internacional

### Fecha release y último commit

- Fecha: `2026-05-06`
- Último commit: `eaacf3227c40202091b1d7b030143b39e597814b`

### Resumen de cambios

- La app amplía su superficie multiidioma de `7` idiomas raíz a `30`, y ese catálogo pasa a reflejarse también en etiquetas de snapshots, dirección RTL y formateo numérico de ventanas auxiliares.
- El corrector ortográfico deja de depender de una tabla corta de equivalencias y pasa a resolverse contra los diccionarios que Electron reporta realmente disponibles, exponiendo además su disponibilidad efectiva hacia el editor.
- La ventana principal suma una entrada fija para la extensión del navegador, reordena parte de sus controles compactos y cambia la forma de renderizar el preview del texto actual para manejar mejor bidi/RTL.
- La superficie histórica `import/extract` queda consolidada como `text extraction` en UI, preload, IPC y storage relacionado.
- El editor de tareas deja de ser una ventana fija y pasa a admitir `resize` / maximizado con persistencia de estado válida entre sesiones.
- El editor de tareas elimina el campo/columna `Tipo` de su UI, estado runtime, persistencia de filas y traducciones propias.
- La entrada del reading speed test deja de tratar los starter files integrados como siempre visibles: ahora expone una preferencia persistida para mostrarlos/ocultarlos, recalcula elegibilidad sobre el subconjunto visible y distingue explícitamente el caso “pool visible vacío por integrados ocultos” del agotamiento real del pool.
- La ayuda contextual deja de quedar acotada a `7` tips y pasa a un catálogo unificado de `54`.

### Agregado

- Soporte shipped para `ar`, `ay`, `bn`, `ca`, `eu`, `fa`, `gn`, `hi`, `ht`, `id`, `ja`, `ko`, `mi`, `pcm`, `qu`, `ru`, `sv`, `tr`, `ur`, `vi`, `zh-Hans`, `zh-Hant` y `zu`, elevando el catálogo raíz total a `30` idiomas.
- Modal in-app `Browser extension` en la ventana principal, con CTA dedicado al Chrome Web Store y textos propios en i18n.
- Persistencia dedicada del estado del editor de tareas en `config/tasks/task_editor_state.json`, con `reduced` + `maximized`.
- Campo derivado `spellcheckAvailable` en la superficie de settings consumida por renderers para distinguir preferencia guardada de disponibilidad real del diccionario.
- Catálogo de ayuda ampliado a `54` tips shipped en la ventana principal.
- Preferencia persistida `showBundledEntries` en `config/reading_test_pool_state.json`, junto con un toggle `Show built-in test files` en la entrada del reading speed test y el estado vacío explícito `visible_empty_bundled_hidden` para esa superficie.

### Cambiado

- Selector inicial de idioma, editor, editor de tareas, ventana flotante y ventanas `reading_test_questions` / `reading_test_result` quedan alineados con el catálogo multiidioma expandido, incluyendo `lang`, dirección RTL efectiva y formateo numérico localizado donde corresponde.
- Las etiquetas de snapshots dejan de quedar limitadas al catálogo corto anterior y pasan a cubrir todos los idiomas raíz shipped actuales.
- La UI principal adopta `text extraction` como terminología única para botón principal, drag/drop, barra de procesamiento, route choice, apply modal, disclosure OCR, alerts y estados de aborto.
- La UI principal agrega una entrada fija para la extensión del navegador en el cluster de branding, con modal propio dentro de la app y apertura al Chrome Web Store mediante la allowlist actual de enlaces externos.
- El preview del texto actual deja de renderizarse como una sola cadena concatenada y pasa a componerse con fragmentos aislados (`bdi` + separadores estáticos), derivando la dirección visible del preview para evitar artefactos bidi/RTL en el truncado.
- La barra de estado de extracción en la ventana principal pasa a mostrar copy dependiente de la ruta (`native` / `ocr`) y tiempo transcurrido vivo mientras el procesamiento está activo.
- La botonera compacta de la ventana principal cambia de forma visible: presets `nuevo/editar/eliminar/restaurar`, ayuda y toggle VF adoptan glyphs compactos; además `editar` / `eliminar preset` pasan a deshabilitarse cuando no hay selección vigente.
- La entrada del reading speed test reorganiza su toolbar: el conteo elegible se separa en label/valor, `Restablecer pool` pasa a botón compacto y se agregan tooltips específicos a `obtener más archivos`, importar y acciones de inicio.
- La entrada del reading speed test agrega el checkbox persistido `Show built-in test files`, mantiene `poolExhausted` con semántica de agotamiento real del pool completo y recalcula conteos, warnings y random-start solo contra las entradas visibles después de aplicar esa preferencia.
- El reading speed test deja de colapsar todos los vacíos del pool en el mismo warning: si quedan starter files bundled sin usar pero ocultos por preferencia, la UI muestra un mensaje específico y el start renderer/main devuelve guidance diferenciada en lugar de reutilizar el caso genérico de `pool exhausted`.
- La ventana del editor aplica `dir="auto"` al `textarea`, sincroniza atributos de idioma de ventana y deja de tratar spellcheck como simple preferencia booleana: ahora refleja también si el idioma activo tiene diccionario compatible en el runtime actual.
- El editor de tareas deja de abrir como ventana fija: ahora permite `resize`, `maximize`, restaura estado reducido/maximizado y solo reaplica bounds persistidos cuando siguen siendo válidos.
- El editor de tareas elimina la columna/campo `Tipo`: la tabla, el estado renderer, la normalización main-owned, la persistencia de listas/biblioteca y las traducciones del propio editor dejan de transportar ese dato, sin agregar migraciones ni ramas especiales de compatibilidad.
- El editor de tareas deja de usar labels textuales largos en sus acciones de fila/biblioteca y pasa a iconografía compacta (`↗️`, `📥`, `💬`, `↑`, `↓`, `🗑`, `💾`) con `title` / `aria-label`.
- La ventana `Find/Replace` del editor pasa a ser transparente y deja de depender de texto visible en sus controles `prev/next/close`, apoyándose en tooltips/aria para esa micro-UI.
- Las ventanas `reading_test_questions` y `reading_test_result` pasan a renderizar porcentajes, enteros y resúmenes con separadores del locale efectivo, manteniendo los valores invariantes aislados para evitar mezclas bidi.
- La ayuda contextual deja de concentrarse en `renderer.main.tips.results_help.tip1..tip7` y pasa a un catálogo único `renderer.tips.tip1..tip54`, cubriendo también privacidad local-first, OCR, snapshots, tareas, spellcheck, editor, pool del reading speed test y extensión del navegador.

### Arreglado

- La resolución de spellcheck para tags regionales y familias chinas deja de depender de fallback ambiguo: `es-cl` se resuelve por preferencia regional explícita, `zh-Hans` / `zh-Hant` se resuelven por familia/script, y los idiomas sin diccionario compatible quedan marcados como no disponibles en vez de caer silenciosamente en otro idioma.
- Las ventanas auxiliares del reading speed test dejan de mezclar dirección de texto o formato numérico del locale por defecto del runtime y pasan a respetar el idioma/configuración efectiva del usuario.
- La reapertura del editor de tareas evita geometrías inválidas o fuera de pantalla al validar bounds persistidos contra los displays disponibles.
- El preview del texto actual deja de exponer separadores `... | ...` y fragmentos truncados con dirección implícita que podían romper la lectura visual en textos RTL o mixtos.
- El checkbox `Show built-in test files` del reading speed test deja de revertirse visualmente al intentar desmarcarlo: la UI conserva el valor elegido mientras persiste la preferencia y solo hace rollback si la actualización main-owned falla.

### Removido

- Editor de tareas: desaparece el concepto `Tipo` / `Type` en runtime. La tabla ya no muestra esa columna, las filas de tareas/biblioteca ya no persisten ese campo y `renderer.tasks.columns.tipo` sale de los bundles activos del renderer.

### Migración

- Sin acción manual obligatoria.
- Persistencia de ventana del editor de tareas: `config/tasks/task_editor_position.json` deja de ser la fuente de verdad. La app pasa a escribir/leer `config/tasks/task_editor_state.json` con shape `{ maximized, reduced }`; tras actualizar, el editor de tareas puede abrir una vez con geometría por defecto antes de regrabar su estado nuevo.
- Persistencia de extracción/OCR: `config/import_extract_state.json` deja de ser el archivo observado por la app actual; el estado equivalente pasa a `config/text_extraction_state.json`.

### Contratos tocados

- Preload `window.electronAPI`:
  - `openImportExtractPicker()` → `openTextExtractionPicker()`
  - `checkImportExtractPreconditions()` → `checkTextExtractionPreconditions()`
  - `prepareImportExtractOcrActivation()` → `prepareTextExtractionOcrActivation()`
  - `launchImportExtractOcrActivation()` → `launchTextExtractionOcrActivation()`
  - `disconnectImportExtractOcr(payload)` → `disconnectTextExtractionOcr(payload)`
  - `prepareImportExtractSelectedFile(payload)` → `prepareTextExtractionSelectedFile(payload)`
  - `executePreparedImportExtract(payload)` → `executePreparedTextExtraction(payload)`
  - `getImportExtractProcessingMode()` → `getTextExtractionProcessingMode()`
  - `requestImportExtractAbort(payload)` → `requestTextExtractionAbort(payload)`
  - `onImportExtractProcessingModeChanged(cb)` → `onTextExtractionProcessingModeChanged(cb)`
  - `notifyNoSelectionEdit()` sale de la superficie preload actual.
- IPC renderer ↔ main:
  - la familia de canales `import-extract-*` se renombra a `text-extraction-*`, incluyendo apertura de picker, chequeo de precondiciones, activación/desconexión OCR, preparación, ejecución, estado de processing mode y request de aborto.
- App-doc keys / licencias públicas:
  - la familia `license-import-extract-*` / `notice-import-extract-*` se renombra a `license-text-extraction-*` / `notice-text-extraction-*`.
- Storage:
  - `config/tasks/task_editor_position.json` deja de ser el archivo observado por la app actual.
  - nuevo archivo observado: `config/tasks/task_editor_state.json`.
  - `config/tasks/lists/**/*.json`: las filas del editor de tareas pasan de `{ texto, tiempoSeconds, percentComplete, tipo, enlace, comentario, snapshotRelPath? }` a `{ texto, tiempoSeconds, percentComplete, enlace, comentario, snapshotRelPath? }`.
  - `config/tasks/library.json`: las filas persistidas pasan de `{ texto, tiempoSeconds, tipo, enlace, comentario?, snapshotRelPath? }` a `{ texto, tiempoSeconds, enlace, comentario?, snapshotRelPath? }`.
  - `config/import_extract_state.json` deja de ser el archivo observado por la app actual.
  - nuevo archivo observado: `config/text_extraction_state.json`.
  - `config/reading_test_pool_state.json` amplía su shape con el booleano top-level `showBundledEntries`, preservado junto con `entries[*].used` y `entries[*].managedBundledHash`.
- Settings payload hacia renderer:
  - `get-settings` y `settings-updated` pueden incluir el booleano derivado `spellcheckAvailable`.
  - `spellcheckAvailable` no se persiste en `user_settings.json`; se calcula por runtime a partir de idioma activo + diccionarios disponibles.
- Reading speed test entry flow:
  - `reading-test-get-entry-data` amplía su payload con `showBundledEntries:boolean` y `entryEmptyState:'none'|'pool_exhausted'|'visible_empty_bundled_hidden'`; `entries` pasa a representar solo las entradas visibles tras aplicar la preferencia bundled actual, mientras `poolExhausted` conserva semántica informativa sobre el pool completo.
  - nuevo IPC `reading-test-set-show-bundled-entries(boolean)` para persistir la preferencia y devolver la misma shape recomputada del entry flow.
  - preload `window.electronAPI` agrega `setReadingTestShowBundledEntries(value)` como wrapper de ese IPC compatible hacia renderer.

---

## [1.2.0] toT - Coffee table

### Fecha release y último commit

- Fecha: `2026-04-22`
- Último commit: `ef976e9dbf554113b164b1d7a3352d2d9815b5c7`

### Resumen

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

### Agregado

- `electron/import_extract_platform/ocr_google_drive_secure_oauth.js` (nuevo): helper propio de activación OAuth desktop segura para Google OCR; reutiliza el cliente OAuth desktop ya empaquetado, abre el navegador del sistema, levanta callback loopback efímero, genera `state` por transacción y aplica PKCE (`code_verifier` + `code_challenge` S256) antes del intercambio del código.
- `test/unit/electron/ocr_google_drive_secure_oauth.test.js` (nuevo): cobertura dirigida del helper nuevo, incluyendo ruta exitosa con `state` + PKCE, rechazo por `state` inválido, normalización del host loopback IPv6 y timeout cuando no llega callback.
- `build-resources/after-all-artifact-build.js` (nuevo): hook post-build de `electron-builder` que reempaqueta los artefactos `.zip` ya construidos bajo una carpeta raíz `toT-<version>/`.
- `electron/reading_test_result_preload.js` y `public/reading_test_result.html` / `public/reading_test_result.css` / `public/reading_test_result.js` (nuevos): ventana dedicada de resultado del reading speed test; bufferiza el payload init desde main, muestra `WPM` medidos junto con tiempo transcurrido y conteo de palabras, y exige `Continue` explícito antes de reanudar el flujo.
- `public/js/editor_ui.js`, `public/js/editor_engine.js` y `public/js/lib/editor_maximized_layout_core.js` (nuevos): separación explícita entre owner UI/layout del editor, owner de mutación/sync del `textarea` y core puro del layout maximizado con gutters arrastrables.
- `test/unit/electron/reading_test_session_flow.test.js`, `test/unit/shared/editor_engine_commit_policy.test.js` y `test/unit/shared/editor_ui_margin_persistence.test.js` (nuevos): cobertura dirigida del arranque armado del reading test, del commit policy de `Replace All` y de la persistencia del ancho preferido del editor maximizado.
- `website/public/terms/index.html`, `website/public/es/terms/index.html` y `website/public/en/terms/index.html` (nuevos): rutas públicas de Términos de servicio con redirección neutral `/terms/` y páginas dedicadas ES/EN.

### Cambiado

- Branding/support links:
  - `public/index.html`, `public/style.css` y `public/js/main_logo_links.js`: el link fijo de sponsorship de la ventana principal deja Patreon y pasa a Ko-fi, preservando el layout compacto existente con IDs/classes/keys renombrados a la nueva plataforma.
  - `electron/link_openers.js`: la allowlist fija de `open-external-url` deja de contemplar Patreon y pasa a permitir `ko-fi.com` / `www.ko-fi.com` para esa superficie de branding.
  - `i18n/*/renderer.json`: la key tooltip `renderer.main.tooltips.cibersino_patreon` se reemplaza por `renderer.main.tooltips.cibersino_kofi` en los bundles root y en el overlay `es-cl`.
  - `website/public/es/index.html`, `website/public/en/index.html` y `website/public/assets/social/`: el bloque público “support/follow” del sitio también deja Patreon y pasa a Ko-fi, con CTA visible y asset social actualizado.
  - `docs/tree_folders_files.md`: se actualiza la documentación viva para reflejar Ko-fi como plataforma vigente de sponsorship y los nuevos assets `public/assets/kofi_symbol.png` y `website/public/assets/social/kofi_symbol.png`.
- `electron/import_extract_platform/import_extract_ocr_activation_ipc.js`:
  - `import-extract-launch-ocr-activation` deja de invocar `authenticate(...)` de `@google-cloud/local-auth` y pasa a delegar en el helper propio `authenticateGoogleLoopback(...)`.
  - el flujo mantiene la persistencia cifrada del token y la validación posterior ya existentes, pero ahora el navegador del sistema recibe una URL OAuth generada por el repo con `access_type=offline`, `prompt=consent`, `state` y PKCE.
- `electron/import_extract_platform/ocr_google_drive_oauth_client.js`:
  - los helpers compartidos OAuth dejan de servir solo a runtime/disconnect y pasan también a centralizar la extracción de la raíz válida de `credentials.json`, la resolución del redirect canónico y la construcción del cliente OAuth2 a partir de credenciales ya validadas.
- Runtime/legal:
  - `package.json` y `package-lock.json`: se elimina `@google-cloud/local-auth` como dependencia runtime directa/transitiva del producto actual.
  - `public/info/acerca_de.html`, `electron/link_openers.js` y `public/third_party_licenses/`: `Acerca de` deja de enumerar `@google-cloud/local-auth` como componente redistribuido, desaparece el docKey `license-import-extract-google-auth` y se elimina la licencia pública repo-managed asociada al helper retirado.
- Packaging/runtime:
  - `package.json`: `electron-builder` deja de usar `asarUnpack` amplio sobre `node_modules/sharp/**/*` y `node_modules/@img/**/*`; el release pasa a declarar solo los runtimes nativos de `sharp` por plataforma (`@img/sharp-win32-x64`, `@img/sharp-darwin-x64`, `@img/sharp-darwin-arm64`, `@img/sharp-linux-x64`) como contenido fuera de `app.asar`.
  - `package.json`: `asar.smartUnpack` se fija en `false` para evitar que la heurística automática marque módulos completos como unpacked por archivos binarios/metadata incidentales no ejecutables.
  - `package.json`: el packaging registra `afterAllArtifactBuild` para postprocesar los `.zip` distribuidos y envolver su contenido final bajo una carpeta raíz versionada `toT-<version>/`, sin cambiar el layout interno producido en `win-unpacked`.
- Ventana principal / selector del texto vigente:
  - `public/renderer.js`: deja de seguir absorbiendo detalles locales del selector del texto vigente y conserva solo el rol de orquestador; el título, el preview, el toolbar local y su lock state pasan a quedar compuestos por un owner específico del renderer.
  - `public/js/current_text_selector_section.js` (nuevo): asume el ownership UI completo de la sección del texto vigente en la ventana principal.
  - `public/index.html` y `public/style.css`: el toolbar del selector agrega un checkbox `Spoiler`, marcado por defecto, a la derecha de `Reading speed test`.
  - `public/js/current_text_selector_section.js`: el preview largo conserva el contrato actual basado en `AppConstants` cuando `Spoiler` está marcado y, cuando se desmarca, oculta el tramo final, elimina `... | ...` y reasigna `PREVIEW_END_CHARS` al tramo inicial visible, devolviendo ahora un truncado explícito `start...`.
  - i18n renderer (`arn`, `de`, `en`, `es`, `fr`, `it`, `pt`): nueva key `renderer.main.reading_tools.preview_spoiler`.
- Reading speed test / flujo guiado:
  - `electron/reading_test_session_flow.js`, `electron/reading_test_session_windows.js`, `electron/editor_preload.js`, `public/editor.html` y `public/editor.css`: desaparece la cuenta regresiva renderer-owned previa al inicio; la sesión pasa a un estado `arming` con overlay estático en el editor, `Play` de la ventana flotante inicia realmente la medición y `Stop/Reset` cancela.
  - `electron/reading_test_session_flow.js`, `electron/reading_test_result_preload.js` y `public/reading_test_result.*`: al finalizar la lectura, el flujo inserta una ventana/modal de resultado con `WPM` medidos, tiempo transcurrido y conteo de palabras antes de las preguntas opcionales y del handoff al modal de presets.
  - `electron/reading_test_session_flow.js`: el pool deja de marcar `used` al abrir la sesión y pasa a comprometer el consumo solo cuando el usuario pulsa `Play` desde `arming`; si el inicio falla después de ese punto, se hace rollback explícito.
  - `public/js/reading_speed_test.js`: la confirmación de sobrescritura al arrancar desde el pool queda acotada a los casos en que ya existe current text; con current text vacío, el flujo evita esa confirmación redundante.
- Editor manual:
  - `public/editor.js`: reduce su rol a bootstrap/orquestación y delega UI + layout a `public/js/editor_ui.js` y sync/mutaciones a `public/js/editor_engine.js`.
  - `public/editor.html`, `public/editor.css`, `electron/editor_state.js`, `electron/editor_preload.js` y `electron/main.js`: cuando el editor está maximizado, el `textarea` deja de ocupar todo el ancho de la ventana y pasa a un layout centrado con gutters simétricos arrastrables; el ancho preferido se persiste como `maximizedTextWidthPx` y se reaplica por IPC al abrir/maximizar/restaurar.
  - `public/editor.html`, `public/js/editor_ui.js` e i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): la barra inferior agrega un indicador vivo de progreso de lectura (`0..100%`) calculado sobre el scroll real del `textarea`.
  - `electron/editor_find_main.js`, `electron/editor_find_session.js`, `public/editor_find.js`, `public/js/editor_engine.js` y `test/unit/shared/editor_engine_commit_policy.test.js`: `Replace All` deja de ser una feature del small-document path y pasa a estar disponible en todo el rango admitido por `MAX_TEXT_CHARS`; el threshold pequeño solo decide el mecanismo de commit (`native whole-value` vs `hidden full replace`) una vez calculado el texto final.
- Web/docs/legal:
  - `PRIVACY.md`, `website/public/*/app-privacy/*.html` y `README.md`: la postura pública se reescribe para describir de forma más precisa el modelo local-first, la comprobación de updates, la integración opcional de Google OCR, la protección local del token y los canales de contacto/soporte.
  - `website/public/es/index.html`, `website/public/en/index.html`, `website/public/download-resolver.js` y `website/public/styles.css`: el CTA de descarga mantiene la resolución automática del asset estable, pero ahora abre además un modal post-click con instrucciones de instalación/extracción específicas por plataforma y copy de soporte hacia Ko-fi.
  - `website/public/es/index.html`, `website/public/en/index.html`, `website/public/es/terms/index.html`, `website/public/en/terms/index.html` y `website/public/terms/index.html`: el sitio agrega acceso visible a `Terms of Service` y rutas neutrales ES/EN alineadas con las páginas de privacidad ya existentes.
- Documentación viva:
  - `docs/tree_folders_files.md`: se actualiza para reflejar que la activación OCR ya no usa `local-auth`, para registrar el nuevo helper propio `ocr_google_drive_secure_oauth.js` y para documentar el hook de packaging que reenvuelve los `.zip` distribuidos bajo `toT-<version>/`.
  - `docs/tree_folders_files.md`: se amplía también para registrar `public/js/current_text_selector_section.js` como owner UI del selector del texto vigente y del nuevo toggle `Spoiler`.
  - `docs/tree_folders_files.md` y `docs/test_suite.md`: se amplían para documentar la nueva ventana de resultado del reading test, el estado `arming` con `Play` explícito, el layout maximizado persistido del editor y la regresión manual/automatizada asociada.
  - `tools_local/issues/issue_229.md`: el issue deja de ser solo diagnóstico y pasa a incluir la propuesta final adoptada, la nota post-implementación y las decisiones nuevas tomadas durante la ejecución real del cambio.

### Arreglado

- Google OCR / seguridad del flujo:
  - la activación OCR deja de depender de un helper upstream archivado/deprecated que no exponía `state` ni PKCE en el flujo visible revisado; la generación y verificación de ambas protecciones queda ahora bajo control explícito del repo.
- Google OCR / robustez del listener:
  - el listener loopback deja de poder quedar esperando indefinidamente si el navegador se abre pero no llega callback; ahora existe timeout explícito con error interno tipado `oauth_timeout`.
  - redirects OAuth con loopback IPv6 bracketed (`http://[::1]:...`) dejan de depender de que `server.listen(...)` acepte ese hostname tal cual; el helper conserva la forma bracketed en la URL, pero normaliza `"[::1]" -> "::1"` solo para el bind del host del listener.
- Packaging del artefacto distribuido:
  - `resources/app.asar.unpacked` deja de inflarse por globs amplios o por heurísticas de smart-unpack sobre módulos JS sin código nativo; el ZIP final conserva fuera de `app.asar` únicamente el runtime nativo requerido por `sharp` para OCR empaquetado.
  - se evita un falso positivo de `electron-builder` sobre `jszip`, cuyo módulo podía quedar completo fuera de `app.asar` por un archivo de metadata binario/extensionless (`.jekyll-metadata`) ajeno a la ejecución real del producto.
  - el `.zip` portable deja de extraer archivos directamente en la carpeta elegida por el usuario; ahora el artefacto publicado se reempaqueta con una carpeta raíz única `toT-<version>/`, mejorando la ergonomía de extracción sin cambiar el payload distribuido.
- Reading speed test / arranque y consumo del pool:
  - una sesión cancelada durante `arming` deja de consumir una entrada del pool antes de tiempo; el uso se compromete solo al inicio real de la lectura.
  - el arranque deja de depender de una cuenta regresiva renderer-owned sensible a timing/race; la sesión espera explícitamente a que editor y ventana flotante estén listos antes de aceptar `Play`.
- Editor / replace y layout:
  - `Replace All` deja de quedar artificialmente bloqueado cuando el documento supera `SMALL_UPDATE_THRESHOLD`; el editor conserva un único cálculo whole-document y decide la escritura final con la misma política que los overwrites completos.
  - la lectura en editor maximizado deja de quedar forzada a líneas excesivamente anchas; el ancho centrado persistido reduce esa deriva visual y se mantiene entre sesiones.
- Web / download UX:
  - la descarga web deja de soltar al usuario directamente en el archivo sin orientación posterior; ahora el sitio muestra pasos concretos de instalación/extracción según plataforma inmediatamente después del clic.

### Contratos tocados

- IPC OCR renderer ↔ main:
  - **sin cambio contractual externo**: se mantienen `import-extract-prepare-ocr-activation`, `import-extract-launch-ocr-activation` e `import-extract-disconnect-ocr`, junto con sus shapes generales de request/respuesta y el mismo modelo de éxito/fallo consumido por renderer.
- Surface de errores del flujo OAuth:
  - **sin churn contractual hacia renderer**: los errores internos nuevos `oauth_state_invalid` y `oauth_timeout` no se exponen como codes nuevos del IPC.
  - mapeo actual:
    - `oauth_state_invalid` → code público existente `auth_failed`
    - `oauth_timeout` → code público existente `platform_runtime_failed`
  - ambos preservan `reason` específico en `detailsSafeForLogs` para diagnóstico sin introducir nuevas keys i18n ni nuevas ramas contractuales en renderer.
- IPC editor ↔ main para estado de ventana:
  - nuevo `get-editor-window-state` → responde `{ ok, maximized, maximizedTextWidthPx, error? }` y queda autorizado solo para la propia ventana editor.
  - nuevo `set-editor-maximized-text-width-px` → acepta un ancho numérico, lo clamp-ea al rango permitido del editor y responde `{ ok, maximizedTextWidthPx, error? }`.
  - nuevo push `editor-window-state-changed` → publica `{ maximized, maximizedTextWidthPx }` cuando cambia el estado visible del editor.
- Storage `config/editor_state.json`:
  - nuevo campo persistido `maximizedTextWidthPx` junto a `maximized` y `reduced`; el valor queda normalizado/clamp-eado por main antes de reemitirse al renderer.
- Bridge interno Find ↔ editor:
  - la mutación de texto deja de ser implícita para `Replace` / `Replace All` y pasa a un request/response explícito `editor-replace-request` ↔ `editor-replace-response`, con `requestId`, `operation`, `status`, `replacements` y `finalTextLength` como shape observable entre coordinador main y renderer editor.
- Reading test / preload y ventana de resultado:
  - `reading-test-prestart-countdown` y `reading-test-countdown-ready` salen del flujo healthy-path y se reemplazan por `reading-test-prestart-state-changed` con payload `{ visible: boolean }`.
  - nueva ventana de resultado: main envía `reading-test-result-init` y el preload dedicado expone `window.readingTestResultAPI.onInitData(cb)` con replay/buffer del último payload init.

### Archivos

- `electron/import_extract_platform/import_extract_ocr_activation_ipc.js`
- `electron/import_extract_platform/ocr_google_drive_oauth_client.js`
- `electron/import_extract_platform/ocr_google_drive_secure_oauth.js`
- `test/unit/electron/ocr_google_drive_secure_oauth.test.js`
- `build-resources/after-all-artifact-build.js`
- `public/js/current_text_selector_section.js`
- `public/index.html`
- `public/style.css`
- `i18n/arn/renderer.json`
- `i18n/de/renderer.json`
- `i18n/en/renderer.json`
- `i18n/es/renderer.json`
- `i18n/fr/renderer.json`
- `i18n/it/renderer.json`
- `i18n/pt/renderer.json`
- `package.json`
- `package-lock.json`
- `public/info/acerca_de.html`
- `electron/link_openers.js`
- `public/third_party_licenses/LICENSE_@google-cloud_local-auth_3.0.1.txt` (removido)
- `electron/reading_test_session.js`
- `electron/reading_test_session_flow.js`
- `electron/reading_test_session_windows.js`
- `electron/reading_test_result_preload.js`
- `public/reading_test_result.html`
- `public/reading_test_result.css`
- `public/reading_test_result.js`
- `public/editor.html`
- `public/editor.css`
- `public/editor.js`
- `public/editor_find.html`
- `public/editor_find.js`
- `public/js/editor_ui.js`
- `public/js/editor_engine.js`
- `public/js/lib/editor_maximized_layout_core.js`
- `electron/editor_preload.js`
- `electron/editor_state.js`
- `electron/editor_find_main.js`
- `electron/editor_find_session.js`
- `public/js/reading_speed_test.js`
- `test/unit/electron/reading_test_session_flow.test.js`
- `test/unit/shared/editor_engine_commit_policy.test.js`
- `test/unit/shared/editor_ui_margin_persistence.test.js`
- `website/public/download-resolver.js`
- `website/public/terms/index.html`
- `website/public/es/terms/index.html`
- `website/public/en/terms/index.html`
- `PRIVACY.md`
- `README.md`
- `docs/tree_folders_files.md`
- `docs/test_suite.md`
- `tools_local/issues/issue_229.md`

---

## [1.1.0] toT - Testing

### Fecha release y último commit

- Fecha: `2026-04-12`
- Último commit: `91e1b979eefa6f391835f50b7604f2b8f7f1e9a2`

### Resumen

- Reading speed test (Issue #52): el botón `Test de velocidad de lectura` deja de ser un aviso WIP y pasa a abrir un flujo guiado real con modal de entrada/configuración, selección por combinaciones reales del pool y una segunda acción explícita `Start with current text`; según la ruta elegida, la sesión usa texto aleatorio del pool o reutiliza directamente el current text ya cargado, manteniendo cálculo autoritativo de WPM en main, paso opcional de preguntas de comprensión y handoff final al modal de presets con payload prellenado.
- Pool del reading speed test (Issue #209): se agrega un subárbol runtime `config/saved_current_texts/reading_speed_test_pool/`, sincronizado al arranque desde archivos versionados en `electron/reading_test_pool/` mediante hashes de contenido bundled; los archivos del pool siguen siendo snapshots JSON ordinarios con payload opcional `readingTest`, mientras que el estado mutable (`used` y `managedBundledHash`) pasa a `config/reading_test_pool_state.json`, permitiendo refresco y prune de starter files gestionados sin mezclar estado inline.
- Adquisición/import del pool (Issue #208): el modal del pool agrega un link oficial a Google Drive y una acción nativa `Import files...` para instalar `.json` y `.zip`; el importador recuerda la última carpeta usada, resuelve duplicados por nombre de destino dentro del pool runtime y refresca el estado del modal abierto tras cada operación. Esto introduce `adm-zip@0.5.16` como nueva dependencia runtime redistribuida para inspección local de archivos comprimidos y, por tanto, amplía el inventario de terceros redistribuidos del release.
- Snapshots del texto vigente (Issue #201): el botón `💾` de la ventana principal deja de abrir inmediatamente el diálogo nativo y pasa a mostrar primero un modal renderer con tags opcionales `language`, `type` y `difficulty`; al confirmar, recién entonces se abre el save dialog nativo.
- Persistencia de snapshots: el formato deja de ser únicamente `{ "text": "<string>" }` y pasa a aceptar también snapshots etiquetados `{ "text": "<string>", "tags"?: { "language"?, "type"?, "difficulty"? } }`; además, la carga normal tolera payload opcional `readingTest` cuando existe.
- Catálogo compartido de tags de snapshot: los valores permitidos y la canonización de `language` / `type` / `difficulty` dejan de estar duplicados entre renderer y main y pasan a centralizarse en un módulo shared/importable único para evitar drift futuro.
- Corrector ortográfico del editor (Issue #211): la ventana editor agrega un checkbox persistente, habilitado por defecto, y el spellcheck de Electron deja de depender implícitamente del locale del sistema; ahora sigue el idioma activo de la app cuando existe diccionario soportado y se deshabilita explícitamente en tags UI sin diccionario válido (p.ej. `arn`, `es-cl`).
- Tamaño de texto del editor (Issue #212): la ventana editor agrega controles locales `A-` / indicador / `A+` / reset para escalar solo el `textarea`, persiste `editorFontSizePx`, soporta `Ctrl/Cmd +`, `Ctrl/Cmd -` y `Ctrl/Cmd 0`, y mueve su orquestación main-owned a `electron/editor_text_size.js` para no seguir inflando `electron/main.js`.
- Find/Replace del editor (Issue #231): la ventana dedicada Find deja de ser search-only y pasa a soportar un modo expandido de dos filas con `Replace` y `Replace All`, manteniendo el modelo de ventana secundaria controlada desde main, el comportamiento existente de búsqueda/navegación y la semántica actual de apply/current-text del editor. El flujo agrega `Ctrl+H` en Windows/Linux y `Cmd+Option+F` en macOS para abrir expandido, re-sync del query al refocar Find, límite compartido de `512` caracteres entre search y replace, y una ruta renderer-owned para las mutaciones de texto con undo de un solo paso para `Replace` y para el `Replace All` soportado.

### Agregado

- Snapshots / UI:
  - `public/index.html`: nuevo modal renderer `snapshotSaveTagsModal*` con selects opcionales para `language`, `type` y `difficulty`, botón `Save Text Snapshot` y cierre/cancelación explícitos antes del diálogo nativo de guardado.
  - `public/js/snapshot_save_tags_modal.js` (nuevo): módulo renderer dedicado al modal previo al save; aplica i18n, pobla el catálogo de tags y devuelve `{ tags }` o cancelación.
- Editor / spellcheck:
  - `electron/spellcheck.js` (nuevo): módulo main-owned que concentra la política y el controller del spellcheck de Electron; resuelve idiomas soportados a partir del idioma activo de la app y aplica la configuración sobre `session.defaultSession`.
  - `public/editor.html`: el editor agrega un checkbox persistente de corrector ortográfico, habilitado por defecto, dentro de la barra inferior.
  - i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): nueva key `renderer.editor.spellcheck` para la etiqueta del toggle de corrector ortográfico del editor.
- Editor / text size:
  - `electron/editor_text_size.js` (nuevo): controller main-owned del tamaño de texto del editor; encapsula `set/increase/decrease/reset`, persiste `editorFontSizePx` vía settings y expone acciones reutilizables para los atajos del editor y del Find.
  - `public/editor.html`: el editor agrega controles locales `A-`, indicador, `A+` y reset en la barra inferior para escalar solo el `textarea`.
  - i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): nuevas keys `renderer.editor.text_size_label`, `renderer.editor.decrease_text_size`, `renderer.editor.increase_text_size`, `renderer.editor.reset_text_size` y `renderer.editor.text_size_value`.
- Editor / find-replace:
  - `public/js/lib/editor_find_replace_core.js` (nuevo): núcleo puro/importable del replace del editor; centraliza matching literal case-insensitive, cómputo determinista de `Replace All` y chequeo puro de elegibilidad por longitud, sin mover fuera del renderer la mutación real del `textarea`.
  - `test/unit/shared/editor_find_replace_core.test.js` (nuevo): cobertura del núcleo puro de replace (`selectionMatchesLiteralQuery`, `computeLiteralReplaceAll`, `isReplaceAllAllowedByLength`).
  - `test/unit/electron/editor_find_main.test.js` (nuevo): cobertura dirigida del coordinador main-owned del Find/Replace del editor, incluyendo autorización IPC, re-sync request-scoped al refocar la ventana Find, replace request/response y relay de `replaceAllAllowedByLength`.
- Shared catalog:
  - `public/js/lib/snapshot_tag_catalog.js` (nuevo): módulo dual browser/CommonJS que define el catálogo canónico de tags de snapshot, incluyendo el set ampliado de idiomas (`es`, `en`, `pt`, `fr`, `de`, `it`, `arn`, `ja`, `ko`, `ru`, `tr`, `id`, `hi`, `bn`, `ur`, `ar`, `zh-Hans`, `zh-Hant`) y los normalizadores reutilizados por renderer y main.
- Reading speed test:
  - `public/index.html` y `public/style.css`: nuevo modal renderer `readingTestEntryModal*` para el flujo de entrada/configuración del reading speed test, con warning inline de agotamiento del pool, conteo vivo de archivos elegibles, grupos de checkboxes por `language` / `type` / `difficulty`, acción explícita `Reset pool` y segundo CTA `Start with current text`.
  - `public/js/reading_speed_test.js` (nuevo): módulo renderer dedicado al flujo de entrada del reading speed test; sincroniza estado bloqueado con main, refleja combinaciones reales del pool, bloquea interacción durante la estabilización de filtros, ejecuta reset/start por IPC, habilita la ruta alternativa basada en current text y aplica el WPM medido devuelto por main.
  - `public/js/lib/reading_test_filters_core.js` (nuevo): núcleo puro/importable para la semántica del selector del reading speed test (OR dentro de categoría, AND entre categorías activas, conteo de elegibles y enabled/disabled state derivado de combinaciones reales).
  - `public/js/lib/reading_test_questions_core.js` (nuevo): núcleo puro/importable para validar `readingTest.questions`, puntuar respuestas, calcular la probabilidad de acierto al azar, el baseline esperado y la probabilidad exacta de obtener al menos el puntaje observado al responder al azar.
  - `public/reading_test_questions.html`, `public/reading_test_questions.css` y `public/reading_test_questions.js` (nuevos): ventana/modal dedicada para la etapa opcional de preguntas de comprensión, con una sola respuesta por pregunta, resultado agregado, baseline probabilístico y continuación explícita del flujo.
  - `electron/reading_test_questions_preload.js` (nuevo): preload específico del modal de preguntas; expone `window.readingTestQuestionsAPI` y bufferiza/reproduce el payload init para evitar carreras entre el envío desde main y el registro tardío del listener renderer.
  - `electron/reading_test_pool.js` y `electron/reading_test_session.js` (nuevos): helpers main-owned para sincronizar al arranque el starter set del pool usando hashes bundled, mantener el estado mutable del pool en `config/reading_test_pool_state.json`, validar elegibilidad y orquestar la sesión guiada completa del reading speed test, incluyendo la ruta alternativa que usa current text sin tocar el estado del pool.
  - `electron/reading_test_pool_import.js` (nuevo): módulo main-owned del follow-up de adquisición/import; valida `.json`, inspecciona `.zip` localmente y escribe solo candidatos válidos dentro del pool runtime.
  - `config/reading_test_pool_state.json` (nuevo, runtime): persistencia local del estado externo del pool; guarda `used` por `snapshotRelPath` y, para starter files gestionados por la app, el `managedBundledHash` instalado.
  - `config/reading_test_pool_import_state.json` (nuevo, runtime): persistencia local de la última carpeta usada por `Import files...` en el pool del reading speed test.
  - `electron/reading_test_pool/*.json` (nuevos): starter files versionados del pool (`2` con preguntas de comprensión y `2` speed-only) que la app sincroniza al arranque con el subárbol runtime; su contenido permanece libre de estado inline.
- Runtime/legal:
  - `package.json`: se agrega `adm-zip@^0.5.16` como dependencia runtime directa para soportar la importación local de packs `.zip` del pool del reading speed test.
  - `package-lock.json`: se refresca el grafo runtime para incorporar `adm-zip@0.5.16`.
  - `public/third_party_licenses/` (nuevo): pasa a ser la carpeta canónica repo-managed de licencias/notices de terceros redistribuidos; absorbe tanto las licencias runtime anteriores del flujo import/extract como la licencia OFL de Baskervville y la nueva licencia `MIT` de `adm-zip@0.5.16`.
  - `public/info/acerca_de.html` y `electron/link_openers.js`: `Acerca de` pasa a enumerar `adm-zip@0.5.16` como dependencia runtime redistribuida y resuelve todas las licencias repo-managed de terceros desde `public/third_party_licenses/`, manteniendo `LICENSE.electron.txt` y `LICENSES.chromium.html` como notices especiales del artefacto empaquetado.
- i18n/documentación:
  - i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): nuevas keys `renderer.snapshot_save_tags.*` para título, mensaje, labels, botones, accesibilidad y opciones visibles del catálogo de idiomas/tipos/dificultades.
  - i18n renderer (`de`, `en`, `es`, `fr`, `it`, `pt`): nuevas keys `renderer.reading_test.*` y `renderer.alerts.reading_test_*` para el modal de entrada, la acción `Start with current text`, la etapa de preguntas, mensajes inline y alertas/notices del flujo guiado.
  - `public/info/instrucciones.es.html` y `public/info/instrucciones.en.html`: se documenta que `💾` abre primero un modal de tags y que las etiquetas quedan persistidas en el archivo del snapshot pero no se transfieren al estado de texto actual al cargar.

### Cambiado

- `public/js/current_text_snapshots.js`:
  - `saveSnapshot()` deja de saltar directo a IPC y pasa a invocar primero el modal `promptSnapshotSaveTags(...)`.
  - La metadata opcional del snapshot se normaliza contra el catálogo compartido antes de invocar `electronAPI.saveCurrentTextSnapshot(...)`; el flujo save persiste solo tags descriptivos y no inyecta estado runtime del pool del reading speed test.
- `electron/preload.js`:
  - `saveCurrentTextSnapshot(...)` deja de ser un invoke sin argumentos y pasa a aceptar un payload opcional con metadata de save.
  - Se agregan nuevos métodos/listeners `getReadingTestEntryData()`, `resetReadingTestPool()`, `startReadingTest(payload)`, `getReadingTestState()`, `onReadingTestStateChanged(cb)`, `onReadingTestNotice(cb)` y `onReadingTestApplyWpm(cb)` sobre `window.electronAPI`.
- `public/editor.js`, `public/editor.html` y `public/editor.css`:
  - el editor agrega el toggle `spellcheck` en la barra inferior y nuevos controles locales de tamaño de texto para el `textarea`; aplica ambos estados localmente y sincroniza tanto las etiquetas traducidas como `document.documentElement.lang` con `settings-updated`.
- `electron/editor_preload.js` y `electron/settings.js`:
  - el bridge del editor agrega `setSpellcheckEnabled(enabled)` y `setEditorFontSizePx(fontSizePx)`; settings incorpora los campos persistentes `spellcheckEnabled` y `editorFontSizePx`, con IPC dedicados `set-spellcheck-enabled` y `set-editor-font-size-px`.
  - la publicación de settings actualizados sigue saliendo por `settings-updated`, pero ahora también dispara la reaplicación main-owned del spellcheck y del tamaño de texto del editor según corresponda.
- `electron/editor_find_main.js`, `electron/editor_text_size.js` y `electron/main.js`:
  - el coordinador del Find deja de ocuparse solo de navegación y pasa a reenviar `Ctrl/Cmd +`, `Ctrl/Cmd -` y `Ctrl/Cmd 0` hacia un controller main-owned separado; `main.js` conserva solo el wiring de ese controller sin absorber la lógica específica del feature.
- `electron/editor_find_main.js`, `electron/editor_find_preload.js`, `electron/editor_preload.js`, `public/editor_find.js`, `public/editor_find.html`, `public/editor_find.css` y `public/editor.js`:
  - la ventana dedicada Find deja de quedarse en un flujo search-only de una sola fila y pasa a soportar un estado expandido/collapsed main-owned, con toggle explícito, campo `replace`, botones `Replace` / `Replace All` y foco dirigido a query o replace según el atajo de apertura.
  - `Ctrl/Cmd+F` conserva la apertura collapsed y, si la ventana ya existe, preserva su estado expandido/colapsado; `Ctrl+H` (Windows/Linux) y `Cmd+Option+F` (macOS) abren expandido o expanden la misma ventana ya abierta.
  - el coordinador del Find deja de tratar el refocus de la ventana como un mero detalle de UI y pasa a rerunear el query actual como una nueva búsqueda request-scoped contra el texto actual del editor.
  - el pipeline de replace queda dividido explícitamente: main conserva búsqueda, shortcuts, autorización, serialization y espera request-scoped de `found-in-page`; el renderer del editor conserva la mutación real del `textarea`, la validación de selección para `Replace` y el cómputo completo de `Replace All`.
  - `Replace All` queda soportado solo en el small-document path actual: se habilita cuando el editor reporta `replaceAllAllowedByLength === true`, computa el resultado final en memoria y aplica una sola mutación whole-document cuando el texto actual y el texto proyectado siguen dentro de `SMALL_UPDATE_THRESHOLD`.
  - el renderer del Find deja de mostrar la etiqueta visible estática `Find/Search`; el campo de búsqueda queda como control inicial de la fila, y el límite explícito `EDITOR_FIND_INPUT_MAX_CHARS = 512` pasa a aplicarse tanto al input de búsqueda como al de reemplazo.
- `electron/current_text_snapshots_main.js`:
  - el handler `current-text-snapshot-save` valida payloads opcionales de tags, persiste `tags` cuando existen y mantiene la misma política de diálogos nativos / contención bajo `config/saved_current_texts/`.
  - el parser/validador de snapshots deja de aceptar solo `{ text }` y pasa a tolerar también `{ text, tags }`, rechazando shapes inválidas de `tags` de forma explícita.
  - el schema admitido se amplía para aceptar payload opcional `readingTest`, sin transferir esa metadata al current-text state al cargar.
  - el flujo save deja de inyectar estado del pool en los snapshots recién guardados y persiste únicamente `text` más tags descriptivos opcionales.
- `public/renderer.js`:
  - el nuevo modal de tags pasa a formar parte del set de blocking modals de la ventana principal para no cruzarse con drag/drop o con otros flujos que ya respetan `guardUserAction(...)`.
  - el botón `Test de velocidad de lectura` deja de abrir un aviso WIP y pasa a delegar en el módulo `public/js/reading_speed_test.js`; además, la ventana principal incorpora el nuevo lock del reading test dentro de la misma política de `guardUserAction(...)` / blocking modals para impedir acciones concurrentes mientras la sesión guiada está activa.
- `electron/main.js`:
  - deja de tratar el reading speed test como placeholder y pasa a integrar un controlador main-owned (`reading_test_session`) que participa del gating global de interacción, del bloqueo de acciones de la ventana principal y de la reinterpretación de comandos de la ventana flotante mientras la sesión está activa; además, el arranque sincroniza el starter set del pool antes de que el modal pueda abrirse.
  - incorpora un controller `spellcheck` separado del wiring genérico del main; el arranque y los cambios de settings reaplican la política de spellcheck sin volver a inflar `main.js`.
- `electron/reading_test_session.js` y `public/js/reading_speed_test.js`:
  - el flujo de entrada deja de asumir que todo test sobrescribe current text y pasa a soportar dos rutas explícitas: `pool` y `current_text`.
  - la ruta `current_text` ignora filtros/estado del pool, no toca `config/reading_test_pool_state.json` y cancela la sesión preservando el texto vigente del usuario.
- `electron/reading_test_pool_import.js` y `public/js/reading_speed_test.js`:
  - la adquisición/import del pool deja de depender de manipulación manual del filesystem y pasa a soportar link oficial a Google Drive + picker nativo para `.json`/`.zip`.
  - el picker del importador del pool persiste su última carpeta usada en estado propio, separado de `import_extract_state.json`.
  - los duplicados se resuelven explícitamente por nombre de destino dentro de `config/saved_current_texts/reading_speed_test_pool/`, con ramas `Skip duplicates` / `Replace duplicates` / cancelación.
- `public/js/lib/snapshot_tag_catalog.js`:
  - el catálogo queda como fuente de verdad única para los tags descriptivos `language` / `type` / `difficulty`, sin mezclar estado runtime del reading speed test.
- `public/info/instrucciones.es.html` y `public/info/instrucciones.en.html`, `docs/tree_folders_files.md` y `docs/test_suite.md`:
  - se actualizan para documentar el reading speed test, el nuevo subárbol runtime `reading_speed_test_pool`, el estado externo `config/reading_test_pool_state.json`, la sincronización startup del starter set y la nueva suite manual/regresión del flujo guiado.
- Baselines de release:
  - `docs/releases/legal_baseline.md` y `docs/releases/security_baseline.md`: el baseline reusable pasa a contemplar `adm-zip@0.5.16` dentro del set esperado de dependencias runtime redistribuidas y de la cobertura legal/security post-packaging del release.

### Arreglado

- Reading speed test / UX:
  - el agotamiento del pool deja de bloquear el entrypoint con un alert separado; ahora el botón abre el mismo modal de entrada y muestra el warning inline para que el usuario pueda restablecer el pool desde allí.
  - el cálculo final de WPM deja de abortar el flujo cuando el resultado queda fuera del rango operativo de presets `10..700`; ahora el valor se clamp-ea a ese rango y el flujo continúa hasta preguntas/preset creation.
  - el modal de entrada deja de recortar sus acciones inferiores en viewports bajos y pasa a usar `max-height` + scroll interno, manteniendo alcanzables `Reset pool` / `Start`.
  - la ruta `Start with current text` deja de requerir hacks manuales sobre el pool para calibrar un texto ya cargado; ahora puede iniciar la misma sesión guiada sin sobrescribir previamente el current text y, si se cancela, preserva ese texto en lugar de vaciarlo.
- Editor / spellcheck:
  - el editor deja de depender implícitamente del idioma del sistema operativo para elegir diccionario; en plataformas con `setSpellCheckerLanguages(...)`, el spellcheck sigue el idioma activo de la app cuando existe un match soportado.
  - tags UI sin diccionario válido (`arn`, `es-cl`) dejan de producir subrayados engañosos por fallback al locale del SO; ahora el spellcheck se deshabilita explícitamente en esos casos.
  - el campo Find del editor permanece fuera del alcance del spellcheck; la superficie afectada queda acotada al `textarea` principal del editor.
- Editor / find-replace:
  - el Find del editor deja de quedar desfasado respecto del texto actual cuando el usuario vuelve a enfocar la ventana Find tras editar el `textarea`; ahora el refocus dispara una nueva búsqueda request-scoped sobre el texto vigente.
  - `Ctrl+H` / `Cmd+Option+F` deja de comportarse como una simple apertura más grande del Find collapsed; ahora abre o expande el mismo Find directamente en modo replace, con la segunda fila visible y foco dirigido al campo correcto.
  - `Replace` y `Replace All` dejan de depender de un path de mutación implícito y pasan a usar un request/response explícito entre main y editor, manteniendo un undo step por reemplazo simple y un undo step por `Replace All` soportado.
  - `Replace All` deja de quedar disponible fuera del rango soportado del small-document path; cuando el largo actual del `textarea` o el largo proyectado salen de `SMALL_UPDATE_THRESHOLD`, el flujo no muta texto y no introduce ruido de UX ni pasos extra de undo.
- Editor / layout:
  - la barra inferior del editor deja de colapsar el botón de limpiar en una fila huérfana cuando la ventana se angosta; ahora el bloque derecho permanece anclado en la esquina y el wrapping de controles no deja un hueco visual grande debajo de los controles de tamaño de texto.
- Reading speed test / persistencia:
  - la sincronización del starter set deja de depender de abrir el modal; ahora ocurre al arranque y compara hashes de contenido bundled para refrescar solo starter files gestionados por la app.
  - el consumo/reset del pool deja de mutar estado inline dentro de cada JSON; ahora usa `config/reading_test_pool_state.json`, lo que permite conservar los archivos del pool como contenido puro reutilizable por el flujo normal de snapshots.
  - el arranque poda filas de estado huérfanas y elimina starter files gestionados que ya no forman parte del bundle actual.
- Reading speed test / race conditions:
  - la ventana de preguntas deja de poder abrir vacía cuando el payload `reading-test-questions-init` llegaba antes de que el renderer registrara su callback; el preload ahora bufferiza y reproduce el último payload init.
- Snapshots / UX:
  - al cargar un snapshot, la confirmación `snapshot_overwrite_load` deja de mostrarse cuando el `current text` está vacío.

### Contratos tocados

- IPC `current-text-snapshot-save`:
  - antes: sin payload.
  - ahora: acepta payload opcional `{ tags?: { language?, type?, difficulty? } }`.
  - semántica ampliada: la persistencia resultante guarda solo `text` y tags descriptivos canónicos; no inyecta estado runtime del reading speed test.
  - failure-path nuevo: payloads/tag shapes inválidos responden `{ ok:false, code:'INVALID_SCHEMA' }`.
- Storage `config/saved_current_texts/*.json`:
  - antes: shape efectiva `{ "text": "<string>" }`.
  - ahora: shape admitida:
    - `{ "text": "<string>" }`
    - `{ "text": "<string>", "tags"?: { "language"?, "type"?, "difficulty"? } }`
    - `{ "text": "<string>", "tags"?: { "language"?, "type"?, "difficulty"? }, "readingTest"?: { "questions"?: [...] } }`
  - `language` se persiste en forma canónica; en esta iteración incluye `zh-Hans` y `zh-Hant` como valores distintos.
  - la carga normal sigue aplicando únicamente `text`; `readingTest` se tolera sin transferirse al current-text state.
- Storage `config/reading_test_pool_state.json`:
  - shape efectiva: `{ "entries": { "<snapshotRelPath>": { "used": boolean, "managedBundledHash"?: "sha256:..." } } }`.
  - `managedBundledHash` existe solo para starter files gestionados por la app; entradas importadas/usuario mantienen solo `used`.
- IPC `reading-test-get-entry-data` (nuevo):
  - request: sin payload.
  - OK típico: `{ ok:true, canOpen:true, currentTextAvailable:boolean, poolExhausted:boolean, entries:[{ snapshotRelPath, fileName, hasValidQuestions, tags:{...}, used:boolean }, ...], poolDirName:string }`.
  - bloqueado: `{ ok:true, canOpen:false, guidanceKey:string, code:string }`.
- IPC `reading-test-reset-pool` (nuevo):
  - request: sin payload.
  - OK: misma shape que `reading-test-get-entry-data`, ya recomputada tras limpiar `used:false` en `config/reading_test_pool_state.json`.
  - errores: `{ ok:false, code:'UNAUTHORIZED' | 'SESSION_ACTIVE' | 'POOL_RESET_FAILED', guidanceKey?:string }`.
- IPC `reading-test-start` (nuevo):
  - request: `{ sourceMode?: 'pool'|'current_text', selection?: { language?: string[], type?: string[], difficulty?: string[] } }`.
  - OK: `{ ok:true }`.
  - bloqueos/fallos: `{ ok:false, code:string, guidanceKey?:string }`.
- IPC `reading-test-get-state` (nuevo):
  - response: `{ active:boolean, stage:'idle'|'running'|'questions'|'preset', blocked:boolean }`.
- IPC `reading-test-import-pool-files` (nuevo):
  - request: `{ conflictDialog?: { conflictTitle?: string, conflictMessage?: string, conflictDetail?: string, buttons?: { skip?: string, replace?: string, cancel?: string } } }`.
  - cancel picker: `{ ok:true, canceled:true }`.
  - OK import: `{ ok:true, canceled:false, imported:number, skippedDuplicates:number, failedValidation:number, failedArchiveEntries:number, failedWrites:number }`.
  - error: `{ ok:false, code:'UNAUTHORIZED' | 'SESSION_ACTIVE' | 'IMPORT_FAILED', guidanceKey?:string }`.
- Eventos main → renderer (nuevos):
  - `reading-test-state-changed` → state `{ active, stage, blocked }`.
  - `reading-test-notice` → `{ key:string, params?:object, type?:'info'|'warn'|'error' }`.
  - `reading-test-apply-wpm` → `{ wpm:number }`.
- Storage `config/user_settings.json`:
  - schema efectivo ampliado con `spellcheckEnabled:boolean` y `editorFontSizePx:number`.
  - defaults normalizados: `spellcheckEnabled:true` y `editorFontSizePx:20`.
  - `editorFontSizePx` se clamp-ea al rango `12..36` al cargar settings persistidos.
- IPC `set-editor-font-size-px` (nuevo):
  - request: `number` finito en px.
  - OK: `{ ok:true, editorFontSizePx:number }`.
  - invalid input: `{ ok:false, error:'invalid' }`.
- IPC `set-spellcheck-enabled` (nuevo):
  - request: `boolean`.
  - OK: `{ ok:true, enabled:boolean }`.
  - invalid/failure: `{ ok:false, error:'invalid' | string }`.
- IPC Find/Replace del editor:
  - nuevos invokes autorizados desde la ventana Find:
    - `editor-find-replace-current` → request: `string` (`replacement`).
    - `editor-find-replace-all` → request: `string` (`replacement`).
    - `editor-find-toggle-expanded` → request: sin payload.
  - surface de estado publicada a la ventana Find ampliada con:
    - `expanded:boolean`
    - `busy:boolean`
    - `replaceAllAllowedByLength:boolean`
  - nuevo evento main → find window:
    - `editor-find-focus-target` → `{ target:'query'|'replace', selectAll:boolean }`.
- IPC main ↔ editor para replace:
  - nuevo evento main → editor:
    - `editor-replace-request` → `{ requestId:number, operation:'replace-current'|'replace-all', query:string, replacement:string, matchCase:boolean }`.
  - nuevos eventos editor → main:
    - `editor-replace-response` → `{ requestId:number, operation:'replace-current'|'replace-all', ok:boolean, status:string, replacements:number, finalTextLength:number, error:string }`.
    - `editor-replace-status` → `{ replaceAllAllowedByLength:boolean }`.
  - semántica explícita:
    - `Replace` valida la selección actual convertida desde `findInPage` y reemplaza solo esa selección.
    - `Replace All` opera únicamente sobre `editorArea.value`, usa matching literal case-insensitive y solo está soportado cuando el texto actual y el texto proyectado permanecen dentro de `SMALL_UPDATE_THRESHOLD`.
- Preload/editor bridge:
  - nueva superficie `window.editorAPI.setSpellcheckEnabled(enabled)`.
- Preload/find + editor bridge:
  - `window.editorFindAPI` agrega `replaceCurrent(replacement)`, `replaceAll(replacement)`, `toggleExpanded()` y `onFocusTarget(cb)`.
  - `window.editorAPI` agrega `onReplaceRequest(cb)`, `sendReplaceResponse(payload)` y `sendReplaceStatus(payload)`.
- Renderer/UI:
  - nuevos IDs `snapshotSaveTagsModal`, `snapshotSaveTagsModalBackdrop`, `snapshotSaveTagsModalTitle`, `snapshotSaveTagsModalMessage`, `snapshotSaveTagsLanguage`, `snapshotSaveTagsType`, `snapshotSaveTagsDifficulty`, `snapshotSaveTagsModalConfirm`, `snapshotSaveTagsModalCancel` y `snapshotSaveTagsModalClose`.
  - nueva superficie pública renderer `window.Notify.promptSnapshotSaveTags(...)`.
  - nueva superficie shared `window.SnapshotTagCatalog` / módulo CommonJS `snapshot_tag_catalog.js`.
  - nuevos IDs/entrypoints del reading test en ventana principal: `readingTestEntryModal`, `readingTestEntryModalBackdrop`, `readingTestEntryModalTitle`, `readingTestEntryModalIntro`, `readingTestEntryModalWarning`, `readingTestEntryModalEligibleCount`, `readingTestEntryModalReset`, `readingTestEntryModalStart`, `readingTestEntryModalStartCurrentText`, `readingTestEntryLanguageOptions`, `readingTestEntryTypeOptions` y `readingTestEntryDifficultyOptions`.
  - nueva superficie preload/renderer para el cuestionario: `window.readingTestQuestionsAPI`.
  - nuevas superficies shared `window.ReadingTestFiltersCore` / `reading_test_filters_core.js` y `window.ReadingTestQuestionsCore` / `reading_test_questions_core.js`.
  - nuevo ID renderer `spellcheckToggle` en `public/editor.html`.
  - nuevos IDs/entrypoints del Find/Replace del editor: `findToggle`, `replaceRow`, `findReplace`, `findReplaceOne` y `findReplaceAll` en `public/editor_find.html`.
- Semántica explícita:
  - cargar un snapshot etiquetado **no** transfiere `tags` al estado activo de current-text; solo aplica `text`.
  - durante una sesión activa del reading speed test, la ventana principal queda bloqueada y la Ventana flotante deja de operar como cronómetro genérico: `pause` finaliza la sesión y `reset` la cancela.
  - si el reading speed test se inicia con `sourceMode:'current_text'`, el flujo reutiliza el current text ya cargado, no consume entradas del pool y la cancelación deja intacto el texto vigente.
  - si una entrada del pool tiene `readingTest.questions` válido, la etapa de preguntas se inserta antes del modal de presets; si no lo tiene, el flujo continúa directo a preset creation.
  - el spellcheck del editor sigue el idioma activo de la app cuando existe diccionario soportado; si no existe match soportado para el tag UI activo, se deshabilita en lugar de caer al locale del SO.
  - `Ctrl/Cmd+F` abre Find collapsed cuando la ventana está cerrada y preserva el estado expanded/collapsed actual cuando ya está abierta.
  - `Ctrl+H` (Windows/Linux) y `Cmd+Option+F` (macOS) abren Find expanded cuando la ventana está cerrada y expanden la misma ventana si estaba collapsed.
  - refocar la ventana Find con query no vacío relanza ese query contra el texto actual del editor como una nueva búsqueda; las acciones de replace operan sobre esa búsqueda resincronizada y no fuerzan persistencia eager de current-text fuera de la semántica ya existente del editor.

### Archivos

- `public/index.html`
- `public/style.css`
- `public/renderer.js`
- `public/js/current_text_snapshots.js`
- `public/js/snapshot_save_tags_modal.js`
- `public/js/lib/snapshot_tag_catalog.js`
- `public/js/reading_speed_test.js`
- `public/js/lib/reading_test_filters_core.js`
- `public/js/lib/reading_test_questions_core.js`
- `public/reading_test_questions.html`
- `public/reading_test_questions.css`
- `public/reading_test_questions.js`
- `public/editor.html`
- `public/editor.css`
- `public/editor.js`
- `public/editor_find.html`
- `public/editor_find.css`
- `public/editor_find.js`
- `public/js/lib/editor_find_replace_core.js`
- `electron/preload.js`
- `electron/editor_preload.js`
- `electron/editor_find_preload.js`
- `electron/editor_find_main.js`
- `test/unit/shared/editor_find_replace_core.test.js`
- `test/unit/electron/editor_find_main.test.js`
- `docs/test_suite.md`
- `docs/tree_folders_files.md`
- `tools_local/issues/issue_231.md`
- `electron/editor_preload.js`
- `electron/current_text_snapshots_main.js`
- `electron/main.js`
- `electron/settings.js`
- `electron/spellcheck.js`
- `electron/reading_test_pool.js`
- `electron/reading_test_session.js`
- `electron/reading_test_questions_preload.js`
- `electron/reading_test_pool/*.json`
- `electron/reading_test_pool_import.js`
- `i18n/*/renderer.json`
- `public/info/instrucciones.es.html`
- `public/info/instrucciones.en.html`
- `public/info/acerca_de.html`
- `public/third_party_licenses/*`
- `electron/link_openers.js`
- `config/reading_test_pool_import_state.json` (runtime)
- `package.json`
- `test/unit/electron/settings.test.js`
- `test/unit/electron/spellcheck.test.js`
- `test/smoke/electron_launch_smoke.test.js`
- `docs/tree_folders_files.md`
- `docs/test_suite.md`
- `package-lock.json`
- `docs/releases/legal_baseline.md`
- `docs/releases/security_baseline.md`
- `docs/test_suite.md`
- `docs/tree_folders_files.md`

---

## [1.0.0] toT - Sofías fármakon

### Fecha release y último commit

- Fecha: `2026-04-03`
- Último commit: `aff7cf9c87a6081804f72ac84b2f7d86da0bbef9`

### Resumen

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

### Agregado

- Importación/extracción/OCR:
  - `public/index.html`: nuevo botón `📥` en el selector de texto, estado visible de preparación/procesamiento, barra de ejecución con tiempo transcurrido y botón de cancelación, modal de elección de ruta para PDFs con doble opción, modal final para aplicar el texto extraído (`Sobrescribir` / `Agregar`) con `Repeticiones`, y modal de disclosure previo a la activación de Google OCR.
  - `public/js/import_extract_entry.js`, `public/js/import_extract_drag_drop.js`, `public/js/import_extract_status_ui.js`, `public/js/import_extract_route_choice_modal.js` y `public/js/import_extract_apply_modal.js` (nuevos): flujo compartido selector/drag-drop → preparación → elección de ruta → ejecución → aplicación, incluyendo overlay visual de drop, textos de espera específicos por ruta y captura del tiempo final para el modal de aplicación.
  - `public/js/import_extract_ocr_activation_disclosure_modal.js`, `public/js/import_extract_ocr_activation_recovery.js` y `public/js/import_extract_ocr_disconnect.js` (nuevos): activación OCR con disclosure y link a privacidad antes de abrir OAuth, reintento automático del prepare tras conexión exitosa y acción de desconexión accesible desde `Menú > Preferencias > Desconectar Google OCR`.
- Sitio web:
  - `website/public/index.html` (nuevo): landing pública mínima con metadatos `canonical` / Open Graph, posicionamiento de la app como herramienta de estimación de lectura + OCR y enlace directo a privacidad.
  - `website/public/app-privacy/index.html` (nuevo): página web específica de privacidad para la app, incluyendo alcance local-first, uso opcional de Google OCR, almacenamiento/protección, retención/eliminación y contacto.
- Reading tools / test de velocidad de lectura:
  - `public/index.html`: la sección inferior derecha pasa a contener un botón centrado `Test de velocidad de lectura`.
  - `public/renderer.js`: se agrega wiring renderer para traducir la etiqueta del botón y mostrar `renderer.alerts.wip_reading_speed_test` al hacer click, respetando `guardUserAction(...)`.
  - i18n renderer: se agregan `renderer.main.reading_tools.reading_speed_test` y `renderer.alerts.wip_reading_speed_test` en todos los locales con `renderer.json`.
- Testing automatizado / CI (Issue #193):
  - `.github/workflows/test.yml` (nuevo): workflow mínimo `Test` sobre `windows-latest` que ejecuta `npm ci` y `npm test` en push y pull request.
  - `test/README.md` (nuevo) y estructura `test/unit/**` + `test/smoke/**`: baseline documentada para tests de contrato Node-accessible y smoke local de arranque Electron.
  - `test/unit/electron/*.test.js`: primera ola de cobertura para `settings`, formatos soportados de import/extract, estado de activación OCR, parsing/clasificación de fallos provider-side, prepared store y helpers de decisión de `import_extract_prepare_execute_core`.
  - `test/unit/shared/count_core.test.js` y `test/unit/shared/format_core.test.js` (nuevos): cobertura de los núcleos puros extraídos desde renderer para conteo y formateo.
  - `test/smoke/electron_launch_smoke.test.js` (nuevo): smoke local acotado que lanza la app real con perfil aislado, espera `TOT_SMOKE_READY` y valida cierre limpio sin meter esta ruta en CI.

### Cambiado

- `electron/text_state.js`:
  - `set-current-text` ahora autoriza explícitamente el sender y acepta solo `mainWin`/`editorWin`; otros senders reciben `{ ok:false, error:'unauthorized' }`.
  - `meta.source` pasa a derivarse en main según sender (`editor` o `main-window`), evitando spoofing desde payload renderer.
  - `meta.action` pasa por allowlist blanda (`overwrite`, `append_newline`, `typing`, `typing_toggle_on`, `clear`, `paste`, `drop`, `set`); acciones desconocidas se normalizan a `set` con warning (sin reject duro).
- `public/renderer.js`:
  - Se generaliza la repetición del portapapeles para ambos botones (`overwrite` y `append`) usando helpers compartidos (`normalize/get/project/build`) y una sola semántica de `N`.
  - Renombre de superficie local para reflejar semántica unificada: `appendRepeatInput` → `clipboardRepeatInput`; `MAX_APPEND_REPEAT` → `MAX_CLIPBOARD_REPEAT`.
  - Se incorpora estado visual en vivo para el input de repeticiones (`.is-repeat-active`) cuando el valor efectivo es `> 1`, aplicado tanto en edición directa como tras normalización/clamp.
- UI/i18n/documentación:
  - `public/index.html` y `public/style.css`: renombre a `clipboard-repeat-input` y estilo de advertencia (borde/fondo rojo suave + foco rojo) para `N > 1`.
  - i18n renderer: renombre de key `renderer.main.tooltips/aria.append_repeat*` a `renderer.main.tooltips/aria.clipboard_repeat_count` en todos los locales.
  - `docs/test_suite.md` e instrucciones (`public/info/instrucciones.es.html`, `public/info/instrucciones.en.html`): actualización de casos y texto para dejar explícito que `N` aplica a `📋↺` y `📋+`.
- Resultados del conteo (Issue #178):
  - `public/index.html`: se agrega una nueva fila debajo de `#resTime` con label fijo `x`, input numérico (`min="1"`, `step="1"`) y salida derivada a la derecha.
  - `public/js/results_time_multiplier.js` (nuevo): módulo renderer dedicado que valida números naturales, multiplica a partir de los mismos `{ hours, minutes, seconds }` redondeados que ya ve el usuario y limpia/normaliza estados inválidos (`empty`, `0`, negativos, decimales) al salir del input.
  - `public/renderer.js`: se unifica la renderización del tiempo estimado en un helper compartido para que `#resTime` y el multiplicador reciban exactamente la misma base canónica desde `updatePreviewAndResults(...)` y `updateTimeOnlyFromStats()`.
  - `public/style.css`: ajuste mínimo de layout para la nueva fila del multiplicador; además se reduce un poco la tipografía y el gap vertical de `Words` / `Characters` / `Characters (no spaces)`, se achica el espacio bajo la caja rosada del tiempo estimado y se desplaza levemente la fila del multiplicador hacia la derecha.
  - i18n renderer (`en` / `es`): no se agregan keys nuevas para esta UI final; el chrome del multiplicador queda fijo como `x` a la izquierda y `:` en la salida derivada.
- Branding/header principal (Issue #174):
  - `public/index.html`: la franja superior deja de ocultar el bloque de logos con `aria-hidden`, mantiene `toT` como logo no interactivo, envuelve los logos de Cibersino y Patreon en controles clickeables con tooltip/aria-label y reordena el bloque visible a `Patreon | Cibersino | toT`.
  - `public/style.css`: se ajusta el layout del bloque fijo de branding para soportar los logos clickeables y el nuevo símbolo de Patreon, reubicar el conjunto a la esquina inferior derecha de la ventana principal y eliminar el padding superior extra que había quedado reservado para su antigua posición.
  - `public/js/main_logo_links.js` (nuevo): módulo renderer dedicado que hace el binding de los links fijos del header, aplica tooltips i18n (`es` / `en`) y enruta ambos destinos vía `electronAPI.openExternalUrl(...)`.
  - `public/renderer.js`: integración mínima del nuevo módulo para aplicar traducciones y registrar el binding, manteniendo el wiring fuera del entry file principal.
  - `electron/link_openers.js`: se amplía de forma acotada la allowlist de `open-external-url` para incluir `www.patreon.com`; `totapp.org` ya seguía permitido por la misma superficie.
  - `public/assets/patreon.png`: se agrega asset runtime local para el logo de Patreon, copiado desde `tools_local` en lugar de reutilizar el asset del sitio web.
  - i18n renderer (`en` / `es`): nuevas keys `renderer.main.tooltips.cibersino_website` y `renderer.main.tooltips.cibersino_patreon`.
- Info modal / links (Issue #165):
  - `public/js/info_modal_links.js`: agrega mapeo explícito de reasons IPC a claves de notificación renderer en vez de reutilizar suffixes crudos del runtime; `open-external-url` colapsa a `renderer.info.external.{blocked,error}` y `open-app-doc` colapsa a `renderer.info.appdoc.{blocked,missing,error}`.
  - El flujo renderer ahora dispara `window.Notify.notifyMain(...)` cuando falla la apertura de links externos o docs `appdoc:` desde el info modal, manteniendo el logging estructurado existente.
  - i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): se elimina la key obsoleta `renderer.info.external.missing` y se preserva la taxonomía final alcanzable para external/appdoc.
- Notificaciones / diálogos renderer (Issue #173):
  - `public/js/notify.js` se consolida como owner público único de la superficie de diálogos renderer; `public/renderer.js`, `public/editor.js`, `public/task_editor.js`, `public/preset_modal.js`, `public/js/current_text_snapshots.js`, `public/js/import_extract_entry.js` y `public/js/import_extract_drag_drop.js` pasan a consumir `window.Notify.*` directamente.
  - Los prompts custom de import/extract dejan de publicarse como globals de feature (`window.ImportExtractRouteChoiceModal`, `window.ImportExtractApplyModal`, `window.ImportExtractOcrActivationDisclosureModal`) y pasan a exponerse como `window.Notify.promptImportExtractRouteChoice(...)`, `window.Notify.promptImportExtractApplyChoice(...)` y `window.Notify.promptImportExtractOcrActivationDisclosure(...)`.
  - Se eliminan wrappers/fallbacks locales (`notifyMain(...)`, `showNotice(...)`, `showEditorNotice(...)`, guards repetidos de disponibilidad de `window.Notify`) sin cambiar la semántica healthy-path de los avisos existentes.
  - `window.Notify.notifyMain(...)`, `confirmMain(...)`, `toastMain(...)` y `notifyEditor(...)` pasan a aceptar params opcionales de interpolación i18n, evitando mensajes renderer con límites numéricos hardcodeados cuando la UI ya depende de constantes runtime.
- Modal de presets / validación WPM:
  - `public/preset_modal.js`: el aviso `renderer.preset_alerts.wpm_invalid` pasa a interpolar `{min,max}` desde `WPM_MIN/WPM_MAX` en vez de depender de texto fijo desalineado.
  - `electron/constants_main.js` y `electron/presets_main.js`: se agrega validación server-side explícita para presets fuera del rango operativo `10..700`, endureciendo la persistencia para que no diverja del renderer healthy-path.
  - i18n renderer (`arn`, `de`, `en`, `es`, `es-cl`, `fr`, `it`, `pt`): `renderer.preset_alerts.wpm_invalid` deja de codificar `50..500` y pasa a usar placeholders `{min}` / `{max}`.
- Reading tools / test de velocidad de lectura:
  - `public/index.html` y `public/style.css`: la antigua sección reservada/“available” se renombra a `reading-tools`; el botón ya no cubre toda el área y queda centrado como control normal.
  - i18n renderer (`en`, `es`, `es-cl`, `arn`, `de`, `fr`, `it`, `pt`): se alinea el orden interno de secciones para dejar `reading_tools` antes de `processing`, y en `en` además se reordenan `editor`, `editor_find`, `tasks` y `modal_preset` para mantener consistencia estructural con el resto de locales.
- Importación/extracción/OCR:
  - `public/renderer.js`: deja de contener la mayor parte de la orquestación inline y pasa a cablear módulos dedicados del flujo `📥` / drag/drop, integra el bloqueo por processing-mode, el botón `⛔` de cancelación, la acción de menú `disconnect_google_ocr` y la ruta canónica compartida de aplicación de texto para portapapeles e import/extract.
  - `public/js/text_apply_canonical.js` (nuevo): centraliza `overwrite` / `append` / `repetitions` para que el portapapeles y el modal final de importación/OCR apliquen exactamente la misma semántica de joins, normalización de `N`, proyección de tamaño y escritura vía `set-current-text`.
  - `electron/preload.js`: incorpora la superficie bridge necesaria para el flujo completo (`openImportExtractPicker`, `getPathForFile`, `checkImportExtractPreconditions`, `prepareImportExtractOcrActivation`, `launchImportExtractOcrActivation`, `disconnectImportExtractOcr`, `prepareImportExtractSelectedFile`, `executePreparedImportExtract`, `getImportExtractProcessingMode`, `requestImportExtractAbort`, `onImportExtractProcessingModeChanged`).
  - `electron/menu_builder.js`: `Preferencias` incorpora `Disconnect Google OCR` y el menú pasa a poder avisar al renderer cuando una acción queda bloqueada por processing-mode.
  - `electron/import_extract_platform/ocr_google_drive_route.js`: se agrega un post-procesado acotado al healthy-path OCR que detecta y elimina solo una primera línea compuesta exclusivamente por separadores (`^[ _-]{6,}$`), ignorando un posible BOM UTF-8 y absorbiendo también la línea en blanco inmediata que seguía al artefacto provider-side.
  - `electron/import_extract_platform/import_extract_execute_prepared_ipc.js`: el log main-process `import/extract execute completed` pasa a incluir `warnings` del resultado para que saneamientos no fatales como `ocr_leading_separator_artifact_stripped` queden observables desde terminal sin volverlos notificación UI.
- Preload listener APIs (Issue #161):
  - `electron/editor_preload.js`: `onInitText`, `onExternalUpdate` y `onForceClear` se alinean con el estándar repo `onX(cb) -> unsubscribe`, aislando errores del callback y del `removeListener(...)` local.
  - `electron/preload.js`: `onCurrentTextUpdated` y `onPresetCreated` pasan a retornar unsubscribe; `onPresetCreated` además deja de propagar errores síncronos del callback al preload.
  - `electron/preset_preload.js`, `electron/task_editor_preload.js` y `electron/editor_find_preload.js`: se conservan como casos compliant de replay/buffer explícito, con captura temprana + replay asíncrono para sus payloads de init/estado.
  - `electron/flotante_preload.js` y `electron/language_preload.js`: auditados sin cambios; el primero ya cumplía el contrato de listeners y el segundo no expone listeners.
- Testing automatizado / renderer utilities (Issue #193):
  - `package.json`: `npm test` deja de fallar por placeholder y pasa a ejecutar la baseline estable; además se reservan `test:unit` y `test:smoke` como entrypoints explícitos.
  - `public/js/lib/count_core.js` y `public/js/lib/format_core.js` (nuevos): el comportamiento puro de conteo y formateo se extrae a módulos reutilizables compatibles con browser-script y CommonJS, sin mover la responsabilidad de wiring fuera del renderer.
  - `public/js/count.js` y `public/js/format.js`: se reducen a wrappers de arranque que validan dependencias obligatorias (`window.getLogger`, `window.AppConstants`, `window.CountCore` / `window.FormatCore`, y `window.RendererI18n` en `format`) y publican `window.CountUtils` / `window.FormatUtils` sin cambiar la surface healthy-path.
  - `public/index.html`: carga los nuevos núcleos antes de sus wrappers para mantener el contrato global y permitir cobertura unitaria directa sobre la lógica pura.
  - `electron/main.js`: agrega un hook de smoke local controlado por `TOT_SMOKE_TEST` / `TOT_SMOKE_USER_DATA_DIR` para validar launch+READY con perfil aislado, sin alterar el startup normal fuera de tests.
- Páginas informativas / documentación in-app:
  - `public/info/instrucciones.es.html` y `public/info/instrucciones.en.html`: se documentan el flujo `📥` / drag/drop, los formatos soportados, la decisión nativa/OCR para PDF, el modal final con `Repeticiones`, la privacidad del flujo OCR y la ruta de desconexión de Google OCR.
  - `public/info/acerca_de.html`: se actualizan sitio web, conectividad, privacidad y licencias de componentes incorporados para importación/extracción, OCR, PDF, DOCX y procesamiento de imágenes.
  - Delta legal del release `1.0.0`: se deja explícita la postura documental/legal de import/extract + Google OCR (OCR opcional, OAuth desktop en navegador externo, envío solo de archivos elegidos por el usuario y opción de desconexión dentro de la app), se alinean los archivos redistribuidos de licencias de Google con las versiones efectivas `@google-cloud/local-auth@3.0.1` y `googleapis@171.4.0`, y `Acerca de` pasa a enumerar los artefactos versionados efectivamente redistribuidos para import/extract (`@google-cloud/local-auth@3.0.1`, `googleapis@171.4.0`, `mammoth@1.11.0`, `pdf-parse@1.1.1`, `sharp@0.34.4` y el runtime nativo de `sharp` con su license/notice correspondiente).
- Runtime / packaging baseline del release `1.0.0`:
  - `package.json`: upgrade de `electron` a `39.8.6`, `electron-builder` a `26.8.1`, y alineación de dependencias directas de Google OCR a `@google-cloud/local-auth@3.0.1` + `googleapis@171.4.0`.
  - `package-lock.json`: refresh del árbol runtime/build para dejar el audit de producción en `0 vulnerabilities`, sacar a `Electron` del audit full y reducir el remanente a tooling/dev deps.
  - Validación del baseline: `npm test`, `npm run test:smoke`, `npm run lint`, `npm run dist:win`, `Release smoke` y `Full regression` sobre el release candidate pasan en Windows.

### Arreglado

- Se corrige una brecha de defensa en profundidad: `set-current-text` no aplicaba control de autorización por sender, a diferencia de otros handlers sensibles.
- OCR de imágenes/fotos de página (Issue #191): se corrige la aparición de una línea espuria inicial formada solo por separadores en algunos resultados OCR; la app ahora sanea ese artefacto provider-side antes de aplicar el texto, sin tocar la ruta nativa ni introducir avisos UI nuevos.
- Info modal / links (Issue #165): los fallos de apertura para links externos y documentos `appdoc:` ya no quedan invisibles para el usuario; ahora se notifican en la UI principal con el mismo outcome final que define la taxonomía i18n vigente.
- Modal de presets / WPM: se corrige el drift entre la validación visible (`renderer.preset_alerts.wpm_invalid`) y la aceptación real al guardar presets; el warning ya no anuncia `50..500` cuando la UI opera con `10..700`, y la persistencia rechaza valores fuera del mismo rango canónico del renderer.

### Contratos tocados

- IPC `set-current-text` (failure-path):
  - se formaliza respuesta `unauthorized` para senders no autorizados.
- Sin cambios en canal, shape healthy-path ni superficie de preload (`window.electronAPI.setCurrentText` / `window.editorAPI.setCurrentText` se mantienen).
- UI/i18n (renderer):
  - ID/clase de input de repetición renombrados a `clipboardRepeatInput` / `clipboard-repeat-input`.
  - Keys i18n renombradas a `renderer.main.tooltips.clipboard_repeat_count` y `renderer.main.aria.clipboard_repeat_count`.
  - Sin cambios de contratos IPC/storage asociados al flujo de repetición.
- Resultados del conteo (renderer/UI):
  - nuevos IDs `resultsTimeMultiplierLabel`, `resultsTimeMultiplierInput` y `resultsTimeMultiplierOutput` en la ventana principal.
  - nueva superficie global renderer `window.ResultsTimeMultiplier` con entrypoint `setBaseTimeParts(...)`.
  - sin cambios de IPC, preload, storage o persistencia.
- Branding/header principal:
  - nueva superficie global renderer `window.MainLogoLinks` con entrypoints `applyTranslations(...)` y `bindBrandLinks(...)`.
  - `open-external-url` mantiene el contrato de `https` + allowlist, pero ahora contempla `www.patreon.com` además de `totapp.org` para las superficies fijas de branding.
  - nuevos IDs renderer `devLogoLink`, `patreonLogoLink` y `patreonLogo` en la ventana principal.
  - nuevas keys i18n `renderer.main.tooltips.cibersino_website` y `renderer.main.tooltips.cibersino_patreon` solo en `en` y `es`.
- Info modal / links (renderer/UI):
  - `open-external-url` y `open-app-doc` mantienen sus responses/reasons IPC existentes; el cambio contractual ocurre en renderer, que ahora los mapea explícitamente a `renderer.info.external.{blocked,error}` y `renderer.info.appdoc.{blocked,missing,error}`.
  - `renderer.info.external.missing` deja de ser parte de la taxonomía alcanzable del info modal.
- Importación/extracción/OCR:
  - `window.electronAPI` agrega métodos/handlers `openImportExtractPicker()`, `getPathForFile(file)`, `checkImportExtractPreconditions()`, `prepareImportExtractOcrActivation()`, `launchImportExtractOcrActivation()`, `disconnectImportExtractOcr(payload)`, `prepareImportExtractSelectedFile(payload)`, `executePreparedImportExtract(payload)`, `getImportExtractProcessingMode()`, `requestImportExtractAbort(payload)` y `onImportExtractProcessingModeChanged(cb)`.
  - nueva action ID de menú `disconnect_google_ocr`.
  - nuevos IDs renderer `btnImportExtract`, `importExtractPrepareStatus`, `selectorControlsProcessing`, `importExtractProcessingLabel`, `importExtractProcessingElapsed`, `btnImportExtractAbort`, `importExtractRouteModal*`, `importExtractApplyModal*` e `importExtractOcrActivationDisclosure*`.
  - nuevas superficies globales renderer `window.ImportExtractEntry`, `window.ImportExtractDragDrop`, `window.ImportExtractStatusUi`, `window.ImportExtractRouteChoiceModal`, `window.ImportExtractApplyModal`, `window.ImportExtractOcrActivationDisclosureModal`, `window.ImportExtractOcrActivationRecovery`, `window.ImportExtractOcrDisconnect` y `window.TextApplyCanonical`.
- Notificaciones / diálogos renderer:
  - `window.Notify` se formaliza como superficie pública única de diálogos renderer para avisos bloqueantes, confirmaciones y prompts custom de import/extract.
  - `window.Notify` agrega/expone `confirmMain(...)`, `promptImportExtractRouteChoice(...)`, `promptImportExtractApplyChoice(...)` y `promptImportExtractOcrActivationDisclosure(...)` como entrypoints públicos consolidados.
  - `window.Notify.notifyMain(...)`, `confirmMain(...)`, `toastMain(...)` y `notifyEditor(...)` extienden contrato para aceptar params opcionales de interpolación i18n; llamadas existentes sin params conservan semántica.
  - `window.ImportExtractRouteChoiceModal`, `window.ImportExtractApplyModal` y `window.ImportExtractOcrActivationDisclosureModal` dejan de ser parte de la superficie pública runtime; el wiring interno de esos modales permanece en sus módulos renderer dedicados.
- Modal de presets / validación WPM:
  - `renderer.preset_alerts.wpm_invalid` mantiene la misma key, pero su semántica final pasa a depender de placeholders `{min}` / `{max}` resueltos en runtime en vez de texto estático.
  - `create-preset` y `edit-preset` mantienen canal y shape healthy-path, pero endurecen failure-path para rechazar presets con `wpm` fuera del rango canónico `10..700` también desde main.
- Preload listener APIs (Issue #161):
  - `window.editorAPI.onInitText(cb)`, `window.editorAPI.onExternalUpdate(cb)` y `window.editorAPI.onForceClear(cb)` pasan a seguir el contrato `onX(cb) -> unsubscribe`, manteniendo canales (`editor-init-text`, `editor-text-updated`, `editor-force-clear`), payloads y timing healthy-path.
- IPC `get-app-config`:
  - mantiene el mismo shape `{ ok, maxTextChars, maxIpcChars }`.
  - actualiza sus valores efectivos a `maxTextChars = 50_000_000` y `maxIpcChars = 200_000_000`.
  - `window.electronAPI.onCurrentTextUpdated(cb)` y `window.electronAPI.onPresetCreated(cb)` pasan a seguir el contrato `onX(cb) -> unsubscribe`, manteniendo canales (`current-text-updated`, `preset-created`) y payloads healthy-path.
  - `window.presetAPI.onInit(cb)`, `window.taskEditorAPI.onInit(cb)`, `window.editorFindAPI.onInit(cb)` y `window.editorFindAPI.onState(cb)` quedan explícitamente documentados como listeners de replay/buffer; no cambia su semántica observable de replay asíncrono.
- Sitio web:
  - nuevas rutas públicas `/` y `/app-privacy/` dentro del bundle `website/public`.

### Archivos

- `electron/text_state.js`
- `electron/constants_main.js`
- `electron/preload.js`
- `electron/editor_preload.js`
- `electron/menu_builder.js`
- `public/renderer.js`
- `public/index.html`
- `public/style.css`
- `public/js/results_time_multiplier.js`
- `public/js/main_logo_links.js`
- `public/js/info_modal_links.js`
- `public/js/notify.js`
- `public/js/import_extract_entry.js`
- `public/js/import_extract_drag_drop.js`
- `public/js/import_extract_status_ui.js`
- `public/js/import_extract_route_choice_modal.js`
- `public/js/import_extract_apply_modal.js`
- `public/js/import_extract_ocr_activation_disclosure_modal.js`
- `public/js/import_extract_ocr_activation_recovery.js`
- `public/js/import_extract_ocr_disconnect.js`
- `public/js/text_apply_canonical.js`
- `public/js/current_text_snapshots.js`
- `public/js/constants.js`
- `public/assets/patreon.png`
- `public/preset_modal.js`
- `public/editor.js`
- `public/task_editor.js`
- `i18n/arn/renderer.json`
- `i18n/de/renderer.json`
- `i18n/en/renderer.json`
- `i18n/es/es-cl/renderer.json`
- `i18n/es/renderer.json`
- `i18n/fr/renderer.json`
- `i18n/it/renderer.json`
- `i18n/pt/renderer.json`
- `docs/test_suite.md`
- `docs/tree_folders_files.md`
- `docs/issues/issue_174.md`
- `public/info/acerca_de.html`
- `public/info/instrucciones.es.html`
- `public/info/instrucciones.en.html`
- `website/public/index.html`
- `website/public/app-privacy/index.html`
- `docs/changelog_detailed.md`

---

## [0.1.6] toT - Iteraciones

- Fecha: `2026-02-19`
- Último commit: `f0d7690baa50aa566fd37704a0e591c46ce6565a`

### Resumen

- Selector de texto (Issue #131): nuevo flujo de append iterado con `N` repeticiones en un solo clic de `📋+` (lectura única de portapapeles, normalización/clamp de `N`, validación previa de tamaño y una sola escritura IPC).
- Velocidad de lectura (WPM): el slider de la ventana principal pasa a mapeo no lineal suave (exponencial leve) sin saltos de enteros; se amplía el rango operativo a `10..700` en slider e inputs numéricos.
- Rendimiento/sincronización: corregida la demora de actualización de la ventana principal cuando el editor la cubre completa (`backgroundThrottling:false` en `mainWin`).
- Canonicalización de texto vigente: `electron/text_state.js` normaliza saltos de línea a `LF` (`\n`) tanto en bootstrap como en `set-current-text`, y persiste la versión normalizada cuando corresponde.
- Estado de texto vigente: `public/renderer.js` elimina la doble autoridad local y usa `current-text-updated` como fuente única de sincronización UI.
- Editor manual: endurecimiento de límites de entrada (`beforeinput`) y del pipeline `paste`/`drop` para evitar overshoot/truncado reactivo y ecos locales.

### Agregado

- Selector de texto (Issue #131): nuevo input numérico `appendRepeatInput` junto a `📋+` para repetir append del portapapeles `N` veces en un solo click.
- Task Editor (comentarios): nuevo botón `commentSnapshotClear` (`🗙`) para quitar el `snapshotRelPath` seleccionado de la fila antes de guardar el comentario.
- i18n (accesibilidad): nuevas claves `renderer.main.aria.*` para `wpmInput`, `wpmSlider`, presets de velocidad, toggle de modo preciso y controles del cronómetro/ventana flotante.
- i18n (tareas): nuevas claves `renderer.tasks.buttons.clear_snapshot`, `renderer.tasks.tooltips.snapshot_select` y `renderer.tasks.tooltips.snapshot_clear` en `en`, `es`, `arn`, `de`, `es/es-cl`, `fr`, `it`, `pt`.
- i18n (selector de texto): cobertura de `renderer.main.tooltips.append_repeat` en `arn`, `de`, `es/es-cl`, `fr`, `it`, `pt`.
- Editor: nueva alerta `renderer.editor_alerts.drop_limit` para diferenciar el límite de `drop` del límite de `paste`.

### Cambiado

- `public/renderer.js` (Issue #131): el flujo `📋+` ahora:
  - lee portapapeles una sola vez;
  - normaliza `N` (si no es entero válido `>=1`, usa `1`; clamp superior a `MAX_APPEND_REPEAT`);
  - construye el texto final equivalente a `N` clicks consecutivos, aplicando la regla de joiner por iteración (`\n` o `\n\n` según el acumulado);
  - valida tamaño proyectado contra `maxIpcChars` antes de `setCurrentText(...)`;
  - mantiene una sola llamada a `setCurrentText({ text, meta:{ source:'main-window', action:'append_newline' } })`;
  - mantiene notificación de truncado solo cuando `main` reporta `resp.truncated`.
- UI: ajuste visual de `.append-repeat-input` para diferenciarlo de botones (`btn-standard`) y mejorar legibilidad/foco.
- `public/js/constants.js`: nuevo `MAX_APPEND_REPEAT = 9_999`.
- WPM slider/UI:
  - `public/js/constants.js`: `WPM_MIN/WPM_MAX` pasan a `10/700` y se agregan `WPM_SLIDER_STEP`, `WPM_SLIDER_CURVE` y `WPM_SLIDER_EXP_STRENGTH`.
  - `public/js/wpm_curve.js` (nuevo): módulo de mapeo discreto slider↔WPM (curva `linear/exp`) que garantiza cobertura completa de enteros (`10..700`) sin gaps.
  - `public/renderer.js`: integración mínima del módulo (`wpmFromSliderControl`, `sliderControlFromWpm`, `syncWpmControls`) en init y sincronización slider/input/presets.
  - `public/index.html` y `public/preset_modal.html`: actualización de límites visibles `min/max` de WPM a `10/700`.
- `public/renderer.js`: se elimina la doble autoridad de estado para texto vigente; `clipboard overwrite`, `clipboard append` y `clear` ya no aplican sincronización optimista local y dependen de `current-text-updated` como fuente única.
- `public/renderer.js`: `onCurrentTextUpdated` pasa a requerimiento de arranque (fail-fast) y se valida `hasCurrentTextSubscription` antes de aceptar éxito de `setCurrentText(...)`.
- `public/editor.js`: refactor del pipeline de transferencia de texto (`paste`/`drop`) a un handler común (`handleTextTransferInsert`) con configuración por acción.
- `public/editor.js`: el límite de escritura se controla en `beforeinput` con capacidad real de inserción (`getInsertionCapacity`, contemplando selección), en lugar de truncar post-input.
- `public/editor.js`: `applyExternalUpdate(...)` aplica `suppressLocalUpdate` durante sincronización externa para evitar reenvíos locales no deseados.
- `electron/text_state.js`: normalización de saltos de línea a `LF` (`\n`) en init y en `set-current-text`; si el texto se normaliza/trunca en bootstrap, se persiste la versión canónica.
- `public/js/current_text_snapshots.js`: ajuste de duración de toasts (`save/load` OK a `2500ms`, truncado a `3500ms`).
- `public/task_editor.html`, `public/task_editor.css`, `public/task_editor.js`: ajustes de UI del modal de comentario (cierres `🗙`, botón clear compacto, títulos/aria para snapshot select/clear).
- `electron/editor_find_main.js`: ventana Find del editor sin sombra (`hasShadow:false`) y sin `thickFrame`.
- Documentación/manuales:
  - `docs/test_suite.md`: casos nuevos/actualizados para append repetido, normalización/clamp de `N` y guardas de overflow.
  - `public/info/instrucciones.es.html`, `public/info/instrucciones.en.html`: se documenta el input `1-9999` de repetición de append y su normalización (`N inválido => 1`).
- Assets de manual: actualización de capturas en `public/assets/instrucciones/*` para reflejar UI/flujo vigentes.
- `public/editor.html`: normalización de formato/indentación (sin cambios funcionales).

### Arreglado

- Editor maximizado/cubriendo monitor completo: se corrige la demora de actualización en ventana principal desactivando throttling por oclusión (`backgroundThrottling:false`) en `mainWin`.
- Editor: se corrige el doble update/eco local al recibir sincronizaciones externas desde main.
- Editor: se corrigen edge cases del límite de caracteres al escribir (incluyendo reemplazo de selección y salto de línea), evitando overshoot temporal y truncado reactivo.

### Contratos tocados

- Sin cambios contractuales de IPC/storage/IDs en este tramo; los cambios se concentran en sincronización renderer, validaciones locales, accesibilidad, UX y documentación.

### Archivos

- Main/estado:
  - `electron/main.js`
  - `electron/text_state.js`
  - `electron/editor_find_main.js`
- Renderer/UI:
  - `public/index.html`
  - `public/preset_modal.html`
  - `public/style.css`
  - `public/js/constants.js`
  - `public/js/wpm_curve.js`
  - `public/renderer.js`
  - `public/editor.html`
  - `public/editor.js`
  - `public/js/current_text_snapshots.js`
  - `public/task_editor.css`
  - `public/task_editor.html`
  - `public/task_editor.js`
- i18n:
  - `i18n/arn/renderer.json`
  - `i18n/de/renderer.json`
  - `i18n/en/renderer.json`
  - `i18n/es/es-cl/renderer.json`
  - `i18n/es/renderer.json`
  - `i18n/fr/renderer.json`
  - `i18n/it/renderer.json`
  - `i18n/pt/renderer.json`
- Documentación:
  - `docs/test_suite.md`
  - `public/info/instrucciones.en.html`
  - `public/info/instrucciones.es.html`
- Assets/manual:
  - `public/assets/instrucciones/cronometro.png`
  - `public/assets/instrucciones/editor-manual-sobre-ventana-principal.png`
  - `public/assets/instrucciones/editor-tareas-library.png`
  - `public/assets/instrucciones/editor-tareas.png`
  - `public/assets/instrucciones/guia-basica.gif`
  - `public/assets/instrucciones/resultados-conteo.png`
  - `public/assets/instrucciones/selector-texto-ventana-principal.png`
  - `public/assets/instrucciones/selector-velocidad-ventana-principal.png`
  - `public/assets/instrucciones/toggle-modo-preciso.png`
  - `public/assets/instrucciones/ventana-principal-completa.en.png`
  - `public/assets/instrucciones/ventana-principal-completa.png`

---

## [0.1.5] toT - reemplazo find/search editor

### Fecha release y último commit

- Fecha: `2026-02-18`
- Último commit: `3041dbf630f69500fa36e84d9e2c2536283fd879`

### Resumen de cambios

- Editor (Find/Search): reemplazo del sistema de búsqueda manual embebido por una ventana dedicada, controlada desde main y basada en `webContents.findInPage`.
- Superficie de búsqueda: la UI de búsqueda dejó de coexistir en el mismo DOM del editor; además se redujo exposición de textos de la barra inferior del editor moviendo labels a `data-label` + pseudo-elementos CSS.
- Snapshots: endurecimiento de validaciones y normalización del flujo de selección/carga por ruta relativa (`snapshotRelPath`) para uso desde Task Editor.
- UI/i18n: ajustes de títulos de ventanas (`toT — ...`), nuevas claves de snapshot en tareas y limpieza de textos hardcodeados en inglés en el editor de tareas.
- Cleanup policy gate (Issue #127, Nivel 3): cierre de auditoría bridge file-by-file con foco principal en renderer (`public/**`), más ajustes complementarios en main (`electron/**`), manteniendo intacto el contrato healthy-path.

### Agregado

- Main: nuevo módulo `electron/editor_find_main.js` para búsqueda nativa del editor:
  - ciclo de vida de la ventana de búsqueda (`BrowserWindow` hijo del editor);
  - atajos `Ctrl/Cmd+F`, `F3`, `Shift+F3`, `Esc` vía `before-input-event`;
  - ejecución de `findInPage(...)`, consumo de `found-in-page` y limpieza con `stopFindInPage('clearSelection')`;
  - sincronización de estado `{ query, matches, activeMatchOrdinal, finalUpdate }` hacia la UI de búsqueda.
- Preload: nuevo `electron/editor_find_preload.js` que expone `window.editorFindAPI` para la ventana de búsqueda.
- UI: nueva ventana de búsqueda del editor:
  - `public/editor_find.html`
  - `public/editor_find.css`
  - `public/editor_find.js`
- i18n (tareas): nuevas claves para flujo de snapshot en comentario:
  - `renderer.tasks.buttons.snapshot`
  - `renderer.tasks.buttons.select_snapshot`
  - `renderer.tasks.tooltips.snapshot_load`

### Cambiado

- `electron/main.js`:
  - integra `editorFindMain.attachEditorWindow(editorWin)` al crear editor;
  - registra IPC de find (`editorFindMain.registerIpc(ipcMain)`);
  - cierra la ventana de búsqueda como best-effort al cerrar la main window.
- `electron/settings.js`:
  - `broadcastSettingsUpdated(...)` ahora incluye `editorFindWin`;
  - la política de ocultar menú en ventanas secundarias ahora también aplica a `editorFindWin`.
- `public/editor.html`, `public/editor.css`, `public/editor.js`:
  - se elimina la find bar embebida y el overlay manual de highlights;
  - barra inferior migra a labels por atributo (`data-label`) renderizados por CSS (`::before` / `::after`);
  - `btnCalc` pasa a semántica visual `CALC/SAVE` y checkbox a texto de auto-guardar/auto-recalcular.
- `electron/current_text_snapshots_main.js`:
  - refactor de helpers (`getSnapshotsRoot`, `validateSelectedSnapshot`, `parseSnapshotFile`, etc.);
  - validaciones explícitas de `realpath`, contención y schema antes de responder;
  - diálogos asociados a la ventana dueña del sender (fallback a `mainWin`).
- Task Editor (`public/task_editor.js`, `public/task_editor.html`, `public/task_editor.css`):
  - botones de acción sin fallback hardcodeado en inglés;
  - botón de snapshot de comentario con estilo compacto (`icon-btn--tiny`);
  - ajustes de anchos por defecto de columnas y textos base de modales.
- i18n (`i18n/*/renderer.json` en `arn`, `de`, `en`, `es`, `es/es-cl`, `fr`, `it`, `pt`):
  - títulos de editor/tareas pasan a formato `toT — ...`;
  - cierre de find usa ícono `🗙`;
  - se retiran claves de wrap (`status_wrap_start`, `status_wrap_end`) en `renderer.editor_find`.
- `public/flotante.html`: título actualizado a `toT — Cronómetro flotante`.
- Alineación de failure-mode bridge (Issue #127):
  - **renderer (principal):** se homogeniza el manejo de bridges en `public/**` con fail-fast explícito en dependencias requeridas de arranque (ej. `window.getLogger` y contratos core por módulo), guard + continuidad en capacidades opcionales y diagnósticos no silenciosos/deduplicados;
  - **main (complementario):** se endurece fail-fast explícito de contratos requeridos de registro IPC (`registerIpc` / `registerLinkIpc`) para evitar registro silencioso o fallo implícito;
  - se ajusta dedupe por frecuencia real (`warn/warnOnce`, `error/errorOnce`) siguiendo `electron/log.js` y `public/js/log.js`;
  - se completa evidencia por archivo en `docs/cleanup/_evidence/Issue_127.md` bajo `## Tracking` (incluye ledger por archivo y frontera Level 4).

### Arreglado

- Búsqueda del editor:
  - cierre/reapertura limpia estado activo de búsqueda y retorna foco al textarea del editor;
  - sincronización de navegación con el match activo reportado por `found-in-page`.
- Task Editor:
  - regresión en nombre de tarea: el trim se mueve a validación de guardado (ya no se recorta durante edición en `clampTaskName`).
- Snapshots:
  - mejores diagnósticos y rutas de error (`warn`) en selección/carga desde Task Editor;
  - se reduce ambigüedad de metadatos al aplicar snapshot cargado usando `source: 'main-window'`.
- Bridge/IPC (Issue #127):
  - **renderer (principal):** corrección de rutas con fail-fast implícito, guards faltantes y/o fallback silencioso en módulos de UI/bridge (`public/renderer.js`, `public/editor.js`, `public/task_editor.js`, `public/js/*`, etc.), sin alterar contratos ni ordering;
  - **main (complementario):** corrección puntual de contratos de registro IPC requeridos y validaciones de arranque en módulos `electron/*` auditados;
  - cobertura y consistencia de diagnóstico en rutas opcionales/best-effort sin alterar canalización healthy-path.

### Removido

- Sistema legacy de búsqueda manual en `public/editor.js` (count local, wrap-status local y overlay DOM de resaltado).
- Barra de búsqueda embebida en `public/editor.html` y estilos asociados en `public/editor.css`.

### Contratos tocados

- IPC nuevos (find window → main, `invoke`):
  - `editor-find-set-query`:
    - Payload: `query` (`string`)
    - OK: `{ ok:true, requestId? }`
    - Error: `{ ok:false, error:'unauthorized'|... }`
  - `editor-find-next`:
    - Payload: ninguno
    - OK: `{ ok:true, requestId? }` o `{ ok:true, skipped:'empty query' }`
    - Error: `{ ok:false, error:'unauthorized'|... }`
  - `editor-find-prev`:
    - Payload: ninguno
    - OK: `{ ok:true, requestId? }` o `{ ok:true, skipped:'empty query' }`
    - Error: `{ ok:false, error:'unauthorized'|... }`
  - `editor-find-close`:
    - Payload: ninguno
    - OK: `{ ok:true }`
    - Error: `{ ok:false, error:'unauthorized'|... }`
- IPC nuevos (main → find window, `send`):
  - `editor-find-init`: payload `{ query, matches, activeMatchOrdinal, finalUpdate }`
  - `editor-find-state`: payload `{ query, matches, activeMatchOrdinal, finalUpdate }`
  - `editor-find-focus-query`: payload `{ selectAll:boolean }`
- Preload API nueva (`window.editorFindAPI`):
  - `setQuery(query)`, `next()`, `prev()`, `close()`
  - `onInit(cb)`, `onState(cb)`, `onFocusQuery(cb)`
  - `getSettings()`, `onSettingsChanged(cb)`
- IPC ajustado (snapshot select):
  - `current-text-snapshot-select`:
    - OK (actual): `{ ok:true, snapshotRelPath }`
    - Se removieron del payload OK: `path`, `filename`, `bytes`, `mtime`.
- Issue #127 (Nivel 3): **sin cambios contractuales adicionales** en canales IPC, payload/return shapes, side effects u ordering del healthy-path; los cambios se limitaron a enforcement de failure-path/diagnóstico.

### Archivos

- Main/preload:
  - `electron/main.js`
  - `electron/settings.js`
  - `electron/current_text_snapshots_main.js`
  - `electron/editor_find_main.js` (nuevo)
  - `electron/editor_find_preload.js` (nuevo)
- Renderer/UI:
  - `public/editor.html`
  - `public/editor.css`
  - `public/editor.js`
  - `public/editor_find.html` (nuevo)
  - `public/editor_find.css` (nuevo)
  - `public/editor_find.js` (nuevo)
  - `public/task_editor.html`
  - `public/task_editor.css`
  - `public/task_editor.js`
  - `public/flotante.html`
- i18n:
  - `i18n/arn/renderer.json`
  - `i18n/de/renderer.json`
  - `i18n/en/renderer.json`
  - `i18n/es/renderer.json`
  - `i18n/es/es-cl/renderer.json`
  - `i18n/fr/renderer.json`
  - `i18n/it/renderer.json`
  - `i18n/pt/renderer.json`
- Bridge alignment (Issue #127, auditados):
  - `public/renderer.js`
  - `public/language_window.js`
  - `public/flotante.js`
  - `public/preset_modal.js`
  - `public/editor.js`
  - `public/editor_find.js`
  - `public/task_editor.js`
  - `public/js/crono.js`
  - `public/js/presets.js`
  - `public/js/menu_actions.js`
  - `public/js/i18n.js`
  - `public/js/notify.js`
  - `public/js/current_text_snapshots.js`
  - `public/js/count.js`
  - `public/js/format.js`
  - `public/js/info_modal_links.js`
  - `electron/main.js`
  - `electron/text_state.js`
  - `electron/settings.js`
  - `electron/presets_main.js`
  - `electron/tasks_main.js`
  - `electron/current_text_snapshots_main.js`
  - `electron/editor_find_main.js`
  - `electron/updater.js`
  - `electron/link_openers.js`
  - `electron/menu_builder.js`
  - evidencia consolidada: `docs/cleanup/_evidence/Issue_127.md`

---

## [0.1.4] toT - nuevo editor de tareas y snapshots

### Fecha release y último commit

- Fecha: `2026-02-16`
- Último commit: `6971888588e60adcc94651358195f241f6681138`

### Resumen de cambios

- Snapshots del texto vigente (Issue #50): controles **Cargar/Guardar** con diálogos nativos para guardar el texto vigente como snapshot y cargar uno sobrescribiendo el texto vigente (con confirmación).
- Tareas (Issue #50): nueva ventana para gestionar listas de lectura (tiempo estimado, % completado, tiempo restante, enlaces y comentarios), con controles **Nueva/Cargar** en la ventana principal y persistencia bajo `config/tasks/`.

### Agregado

- Selector de texto (Issue #50): botones `Cargar` y `Guardar` junto a `🗑` en los controles del preview del texto vigente.
- Persistencia (Issue #50): snapshots JSON `{ "text": "<string>" }` bajo `config/saved_current_texts/` (se permiten subcarpetas).
- Main (Issue #50): `electron/current_text_snapshots_main.js`:
  - `showSaveDialog` / `showOpenDialog`;
  - confirmación al **cargar** (reemplazar texto vigente);
  - nombre por defecto `current_text_<N>.json`;
  - saneamiento de nombre: espacios → `_`, y base name restringido a `[A-Za-z0-9_-]` (fuerza `.json`);
  - chequeo de contención bajo `config/saved_current_texts/` usando `realpath` + `relative` (defensa contra escapes).
- Renderer (Issue #50): helper `public/js/current_text_snapshots.js` expone `saveSnapshot()` / `loadSnapshot()` y mapea `{ ok, code }` a `Notify` (sin wiring DOM).
- Selector de texto (Tareas): botones `📝` (nueva tarea) y `🗃️` (cargar tareas) en los controles del preview del texto vigente.
- Ventana (Tareas): nueva ventana **Editor de Tareas** (`public/task_editor.html` + `public/task_editor.js`) con tabla editable:
  - columnas: `Texto`, `Tiempo`, `%`, `R` (restante), `Tipo`, `Enlace`, `Comentario`, `Acciones`;
  - cálculo de **restante** por fila y **total** (sumatoria de restantes);
  - modales de **comentario** y **biblioteca** (cargar filas reutilizables).
- Persistencia (Tareas):
  - listas de tareas bajo `config/tasks/lists/**/*.json`;
  - biblioteca reutilizable bajo `config/tasks/library.json`;
  - allowlist de hosts para enlaces HTTPS bajo `config/tasks/allowed_hosts.json`;
  - anchos de columna del editor bajo `config/tasks/column_widths.json`;
  - posición del Task Editor (solo `x`,`y`) bajo `config/tasks/task_editor_position.json`.
- Main (Tareas): `electron/tasks_main.js` registra IPC para abrir/guardar/cargar/borrar tareas, biblioteca, anchos de columnas y apertura de enlaces (con confirmación y reglas de allowlist).
- Main (Tareas): `electron/task_editor_position.js` persiste/restaura posición (`x`,`y`) del Task Editor y valida contra work areas disponibles (multi-display).
- Preload (Tareas): `electron/task_editor_preload.js` expone `window.taskEditorAPI` (Task Editor) y maneja replay de `task-editor-init` si llega antes de registrar callbacks.

### Cambiado

- `electron/text_state.js`: se extrae `applyCurrentText(...)`; `set-current-text` lo reutiliza; el load de snapshot aplica el texto por el mismo pipeline (normalización/truncado + broadcasts).
- `electron/fs_storage.js`: helpers `getCurrentTextSnapshotsDir()` / `ensureCurrentTextSnapshotsDir()`.
- `electron/main.js`: se incorpora `taskEditorWin` (ventana fija 1200×720, no redimensionable/maximizables) y wiring para abrirla/mostrarla desde IPC; al cerrar `mainWin`, se fuerza el cierre del Task Editor si está vivo.
- `electron/settings.js`: `broadcastSettingsUpdated(...)` incluye `taskEditorWin`; el “hide menu in secondary windows” considera Task Editor.
- `electron/fs_storage.js`: se agregan helpers/paths y `ensureTasksDirs()` para `config/tasks/`; `loadJson()` reconoce `task_editor_position.json` como archivo “known” (nota de primer uso).
- `electron/link_openers.js`: internaliza logger (ya no recibe `log` desde `main`) y simplifica firmas de helpers (`getTempDir`, `copyToTemp`, `openPathWithLog`, `registerLinkIpc`).
- Manual (`public/info/instrucciones.es.html`, `public/info/instrucciones.en.html`): se agrega sección/paso de **Tareas** (Task Editor) y se actualizan notas de persistencia local (incluye tareas).
- Logging/diagnóstico: se agregan mensajes `log.debug('<module> starting...')` al inicio de múltiples módulos main/renderer para trazabilidad de arranque.

### Contratos tocados

- IPC (renderer → main, `invoke`):
  - `current-text-snapshot-save`. Payload: ninguno.
    - OK: `{ ok:true, path, filename, bytes, mtime, length }`
    - Error: `{ ok:false, code:'CANCELLED'|'PATH_OUTSIDE_SNAPSHOTS'|'WRITE_FAILED', message? }`
  - `current-text-snapshot-load`. Payload: ninguno.
    - OK: `{ ok:true, path, filename, bytes, mtime, truncated, length }`
    - Error: `{ ok:false, code:'CANCELLED'|'CONFIRM_DENIED'|'PATH_OUTSIDE_SNAPSHOTS'|'READ_FAILED'|'INVALID_JSON'|'INVALID_SCHEMA', message? }`
  - `open-task-editor`. Payload: `{ mode:'new'|'load' }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'UNAVAILABLE'|'CANCELLED'|'PATH_OUTSIDE_TASKS'|'READ_FAILED'|'INVALID_JSON'|'INVALID_SCHEMA', message? }`
- IPC (task editor → main, `invoke`):
  - `task-list-save`. Payload: `{ meta, rows }`
    - OK: `{ ok:true, path, meta }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'CANCELLED'|'PATH_OUTSIDE_TASKS'|'INVALID_SCHEMA'|'WRITE_FAILED', message? }`
  - `task-list-delete`. Payload: `{ path }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'INVALID_REQUEST'|'CONFIRM_DENIED'|'PATH_OUTSIDE_TASKS'|'WRITE_FAILED', message? }`
  - `task-library-list`. Payload: ninguno.
    - OK: `{ ok:true, items }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'READ_FAILED', message? }`
  - `task-library-save`. Payload: `{ row, includeComment }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'CONFIRM_DENIED'|'INVALID_SCHEMA'|'READ_FAILED'|'WRITE_FAILED', message? }`
  - `task-library-delete`. Payload: `{ texto }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'INVALID_REQUEST'|'NOT_FOUND'|'CONFIRM_DENIED'|'READ_FAILED'|'WRITE_FAILED', message? }`
  - `task-columns-load`. Payload: ninguno.
    - OK: `{ ok:true, widths }` (widths puede ser `null` en primer uso)
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'READ_FAILED', message? }`
  - `task-columns-save`. Payload: `{ widths }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'INVALID_SCHEMA'|'WRITE_FAILED', message? }`
  - `task-open-link`. Payload: `{ raw }`
    - OK: `{ ok:true }`
    - Error: `{ ok:false, code:'UNAUTHORIZED'|'CONFIRM_DENIED'|'LINK_MISSING'|'LINK_BLOCKED'|'OPEN_FAILED'|'ERROR', message? }`
- IPC (eventos, `send`):
  - main → task editor: `task-editor-init` (envía `{ mode, task, sourcePath }`).
  - main → task editor: `task-editor-request-close` (handshake de cierre por cambios sin guardar).
  - task editor → main: `task-editor-confirm-close`.
- Preload API (`window.electronAPI`, agregado):
  - `saveCurrentTextSnapshot(): Promise<...>`
  - `loadCurrentTextSnapshot(): Promise<...>`
  - `openTaskEditor(mode: 'new'|'load'): Promise<...>`
- Preload API (`window.taskEditorAPI`, nuevo; disponible en `task_editor.html`):
  - `onInit(cb): unsubscribe`
  - `saveTaskList(payload)`, `deleteTaskList(path)`
  - `listLibrary()`, `saveLibraryRow(row, includeComment)`, `deleteLibraryEntry(texto)`
  - `openTaskLink(raw)`
  - `getColumnWidths()`, `saveColumnWidths(widths)`
  - `getSettings()`, `onSettingsChanged(cb): unsubscribe`
  - `onRequestClose(cb): unsubscribe`, `confirmClose()`
- Storage (nuevo):
  - `config/saved_current_texts/**/*.json`: schema `{ "text": "<string>" }`
  - `config/tasks/lists/**/*.json`: schema `{ meta:{ name, createdAt, updatedAt }, rows:[{ texto, tiempoSeconds, percentComplete, tipo, enlace, comentario }] }`
  - `config/tasks/library.json`: schema `[{ texto, tiempoSeconds, tipo, enlace, comentario? }]`
  - `config/tasks/allowed_hosts.json`: schema `["example.com", ...]`
  - `config/tasks/column_widths.json`: schema `{ "<colKey>": <pxInt>, ... }`
  - `config/tasks/task_editor_position.json`: schema `{ "x": <number>, "y": <number> }`

### Archivos

- `public/index.html`
- `public/renderer.js`
- `public/js/current_text_snapshots.js`
- `electron/current_text_snapshots_main.js`
- `electron/preload.js`
- `electron/text_state.js`
- `electron/fs_storage.js`
- i18n: `i18n/en/renderer.json`, `i18n/es/renderer.json`, `i18n/en/main.json`, `i18n/es/main.json`
- `electron/main.js`
- `electron/tasks_main.js`
- `electron/task_editor_preload.js`
- `electron/task_editor_position.js`
- `electron/settings.js`
- `electron/link_openers.js`
- `electron/menu_builder.js`
- `electron/editor_state.js`
- `electron/presets_main.js`
- `electron/updater.js`
- `public/task_editor.html`
- `public/task_editor.js`
- `public/info/instrucciones.es.html`
- `public/info/instrucciones.en.html`
- `public/js/count.js`
- `public/js/crono.js`
- `public/js/format.js`
- `public/js/i18n.js`
- `public/js/info_modal_links.js`
- `public/js/menu_actions.js`
- `public/js/notify.js`
- `public/js/presets.js`
- `public/language_window.js`

---

## [0.1.3] toT - nueva columna vertebral

### Fecha release y último commit

- Fecha: `2026-02-11`
- Último commit: `20e671f68a2878277acd720e1308b932bc3ba8f8`

### Resumen de cambios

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

### Agregado

- Arranque (Issue #102):
  - Splash overlay bloqueante en `public/index.html` + `public/style.css` (visible al primer paint; captura interacción).
  - Señales de handshake de arranque (IPC, nombres exactos):
    - `startup:renderer-core-ready` (renderer → main)
    - `startup:ready` (main → renderer)
    - `startup:splash-removed` (renderer → main)
  - Preload: helpers en `window.electronAPI` para emitir/escuchar señales de arranque (`sendStartupRendererCoreReady`, `onStartupReady`, `sendStartupSplashRemoved`).

### Cambiado

- Renderer (Issue #102): bootstrap en un único orquestador con secuencia explícita, eliminando:
  - inicializaciones duplicadas,
  - recomputes/refresh de arranque repetidos,
  - dependencias implícitas entre “bloques” paralelos.
- Renderer (Issue #102): **pre-READY effectless**:
  - se registran temprano listeners/suscripciones (para no perder señales/eventos),
  - pero se **gatean solo** efectos visibles y side-effects user-facing antes del desbloqueo,
  - y se permite instalación de estado/cachés necesarias para cerrar el arranque (sin UI effects).
- Main (Issue #102): se introduce un gate explícito para rutas user-triggered (IPC/atajos/ventanas auxiliares):
  - pre-READY: acciones ignoradas con logs deduplicados (sin efectos visibles),
  - post-READY: ejecución normal.
- Menú y atajos (Issue #102):
  - dispatch **late-bound** (resuelve ventana/webContents al momento de invocar; evita capturas tempranas),
  - permanece **inerte** hasta confirmación post-desbloqueo del renderer.
- Flujo de idioma (Issue #102, primera ejecución):
  - resolución determinística (selección o fallback explícito),
  - se evita creación redundante de la ventana principal desde handlers laterales del flujo de idioma.
- Updater (Issue #102): el chequeo inicial se difiere a **post-desbloqueo**, evitando efectos antes de que la app sea realmente utilizable.
- Presets (Issue #102):
  - carga y selección se alinean a “snapshot único” de settings de arranque,
  - resolución de preset seleccionado se vuelve determinística (persistido → currentPresetName → fallback).

### Arreglado

- Cronómetro: el formateo numérico de la velocidad real (WPM) ahora usa `settingsCache.numberFormatting` (mismos separadores que “Resultados del conteo”), evitando defaults hardcodeados y eliminando el warning `format.numberFormatting.missing` (`[WARN][format] numberFormatting missing; using hardcoded defaults.`).
- Cronómetro (Issue #106): al cambiar el modo de conteo (simple/preciso) se aplica la misma política canónica que en cambio de texto (`cronoController.handleTextChange(...)`), evitando `realWpm` stale tras alternar modo:
  - PAUSED (`elapsed > 0`): recálculo inmediato de `realWpm` con el modo vigente.
  - RUNNING: sin pausa ni recálculo (idéntico al cambio de texto vigente).
  - ZERO/RESET (`elapsed == 0`): no se inventa WPM; texto vacío respeta la regla fuerte de reset.
  - Se gatilla por toggle UI y por updates de settings (`settingsChangeHandler`), usando `previousText=null` como sentinel (sin copiar texto).
- Split explícito de responsabilidades para un conteo más ágil:
  - `updatePreviewAndResults(text)`: queda como **único pipeline text-dependiente**. Recalcula preview + conteo (`contarTexto(...)`) + separadores/formato numérico y actualiza chars/palabras/tiempo. En este mismo paso **cachea** los stats en `currentTextStats`.
  - `updateTimeOnlyFromStats()`: updater **WPM-only**. Recalcula **solo** el tiempo (`getTimeParts(currentTextStats.palabras, wpm)`) y actualiza `resTime`, sin preview, sin `contarTexto`, sin formateo/actualización de chars/palabras.
- Entry points WPM-only migrados a `updateTimeOnlyFromStats()`:
  - cambio de preset vía `<select>` (después de `resolvePresetSelection(...)`, manteniendo apply+persist en presets.js)
  - `wpmSlider` (`input`)
  - `wpmInput` (`blur`)
- Flotante (Issue #107): al soltar en el borde entre monitores (Windows 11, 2 pantallas), el clamp del `workArea` ya no desplaza la ventana hacia el centro ni rompe el drag:
  - se removió el path `win32` que hacía snap inmediato en `moved`;
  - el snap se ejecuta solo tras debounce (`endMoveMs`) luego de la última señal `move/moved`, armado por `will-move` (Windows/macOS) y con Linux tratado como user-driven.

### Removido

- Arranque (Issue #102):
  - Renderer: bootstrap duplicado (doble IIFE) reemplazado por un orquestador único.
  - Renderer: llamadas duplicadas de arranque a `updatePreviewAndResults(...)` (un solo kickoff inicial).
  - Renderer: llamada bootstrap a `setCurrentTextAndUpdateUI(...)` para la carga inicial del texto (ahora: instalación de estado pre-READY + UI effects solo post-READY).
  - Main: scheduling del updater antes del desbloqueo (ahora strictly post-desbloqueo).
  - Main: creación de main window desde el cierre de la ventana de idioma (ahora centralizado en resolución determinística).
  - Presets: lectura duplicada de settings dentro del loader (ahora se consume snapshot de settings ya leído en el orquestador).

### Contratos tocados

- IPC (nuevos canales):
  - `startup:renderer-core-ready` (renderer → main). Payload: ninguno.
  - `startup:ready` (main → renderer). Payload: ninguno.
  - `startup:splash-removed` (renderer → main). Payload: ninguno.
- Preload API (`window.electronAPI`, agregado):
  - `sendStartupRendererCoreReady(): void`
  - `onStartupReady(cb: () => void): () => void` (retorna función de unsubscribe)
  - `sendStartupSplashRemoved(): void`
- `electron/menu_builder.js`:
  - `buildAppMenu(lang, opts)` acepta opcionalmente:
    - `resolveMainWindow(): BrowserWindow|null` (late-binding del target)
    - `isMenuEnabled(): boolean` (gate de dispatch)
- `public/js/presets.js` (`window.RendererPresets`):
  - `loadPresetsIntoDom({... , settings?})`: acepta snapshot de settings; ya no lee settings internamente para el arranque.
  - `resolvePresetSelection({...})`: helper explícito para resolver/aplicar/persistir la selección (persistido → fallback).

### Archivos

- electron/main.js
- electron/menu_builder.js
- electron/preload.js
- public/renderer.js
- public/js/presets.js
- public/js/crono.js
- public/index.html
- public/style.css

### Notas

- La interactividad se define por el retiro del splash (**un solo umbral**).
- Menú/atajos se habilitan tras confirmación `startup:splash-removed` (micro-gap intencional y aceptado).
- La previsualización/resultados del texto vigente pueden poblarse inmediatamente después del desbloqueo; el estado del texto y prerrequisitos ya quedaron instalados durante el arranque.

---

## [0.1.2] Con instrucciones

### Fecha release y último commit

- Fecha: `2026-01-16`
- Último commit: `<TBD>`

### Resumen de cambios

- El cronómetro deja de resetearse al modificar el texto vigente cuando el resultado queda **no vacío** (Issue #84).
- El cronómetro **solo** se resetea cuando el texto vigente queda **vacío** (desde cualquier flujo: overwrite/append/vaciar/editor).
- Se refactoriza el subsistema del cronómetro para reducir acoplamiento y eliminar duplicación de wiring/estado en `public/renderer.js`.
- Se habilita el info modal **“Links de interés”** (Issue #83): nuevo `public/info/links_interes.html` con referencia + DOI de Brysbaert (2019), y el menú deja de mostrar WIP.
- Se incorpora i18n del modal para **todos los idiomas disponibles** (keys `renderer.info.links_interes.*`).
- Manual de uso (Issue #85): se reemplaza el placeholder por contenido real con **3 secciones fijas** (IDs `#instrucciones`, `#guia-basica`, `#faq`), se agrega **HTML en inglés**, y se incorporan **assets locales** (PNG/GIF) para capturas/animaciones.
- El modo **Preciso** corrige el conteo de compuestos con guion (Issue #85): `e-mail`, `co-operate` y similares pasan a contar como **1 palabra**.
- Editor manual: se habilita búsqueda **Ctrl+F / Cmd+F** con barra de búsqueda, navegación de coincidencias (Enter/Shift+Enter, F3/Shift+F3), modo modal (no edita texto) y resaltado visible incluso con foco en el input.
- Selector de texto: se actualizan los íconos de overwrite/append del portapapeles a **`📋↺`** y **`📋+`**.

### Agregado

- Editor manual — Find:
  - Barra de búsqueda embebida con input + controles **Prev / Next / Close**.
  - Shortcuts: **Ctrl+F / Cmd+F** (abrir), **Enter / Shift+Enter** (siguiente/anterior), **F3 / Shift+F3** (siguiente/anterior), **Esc** (cerrar).
  - Resaltado visual propio (overlay) para la coincidencia activa, independiente del highlight nativo del `<textarea>`.

### Cambiado

- Reglas de actualización de WPM real (Issue #84):
  - En cambios de texto **no vacío**: no hay reset; la velocidad real solo se actualiza inmediatamente si el cronómetro está **pausado** y `elapsed > 0`.
  - Si `elapsed == 0`, no se recalcula nada (se mantiene estado neutral).
  - Si el cronómetro está **corriendo**, no se fuerza recalcular en el evento de cambio de texto (se mantiene el pipeline normal de actualización).
- Refactor cronómetro:
  - Se mueve el wiring del cronómetro y el “mirror state” del renderer a un controller (`RendererCrono.createController`) en `public/js/crono.js`.
  - Se estandariza el recompute async con un wrapper seguro (`safeRecomputeRealWpm`) para evitar rechazos no manejados.
  - Se eliminan listeners duplicados del input del cronómetro en `public/renderer.js` y se centralizan en el controller.
  - Las reglas por cambio de texto pasan a delegarse al controller (sin que el módulo se adueñe del ciclo de vida del texto).
- Selector de texto:
  - Los botones de overwrite/append del portapapeles cambian sus íconos a **`📋↺`** (sobrescribir) y **`📋+`** (agregar).
- Info modal “Links de interés” (Issue #83):
  - La acción de menú `links_interes` ahora abre `showInfoModal('links_interes')` (en lugar de notificación WIP).
  - Allowlist de links externos: se permite `doi.org` para abrir el DOI desde el modal.
- Manual de uso (Issue #85):
  - El manual deja de usar el enfoque anterior de traducción vía `data-i18n` y pasa a servirse como **HTML localizado por idioma** (ES/EN), manteniendo los IDs contractuales de secciones (`#instrucciones`, `#guia-basica`, `#faq`).
  - Se incorporan capturas/animaciones como **assets locales** (PNG/GIF) referenciados desde el HTML del manual, sin dependencias remotas (CSP-friendly).
- Editor manual — Find (modo modal):
  - Mientras Find está abierto el editor entra en modo **no editable** (readOnly), bloqueando input/paste/drop y capturando navegación global para evitar modificaciones accidentales.
  - Scroll interno al match mediante medición con mirror (no depende de `setSelectionRange()`).
  - Overlay de highlight alineado al scroll del textarea vía `transform` (sin recomputar geometría en cada scroll).

### Arreglado

- Cronómetro (Issue #84):
  - Ya no se pierde el tiempo acumulado al hacer overwrite/append o aplicar cambios desde el Editor manual si el texto vigente queda no vacío.
  - Al quedar el texto vigente vacío, el cronómetro se resetea completamente y queda en estado consistente (elapsed=0 y WPM real en estado neutral).
- Conteo (modo Preciso) — compuestos con guion (Issue #85):
  - Se implementa regla **“alnum join”**: se cuentan como **una sola palabra** secuencias alfa-numéricas unidas por guion **sin espacios** (incluye cadenas con múltiples guiones).
  - Set de guiones aceptados como joiners: `-` (U+002D), `‐` (U+2010), `-` (U+2011), `‒` (U+2012), `–` (U+2013), `−` (U+2212).
- Editor manual — Find:
  - Navegación next/prev ahora **siempre** lleva el scroll interno del textarea a la coincidencia.
  - Con Find abierto, **Enter ya no borra/reemplaza** texto (modo modal + captura de teclas).
  - El resaltado de coincidencia permanece visible aunque el foco se mantenga en el input del buscador (overlay).

### Archivos

- `public/renderer.js`
- `public/js/crono.js`
- `public/js/count.js`
- `public/info/links_interes.html`
- `electron/link_openers.js`
- `public/info/instrucciones.es.html`
- `public/info/instrucciones.en.html`
- `public/assets/instrucciones/*` (PNG/GIF)
- Editor manual (Find):
  - `public/editor.html`
  - `public/editor.css`
  - `public/editor.js`
  - i18n: keys `renderer.editor_find.*` en `i18n/**/renderer.json` (idiomas disponibles)
- i18n: keys `renderer.info.links_interes.*` en `i18n/**/renderer.json` (todos los idiomas disponibles).

---

## [0.1.1] Nuevos idiomas

### Fecha release y último commit

- Fecha: `2026-01-16`
- Último commit: `9b056a8`

### Resumen de cambios

- Se amplía i18n con 5 idiomas nuevos (Mapudungun `arn`, Français `fr`, Deutsch `de`, Italiano `it`, Português `pt`) y se mejoran textos existentes en `es`, `es-cl` y `en`.
- Se refactoriza `public/editor.js` para un manejo más robusto de selección/caret y sincronización con main; incluye el fix del caret al pegar.
- Se ajustan detalles de UX (nota de la ventana de idioma, símbolo del botón de editor) y el comportamiento de preview para textos cortos.
- Se alinea el identificador de acción del menú para el “cargador de imágenes” y se actualizan claves i18n asociadas.
- Se completan y normalizan claves i18n faltantes (ES/EN) detectadas por auditoría: errores de lista de idiomas (`main.menu.language.*`), mensajes del info modal (`renderer.info.external.*` / `renderer.info.appdoc.*`) y fallbacks del modal “Acerca de” (`renderer.info.acerca_de.*`).

### Agregado

- Idiomas UI (manifiesto `i18n/languages.json`):
  - `arn` — Mapudungun
  - `fr` — Français
  - `de` — Deutsch
  - `it` — Italiano
  - `pt` — Português
- Paquetes i18n para cada idioma nuevo:
  - `i18n/<tag>/main.json`, `i18n/<tag>/renderer.json`, `i18n/<tag>/numberFormat.json`.
- i18n:
  - Se agregan traducciones faltantes para:
    - `main.menu.language.empty`, `main.menu.language.invalid`
    - `renderer.info.external.{blocked,missing,error}`
    - `renderer.info.appdoc.{blocked,missing,error}`
    - `renderer.info.acerca_de.version.unavailable`, `renderer.info.acerca_de.env.unavailable`
- Documentación de pruebas manuales:
  - `docs/test_suite.md` (Issue #65).
  - Referenciada en `docs/release_checklist.md` como parte de las pruebas pre-release.

### Cambiado

- README:
  - `README.md` reestructurado y ahora bilingüe (ES/EN), con sección “Documentación” (checklist/changelog/árbol del repo/privacidad).
- Preview:
  - `public/js/constants.js`:
    - `PREVIEW_INLINE_THRESHOLD`: `200` → `1200`.
    - `PREVIEW_START_CHARS`: `350` → `275`.
    - `PREVIEW_END_CHARS`: `230` → `275`.
- UX / labels:
  - Botón de Editor en la ventana principal pasa a símbolo `⌨` (`public/index.html` + traducciones renderer).
  - Ventana de idioma: nota de contribución actualizada a mensaje bilingüe ES/EN (`public/language_window.html`).
- i18n:
  - Ajustes de copy (puntuación, tooltips y mensajes WIP) en `es`, `es-cl` y `en`.
  - Textos del menú en `es-cl` ajustados para herramientas (p. ej. “chupaletras…”).
  - Se alinea el namespace del modal “Acerca de”: `renderer.about.*` → `renderer.info.acerca_de.*` (incluye ajuste de referencias en `public/renderer.js`).
- Constantes:
  - Comentarios explicativos agregados en constantes relevantes:
    - `electron/constants_main.js`
    - `public/js/constants.js`

### Arreglado

- Editor:
  - El caret ya no salta al final del documento después de pegar texto en el editor (Issue #77).
    - Fix implementado en `public/editor.js` mediante utilidades de selección/caret seguras y normalización de inserciones.

### Migración

- No aplica.

### Contratos tocados

- Menú → renderer (action IDs):
  - Acción de menú: `contador_imagen` → `cargador_imagen`.
- i18n (keys de alertas WIP en renderer):
  - `renderer.alerts.wip_contador_imagen` → `renderer.alerts.wip_cargador_imagen`.

### Archivos

- i18n:
  - `i18n/languages.json`
  - `i18n/{es,en,arn,de,fr,it,pt}/(main.json|renderer.json|numberFormat.json)`
  - Ajustes en: `i18n/es/main.json`, `i18n/es/renderer.json`, `i18n/es/es-cl/main.json`, `i18n/es/es-cl/renderer.json`, `i18n/en/renderer.json`
- UI / renderer:
  - `public/index.html`
  - `public/language_window.html`
  - `public/js/constants.js`
  - `public/renderer.js`
  - `public/editor.js`
- Main:
  - `electron/constants_main.js`
  - `electron/menu_builder.js`

### Notas

- El refactor de `public/editor.js` está orientado a robustez (selección/caret y envío a main) sin cambios de contratos IPC.

---

## [0.1.0] Primer release público

### Fecha release y último commit

- Fecha: `2026-01-14`
- Último commit: `dffe1d9`
- Baseline técnico usado para auditoría: `0.0.930` (commit `68a4ef4`) → `dffe1d9`

### Resumen de cambios

- Primer empaquetado distribuible: **Windows x64 portable `.zip`** (sin instalador) vía `electron-builder`.
- Endurecimiento de seguridad para releases: **renderer sandbox** + **apertura de links** controlada (solo GitHub) + **docs locales** allowlisted vía `appdoc:`.
- Consolidación “no silencios”: logging centralizado en **main** y **renderer** + eliminación de `try/catch noop`.
- Rework de UI/ventanas: **Manual → Editor**, selector de idioma pasa a **ventana** dedicada, y “timer” pasa a **crono** (naming y plumbing).
- Persistencia: el estado deja de vivir junto a la app y pasa a `app.getPath('userData')/config` (diseño para portable real).
- Updater pasa a **GitHub Releases API** y comparación SemVer; política sigue siendo “informar + abrir navegador”.

### Agregado

- **Distribución / empaquetado (Windows portable ZIP)**
  - `package.json`:
    - Se incorpora setup de **electron-builder** para **Windows x64** target **`zip`** (portable; sin instalador).
    - Scripts nuevos para distribución: `dist`, `dist:win`.
    - `directories.output`: `build-output/`.
    - `artifactName`: `toT-ReadingMeter-${version}-win-${arch}.${ext}`.
    - `build.files` incluye explícitamente: `electron/**`, `public/**`, `i18n/**`, `package.json`, `LICENSE`, `PRIVACY.md`.
    - Identidad: `"name": "tot-readingmeter"`, `appId: "com.cibersino.tot-readingmeter"`, `productName: "toT — Reading Meter"` (validar encoding del em dash antes de release).

- **Módulo de apertura de links endurecida (GitHub allowlist + docs locales allowlisted)**
  - `electron/link_openers.js` (nuevo):
    - IPC `open-external-url`: abre en navegador **solo** si la URL pasa allowlist de hosts GitHub.
    - IPC `open-app-doc`: resuelve claves allowlisted de documentación local (consumidas como `appdoc:<key>`).
  - `public/js/info_modal_links.js` (nuevo):
    - Intercepta clicks en páginas info/modal:
      - `appdoc:<key>` → `openAppDoc(key)`.
      - `https://...` → `openExternalUrl(url)` (filtrada por allowlist en main).

- **Logging central (“no silencios”)**
  - `electron/log.js` (nuevo): logger con helpers (`warnOnce`/`errorOnce`) para fallos esperables sin spam (p. ej. `webContents.send()` durante shutdown).
  - `public/js/log.js` (nuevo): logger en renderer con API equivalente (base para i18n/notify/UI).

- **Constantes invariantes en main**
  - `electron/constants_main.js` (nuevo): centraliza límites y defaults (p. ej. `MAX_TEXT_CHARS`, `MAX_IPC_CHARS`, `DEFAULT_LANG`, límites de strings de presets).

- **Ventana de idioma (reemplaza el modal anterior)**
  - `public/language_window.html` + `public/language_window.js` (nuevos): selector con búsqueda/filtro y navegación por teclado.
  - `i18n/languages.json` (nuevo): manifiesto de idiomas disponibles (input para UI).
  - IPC nuevo: `get-available-languages`.

- **Nuevo locale**
  - `i18n/es/es-CL/main.json` + `i18n/es/es-CL/renderer.json` (nuevos).

- **Licencia redistribuible de fuente**
  - `public/fonts/LICENSE_Baskervville_OFL.txt` (nuevo).

- **Ayuda contextual (botón “?” en Resultados)**
  - `public/renderer.js`: el botón `btnHelp` muestra **tips aleatorios** usando el sistema de notificaciones (keys i18n dedicadas).

### Cambiado

- **Seguridad de renderer (sandbox)**
  - `electron/main.js`:
    - `webPreferences.sandbox: true` en las ventanas (principal/editor/preset/language/flotante).
    - Consecuencia: acciones privilegiadas (clipboard, abrir URLs/docs) pasan a depender de IPC explícitos.

- **Apertura de URLs externas (solo GitHub)**
  - Integración de `link_openers` en main:
    - `open-external-url` valida parseo y host antes de delegar a `shell.openExternal(...)`.
    - Se elimina el patrón “renderer abre enlaces directo”.

- **Docs locales (esquema `appdoc:`)**
  - `public/info/acerca_de.html`:
    - Links internos usan `appdoc:*` (p. ej. `appdoc:privacy-policy`, `appdoc:license-app`, etc.) en vez de rutas o enlaces directos.
  - `electron/link_openers.js` maneja “dev vs packaged” para resolver rutas de docs.

- **CSP endurecida para páginas info**
  - `public/info/*.html` relevantes:
    - CSP estricta tipo: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none';`.

- **Persistencia / filesystem: el estado se mueve a `app.getPath('userData')/config`**
  - `electron/fs_storage.js`:
    - `CONFIG_DIR` deja de ser una carpeta en el árbol del repo/app y pasa a `userData/config`.
    - Se agrega inicialización explícita (guardrails: error si se usa sin inicializar).
    - Se agregan getters dedicados para rutas:
      - `getSettingsFile()` → `user_settings.json`
      - `getCurrentTextFile()` → `current_text.json`
      - `getEditorStateFile()` → `editor_state.json`
      - `getConfigPresetsDir()` → directorio de presets defaults bajo config
    - `loadJson`/`saveJson` pasan a loggear missing/empty/failed con claves estables (y a registrar errores de escritura).

- **Updater: fuente GitHub Releases + SemVer**
  - `electron/updater.js`:
    - Migra a `https://api.github.com/repos/Cibersino/tot-readingmeter/releases/latest`.
    - Extrae `tag_name` y exige prefijo `v` (minúscula) para el parse (`vMAJOR.MINOR.PATCH`).
    - Parse/compare SemVer con extracción de versión desde el tag (y manejo explícito de “invalid tag”).
    - Flujo se mantiene: **informa** y ofrece abrir URL de release (no instala).

- **Manual → Editor (ventana y plumbing)**
  - Renombres/reestructura:
    - `public/manual.js` (deleted) → `public/editor.js` (added)
    - `public/manual.html` → `public/editor.html`
    - `public/manual.css` → `public/editor.css`
    - `electron/manual_preload.js` (deleted) → `electron/editor_preload.js` (added)
    - `electron/modal_state.js` → `electron/editor_state.js` (rename; estado persistente del editor)
  - IPC renombrados y “contracts” actualizados (ver Contratos).

- **Timer → Crono (naming y módulo)**
  - `public/js/timer.js` → `public/js/crono.js` (rename con rework interno).
  - IPC y eventos estandarizan prefijo `crono-*` y el envío a ventanas pasa a ser best-effort con logs (en vez de `try/catch noop`).

- **Floating → Flotante (naming + IPC)**
  - `electron/main.js` y preloads:
    - `floating-open` → `flotante-open`
    - `floating-close` → `flotante-close`
    - variable/handle: `floatingWin` → `flotanteWin`.

- **Menú y acciones (renderer)**
  - `public/js/menu.js` → `public/js/menu_actions.js`:
    - Centraliza el registro/ejecución de acciones por key (`registerMenuAction`, `executeMenuAction`).
  - `public/renderer.js`:
    - Ajusta el router de info modals: `showInfoModal(...)` ya no reconoce key `readme`.

- **i18n renderer (overlay + fallback más explícito)**
  - `public/js/i18n.js`:
    - Modelo base + overlay (incluye soporte para `es-CL` como overlay sobre `es`).
    - Logging consistente para keys faltantes (evita spam).

- **Presets: defaults pasan de JS a JSON + selección por idioma base**
  - Defaults:
    - Se eliminan defaults en JS (`electron/presets/defaults_presets*.js`) y se reemplazan por JSON (`defaults_presets*.json`).
  - `electron/presets_main.js`:
    - Carga defaults desde JSON.
    - Copia defaults a un directorio bajo config (userData) cuando aplica.
    - Sanitiza preset input (shape/tipos) antes de persistir y antes de emitir eventos.
  - `electron/settings.js`:
    - Normaliza idioma como tag y deriva base (`es` para `es-cl`) para bucketing.
    - Evoluciona schema para presets por base:
      - `presets_by_language`
      - `selected_preset_by_language`
      - `disabled_default_presets` normalizado por base cuando aplica.
    - Nuevo IPC `set-selected-preset`.

- **Límites y robustez de IPC/payloads**
  - `electron/main.js` expone `get-app-config` con `{ maxTextChars, maxIpcChars }`.
  - `electron/text_state.js`:
    - Enforce de `maxIpcChars` para payloads entrantes (rechaza si excede).
    - Truncado/limit hard cap con `maxTextChars`.
    - `meta` se sanitiza (solo strings acotadas; descarta/limita campos ruidosos).
    - Clipboard: se introduce `clipboard-read-text` vía main (compatible con sandbox) y se restringe por sender/ventana.

- **Notificaciones**
  - `public/js/notify.js`: pasa de wrapper simple a sistema de “toasts” (contenedor DOM, autocierre, helpers `toastMain(...)`/`notifyMain(...)`).

- **Assets / branding**
  - Renombre de logos: `logo-cibersin.*` → `logo-cibersino.*`.
  - Se elimina `public/assets/logo-tot.ico`.

### Arreglado

- **Eliminación de silencios operativos**
  - Rutas con `try/catch { /* noop */ }` se reemplazan por:
    - `warnOnce/errorOnce` en main (ej. `webContents.send(...)` cuando una ventana ya se destruyó).
    - logs explícitos en fallas de I/O (`fs_storage.loadJson:*`, `saveJson failed`).

- **Compatibilidad con sandbox**
  - Lectura de clipboard pasa a main (`clipboard-read-text`) para evitar dependencias directas del renderer.
  - Apertura de URLs/docs pasa a IPC allowlisted (evita `window.open`/atajos directos).

- **Preset modal init más robusto**
  - `electron/preset_preload.js`: `onInit(cb)` re-emite el último payload si el listener se registra después del `preset-init` (evita race al abrir la ventana).

- **Conteo / límites**
  - `public/js/constants.js` deja de mutar global al aplicar config: `applyConfig(cfg)` retorna el límite efectivo (reduce drift).
  - `public/js/count.js`: consolida default de idioma (`DEFAULT_LANG`) y simplifica conteo “simple”.

### Removido

- **In-app README (feature completa)**
  - `public/info/readme.html` (deleted).
  - Entry points asociados:
    - menú `readme`,
    - router/modal key `readme`,
    - labels i18n dedicadas a esa página.

- **Artefactos legacy**
  - `public/manual.js` (deleted) y `electron/manual_preload.js` (deleted) al migrar a Editor.
  - `public/language_modal.html` (deleted) al migrar a ventana de idioma.
  - Defaults presets en JS (deleted) al migrar a JSON.
  - Templates versionados `.default` en `config/` (deleted).

- **Assets**
  - `public/assets/logo-tot.ico` (deleted).

### Migración

- No aplica, es el primer release.

### Contratos tocados

#### 1) IPC (main): canales **nuevos / renombrados / removidos**

- **Nuevo** `open-external-url` (`ipcMain.handle`) — `electron/link_openers.js:47`
  - Input: `url` (string).
  - Output: `{ ok: true }` o `{ ok: false, reason: <string> }`.
  - Regla contractual: **solo abre** URLs que pasen la allowlist (GitHub hosts); el resto se rechaza.

- **Nuevo** `open-app-doc` (`ipcMain.handle`) — `electron/link_openers.js:76`
  - Input: `docKey` (string).
  - Output: `{ ok: true }` o `{ ok: false, reason: <string> }`.
  - Regla contractual: `docKey` va por **allowlist** (ver §4 “appdoc keys”).

- **Nuevo** `get-available-languages` (`ipcMain.handle`) — `electron/main.js:846`
  - Output: `Array<{ tag: string, label: string }>` (sin wrapper `{ok:...}`).

- **Nuevo** `get-app-version` (`ipcMain.handle`) — `electron/main.js:1097`
  - Output: `string` (versión); fallback: `'unknown'`.

- **Nuevo** `get-app-runtime-info` (`ipcMain.handle`) — `electron/main.js:1106`
  - Output: `{ platform: string, arch: string }`.

- **Nuevo** `clipboard-read-text` (`ipcMain.handle`) — `electron/text_state.js:192`
  - Output: `{ ok: true, text: string }` o `{ ok: false, reason: string }`.
  - Regla contractual: **autoriza solo** a la ventana principal (valida el sender).
  - Regla contractual: respeta límite `maxIpcChars` (puede truncar/rechazar según implementación).

- **Nuevo** `set-selected-preset` (`ipcMain.handle`) — `electron/settings.js:573`
  - Input: `presetName` (string).
  - Output: `{ ok: true, langKey: string, name: string }` o `{ ok: false, error: string }`.
  - Regla contractual: la selección queda **bucketizada por idioma base** (`langKey`).

- **Renombrado** `floating-open` → `flotante-open` (`ipcMain.handle`) — `electron/main.js:909`
  - Mismo propósito (abrir ventana flotante), **cambia el nombre del canal**.

- **Renombrado** `floating-close` → `flotante-close` (`ipcMain.handle`) — `electron/main.js:928`
  - Mismo propósito (cerrar ventana flotante), **cambia el nombre del canal**.

- **Removido** `floating-open` (canal legacy).
- **Removido** `floating-close` (canal legacy).

#### 2) IPC (main): canales existentes con **shape/semántica tocada**

- **Cambiado** `get-app-config` (`ipcMain.handle`) — `electron/main.js:1088`
  - Antes (0.0.930): retornaba al menos `maxTextChars`.
  - Ahora (0.1.0): retorna `{ ok: true, maxTextChars: number, maxIpcChars: number }`.
  - Contrato: `maxIpcChars` pasa a ser límite explícito para payloads IPC grandes.

- **Cambiado** `set-current-text` (`ipcMain.handle`) — `electron/text_state.js:207`
  - Input aceptado:
    - `string`, o
    - `{ text: string, meta?: object }`.
  - Reglas contractuales:
    - Rechaza payloads demasiado grandes según `maxIpcChars`.
    - Aplica hard cap: trunca `text` a `maxTextChars`.
    - `meta` se sanitiza/whitelistea (no se persisten/propagan claves arbitrarias).
  - Output: `{ ok: true, truncated: boolean, length: number, text: string }` o `{ ok: false, error: string }`.
  - Nota: esto es un **cambio contractual real** (shape de retorno + validación/limitación).

- **Tocado** `open-preset-modal` (`ipcMain.handle`) — `electron/main.js:1029`
  - Semántica tocada: ahora se identifica `senderWin` desde `event.sender` (reduce ambigüedad del “quién abrió”).
  - Payload tolerado sigue siendo “número WPM o payload objeto”, pero con validaciones más estrictas (contrato más duro: inputs inválidos se rechazan antes).

- **Tocado** `edit-preset` (`ipcMain.handle`) — `electron/presets_main.js:304`
  - Semántica tocada: se endurece el shape validado/sanitizado del preset antes de persistir y antes de emitir eventos (mismo canal, contrato más estricto).

- **Tocado** `create-preset` / `request-delete-preset` / `request-restore-defaults` (`ipcMain.handle`) — `electron/presets_main.js`
  - Semántica tocada: sanitización/normalización previa a persistencia/emisión; el “payload efectivo” emitido al renderer puede cambiar (mismo evento/canal, datos normalizados).

#### 3) IPC eventos (main ↔ renderer): canales renombrados/agregados

- **Renombrados** eventos “Manual → Editor” (main ↔ editor renderer):
  - `manual-init-text` → `editor-init-text`
  - `manual-editor-ready` → `editor-ready`
  - `manual-text-updated` → `editor-text-updated`
  - `manual-force-clear` → `editor-force-clear`
  - Impacto contractual: cualquier listener antiguo (`manual-*`) deja de dispararse.

- **Nuevo** evento `flotante-closed` (main → renderer)
  - Contrato: notifica a la ventana principal que la flotante fue cerrada (listener expuesto en preload).

- **Tocado** `language-selected` (renderer → main)
  - Canal se mantiene, pero el emisor ahora trabaja con **tag** (`es`, `es-cl`, etc.); main ya no depende del argumento para cerrar la ventana (contrato más tolerante).

- **Menú (contrato interno “action key”)**
  - **Removida** action key `readme` (ya no debe emitirse ni manejarse en renderer).

#### 4) Preloads (surface contract): objetos expuestos y métodos tocados

- **Removido** `manualAPI` (preload legacy).
- **Agregado** `editorAPI` (nuevo preload) con métodos:
  - `getCurrentText() -> invoke('get-current-text')`
  - `setCurrentText(t) -> invoke('set-current-text', t)`
  - `getAppConfig() -> invoke('get-app-config')`
  - `getSettings() -> invoke('get-settings')`
  - (Contratos: nombres de métodos + canales invocados + shape de retorno de `set-current-text` cambió; ver §2.)

- **Tocado** `electronAPI` (preload principal): cambios contractuales observables
  - **Nuevo** `readClipboard() -> invoke('clipboard-read-text')`.
  - **Nuevo** `getAppVersion() -> invoke('get-app-version')`.
  - **Nuevo** `getAppRuntimeInfo() -> invoke('get-app-runtime-info')`.
  - **Nuevo** `openExternalUrl(url) -> invoke('open-external-url', url)`.
  - **Nuevo** `openAppDoc(docKey) -> invoke('open-app-doc', docKey)`.
  - **Nuevo** `setSelectedPreset(name) -> invoke('set-selected-preset', name)`.
  - **Renombrado** plumbing de flotante:
    - `openFlotanteWindow()` ahora usa `invoke('flotante-open')` (antes `floating-open`).
    - `closeFlotanteWindow()` ahora usa `invoke('flotante-close')` (antes `floating-close`).
  - **Nuevo** listener: `onFlotanteClosed(cb)` (evento `flotante-closed`).

- **Tocado** `languageAPI` (preload de ventana de idioma)
  - `setLanguage(tag)` ahora usa `invoke('set-language', tag)` y `send('language-selected', tag)`.
  - **Nuevo** `getAvailableLanguages() -> invoke('get-available-languages')`.

- `presetAPI` se mantiene nominalmente, pero la semántica de `editPreset(...)` queda bajo un pipeline más estricto (sanitización/validación server-side) — ver §2.

#### 5) Storage / persistencia: paths y schema tocados

- **Cambiado** root de persistencia: `CONFIG_DIR` ahora vive bajo `app.getPath('userData')/config` (ya no bajo el árbol del repo).
  - Contrato de ubicación: `user_settings.json`, `current_text.json`, `editor_state.json` se leen/escriben desde ese root.
  - Contrato “guardrail”: operar sin init explícito de storage pasa a ser error.

- **Renombrado** archivo de estado de ventana:
  - `modal_state.json` (legacy) → `editor_state.json` (nuevo naming/archivo efectivo).

- **Tocado** `user_settings.json` (schema efectivo normalizado)
  - `language` se trata como **tag** (y se deriva base para bucketing).
  - Se consolida bucketing por idioma base para presets/selección/disabled defaults:
    - `presets_by_language`
    - `selected_preset_by_language`
    - `disabled_default_presets`
  - `modeConteo` queda validado contra set permitido.
  - Nota: aunque existieran piezas antes, el contrato “canon” que el código normaliza/persiste queda como arriba.

#### 6) appdoc keys (contrato: claves allowlisted → archivo local permitido)

- `privacy-policy` → `PRIVACY.md`
- `license-app` → `LICENSE`
- `license-baskervville` → `public/fonts/LICENSE_Baskervville_OFL.txt`
- `license-electron` → `LICENSE.electron.txt`
- `licenses-chromium` → `LICENSES.chromium.html`

#### IPC (main) — nuevos / modificados

- `ipcMain.handle('get-app-config')`
  - **Response:** `{ maxTextChars: number, maxIpcChars: number }`
- `ipcMain.handle('get-app-version')`
  - **Response:** `string` (equivalente a `app.getVersion()`)
- `ipcMain.handle('get-app-runtime-info')`
  - **Response:** `{ platform: string, arch: string }` (derivado de `process.platform` / `process.arch`)
- `ipcMain.handle('get-available-languages')`
  - **Response:** lista desde `i18n/languages.json` (manifiesto consumible por la UI de idioma)
- `ipcMain.handle('clipboard-read-text')`
  - **Request:** sin args
  - **Response:** `string`
  - **Restricción:** valida sender (solo ventana principal autorizada)
- `ipcMain.handle('open-external-url')`
  - **Request:** `url: string`
  - **Efecto:** abre navegador **solo** si host ∈ allowlist GitHub; si no, rechaza.
- `ipcMain.handle('open-app-doc')`
  - **Request:** `docKey: string`
  - **Efecto:** abre doc local **solo** si `docKey` ∈ allowlist y el archivo resuelve en ruta permitida.
- `ipcMain.handle('check-for-updates', { manual })`
  - **Cambio de backend:** consulta GitHub Releases API; requiere `tag_name` con prefijo `v`.
- `ipcMain.handle('set-selected-preset', presetName)`
  - Persiste selección por idioma base (ver schema).

#### IPC renombrados

- `floating-open` → `flotante-open`
- `floating-close` → `flotante-close`
- `manual-*` → `editor-*` (ver abajo)

#### IPC Editor (renombre de canales)

- `manual-init-text` → `editor-init-text`
- `manual-editor-ready` → `editor-ready`
- `manual-text-updated` → `editor-text-updated`
- `manual-force-clear` → `editor-force-clear`

#### Preload API (renderer) — cambios relevantes

- `electron/preload.js` (`window.electronAPI`)
  - Agrega:
    - `readClipboard()` → `ipcRenderer.invoke('clipboard-read-text')`
    - `getAppVersion()`, `getAppRuntimeInfo()`
    - `openExternalUrl(url)`, `openAppDoc(docKey)`
  - Renombra flotante:
    - `openFlotanteWindow()` → `ipcRenderer.invoke('flotante-open')`
    - `closeFlotanteWindow()` → `ipcRenderer.invoke('flotante-close')`
- `electron/editor_preload.js` (`window.editorAPI`)
  - API dedicada para editor (`getCurrentText`, `setCurrentText`, `getAppConfig`, `getSettings`).
- `electron/preset_preload.js` (`window.presetAPI`)
  - `onInit(cb)` re-emite último payload si llegó antes del registro del callback.

#### Storage / archivos persistidos

- Directorio base: `CONFIG_DIR = app.getPath('userData')/config`
- Archivos clave:
  - `user_settings.json`
  - `current_text.json`
  - `editor_state.json`
- Defaults presets:
  - Fuente en app: `electron/presets/defaults_presets*.json`
  - Copia/uso bajo config: directorio `getConfigPresetsDir()` (según `fs_storage.js`)

#### Allowlist `appdoc:` (claves observadas)

- `privacy-policy` → `PRIVACY.md`
- `license-app` → `LICENSE`
- `license-baskervville` → `public/fonts/LICENSE_Baskervville_OFL.txt`
- `license-electron` / `licenses-chromium` → previstos para artefactos runtime (requieren estar presentes en el ZIP final si se habilitan)

### Archivos

- Agregados (selección):
  - `electron/constants_main.js`
  - `electron/link_openers.js`
  - `electron/log.js`
  - `electron/editor_preload.js`
  - `public/editor.js`
  - `public/js/info_modal_links.js`
  - `public/js/log.js`
  - `public/language_window.html`
  - `public/language_window.js`
  - `i18n/languages.json`
  - `i18n/es/es-CL/main.json`
  - `i18n/es/es-CL/renderer.json`
  - `public/fonts/LICENSE_Baskervville_OFL.txt`
- Renombrados (selección):
  - `electron/modal_state.js` → `electron/editor_state.js`
  - `public/manual.html` → `public/editor.html`
  - `public/manual.css` → `public/editor.css`
  - `public/js/timer.js` → `public/js/crono.js`
  - `public/js/menu.js` → `public/js/menu_actions.js`
  - `public/assets/logo-cibersin.*` → `public/assets/logo-cibersino.*`
- Eliminados (selección):
  - `public/info/readme.html`
  - `public/manual.js`
  - `electron/manual_preload.js`
  - `public/language_modal.html`
  - `config/current_text.json.default`
  - `config/modal_state.json.default`
  - `public/assets/logo-tot.ico`

### Notas

- Queda una advertencia conocida `DEP0040` (`punycode`) al arrancar la app, rastreada al path de `@google-cloud/local-auth`; no aparece en `npm audit --omit=dev`, no bloqueó `Release smoke` / `Full regression`, y se deja como deuda técnica separada de la baseline runtime/packaging cerrada en `1.0.0`.

---

## Históricos

Sin SemVer estricto

### [0.0.930] - 2025-12-11
#### Modularización del proceso principal (Electron)

- `electron/main.js`
  - Reduce su rol a orquestar la app: creación de ventanas, wiring de IPC y construcción del menú.
  - Pasa a delegar lógica a módulos dedicados: `fs_storage`, `settings`, `text_state`, `modal_state`,
    `presets_main`, `menu_builder` y `updater`.

- `electron/fs_storage.js`
  - Extrae desde `main.js` las rutas `CONFIG_DIR` / `CONFIG_PRESETS_DIR` y las utilidades:
    `ensureConfigDir`, `ensureConfigPresetsDir`, `loadJson`, `saveJson`.

- `electron/settings.js`
  - Centraliza el manejo de `user_settings.json`: lectura inicial (`init`), normalización (`normalizeSettings`)
    y persistencia.
  - Registra IPC de configuración general: `"get-settings"`, `"set-language"`, `"set-mode-conteo"`.
  - Emite `settings-updated` a las ventanas cuando cambian los ajustes.

- `electron/text_state.js`
  - Aísla el estado compartido del texto (`currentText`) y el límite `MAX_TEXT_CHARS`.
  - Maneja carga desde `config/current_text.json` y escritura al salir.
  - Registra IPC `"get-current-text"`, `"set-current-text"`, `"force-clear-editor"`, notificando
    a la ventana principal y al editor manual.

- `electron/modal_state.js`
  - Separa persistencia de `config/modal_state.json` y restauración de tamaño/posición/maximizado del editor.
  - Expone `loadInitialState` y `attachTo` para enganchar eventos del `BrowserWindow` del editor
    (maximize/unmaximize/move/resize/close).

- `electron/presets_main.js`
  - Agrupa lógica de presets antes alojada en `main.js`: carga de presets por defecto (incluye variantes por idioma),
    actualización de `settings.presets` y uso de `settings.disabled_default_presets`.
  - Implementa handlers IPC (p. ej. `"get-default-presets"`, `"edit-preset"`, `"request-delete-preset"`,
    `"request-restore-defaults"`) y los diálogos nativos asociados.

- `electron/menu_builder.js`
  - Extrae carga de traducciones desde `i18n/<lang>/main.json` y construcción del menú nativo
    (`Menu.buildFromTemplate`).
  - Encapsula envío de `"menu-click"` a la ventana principal y obtención de textos de diálogo (`getDialogTexts`).

- `electron/updater.js`
  - Extrae sistema de actualización: lectura de `VERSION`, comparación con versión remota y apertura de URL de descarga.
  - Registra IPC `"check-for-updates"` y gestiona diálogos nativos de actualización; `main.js` solo delega a `updater.register(...)`.

---

### [0.0.920] - 2025-12-09
#### Depuración y orden del código

##### Modularización de renderer
- Nuevos módulos:
  - `constants.js` — centraliza constantes.
  - `count.js` — centraliza cálculos de conteo.
  - `format.js` — centraliza formato numérico.
  - `timer.js` — centraliza cronómetro (con proceso autoritativo en main, necesario para VF).
  - `presets.js` — centraliza selector de presets y botones.
  - `notify.js` — centraliza avisos/alertas.
  - `i18n.js` — capa i18n del renderer.
- Nuevo `CONTRACTS.md`.
- Limpieza de duplicados, vestigios y fallbacks innecesarios.
- Solución de bugs y fixes menores.

##### i18n unificado
- `preset_modal.js` y `manual.js` pasan a depender de `RendererI18n` (vía `js/i18n.js` en los HTML), eliminando cargadores/cachés propios.
- Modal de presets:
  - Una sola aplicación de traducciones al recibir `preset-init`, respetando modo (new/edit) e idioma del usuario.
  - Removida la doble llamada que pisaba títulos.
- Dependencias explícitas en renderer:
  - `renderer.js` exige `RendererI18n` y `CountUtils` sin fallback, evitando duplicación de conteo.
- Limpieza de diagnóstico:
  - Eliminados logs temporales y la apertura automática de DevTools.
  - Eliminado `console.debug` de `open-preset-modal` en `electron/main.js`.
- Corrección de idioma en presets:
  - El modal lee `language` de settings al abrir, mostrando inglés/español según preferencia actual.

---

### [0.0.910] - 2025-12-07
#### Internacionalización

- Implementación de arquitectura multi-lenguaje.
- UI principal y modales traducidos (renderer/main), incluyendo tooltips y alertas persistentes.
- Páginas de info (acerca_de, readme, instrucciones) cargan textos vía i18n con `data-i18n` y JSON por idioma.
- Defaults `numberFormat` por idioma cargados desde i18n; respeta overrides de usuario.
- Fixes y detalles menores.

---

### [0.0.901] - 2025-12-06
#### UI / Info modal

- Unificación de Guía básica, Instrucciones completas y FAQ en un solo HTML con secciones.
- Mejoras de diseño del infomodal (compartido con Readme y Acerca de).
- Cambio de fuente de letra (Bakersvville) en preview y ventana de texto vigente.
- Ajustes de diseño en ventana principal para nueva fuente.

---

### [0.0.9] - 2025-12-05
#### Ventana flotante del cronómetro + migración del cronómetro a main process

##### Resumen ejecutivo
Se implementó una ventana flotante (VF) funcional y controlable que requirió mover la autoría del cronómetro al main process.
Resultado: cronómetro fiable y sincronizado entre ventana principal y VF, con UX y recursos optimizados.

##### Resultado final (arquitectura)
- Cronómetro autoritativo en `main`; `renderer` y `flotante` operan como clientes:
  - comandos → `main`
  - `crono-state` desde `main` → clientes
- VF implementada como `BrowserWindow` minimalista: movible, always-on-top, semitransparente, con controles ▶ / ⏸ / ⏹ y sin mostrar velocidad.
- Interacción inmediata desde VF: comandos aplican en `main` y el estado se difunde a ambas vistas.
- UX replicada respecto a la versión anterior (cronómetro en renderer), pero robusta frente a throttling/background.

##### Archivos afectados
- `main.js`
  - Añadido cronómetro central (`crono`), handlers `crono-toggle`, `crono-reset`, `crono-set-elapsed`,
    broadcast (`crono-state`) y `createFloatingWindow()` actualizado (posicionamiento).
- `preload.js`
  - Exposiciones IPC nuevas: `sendCronoToggle`, `sendCronoReset`, `setCronoElapsed`, `getCronoState`,
    `onCronoState`, `openFloatingWindow`, `closeFloatingWindow`.
- `renderer.js`
  - Adaptado para espejo (`elapsed`, `running`), handler `onCronoState`, lógica `timerEditing`,
    reemplazo de botón VF por switch, WPM logic y `updatePreviewAndResults()` gatillando `resetTimer()`.
- `flotante_preload.js` / `flotante.js`
  - Listeners y envíos de comandos (`flotante-command`) a `main`; render minimalista (timer + toggle + reset).
- `index.html` / `style.css`
  - Reemplazo del botón VF por el `switch` y reutilización de estilos `.switch` / `.slider`;
    estilos de cronómetro y `timer-controls` simplificados.

##### Bugs abiertos / observaciones
- VF puede desaparecer al hacer clic sobre ella cuando hay otra aplicación en fullscreen (p. ej., slideshow/juego) — prioridad baja.
- Observación: comportamiento dependiente del SO/gestor de ventanas; por diseño se permitió que la VF ceda topmost en fullscreen (requisito inicial).
  Queda por decidir si se fuerza visibilidad (posibles conflictos UX/OS).

##### Nota técnica (decisión clave)
- Mantener timekeeping en `main` (Date.now + interval) resolvió sincronización y throttling.
- Se priorizó fiabilidad y consistencia por sobre mantener cronómetro en renderer.

---

### [0.0.8] - 2025-12-03
#### Nueva funcionalidad: modo de conteo de texto (y avance multilenguaje)

##### Modo preciso vs. modo simple (UI)
- Se añadió un switch “Modo preciso” en **Resultados del conteo**.
- Activado → conteo **preciso**; desactivado → conteo **simple**.
- Cambiar el modo recalcula automáticamente el texto vigente.
- La preferencia se guarda de forma persistente en `user_settings.json`.
- La configuración se aplica al inicio de la app, garantizando coherencia.

##### Funciones de conteo
- `contarTextoSimple(texto)`
  - Basado en regex y `length`.
  - Bajo costo computacional.
  - Compatible con todos los entornos.
  - Mantiene el comportamiento histórico.
- `contarTextoPreciso(texto, language)`
  - Basado en `Intl.Segmenter`.
  - Segmentación real de grafemas y palabras.
  - Compatible con Unicode extendido (emojis, alfabetos no latinos, ligaduras).
  - Fallback si `Intl.Segmenter` no existe:
    - Grafemas con spread.
    - Palabras por `\b` / `\s+`.

Ambas retornan un objeto uniforme:
```js
{
  conEspacios: Number,
  sinEspacios: Number,
  palabras: Number
}
```

##### Soporte multilenguaje

* Variable global `idiomaActual` cargada desde `settingsCache.language`.
* Función `setIdiomaActual(nuevoIdioma)` permite cambios dinámicos de idioma.
* `Intl.Segmenter` utiliza el idioma correcto.
* La app puede cambiar idioma dinámicamente y el conteo se adapta sin reinicio.

##### Persistencia y sincronización

* `modeConteo` agregado a `user_settings.json`.
* Cambios emitidos vía IPC (`settings-updated`) para refrescar UI.
* Handlers que modifican `user_settings.json` emiten `settings-updated` automáticamente:

  * `set-language`
  * `create-preset`
  * `edit-preset`
  * `request-delete-preset`
  * `request-restore-defaults`

##### Funciones auxiliares

```js
function setModoConteo(nuevoModo) {
  if (nuevoModo === "simple" || nuevoModo === "preciso") {
    modoConteo = nuevoModo;
  }
}

function setIdiomaActual(nuevoIdioma) {
  if (typeof nuevoIdioma === "string" && nuevoIdioma.length > 0) {
    idiomaActual = nuevoIdioma;
  }
}
```

##### Resumen técnico

* Dos sistemas de conteo coexistentes.
* Modo preciso Unicode-aware.
* Persistencia y sincronización automáticas.
* Preparado para soporte multilenguaje.
* Código optimizado: evita lecturas repetidas de settings.

---

### [0.0.7] - 2025-12-02

#### Robustez del texto vigente + mejoras del flujo con editor

##### Mejoras principales

* Límite de tamaño máximo del texto vigente: `MAX_TEXT_CHARS = 10_000_000`.
* Truncado automático y mejor robustez del flujo de edición entre ventana principal y modal editor.

##### Cambios en `main.js`

* Añadido `MAX_TEXT_CHARS = 10_000_000` y truncado automático al cargar `current_text.json`.
* Exposición de `MAX_TEXT_CHARS` vía `get-app-config` (IPC) como fuente de verdad para UI y modal.
* `set-current-text` ahora acepta `{ text, meta }` y devuelve `{ ok, truncated, length, text }`.

  * El truncado se registra en consola y se comunica en la respuesta.
* `manual-init-text` y `manual-text-updated` envían `{ text, meta }` para que el editor aplique actualizaciones diferenciales cuando corresponda (preservando undo/redo).
* Compatibilidad hacia atrás: `set-current-text` sigue aceptando strings.

##### Cambios en `renderer.js`

* UI principal envía `setCurrentText` con `{ text, meta }` y consume `{ ok, truncated, length, text }` para sincronizar preview y avisos.
* `btnAppendClipboardNewLine` corta el texto añadido a la capacidad restante para evitar exceder el límite.
* Mejor interoperabilidad con el editor gracias a metadata (`source`, `action`) en payloads.

##### Cambios en `manual.js`

* Introduce `showNotice` para mensajes no bloqueantes en el editor.
* Inserciones pequeñas por paste/drop usan técnicas nativas (execCommand / setRangeText) para mantener undo/redo cuando sea posible.
* Estandariza `setCurrentText` como `{ text, meta }` con metadata `source/action`.
* `applyExternalUpdate` mejorado para manejar `append_newline`, `init`, `overwrite` y `differential inserts`.
* Truncado y feedback sincronizado: paste/drop/input se truncarán localmente y se notificará al usuario; main confirma truncado vía respuesta.

---

### [0.0.6] - 2025-11-28

#### Menú (habilitación funcional) + presets por defecto

##### Menú / barra superior (funcional)

* Botones informativos habilitados:

  * Guía básica, Instrucciones completas, FAQ, Readme y Acerca de.
* Todos usan un infomodal compartido que carga su HTML correspondiente.

  * Si no se encuentra el HTML, muestra aviso: “No hay contenido disponible para ...”.
* Archivos agregados: `guia_basica.html`, `instrucciones.html`, `faq.html`, `readme.html`, `acerca_de.html`.

##### Notas (CSP / contenido)

* Por el momento esos HTML contienen texto de prueba.
* Al editarlos, verificar que ningún HTML dentro de `public/info/` incluya scripts inline para cumplir CSP
  (con el setup actual no debería generar problemas, pero es una restricción a mantener).

##### Presets por defecto (carpeta editable)

* Botón “Presets por defecto” abre `config/presets_defaults` en el explorador del sistema operativo.
* El usuario puede modificar/eliminar `.json` sin romper la app.

  * Si modifica un archivo, al próximo arranque la app considera nuevos presets por defecto para operaciones normales.
  * Si elimina un archivo desde la carpeta, al próximo arranque la app restaura el archivo de instalación.

**Nota técnica**

* Se usa `shell.openPath(...)`. En entornos empaquetados (asar) funciona si la ruta está fuera del asar
  (la carpeta `config/` está fuera), por lo que no debería presentar problemas.

##### Otros

* Modificaciones menores de diseño para ajustar layout.
* El preset default general cambió su WPM de 240 a 250 y tiene nueva descripción.

---

### [0.0.5] - 2025-11-27

#### Menú/barra superior (estructura) + selector de idioma + presets

##### Menú / barra superior (UI)

* Se habilitó la barra superior reemplazando la barra por defecto de Electron.
* Botones creados (visualmente), agrupados por secciones:

  * ¿Cómo usar la app? → Guía básica, Instrucciones completas, FAQ
  * Herramientas → Cargador de archivo de textos, Contador de palabras en imágenes, Test de velocidad de lectura
  * Preferencias → Idioma; Diseño (Skins, Ventana flotante, Fuentes, Colores); Shortcuts; Presets por defecto
  * Comunidad → Discord; Avisos y novedades
  * Links de interés; COLABORA ($)
  * ? → Actualizar a última versión; Readme; Acerca de

##### Menú (flujo técnico inicial)

* Se habilitó un sistema de flujo (por ahora sin funciones reales).
* Flujo: main → preload → `menu.js` → renderer (acciones).

  * `main.js`: captura clicks reales del menú y envía evento único `"menu-click"` con `actionId`.
  * `preload.js`: listener único y estable para botones del menú.
  * `public/js/menu.js`: router interno de acciones (`menuActions`).

    * Recibe `"menu-click"` desde preload.
    * Reenvía `actionId` a funciones registradas.
    * Manejo explícito para acciones no registradas (warning en consola).
  * `renderer.js`: acciones temporales (avisos WIP) para botones nuevos.
* `index.html`: se agregó `<script src="./js/menu.js"></script>` antes de `renderer.js` para garantizar registro previo del router.

##### Idioma (primer arranque)

* Nuevo selector de idioma en primer arranque.

##### Presets (optimización sin cambios funcionales buscados)

* Se eliminó la inclusión de `preset_modal.js` en `index.html`; ahora se carga solo en `preset_modal.html`.
* Lógica del modal envuelta en `DOMContentLoaded` y con chequeos de existencia de elementos para evitar errores.

##### Otros

* Calibración del rango del WMP de 100-500 a 50-500.

* Logos nuevos

  * Mejora de logo toT
  * Inserción de logo Cibersino

---

### [0.0.4] - 2025-11-24

#### Renovación completa de UI + nuevos botones

* Renovación completa del diseño visual de la pantalla principal, la ventana de texto completo y los modales de presets.

  * Sustitución del layout basado en grilla por uno completamente flexible.
  * Reorganización y estandarización de elementos en todas las secciones.
  * Inclusión del nuevo logotipo.
  * Varias mejoras visuales y de consistencia.

* Incorporación de nuevos botones:

  * Selector de texto:

    * “Pegar cortapapeles nueva línea” (nueva funcionalidad).
    * “Vaciar” (equivalente al de la ventana de texto completo).
  * Resultados:

    * “?” (solo ubicación). Futuro acceso a documentación del método de cálculo y otras informaciones relevantes.
  * Cronómetro:

    * “VF” (solo ubicación). Activará ventana flotante para cronometrar sin la pantalla principal.
  * Ventana de edición de texto completo:

    * “Calcular” (nuevo cálculo manual).
    * Interruptor del cálculo automático (antes siempre activo).

* Limpieza parcial (muy parcial) del código fuente.

---

### [0.0.3] - 2025-11-22

#### Presets + botón Editar

* Implementación del botón **Editar** con confirmación nativa.
* Consolidación de flujos de presets: Nuevo, Borrar, Restaurar y handlers IPC asociados.
* Funcionalidad estable y retrocompatible de editor y cronómetro.

### Before [0.0.3]

  Tempus edax rerum
  
