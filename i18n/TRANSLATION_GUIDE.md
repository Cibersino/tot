# Guía de traducción de toT — baseline ES/EN comentado

Este documento es una guía operativa para traducir y revisar la interfaz de toT. No es JSON válido del repo: usa formato JSONC documental para mostrar el baseline conjunto `es`/`en` y añadir notas de traducción directamente junto a las keys.

La guía no reemplaza los archivos `i18n/<resourceDirectory>/main.json` ni `i18n/<resourceDirectory>/renderer.json`. Su función es fijar el canon semántico global, el alcance de los conceptos de la app, las formas protegidas y el propósito de keys no obvias, de modo que las revisiones por idioma no tengan que reconstruir contexto desde cero.

## 1. Uso operativo

Para traducir o revisar un idioma:

1. Lee `es` y `en` juntos. Ninguno de los dos debe tratarse como fuente única ni como traducción auxiliar del otro.
2. Revisa las notas por key cuando existan. Una key sin nota no está incompleta: solo significa que el baseline visible basta para traducirla con seguridad razonable.
3. Usa el glosario para mantener estables los conceptos de app. El glosario define alcance; las guías por idioma deciden la formulación local cuando haya más de una solución legítima.
4. Preserva los elementos marcados como protegidos y los placeholders. Ajusta la gramática alrededor de ellos sin alterar su forma técnica.
5. Documenta decisiones idiomáticas, dudas locales o excepciones en la guía específica del idioma, no en esta guía global.
6. Cuando el contexto visual sea relevante, consulta las capturas de ventanas en `docs/screenshots/windows/` como referencia auxiliar.

## 2. Jerarquía de decisión

Cuando haya tensión entre key, `es`, `en`, traducción literal o preferencia estilística, decide en este orden:

1. Propósito real de la UI/runtime: superficie, acción, estado, restricción de layout y efecto para el usuario.
2. Baseline semántico conjunto `es`/`en`.
3. Glosario de conceptos de la app y notas por key.
4. Tokens protegidos, placeholders, unidades, acrónimos y valores dinámicos.
5. Convenciones de la guía específica del idioma.

No traduzcas solo desde el path de la key. No normalices una aparente inconsistencia sin verificar si responde a una superficie distinta, a una restricción de layout o a una decisión ya documentada.

## 3. Criterios editoriales transversales

Estos criterios aplican a todos los idiomas. Las guías específicas por idioma deben desarrollar soluciones locales, no redefinir estas reglas generales.

### 3.1 Idiomas padre y variantes

La identidad de idioma de la aplicación, su tag de locale, su directorio de recursos y su scope de preferencias se declaran por separado en `i18n/languages.json`. La sintaxis de un identificador, sus subtags BCP 47 y la posición de un directorio no crean relaciones de herencia.

Un nodo padre no es una base vaciada, artificialmente neutral o meramente funcional para que sus overlays tengan identidad. Cada idioma raíz conserva una voz editorial propia cuando aporta un recurso, pero su condición de raíz no exige que duplique todos los recursos: solo `DEFAULT_LANG` debe proveer los tres recursos finales. Si una raíz no predeterminada omite un recurso, el loader aplica el fallback explícito hasta `DEFAULT_LANG`; eso no la convierte en overlay ni crea una relación de parentesco implícita. `zh-Hans` y `zh-Hant` son raíces distintas, con directorios, locales y scopes independientes; no son variantes de un nodo `zh`.

Las variantes funcionan como capas de especialización mediante fallback directo. Sobrescriben keys cuando existe una diferencia lingüística, cultural, terminológica, tonal o experimental justificada. Su existencia no obliga al idioma padre a borrar marcas legítimas de uso, registro o riqueza expresiva.

Una relación de overlay existe solo cuando el catálogo declara explícitamente `parentId`. `es-CL` es un overlay no seleccionable de `es`, con recursos planos en `i18n/es-cl/`; conserva la función de sobrescribir solo diferencias chilenas. Un overlay no hereda automáticamente el scope de preferencias de su padre.

### Búsqueda de idiomas en el catálogo

Cada descriptor de `i18n/languages.json` declara `searchTerms`: un array de nombres alternativos no vacíos para la búsqueda de la ventana de idioma; usa `[]` cuando no se necesiten términos. El catálogo conserva los autónimos visibles. Estos términos no son `aliases`, IDs ni claves de traducción y no intervienen en recursos, locales ni preferencias; pueden compartirse entre idiomas. Incluye nombres comunes en español e inglés y variantes útiles, evitando duplicados que ya se encuentren por coincidencia parcial, equivalencia canónica, mayúsculas/minúsculas o diacríticos latinos. Esta revisión es editorial, no una restricción de unicidad del validador. Solo los descriptores seleccionables aparecen en la ventana.

### 3.2 Comprensibilidad amplia sin neutralización rígida

La localización debe ser comprensible para usuarios nativos o competentes del idioma elegido. Esto no equivale a perseguir neutralidad rígida, a evitar toda marca local ni a reducir términos técnicos a la fórmula más plana posible.

Puede usarse una forma precisa, natural y suficientemente transmisible para la comunidad amplia del idioma aunque no sea la opción más neutra o escolarizada. Una forma que dependa de una variante estrecha, de un registro demasiado local o de una marca que distraiga del propósito de la UI debe reservarse para una guía local, una variante o una decisión explícita.

### 3.3 Baseline semántico y traducibilidad

`es` y `en` funcionan como baseline semántico conjunto, pero ningún idioma debe empobrecerse, deformarse o volverse artificial para facilitar la traducción a otros idiomas. La traducibilidad se resuelve con glosario, notas por key, guías específicas, discusión editorial e inventario vivo.

Si una formulación local es semánticamente más precisa que una traducción literal del baseline, puede preferirse siempre que conserve el propósito de la key y no rompa tokens protegidos, placeholders, layout o contrato runtime.

### 3.4 Préstamos, calcos y términos externos

Los préstamos de otros idiomas, calcos y términos externos no deben aceptarse ni rechazarse por principio. Cada idioma debe decidir si conserva, adapta, traduce o evita esas formas según naturalidad local, claridad, uso técnico, estabilidad terminológica y restricciones de interfaz.

Cuando haya más de una solución legítima, la guía específica del idioma debe registrar el criterio adoptado. La decisión no debe reducirse a purismo, moda técnica ni traducción mecánica.

### 3.5 Superficie, layout y densidad textual

La traducción debe considerar la superficie real de la key: botón, menú, tooltip, label compacto, estado de progreso, alerta, modal explicativo, informe, guía o documento. Esa superficie define cuánto espacio hay para elaborar, qué tan directa debe ser la acción y cuánto peso puede soportar el texto.

En superficies compactas o layout sensible, priorizar claridad operativa, brevedad y estabilidad visual sin forzar literalidad. En textos explicativos, ayudas, disclosures, reportes o documentos, puede admitirse mayor densidad conceptual, precisión terminológica y riqueza expresiva.

### 3.6 Valores dinámicos, género y número

Cuando una key combine texto localizado con placeholders o valores dinámicos, la formulación debe ser robusta frente a género, número, categoría gramatical, dirección de texto y tipo de valor desconocidos.

Preferir estructuras que no dependan de concordancias frágiles con la variable. Evitar fórmulas como `el/la`, `sr(a)`, `archivo(s)` o soluciones equivalentes, salvo que la guía específica del idioma documente una razón fuerte. Son preferibles patrones nominales, impersonales, segmentados o de label + valor cuando reduzcan ambigüedad.

### 3.7 Convenciones formales de escritura

Cada idioma debe definir en su guía específica sus convenciones de escritura: puntuación, mayúsculas, comillas, elipsis, espacios, abreviaturas, tratamiento de siglas, separación de unidades y estilo de títulos o botones.

La guía global no debe imponer esas formas, pero sí exigir consistencia interna. Una diferencia formal solo debe aceptarse cuando responda al idioma, la superficie o una restricción real de interfaz.

### 3.8 Terminología estable y dudas abiertas

Un mismo concepto funcional debe mantener una forma estable dentro de cada idioma, salvo que haya una diferencia real de superficie, acción o estado. La variación estilística no debe introducir ambigüedad entre conceptos de app.

Cuando existan varias soluciones legítimas, la guía específica del idioma debe registrar la opción preferida, alternativas descartadas, excepciones aceptadas o dudas abiertas. La revisión key por key debe permitir discusión lingüística razonada, no aplicar reglas mecánicas sin atender la superficie concreta.

La consistencia interna de un idioma no exige homogeneizar soluciones entre idiomas distintos. No debe normalizarse puntuación, elipsis, espaciado o casing de forma transversal si esa normalización borra una convención local o puede afectar renderizado/script.

## 4. Notas por key

Las notas por key aparecen como comentarios JSONC documentales junto al baseline:

    "key": {
      "es": "...",
      "en": "..."
      // [TAG] comentario
    }

Estas notas no obligan a traducir literalmente desde `es` o `en`. Fijan contexto traductivo cuando el baseline visible no basta para evitar ambigüedad, drift o decisiones inestables.

### Tags estables

`[PROPÓSITO]`  
Aclara el uso funcional de una key cuando ese contexto es necesario para evitar una traducción incorrecta o inestable. No documenta la UI por documentarla, no parafrasea el string y no debe inferirse solo desde el path de la key.

`[CONCEPTO_APP]`  
Marca el concepto canónico de la app activo en una key. No define ni explica el concepto; solo lo identifica para mantener consistencia terminológica con el glosario.

`[PROTEGIDO]`  
Marca formas que deben conservarse o tratarse con especial cuidado: nombres propios, servicios, acrónimos, unidades, tokens, placeholders, símbolos o formas técnicas que no deben normalizarse libremente.

`[NO_CONFUNDIR]`  
Advierte una confusión traductiva concreta y razonable entre conceptos, superficies, rutas o acciones similares de la app. No debe usarse para repetir el glosario ni para advertencias remotas que el contexto ya descarta.

## 5. Glosario de conceptos de la app

Este glosario fija el alcance de los conceptos marcados con `[CONCEPTO_APP]`. Las definiciones describen el uso canónico dentro de la app; no reemplazan el baseline `es`/`en` ni obligan a traducir cada término de forma literal.

| Concepto | Alcance en la app |
|---|---|
| `agregar al texto actual` | Acción `Append`: conserva el texto actual y suma el contenido entrante al final, en vez de reemplazarlo. |
| `archivos de test` | Archivos que alimentan el pool del test; pueden venir incorporados, importarse desde el dispositivo u obtenerse desde una fuente externa. |
| `biblioteca de lecturas` | Biblioteca de filas guardadas reutilizables dentro del Editor de Tareas; no equivale a una tarea completa. |
| `calculadora rápida` | Herramienta secundaria en una ventana no modal para derivar `palabras`, `tiempo` o `WPM` a partir de las otras dos variables. No reemplaza el `tiempo estimado de lectura` de la ventana principal ni depende del `texto actual`. |
| `credenciales OAuth OCR` | Credenciales OAuth de Google gestionadas por la app para habilitar la integración OCR. No son el estado de sesión del usuario. |
| `Cronómetro` | Cronómetro de la app usado para medir lectura y calcular velocidad real. Debe estar detenido/restablecido para ciertos flujos. |
| `Cronómetro Flotante` | Ventana flotante del cronómetro; en el test guiado controla el inicio y término de la medición. |
| `Editor de Texto` | Ventana de edición manual donde el usuario puede escribir, pegar, corregir y aplicar texto hacia el texto actual. |
| `etiquetas de snapshot de texto` | Metadatos opcionales de snapshot, como idioma, tipo y dificultad; también pueden configurarse para snapshots creados desde unidades de extracción por lotes. |
| `extracción de texto` | Flujo para obtener texto desde archivos y luego aplicarlo al texto actual o guardarlo según el flujo. Puede pasar por opciones PDF, ruta nativa, OCR o lote. |
| `extensión del navegador` | Superficie informativa de la extensión de Chrome; es una herramienta separada de la app de escritorio y no reemplaza sus funciones de extracción. |
| `extracción por lotes` | Flujo de planificación, ejecución e informe final para extraer texto desde múltiples entradas o desde un PDF completo dividido en partes. |
| `fila de lectura` | Entrada individual de una tarea. Puede nombrarse como `fila` cuando la superficie trata la entrada como estructura de tabla —agregar, mover, eliminar, validar o nombrar filas—, y como `lectura` cuando la superficie la trata como contenido reutilizable o guardado en la biblioteca de lecturas. No equivale a una tarea completa. |
| `Google OCR` | Integración conectada de OCR mediante servicios de Google; requiere activación/autorización y puede usar documentos temporales remotos. |
| `ítem de extracción por lotes` | Entrada individual dentro de una unidad de lote: archivo fuente o parte generada que se procesa y puede fallar, omitirse o completarse. |
| `modo preciso` | Modo de conteo basado en `Intl.Segmenter` para segmentación de palabras y caracteres. |
| `palabras por minuto (WPM)` | Unidad numérica de velocidad de lectura usada en presets, selector, cronómetro y resultados medidos. |
| `PDF completo por partes` | Modo para procesar un PDF pesado completo mediante partes generadas para respetar límites del proveedor OCR. |
| `PDF fuente` | PDF original seleccionado por el usuario antes de generar subconjuntos, partes o artefactos derivados. |
| `PDF generado` | PDF local derivado por la app, por ejemplo desde un rango de páginas o una división por partes, usado como insumo de extracción. |
| `PDF guardado` | PDF generado que el usuario decidió conservar después del procesamiento. |
| `pool del test` | Conjunto local de archivos disponibles para el test, con estado persistido de uso/visibilidad, filtros y opción de restablecimiento. |
| `preset de velocidad de lectura` | Configuración guardada de WPM para estimar tiempo de lectura; puede crearse, editarse, restaurarse o generarse desde un resultado medido. |
| `reemplazar texto actual` | Acción `Replace`: sustituye el contenido del texto actual por el contenido entrante en un flujo que ofrece la alternativa reemplazar/agregar. |
| `repeticiones de pegado` | Cantidad de iteraciones con que se pega el texto del portapapeles en las acciones de reemplazo o agregado. |
| `ruta de extracción` | Camino elegido o resuelto para extraer texto; distingue ruta nativa y OCR. |
| `ruta nativa` | Ruta local/no OCR de extracción de texto desde archivos compatibles o PDFs con texto seleccionable. |
| `ruta OCR` | Ruta de extracción por reconocimiento óptico; se usa para imágenes, PDFs escaneados/aplanados o casos donde la ruta OCR es elegida/requerida. |
| `selección de páginas PDF` | Elección de todas las páginas o de un rango contiguo antes de extraer; puede materializar un PDF generado con páginas seleccionadas. |
| `snapshot de texto` | Guardado/carga de texto actual como archivo de snapshot; puede tener etiquetas, cargarse como texto actual, asociarse a filas o crearse desde extracción por lotes. |
| `tarea` | Plan de lectura del Editor de Tareas; agrupa filas de lectura y puede guardarse, cargarse o validarse como archivo de tarea. |
| `Test de velocidad de lectura` | Flujo guiado para medir velocidad real de lectura con texto del pool o texto actual, preguntas opcionales y posible creación de preset. |
| `tests incorporados` | Archivos iniciales incluidos con la app para el test; pueden mostrarse u ocultarse dentro del pool. |
| `texto actual` | Texto central actualmente cargado en la ventana principal; alimenta el cálculo de tiempo, puede editarse, reemplazarse, ampliarse, guardarse como snapshot o usarse para iniciar el test. |
| `tiempo estimado de lectura` | Duración calculada para leer el texto actual según el conteo y la velocidad configurada. |
| `token local OCR` | Estado local de inicio de sesión/token guardado para Google OCR; puede revocarse o eliminarse al desconectar. |
| `unidad de extracción por lotes` | Contenedor de planificación/ejecución dentro del lote; agrupa uno o más ítems, puede tener nombre, etiquetas y política de fallos, y puede producir snapshot. |
| `velocidad de lectura` | Valor en WPM usado en dos acepciones: velocidad configurada/presupuesta para estimar tiempo de lectura y velocidad real medida por cronómetro o test. |
| `ventanas secundarias` | Ventanas auxiliares abiertas por la app; ciertos flujos exigen cerrarlas para partir desde un estado estable. |

Desambiguaciones puntuales del glosario:

- `biblioteca de lecturas`, `fila de lectura` y `tarea`: la tarea agrupa filas de lectura; la biblioteca guarda esas entradas como lecturas reutilizables; una fila/lectura no es una tarea completa.
- `calculadora rápida`, `tiempo estimado de lectura` y `texto actual`: la calculadora rápida parte de valores ingresados por el usuario y puede derivar cualquiera de las tres variables; el tiempo estimado de lectura es el resultado principal calculado desde el texto actual con la velocidad configurada.
- `credenciales OAuth OCR` y `token local OCR`: no son lo mismo; las credenciales habilitan la integración, el token representa estado local de autorización/sesión.
- `PDF fuente`, `PDF generado` y `PDF guardado`: no son intercambiables; el primero es el original, el segundo es un derivado creado por la app y el tercero es un derivado conservado por decisión del usuario.
- `snapshot de texto`: no es captura de pantalla; refiere a texto guardado/cargable por la app.
- `unidad de extracción por lotes` e `ítem de extracción por lotes`: la unidad agrupa; el ítem es la entrada procesada dentro de esa unidad.
- `velocidad de lectura`: distinguir velocidad configurada para estimación de velocidad real medida por cronómetro o test.

## 6. Contenido protegido, placeholders y valores dinámicos

Los elementos marcados como `[PROTEGIDO]` no se traducen ni se normalizan libremente. La frase alrededor puede adaptarse al idioma, pero la forma protegida debe conservarse salvo que una guía específica del idioma documente una excepción aprobada.

Reglas prácticas:

- Preservar exactamente los placeholders `{...}`: nombre, cantidad y función.
- Preservar acrónimos y formatos invariantes como `WPM`, `OCR`, `PDF`, `URL`, `OAuth`, `JSON`, unidades como `MB` y símbolos como `%` cuando estén protegidos.
- Mantener nombres propios y servicios como `toT`, `Cibersino`, `Google OCR`, `Google Drive`, `Chrome Web Store`, `GitHub` y `Ko-fi`.
- No traducir extensiones, rutas, nombres de archivo, URLs ni tokens tipo código.
- Las referencias internas a UI deben coincidir con el texto localizado real que verá el usuario en ese idioma.

## 7. RTL, scripts y valores técnicos

La traducción no debe esconder problemas de display. Si una cadena con tokens latinos, números, rangos, unidades, rutas o nombres de archivo se ve ambigua en RTL u otro script, primero hay que distinguir si el problema es de traducción o de composición/renderizado.

Criterios operativos:

- No usar el orden visual que aparece en un chat como evidencia de bidi. Para afirmar un problema visual se necesita captura de la app, descripción espacial de una captura o evidencia DOM/computed-style.
- No corregir problemas bidi reordenando manualmente traducciones si el problema pertenece a la frontera label/valor.
- Los valores técnicos app-owned deben preferir composición estructurada: label localizado + valor técnico estable/isolateable.
- Los textos libres escritos por el usuario no se tratan igual que valores técnicos de la app. Si contienen `250 WPM` u otros tokens mixtos, no se debe alterar el texto lógico guardado para forzar un orden visual.
- Las caveats de diálogos nativos no deben convertirse automáticamente en cambios de copy; si el host renderiza mal, eso se documenta como caveat o se corrige como problema de UI/display cuando corresponda.

El preflight RTL del issue 286 dejó cerrados los follow-ups renderer-owned detectados antes de esta guía: descripciones de preset, disclosure de activación de Google OCR y valores de tamaño/rango en PDF pesado. La guía debe conservar esas decisiones como criterio, no reabrirlas como traducción de strings.

## 8. Relación con guías específicas por idioma

Esta guía global define el canon semántico y operativo. Las guías específicas por idioma (`i18n/<resourceDirectory>/LANGUAGE_GUIDE_<resourceDirectory>.md`) documentan cómo se escribe ese canon en cada idioma.

Debe ir a la guía global:

- concepto de app;
- propósito de keys no obvias;
- tokens protegidos e invariantes;
- riesgos generales de traducción, layout o bidi;
- reglas que aplican a todos los idiomas.

Debe ir a la guía de idioma:

- registro y tono local;
- equivalentes locales de conceptos de app;
- decisiones de préstamo, transliteración o traducción;
- puntuación, casing, comillas, elipsis y espaciado propios del idioma;
- tratamiento local de tokens latinos en scripts no latinos;
- dudas abiertas y nivel de revisión de ese idioma.

Las guías específicas no deben reenumerar reglas transversales, placeholders, tokens protegidos, invariantes, definiciones del glosario ni la jerarquía de decisión global. Solo deben mencionar esos elementos cuando exista una decisión local, una excepción aprobada, un riesgo idiomático concreto o una convención formal propia del idioma.

`es` y `en` funcionan como baseline semántico conjunto. Sus guías específicas deben registrar decisiones locales, pero no degradar esta guía global a una lista de preferencias de español o inglés.

## 9. Relación con `i18n_language_policy.md`

Esta guía gobierna traducción, terminología, copy y revisión lingüística. `tools_local/coding_rules/i18n_language_policy.md` gobierna política de desarrollo/runtime: propietarios de bundles, fallback, separación main/renderer y uso correcto de helpers i18n.

Al revisar traducciones, tener presentes estas fronteras:

- Texto de menús y diálogos nativos pertenece a `main.json`.
- Texto de UI renderer pertenece a `renderer.json`.
- La guía de traducción no autoriza hardcoded fallbacks en `.js`.
- La guía de traducción no renombra keys ni cambia arquitectura i18n.
- Si un problema requiere modificar composición de valores técnicos, dirección de un nodo o owner de runtime, debe tratarse como cambio de código/política i18n, no como simple copy polish.

## 10. Validación y estados de revisión

La validación automática protege invariantes objetivos; no certifica calidad lingüística completa.

Hard failures esperables:

- JSON inválido;
- pérdida o corrupción de placeholders;
- corrupción de tokens protegidos;
- corrupción de `WPM`, `OCR`, `PDF` u otros invariantes;
- drift de schema/key shape;
- valores vacíos no justificados;
- incumplimiento de la excepción `renderer.tips`, que existe solo para `es` y `en`.

Soft reports útiles:

- posible residuo de fallback;
- sospecha de idioma equivocado;
- texto demasiado largo para superficies compactas;
- puntuación o casing sospechoso;
- riesgo RTL/CJK/script;
- divergencia semántica frente al baseline `es`/`en`.

Estados de revisión recomendados:

- `canonical baseline`: aplicable a `es` y `en` tras la revisión conjunta.
- `reviewed`: revisado contra esta guía, la guía local y las notas por key.
- `mechanically validated`: pasa invariantes objetivos, pero la calidad lingüística no está garantizada.
- `needs native review`: funcionalmente aceptable, pero requiere revisión idiomática nativa.
- `open question`: conserva una duda concreta que no debe resolverse por inferencia.
- `blocked by UI/display issue`: la traducción no puede cerrarse sin corregir o clasificar un problema de render/layout.

## 11. Baseline documental

- `i18n/es/main.json`
- `i18n/en/main.json`
- `i18n/es/renderer.json`
- `i18n/en/renderer.json`

## main.json

```jsonc
{
  "main": {
    "menu": {
      "como_usar": {
        "es": "¿Cómo usar la app?",
        "en": "How to use"
      },
      "guia_basica": {
        "es": "Guía básica",
        "en": "Basic guide"
      },
      "instrucciones_completas": {
        "es": "Instrucciones completas",
        "en": "Full instructions"
      },
      "faq": {
        "es": "Preguntas frecuentes (FAQ)",
        "en": "Frequently asked questions (FAQ)"
        // [PROTEGIDO] `FAQ`
      },
      "preferencias": {
        "es": "Preferencias",
        "en": "Preferences"
      },
      "idioma": {
        "es": "Idioma",
        "en": "Language"
      },
      "diseno": {
        "es": "Diseño",
        "en": "Design"
      },
      "skins": {
        "es": "Skins",
        "en": "Skins"
      },
      "crono_flotante": {
        "es": "Cronómetro Flotante",
        "en": "Floating Stopwatch"
        // [CONCEPTO_APP] Cronómetro Flotante
      },
      "fuentes": {
        "es": "Fuentes",
        "en": "Fonts"
      },
      "colores": {
        "es": "Colores",
        "en": "Colors"
      },
      "shortcuts": {
        "es": "Atajos del teclado",
        "en": "Shortcuts"
      },
      "presets_por_defecto": {
        "es": "Presets por defecto",
        "en": "Default presets"
        // [CONCEPTO_APP] preset de velocidad de lectura
      },
      "enable_google_ocr": {
        "es": "Activar Google OCR",
        "en": "Enable Google OCR"
        // [PROPÓSITO] Acción de Preferencias que inicia la activación/autorización de Google OCR para poder usar la ruta OCR conectada.
        // [CONCEPTO_APP] Google OCR
        // [PROTEGIDO] `Google OCR`
      },
      "disconnect_google_ocr": {
        "es": "Desconectar Google OCR",
        "en": "Disconnect Google OCR"
        // [PROPÓSITO] Acción de Preferencias que revoca/desconecta el estado local de Google OCR, no una pausa temporal del OCR.
        // [CONCEPTO_APP] Google OCR
        // [PROTEGIDO] `Google OCR`
      },
      "links_interes": {
        "es": "Enlaces de interés",
        "en": "Useful links"
      },
      "enlaces_generales": {
        "es": "Enlaces generales",
        "en": "General links"
      },
      "ayuda": {
        "es": "?",
        "en": "?"
      },
      "actualizar_version": {
        "es": "Actualizar a la última versión",
        "en": "Update to the latest version"
      },
      "acerca_de": {
        "es": "Acerca de",
        "en": "About"
      },
      "desarrollo": {
        "es": "Desarrollo",
        "en": "Development"
      },
      "toggle_devtools": {
        "es": "Toggle DevTools",
        "en": "Toggle DevTools"
        // [PROTEGIDO] `DevTools`
      },
      "language": {
        "empty": {
          "es": "Sin idiomas disponibles",
          "en": "No languages available"
        },
        "invalid": {
          "es": "Lista de idiomas inválida",
          "en": "Invalid language list"
        }
      },
      "mac": {
        // [NO_CONFUNDIR] Etiquetas del menú de aplicación nativo de macOS. “Services”, “Hide Others” y “Show All” son conceptos del sistema referidos a aplicaciones y visibilidad, no a funciones o contenido propios de toT.
        "mac_services": {
          "es": "Servicios",
          "en": "Services"
        },
        "mac_hide_app": {
          "es": "Ocultar {app}",
          "en": "Hide {app}"
        },
        "mac_hide_others": {
          "es": "Ocultar otros",
          "en": "Hide Others"
        },
        "mac_show_all": {
          "es": "Mostrar todo",
          "en": "Show All"
        },
        "mac_quit_app": {
          "es": "Salir de {app}",
          "en": "Quit {app}"
        }
      }
    },
    "dialog": {
      "ok": {
        "es": "Aceptar",
        "en": "OK"
      },
      "termination_failure_title": {
        "es": "No se pudo cerrar toT",
        "en": "Could not close toT"
        // [PROPÓSITO] Título del diálogo nativo cuando falla la coordinación de cierre de la aplicación; no corresponde a una negativa del usuario a cerrar el Editor de Tareas.
        // [PROTEGIDO] `toT`
      },
      "termination_failure_message": {
        "es": "toT no pudo terminar de cerrarse. Es posible que algunas ventanas ya se hayan cerrado o que algunas operaciones se hayan cancelado. Revisa tu trabajo antes de volver a intentarlo.",
        "en": "toT could not finish closing. Some windows may already have closed or some operations may have been cancelled. Check your work before trying again."
        // [PROPÓSITO] La aplicación no terminó de cerrarse. Puede haber cerrado ventanas o cancelado operaciones antes del fallo. Pedir que se revise el trabajo sin afirmar qué ventanas u operaciones se vieron afectadas ni que se hayan guardado o perdido cambios.
        // [PROTEGIDO] `toT`
      },
      "continue_button": {
        "es": "Sí, continuar",
        "en": "Yes, continue"
      },
      "cancel_button": {
        "es": "No, cancelar",
        "en": "No, cancel"
      },
      "all_files": {
        "es": "Todos los archivos",
        "en": "All files"
        // [PROPÓSITO] Filtro genérico para mostrar todos los formatos en selectores nativos de archivo.
      },
      "text_extraction_picker_supported_files": {
        "es": "Archivos compatibles",
        "en": "Supported files"
        // [PROPÓSITO] Filtro del selector nativo de archivos para formatos admitidos por extracción de texto.
      },
      "reading_test_import_picker_files": {
        "es": "Archivos de test de lectura",
        "en": "Reading test files"
        // [PROPÓSITO] Filtro del selector nativo de importación del pool de test de lectura.
      },
      "reading_test_import_conflict_title": {
        "es": "Importar archivos",
        "en": "Import files"
        // [PROPÓSITO] Título del diálogo nativo para duplicados al importar al pool del test.
      },
      "reading_test_import_conflict_message": {
        "es": "Algunos archivos importados ya existen en el pool. ¿Cómo quieres manejar los duplicados?",
        "en": "Some imported files already exist in the pool. How should duplicates be handled?"
      },
      "reading_test_import_conflict_detail": {
        "es": "El pool ya contiene {count} de los nombres de archivo de destino.",
        "en": "The pool already contains {count} of the destination filenames."
        // [CONCEPTO_APP] pool del test; archivos de test
      },
      "reading_test_import_conflict_skip": {
        "es": "Omitir duplicados",
        "en": "Skip duplicates"
      },
      "reading_test_import_conflict_replace": {
        "es": "Reemplazar duplicados",
        "en": "Replace duplicates"
      },
      "reading_test_import_conflict_cancel": {
        "es": "Cancelar importación",
        "en": "Cancel import"
      },
      "snapshot_overwrite_save": {
        "es": "¿Sobrescribir el snapshot existente?",
        "en": "Overwrite existing text snapshot?"
        // [PROPÓSITO] Confirmación al guardar un snapshot de texto sobre un archivo ya existente.
        // [CONCEPTO_APP] snapshot de texto
      },
      "snapshot_overwrite_load": {
        "es": "¿Reemplazar el texto actual con el snapshot seleccionado \"{name}\"?",
        "en": "Replace current text with the selected text snapshot \"{name}\"?"
        // [PROPÓSITO] Confirmación al cargar un snapshot y reemplazar el texto actual de la app.
        // [CONCEPTO_APP] snapshot de texto; texto actual; reemplazar texto actual
      },
      "snapshot_invalid_filename": {
        "es": "Usa un nombre de archivo que termine en .json y tenga texto antes de la extensión.",
        "en": "Use a filename ending in .json, with text before the extension."
        // [PROPÓSITO] Aviso nativo tras un nombre inválido en el selector de guardado de snapshot; el archivo no se guarda y el selector se reabre.
        // [CONCEPTO_APP] snapshot de texto
        // [PROTEGIDO] .json
      },
      "task_list_invalid_filename": {
        "es": "Usa un nombre de archivo que termine en .json y tenga texto antes de la extensión.",
        "en": "Use a filename ending in .json, with text before the extension."
        // [CONCEPTO_APP] tarea
        // [PROTEGIDO] `.json`
      },
      "task_delete_confirm": {
        "es": "¿Eliminar la tarea \"{name}\"? Se vaciará la tarea abierta y se descartarán sus cambios sin guardar.",
        "en": "Delete the task \"{name}\"? This will clear the open task and discard any unsaved changes."
        // [CONCEPTO_APP] tarea
      },
      "task_discard_changes_confirm": {
        "es": "Hay una tarea abierta con cambios sin guardar. ¿Descartar los cambios?",
        "en": "There is an open task with unsaved changes. Discard changes?"
        // [CONCEPTO_APP] tarea
      },
      "task_discard_changes_title": {
        "es": "Descartar cambios de la tarea",
        "en": "Discard task changes"
        // [CONCEPTO_APP] tarea
      },
      "task_terminal_title": {
        "es": "El Editor de Tareas no está disponible",
        "en": "The Task Editor is unavailable"
        // [CONCEPTO_APP] Editor de Tareas; tarea
      },
      "task_terminal_startup_message": {
        "es": "El Editor de Tareas no pudo iniciarse y se cerrará.",
        "en": "The Task Editor could not start and will close."
        // [CONCEPTO_APP] Editor de Tareas; tarea
      },
      "task_terminal_clean_message": {
        "es": "El Editor de Tareas no está disponible. No se detectaron cambios sin guardar, así que se cerrará.",
        "en": "The Task Editor is unavailable. No unsaved changes were detected, so it will close."
        // [CONCEPTO_APP] Editor de Tareas; tarea; cambios sin guardar
      },
      "task_terminal_dirty_message": {
        "es": "El Editor de Tareas no está disponible y podría tener cambios sin guardar. ¿Descartar esos cambios y cerrarlo?",
        "en": "The Task Editor is unavailable and may have unsaved changes. Discard those changes and close it?"
        // [CONCEPTO_APP] Editor de Tareas; tarea; cambios sin guardar
      },
      "task_discard_and_close": {
        "es": "Descartar y cerrar",
        "en": "Discard and close"
        // [PROPÓSITO] Acción explícita que autoriza cerrar una tarea terminal potencialmente sucia.
        // [CONCEPTO_APP] tarea; cambios sin guardar
      },
      "task_keep_open": {
        "es": "Mantener abierta",
        "en": "Keep open"
        // [PROPÓSITO] Acción predeterminada/cancelar que conserva abierta una tarea terminal potencialmente sucia.
        // [CONCEPTO_APP] tarea; cambios sin guardar
      },
      "task_library_row_save_overwrite": {
        "es": "Ya existe \"{name}\" en la biblioteca. ¿Sobrescribir?",
        "en": "\"{name}\" already exists in the library. Overwrite?"
        // [PROPÓSITO] Confirmación para sobrescribir una fila guardada en la biblioteca de lecturas del editor de tareas.
        // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
      },
      "task_library_row_delete": {
        "es": "¿Eliminar \"{name}\" de la biblioteca?",
        "en": "Delete \"{name}\" from the library?"
        // [PROPÓSITO] Confirmación para eliminar una fila guardada en la biblioteca de lecturas, no una tarea completa.
        // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
      },
      "task_link_confirm": {
        "es": "¿Abrir este enlace?",
        "en": "Open this link?"
      },
      "task_link_trust_host": {
        "es": "Confiar en este host en adelante",
        "en": "Trust this host from now on"
        // [PROPÓSITO] Opción de recordar como confiable el host remoto del enlace de una fila de lectura.
      },
      "task_path_confirm": {
        "es": "¿Abrir este archivo local?",
        "en": "Open this local file?"
        // [PROPÓSITO] Confirmación para abrir una ruta local asociada a una fila de lectura.
      },
      "disconnect_google_ocr_title": {
        "es": "Desconectar Google OCR",
        "en": "Disconnect Google OCR"
        // [CONCEPTO_APP] Google OCR
        // [PROTEGIDO] `Google OCR`
      },
      "disconnect_google_ocr_confirm": {
        "es": "¿Desconectar Google OCR?",
        "en": "Disconnect Google OCR?"
        // [CONCEPTO_APP] Google OCR
        // [PROTEGIDO] `Google OCR`
      },
      "disconnect_google_ocr_detail": {
        "es": "Esto revoca el token guardado de inicio de sesión de Google OCR y elimina el archivo de token local de esta app. Las credenciales OAuth de Google locales gestionadas por la app pueden mantenerse para que OCR pueda reconectarse más adelante.",
        "en": "This revokes the saved Google OCR sign-in token and deletes the local token file from this app. App-managed local Google OAuth credentials may remain so OCR can reconnect later."
        // [PROPÓSITO] Explica que la desconexión afecta el token/estado local de inicio de sesión de Google OCR; las credenciales OAuth gestionadas por la app pueden quedar disponibles para reconectar.
        // [CONCEPTO_APP] Google OCR; token local OCR; credenciales OAuth OCR
        // [PROTEGIDO] `Google OCR`; `OAuth`; `Google`; `OCR`
      },
      "delete_preset_confirm": {
        "es": "¿Eliminar el preset \"{name}\"?",
        "en": "Delete preset \"{name}\"?"
        // [CONCEPTO_APP] preset de velocidad de lectura
      },
      "restore_defaults_confirm": {
        "es": "¿Restaurar los presets por defecto generales y del idioma \"{lang}\"? Se recuperarán los presets por defecto eliminados y se quitarán los personalizados que los sustituyen. Se conservarán los demás presets personalizados.",
        "en": "Restore the general and \"{lang}\" default presets? Removed defaults will be restored, and custom presets that replace defaults will be removed. Other custom presets will be kept."
        // [PROPÓSITO] Confirma la restauración y distingue qué presets personalizados se eliminan y cuáles se conservan.
        // [CONCEPTO_APP] preset de velocidad de lectura
      },
      "create_preset_overwrite_confirm": {
        "es": "Ya existe un preset personalizado llamado \"{name}\". ¿Sobrescribirlo con los valores del formulario?",
        "en": "A custom preset named \"{name}\" already exists. Overwrite it with the values in the form?"
        // [PROPÓSITO] Decisión nativa al crear un preset cuyo nombre coincide con otro personalizado.
      },
      "edit_preset_overwrite_confirm": {
        "es": "¿Reemplazar \"{name}\" con los valores del formulario y sobrescribir el preset personalizado \"{target}\"?",
        "en": "Replace \"{name}\" with the values in the form and overwrite the custom preset \"{target}\"?"
        // [PROPÓSITO] Una sola decisión nativa autoriza el reemplazo del original y la sobrescritura de otro preset.
      },
      "edit_preset_confirm": {
        "es": "¿Reemplazar \"{name}\" por el preset actual?",
        "en": "Replace \"{name}\" with the current preset?"
        // [PROPÓSITO] Confirmación de reemplazo del preset seleccionado por los valores actualmente editados.
        // [CONCEPTO_APP] preset de velocidad de lectura
      },
      "update_title": {
        "es": "Actualización",
        "en": "Update"
      },
      "update_message": {
        "es": "Hay una nueva versión de toT ({remote}). Versión actual: {local}. ¿Deseas descargarla ahora?",
        "en": "A new version of toT ({remote}) is available. Current version: {local}. Download now?"
        // [PROPÓSITO] Diálogo de actualización: compara versión remota disponible con versión local instalada antes de abrir la descarga.
      },
      "update_download": {
        "es": "Descargar",
        "en": "Download"
      },
      "update_later": {
        "es": "Más tarde",
        "en": "Later"
      },
      "update_up_to_date_message": {
        "es": "toT está actualizado (versión {local}).",
        "en": "toT is up to date (version {local})."
      },
      "update_failed_message": {
        "es": "toT no pudo buscar actualizaciones. Inténtalo de nuevo.",
        "en": "toT could not check for updates. Try again."
        // [PROPÓSITO] Resultado nativo de una búsqueda manual fallida, incluso por versiones inválidas.
      },
      "update_download_open_failed_message": {
        "es": "No se pudo abrir la página de descarga de la actualización.",
        "en": "The update download page could not be opened."
        // [PROPÓSITO] La búsqueda ya encontró una actualización y se autorizó la apertura. El fallo es de esa apertura.
      },
      "interface_problem_title": {
        "es": "Problema con la interfaz",
        "en": "Interface problem"
        // [PROPÓSITO] Título contextual compartido por los diálogos nativos de fallo de recursos requeridos, sincronización o inicialización de la interfaz.
      },
      "renderer_i18n_failure_message": {
        "es": "La interfaz no pudo cargar sus recursos de idioma necesarios. La ventana se cerrará.",
        "en": "The interface could not load its required language resources. The window will close."
        // [PROPÓSITO] Mensaje nativo de cierre para un fallo terminal de recursos de idioma del renderer.
      },
      "renderer_settings_listener_failure_message": {
        "es": "La interfaz no pudo establecer la sincronización necesaria con la configuración. La ventana se cerrará.",
        "en": "The interface could not establish the required settings synchronization. The window will close."
      },
      "reading_test_init_listener_failure_message": {
        "es": "La ventana de la prueba de lectura no pudo recibir los datos necesarios para este paso. La ventana se cerrará.",
        "en": "The reading test window could not receive the data needed for this step. The window will close."
        // [PROPÓSITO] Diálogo nativo cuando la ventana de resultados o preguntas de la prueba de lectura no puede establecer la recepción de sus datos iniciales; se intenta cerrar esa ventana. No afirma que se hayan perdido la medición o respuestas ya admitidas.
      },
      "reading_test_questions_notify_failure_message": {
        "es": "La ventana de preguntas de la prueba de lectura no pudo establecer el servicio de notificaciones necesario. La ventana se cerrará.",
        "en": "The reading test questions window could not establish its required notification service. The window will close."
        // [PROPÓSITO] Diálogo nativo cuando la ventana de preguntas no puede establecer la comunicación necesaria con el usuario; se intenta cerrar esa ventana. No indica que se hayan perdido resultados previos ni que se cierre toda la prueba.
      },
      "window_problem_title": {
        "es": "Problema con la ventana",
        "en": "Window problem"
        // [PROPÓSITO] Título contextual compartido por los diálogos nativos cuando una ventana secundaria no puede cargar su documento inicial.
      },
      "text_time_calculator_initial_document_failure_message": {
        "es": "La calculadora rápida no pudo cargarse y se cerrará.",
        "en": "The quick calculator could not load and will close."
        // [CONCEPTO_APP] calculadora rápida
      },
      "preset_modal_initial_document_failure_message": {
        "es": "La ventana de presets no pudo cargarse y se cerrará.",
        "en": "The preset window could not load and will close."
        // [PROPÓSITO] Mensaje nativo de cierre para el fallo de carga del documento inicial requerido de la ventana modal de presets.
        // [CONCEPTO_APP] preset de velocidad de lectura
      },
      "language_chooser_first_run_initial_document_failure_message": {
        "es": "La ventana de idioma no pudo cargarse. El inicio continuará con el idioma predeterminado.",
        "en": "The language chooser could not load. Startup will continue with the fallback language."
        // [PROPÓSITO] Mensaje del fallo de carga inicial durante el primer inicio; informa que el inicio continuará mediante el idioma predeterminado.
        // [CONCEPTO_APP] ventana de idioma
      },
      "language_selection_problem_title": {
        "es": "Problema con la selección de idioma",
        "en": "Language selection problem"
        // [PROPÓSITO] Título contextual compartido por los avisos nativos de carga o bootstrap del selector de idioma.
        // [CONCEPTO_APP] ventana de idioma
      },
      "language_chooser_initial_document_failure_message": {
        "es": "La ventana de idioma no pudo cargarse.",
        "en": "The language chooser could not load."
        // [PROPÓSITO] Mensaje del fallo de carga inicial al abrir posteriormente la ventana de idioma; no implica fallback ni cambio del idioma ya resuelto.
        // [CONCEPTO_APP] ventana de idioma
      },
      "language_chooser_first_run_bootstrap_failure_message": {
        "es": "toT no pudo completar la selección de idioma. Se intentará continuar con el idioma predeterminado.",
        "en": "toT could not complete language selection. It will try to continue with the fallback language."
        // [PROPÓSITO] Aviso nativo no terminal por un fallo técnico reportado por el selector inicial; la continuación depende de persistir el idioma predeterminado.
        // [CONCEPTO_APP] ventana de idioma
      },
      "application_problem_title": {
        "es": "Problema de la aplicación",
        "en": "Application problem"
        // [PROPÓSITO] Título genérico de los diálogos nativos que informan de problemas de la aplicación.
      },
      "application_menu_rebuild_failure_message": {
        "es": "No se pudo actualizar el menú de la aplicación. Algunas opciones del menú o atajos de teclado podrían no estar disponibles. Reinicia la aplicación.",
        "en": "The application menu could not be updated. Some menu items or keyboard shortcuts may be unavailable. Restart the application."
        // [PROPÓSITO] Aviso nativo no terminal tras un fallo de construcción o instalación durante la reconstrucción del menú por cambio de idioma; conserva el idioma ya guardado, recomienda reiniciar y no afirma que el menú anterior siga disponible o funcional.
        // [CONCEPTO_APP] menú de la aplicación; atajos de teclado
      },
      "startup_language_fallback_persistence_failure_message": {
        "es": "toT no pudo guardar el idioma predeterminado necesario para iniciar. La aplicación se cerrará.",
        "en": "toT could not save the fallback language needed to start. The application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo de persistencia del fallback del selector inicial, incluso cuando el cierre fue causado por un fallo técnico del selector.
        // [CONCEPTO_APP] ventana de idioma
      },
      "startup_language_chooser_setup_failure_message": {
        "es": "toT no pudo preparar la selección de idioma necesaria para iniciar. La aplicación se cerrará.",
        "en": "toT could not prepare the language selection needed to start. The application will close."
        // [PROPÓSITO] Mensaje nativo terminal del fallo estructural de Main antes de que el selector inicial pueda establecer su ciclo de cierre/fallback.
        // [CONCEPTO_APP] ventana de idioma
      },
      "floating_stopwatch_initial_document_failure_message": {
        "es": "El Cronómetro Flotante no pudo cargarse y se cerrará.",
        "en": "The Floating Stopwatch could not load and will close."
        // [PROPÓSITO] Mensaje del fallo de carga inicial del Cronómetro Flotante en una apertura ordinaria; informa que la ventana afectada se cerrará.
        // [CONCEPTO_APP] Cronómetro Flotante
      },
      "editor_find_initial_document_failure_message": {
        "es": "La barra de búsqueda no pudo cargarse y se cerrará.",
        "en": "The find bar could not load and will close."
        // [PROPÓSITO] Mensaje del fallo de carga inicial de la barra de búsqueda; informa que la ventana afectada se cerrará.
        // [CONCEPTO_APP] barra de búsqueda; Editor de Texto
      },
      "startup_menu_installation_failure_message": {
        "es": "El menú de la aplicación no pudo instalarse y la aplicación se cerrará.",
        "en": "The application menu could not be installed and the application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo de instalación inicial del menú; informa que la aplicación se cerrará sin crear la ventana principal.
      },
      "startup_main_window_failure_message": {
        "es": "La ventana principal no pudo crearse y la aplicación se cerrará.",
        "en": "The main window could not be created and the application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo de construcción de la ventana principal requerida.
      },
      "startup_main_document_failure_message": {
        "es": "La ventana principal no pudo cargar el documento inicial y la aplicación se cerrará.",
        "en": "The main window could not load its initial document and the application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo de carga del documento inicial; la resolución fallida del procesamiento inicial del texto permite el cierre administrado.
      },
      "startup_main_preload_failure_message": {
        "es": "La ventana principal no pudo completar la configuración necesaria para iniciar y la aplicación se cerrará.",
        "en": "The main window could not complete the setup it needs to start. The application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo del preload inicial requerido; la resolución fallida del procesamiento inicial del texto permite el cierre administrado.
      },
      "startup_renderer_i18n_failure_message": {
        "es": "toT no pudo completar la configuración de idioma necesaria para iniciar la interfaz. La aplicación se cerrará.",
        "en": "toT could not complete the language setup needed to start the interface. The application will close."
        // [PROPÓSITO] Mensaje nativo terminal para el fallo requerido de i18n del renderer principal antes de READY; informa que la aplicación se cerrará tras resolver el procesamiento inicial del texto.
      },
      "startup_registration_failure_message": {
        "es": "toT no pudo completar la preparación necesaria para iniciar. La aplicación se cerrará.",
        "en": "toT could not complete the setup needed to start. The application will close."
        // [PROPÓSITO] Mensaje nativo terminal previo a la inicialización del texto actual; no identifica al servicio técnico concreto, que queda en el diagnóstico de desarrollo.
      },
      "startup_settings_admission_failure_message": {
        "es": "toT no puede iniciar porque no puede usar la configuración guardada sin modificarla. La aplicación se cerrará.",
        "en": "toT cannot start because it cannot use the saved settings without changing them. The application will close."
        // [PROPÓSITO] Mensaje terminal de admisión; explica que la configuración guardada no puede usarse sin modificarla y que la aplicación se cerrará sin sustituir el archivo rechazado por defaults.
      },
      "startup_settings_backup_failure_message": {
        "es": "toT no pudo crear el respaldo necesario antes de iniciar. La aplicación se cerrará.",
        "en": "toT could not create the backup needed before starting. The application will close."
        // [PROPÓSITO] Mensaje terminal de respaldo; comunica el cierre antes de la escritura inicial sin afirmar que se creó una copia recuperable.
      },
      "startup_settings_initial_write_failure_message": {
        "es": "toT no pudo guardar la configuración necesaria para iniciar. La aplicación se cerrará.",
        "en": "toT could not save the settings needed to start. The application will close."
        // [PROPÓSITO] Mensaje terminal de fallo de escritura inicial; no afirma que el archivo existente permanezca intacto.
      },
      "startup_settings_initialization_failure_message": {
        "es": "toT no pudo completar la configuración necesaria para iniciar. La aplicación se cerrará.",
        "en": "toT could not complete the settings needed to start. The application will close."
        // [PROPÓSITO] Mensaje terminal genérico de inicialización de preferencias; no atribuye una causa de almacenamiento que no esté demostrada.
      },
      "startup_snapshot_tags_admission_failure_message": {
        "es": "toT no puede recuperar de forma segura las preferencias de etiquetas de snapshots guardadas. La aplicación se cerrará sin modificarlas.",
        "en": "toT cannot safely recover the saved snapshot-tag preferences. The application will close without changing them."
        // [PROPÓSITO] Mensaje terminal de admisión; informa que no se sustituye ni modifica el archivo rechazado.
      },
      "startup_snapshot_tags_initial_write_failure_message": {
        "es": "toT no pudo guardar las preferencias de etiquetas de snapshots necesarias para iniciar. La aplicación se cerrará.",
        "en": "toT could not save the snapshot-tag preferences needed to start. The application will close."
        // [PROPÓSITO] Mensaje terminal de escritura; comunica el cierre sin afirmar que el archivo original permanece intacto.
      },
      "startup_snapshot_tags_initialization_failure_message": {
        "es": "toT no pudo completar las preferencias de etiquetas de snapshots necesarias para iniciar. La aplicación se cerrará.",
        "en": "toT could not complete the snapshot-tag preferences needed to start. The application will close."
        // [PROPÓSITO] Mensaje terminal para una excepción no clasificada de inicialización de etiquetas antes de READY.
      },
      "text_editor_problem_title": {
        "es": "Problema con el Editor de Texto",
        "en": "Text Editor problem"
        // [PROPÓSITO] Título contextual compartido por los diálogos nativos de fallo de inicio del Editor de Texto.
        // [CONCEPTO_APP] Editor de Texto
      },
      "editor_startup_failed_message": {
        "es": "El Editor de Texto no pudo completar su inicio y se cerrará.",
        "en": "The Text Editor could not complete startup and will close."
        // [PROPÓSITO] Mensaje nativo del fallo reportable de inicio; no sustituye la copia de errores recurrentes del renderer.
        // [CONCEPTO_APP] Editor de Texto
      },
      "editor_startup_timeout_message": {
        "es": "El Editor de Texto no completó su inicio a tiempo y se cerrará.",
        "en": "The Text Editor did not complete startup in time and will close."
        // [CONCEPTO_APP] Editor de Texto
      }
    }
  }
}
```

## renderer.json

```jsonc
{
  "renderer": {
    "main": {
      "selector_section_title": {
        "es": "Texto y herramientas de lectura",
        "en": "Text and reading tools"
        // [PROPÓSITO] Encabezado accesible, oculto visualmente, de la sección de texto actual y herramientas de lectura.
      },
      "text_preview_title": {
        "es": "Primera y última parte del texto actual:",
        "en": "First and last part of the current text:"
        // [PROPÓSITO] Encabezado de la vista previa compacta del texto actual; muestra inicio y final, no el texto completo.
        // [CONCEPTO_APP] texto actual
      },
      "selector_empty": {
        "es": "(vacío)",
        "en": "(empty)"
        // [PROPÓSITO] La vista previa compacta del texto actual no tiene texto que mostrar. En otras palabras, no hay texto actual cargado en la app.
        // [CONCEPTO_APP] texto actual
      },
      "reading_tools": {
        "reading_speed_test": {
          "es": "Test de velocidad de lectura",
          "en": "Reading speed test"
          // [PROPÓSITO] Botón de la ventana principal que inicia el flujo guiado del test de velocidad de lectura. Layout estrecho.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "preview_spoiler": {
          "es": "Spoiler",
          "en": "Spoiler"
          // [PROPÓSITO] Control para ocultar el segmento final de la vista previa del texto actual y evitar revelar contenido. Layout estrecho.
          // [CONCEPTO_APP] texto actual
        }
      },
      "speed": {
        "title": {
          "es": "VELOCIDAD DE LECTURA",
          "en": "READING SPEED"
          // [CONCEPTO_APP] velocidad de lectura
        },
        "wpm_label": {
          "es": "palabras por minuto (WPM)",
          "en": "words per minute (WPM)"
          // [CONCEPTO_APP] velocidad de lectura; palabras por minuto (WPM)
          // [PROTEGIDO] `WPM`
        },
        "no_presets": {
          "es": "No hay presets de velocidad disponibles",
          "en": "No speed presets available"
          // [PROPÓSITO] Estado del selector de velocidad cuando no contiene presets; no indica la causa.
        }
      },
      "results": {
        "title": {
          "es": "RESULTADOS DEL CONTEO",
          "en": "COUNT RESULTS"
          // [PROPÓSITO] Título de la sección que muestra el tiempo estimado de lectura y el conteo de palabras y caracteres del texto actual.
        },
        "time_label": {
          "es": "⏱ Tiempo estimado de lectura: ",
          "en": "⏱ Estimated reading time: "
          // [PROPÓSITO] Etiqueta compacta del resultado principal. Procurar no superar los 30 caracteres. Si es necesario, puede omitirse la referencia explícita al carácter estimativo del tiempo de lectura.
          // [CONCEPTO_APP] tiempo estimado de lectura
          // [PROTEGIDO] `⏱`
        },
        "words": {
          "es": "Palabras: ",
          "en": "Words: "
          // [PROPÓSITO] Label de cantidad de palabras del texto actual
          // [CONCEPTO_APP] texto actual
        },
        "chars_no_space": {
          "es": "Caracteres (sin espacios): ",
          "en": "Characters (no spaces): "
          // [PROPÓSITO] Label de cantidad de caracteres sin espacio del texto actual
          // [CONCEPTO_APP] texto actual
        },
        "chars": {
          "es": "Caracteres: ",
          "en": "Characters: "
          // [PROPÓSITO] Label de cantidad de caracteres del texto actual
          // [CONCEPTO_APP] texto actual
        },
        "value_pending": {
          "es": "pendiente...",
          "en": "pending..."
          // [PROPÓSITO] Valor temporal mostrado mientras los resultados de conteo del texto actual aún no están listos.
          // [CONCEPTO_APP] texto actual
        },
        "value_unavailable": {
          "es": "no disponible",
          "en": "unavailable"
          // [PROPÓSITO] Valor de resguardo cuando un resultado de conteo del texto actual no puede mostrarse.
          // [CONCEPTO_APP] texto actual
        },
        "precise_mode": {
          "es": "Modo preciso",
          "en": "Precise mode"
          // [CONCEPTO_APP] modo preciso
        }
      },
      "crono": {
        "title": {
          "es": "CRONÓMETRO",
          "en": "STOPWATCH"
          // [CONCEPTO_APP] Cronómetro
        },
        "speed": {
          "es": "Velocidad:",
          "en": "Speed:"
          // [CONCEPTO_APP] Cronómetro; velocidad de lectura
        },
        "speed_unavailable": {
          "es": "Velocidad no disponible",
          "en": "Speed unavailable"
          // [PROPÓSITO] Estado integrado si falla el cálculo o la presentación de la velocidad real.
        }
      },
      "processing": {
        "editor_loading": {
          "es": "Cargando Editor de Texto...",
          "en": "Loading Text Editor..."
          // [PROPÓSITO] Estado vivo mostrado mientras se abre el Editor de Texto; debe ser contenido real del estado, no texto auxiliar nativo.
          // [CONCEPTO_APP] Editor de Texto
        },
        "current_text_waiting": {
          "es": "Actualizando el texto actual...",
          "en": "Updating current text..."
          // [PROPÓSITO] Estado de procesamiento mientras la app aplica o actualiza el texto actual, antes de que la UI vuelva a estar estable.
          // [CONCEPTO_APP] texto actual
          // [NO_CONFUNDIR] No es estado de extracción de texto desde archivo; pertenece al asentamiento del texto actual.
        },
        "current_text_recount_waiting": {
          "es": "Recalculando los resultados del texto actual...",
          "en": "Recalculating current text results..."
          // [PROPÓSITO] Estado de procesamiento mientras se recalculan conteos/resultados del texto actual.
          // [CONCEPTO_APP] texto actual
          // [NO_CONFUNDIR] No indica extracción de texto ni OCR; indica reconteo del texto actual.
        },
        "current_text_waiting_startup": {
          "es": "Asentando el texto actual...",
          "en": "Settling current text..."
          // [PROPÓSITO] Estado de arranque mientras la app estabiliza el texto actual inicial y sus resultados.
          // [CONCEPTO_APP] texto actual
        },
        "current_text_waiting_editor": {
          "es": "Sincronizando cambios del Editor de Texto...",
          "en": "Syncing Text Editor changes..."
          // [PROPÓSITO] Estado de sincronización cuando cambios del Editor de Texto se están aplicando al texto actual.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "text_extraction_placeholder": {
          "es": "Procesando extracción...",
          "en": "Extracting text..."
          // [CONCEPTO_APP] extracción de texto
        },
        "text_extraction_preparing": {
          "es": "Preparando la ruta de extracción...",
          "en": "Preparing extraction route..."
          // [PROPÓSITO] Estado previo a ejecutar extracción: la app está resolviendo ruta/opciones antes del procesamiento efectivo.
          // [CONCEPTO_APP] extracción de texto; ruta de extracción
        },
        "text_extraction_cancellation_pending": {
          "es": "Cancelación solicitada. Por favor, espera...",
          "en": "Cancellation requested. Please wait..."
        },
        "text_extraction_waiting_native": {
          "es": "Extrayendo texto del archivo...",
          "en": "Extracting text from file..."
          // [PROPÓSITO] Estado de ejecución cuando la extracción usa la ruta nativa/local.
          // [CONCEPTO_APP] extracción de texto; ruta nativa
        },
        "text_extraction_waiting_ocr": {
          "es": "Ejecutando extracción OCR...",
          "en": "Running OCR extraction..."
          // [PROPÓSITO] Estado de ejecución cuando la extracción usa OCR.
          // [CONCEPTO_APP] extracción de texto; OCR
          // [PROTEGIDO] `OCR`
        },
        "text_extraction_unit_progress": {
          "es": "Unidad {index}/{count}",
          "en": "Unit {index}/{count}"
          // [PROPÓSITO] Progreso por unidad de extracción por lotes.
          // [CONCEPTO_APP] extracción por lotes; unidad de extracción por lotes
        },
        "text_extraction_input_progress": {
          "es": "Ítem {index}/{count}",
          "en": "Item {index}/{count}"
          // [PROPÓSITO] Progreso por ítem dentro de una unidad de extracción por lotes.
          // [CONCEPTO_APP] extracción por lotes; ítem de extracción por lotes
        },
        "text_extraction_route_native": {
          "es": "Nativa",
          "en": "Native"
          // [PROPÓSITO] Label corto de ruta de extracción nativa/local en estados de procesamiento.
          // [CONCEPTO_APP] ruta nativa
        },
        "text_extraction_route_ocr": {
          "es": "OCR",
          "en": "OCR"
          // [PROPÓSITO] Label corto de ruta OCR en estados de procesamiento.
          // [CONCEPTO_APP] OCR
          // [PROTEGIDO] `OCR`
        },
        "text_extraction_elapsed": {
          "es": "Transcurrido: ",
          "en": "Elapsed: "
          // [PROPÓSITO] Señala el tiempo transcurrido en vivo en la barra de progreso
        },
        "text_extraction_drop_here": {
          "es": "Suelta aquí para extraer texto",
          "en": "Drop here to extract text"
          // [CONCEPTO_APP] extracción de texto
        }
      },
      "tooltips": {
        "text_extraction": {
          "es": "Extraer texto de archivos",
          "en": "Extract text from files"
          // [PROPÓSITO] Acción de entrada a la extracción de texto desde archivos; puede derivar en ruta nativa, OCR, opciones PDF o lote.
          // [CONCEPTO_APP] extracción de texto
        },
        "browser_extension": {
          "es": "Extensión del navegador",
          "en": "Browser extension"
          // [PROPÓSITO] Ayuda visual para abrir la ventana informativa de la extensión; es deliberadamente distinta del nombre accesible de la acción.
          // [CONCEPTO_APP] extensión del navegador
        }
      },
      "names": {
        "text_extraction_abort": {
          "es": "Abortar extracción",
          "en": "Abort extraction"
          // [PROPÓSITO] Nombre accesible y tooltip visual compartido deliberadamente por el botón iconográfico de aborto.
          // [CONCEPTO_APP] extracción de texto
        },
        "overwrite_clipboard": {
          "es": "Reemplazar el texto actual con el texto del portapapeles",
          "en": "Replace the current text with clipboard text"
          // [PROPÓSITO] Nombre accesible y tooltip visual compartido deliberadamente por una acción iconográfica.
          // [CONCEPTO_APP] texto actual; reemplazar texto actual
        },
        "append_clipboard": {
          "es": "Agregar el texto del portapapeles al final del texto actual",
          "en": "Append clipboard text to the end of the current text"
          // [PROPÓSITO] Nombre accesible y tooltip visual de la acción que agrega el portapapeles desde un nuevo párrafo.
          // [CONCEPTO_APP] texto actual; agregar al texto actual
        },
        "clipboard_repeat_count": {
          "es": "Repeticiones de pegado",
          "en": "Paste repetitions"
          // [PROPÓSITO] Nombre accesible y tooltip visual del número de iteraciones de pegado.
          // [CONCEPTO_APP] texto actual; repeticiones de pegado
        },
        "edit": {
          "es": "Abrir Editor de Texto",
          "en": "Open Text Editor"
          // [CONCEPTO_APP] Editor de Texto
        },
        "clear": {
          "es": "Vaciar texto actual",
          "en": "Clear current text"
          // [PROPÓSITO] Borrar todo el texto actual
          // [CONCEPTO_APP] texto actual
        },
        "snapshot_load": {
          "es": "Cargar snapshot de texto",
          "en": "Load text snapshot"
          // [PROPÓSITO] Acción para cargar un snapshot de texto guardado y convertirlo en texto actual.
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "snapshot_save": {
          "es": "Guardar el texto actual en un snapshot",
          "en": "Save current text to a text snapshot"
          // [PROPÓSITO] Acción para guardar el texto actual como snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "task_new": {
          "es": "Nueva tarea",
          "en": "New task"
          // [CONCEPTO_APP] tarea
        },
        "task_load": {
          "es": "Cargar tarea",
          "en": "Load task"
          // [CONCEPTO_APP] tarea
        },
        "cibersino_website": {
          "es": "Sitio de Cibersino",
          "en": "Cibersino website"
          // [PROTEGIDO] `Cibersino`
        },
        "cibersino_kofi": {
          "es": "Apóyame en Ko-fi",
          "en": "Support me on Ko-fi"
          // [PROTEGIDO] `Ko-fi`
        },
        "new_preset": {
          "es": "Crear un nuevo preset",
          "en": "Create a new preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "edit_preset": {
          "es": "Editar preset seleccionado",
          "en": "Edit selected preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "delete_preset": {
          "es": "Eliminar preset seleccionado",
          "en": "Delete selected preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "reset_presets": {
          "es": "Restaurar presets por defecto",
          "en": "Restore default presets"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "text_time_calculator": {
          "es": "Abrir calculadora rápida",
          "en": "Open quick calculator"
          // [PROPÓSITO] Acción para abrir la ventana secundaria de la calculadora rápida.
          // [CONCEPTO_APP] calculadora rápida
        },
        "help_button": {
          "es": "Mostrar consejo útil",
          "en": "Show a useful tip"
          // [PROPÓSITO] Muestra un toast en el idioma por defecto de la app: consejos, información, citas relacionadas con la app, datos curiosos relacionados.
        },
        "crono_start": {
          "es": "Iniciar cronómetro",
          "en": "Start stopwatch"
          // [PROPÓSITO] Nombre accesible del control para iniciar o reanudar el cronómetro, en Main y Cronómetro Flotante.
          // [CONCEPTO_APP] Cronómetro
        },
        "crono_pause": {
          "es": "Pausar cronómetro",
          "en": "Pause stopwatch"
          // [PROPÓSITO] Nombre accesible del control para pausar el cronómetro, en Main y Cronómetro Flotante.
          // [CONCEPTO_APP] Cronómetro
        },
        "crono_reset": {
          "es": "Detener y restablecer cronómetro",
          "en": "Stop and reset stopwatch"
          // [PROPÓSITO] Nombre accesible del control iconográfico; la acción detiene y vuelve a 0.
          // [CONCEPTO_APP] Cronómetro
        },
        "floating_window": {
          "es": "Cronómetro Flotante",
          "en": "Floating Stopwatch"
          // [CONCEPTO_APP] Cronómetro Flotante
        }
      },
      "help": {
        "preview_spoiler": {
          "es": "Mostrar u ocultar el final de la vista previa",
          "en": "Show or hide the end of the preview"
          // [PROPÓSITO] Fuente compartida deliberadamente por la descripción accesible del checkbox Spoiler y su tooltip visual; explica que alterna el segmento final.
          // [CONCEPTO_APP] texto actual; vista previa
        },
        "precise_mode": {
          "es": "Basado en Intl.Segmenter",
          "en": "Based on Intl.Segmenter"
          // [PROPÓSITO] Fuente compartida deliberadamente por la descripción accesible del modo preciso y su tooltip visual; describe la base técnica del conteo.
          // [CONCEPTO_APP] modo preciso
          // [PROTEGIDO] `Intl.Segmenter`
        }
      },
      "aria": {
        "text_extraction": {
          "es": "Seleccionar archivos para extraer texto",
          "en": "Select files to extract text from"
          // [CONCEPTO_APP] extracción de texto
        },
        "browser_extension": {
          "es": "Abrir ventana de extensión del navegador",
          "en": "Open browser extension window"
          // [PROPÓSITO] Etiqueta accesible para abrir la ventana informativa de la extensión de navegador.
          // [CONCEPTO_APP] extensión del navegador
        },
        "wpm_input": {
          "es": "Palabras por minuto",
          "en": "Words per minute"
          // [CONCEPTO_APP] palabras por minuto (WPM)
        },
        "wpm_slider": {
          "es": "Deslizador de palabras por minuto",
          "en": "Words per minute slider"
          // [PROPÓSITO] Señalar un control: la barra con un botón que se arrastra.
          // [CONCEPTO_APP] palabras por minuto (WPM)
        },
        "speed_presets": {
          "es": "Presets de velocidad",
          "en": "Speed presets"
          // [PROPÓSITO] Etiqueta accesible del selector de presets de WPM/velocidad de lectura.
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "crono_display": {
          "es": "Indicador del cronómetro",
          "en": "Stopwatch display"
          // [PROPÓSITO] Nombre accesible compartido por el campo editable del cronómetro en Main y el indicador con rol timer del Cronómetro Flotante.
          // [CONCEPTO_APP] Cronómetro
        }
      },
      "alerts": {
        "modal_action_blocked": {
          "es": "Termina o cierra el diálogo o la operación actual y vuelve a intentarlo.",
          "en": "Finish or close the current dialog or operation, then try again."
          // [PROPÓSITO] Indica que otra ventana o una operación de extracción impide abrir el diálogo solicitado.
        },
        "clipboard_too_large": {
          "es": "El texto del portapapeles es demasiado grande para usarse. Acórtalo y vuelve a intentarlo.",
          "en": "Clipboard text is too large to use. Shorten it and try again."
          // [PROPÓSITO] Informa que la operación sobre el texto actual no puede comenzar porque el texto tomado desde el portapapeles ya supera el límite de caracteres para usarlo como entrada.
          // [CONCEPTO_APP] texto actual; reemplazar texto actual; agregar al texto actual
        },
        "apply_too_large": {
          "es": "El texto quedaría demasiado grande para aplicarlo. Redúcelo y vuelve a intentarlo.",
          "en": "The text would become too large to apply. Reduce it and try again."
          // [PROPÓSITO] Informa que la operación sobre el texto actual no puede completarse porque, al aplicar el texto, el resultado final superaría el límite del texto actual admitido por la app.
          // [CONCEPTO_APP] texto actual; reemplazar texto actual; agregar al texto actual; repeticiones de pegado; extracción de texto
        },
        "apply_truncated": {
          "es": "El texto fue truncado para ajustarse al límite de la app.",
          "en": "The text was truncated to fit the app limit."
          // [PROPÓSITO] Informa que la operación sobre el texto actual se completó, pero el texto final quedó recortado para ajustarse al límite del texto actual admitido por la app.
          // [CONCEPTO_APP] texto actual; reemplazar texto actual; agregar al texto actual; repeticiones de pegado; extracción de texto; snapshot de texto
        },
        "append_text_limit": {
          "es": "No se puede agregar el texto: ya se alcanzó el tamaño máximo.",
          "en": "Cannot append the text: maximum size reached."
          // [PROPÓSITO] Informa que no se puede seguir agregando texto porque el texto actual ya alcanzó el límite máximo admitido por la app.
          // [CONCEPTO_APP] texto actual; agregar al texto actual; repeticiones de pegado; extracción de texto
        },
        "overwrite_clipboard_error": {
          "es": "Ocurrió un error al reemplazar el texto actual con el texto del portapapeles.",
          "en": "An error occurred while replacing the current text with the clipboard text."
          // [CONCEPTO_APP] texto actual; reemplazar texto actual; repeticiones de pegado
        },
        "append_clipboard_error": {
          "es": "Ocurrió un error al agregar el texto del portapapeles al texto actual.",
          "en": "An error occurred while appending the clipboard text to the current text."
          // [CONCEPTO_APP] texto actual; agregar al texto actual; repeticiones de pegado
        },
        "clear_error": {
          "es": "Ocurrió un error al vaciar el texto actual.",
          "en": "An error occurred while clearing the current text."
          // [CONCEPTO_APP] texto actual
        },
        "current_text_processing_locked": {
          "es": "El texto actual todavía se está actualizando. Las interacciones de la ventana principal quedan bloqueadas hasta que se asiente el texto más reciente.",
          "en": "Current text is still updating. Main-window interactions are locked until the latest text settles."
          // [PROPÓSITO] Alerta cuando una actualización del texto actual bloquea temporalmente interacciones de la ventana principal.
          // [CONCEPTO_APP] texto actual
          // [NO_CONFUNDIR] No indica una extracción de texto en curso; indica que el texto actual aún no se estabiliza.
        },
        "precise_counting_fallback": {
          "es": "No se pudo usar el modo Preciso. toT cambió al modo Simple.",
          "en": "Precise mode could not be used. toT switched to Simple mode."
          // [CONCEPTO_APP] modo preciso/simple;
        },
        "precise_counting_fallback_persistence_failed": {
          "es": "No se pudo usar el modo Preciso. toT cambió al modo Simple, pero no pudo guardar ese cambio.",
          "en": "Precise mode could not be used. toT switched to Simple mode, but could not save that change."
          // [PROPÓSITO] Informa la transición de recuperación a modo Simple y que su persistencia falló, sin afirmar el estado final del disco.
          // [CONCEPTO_APP] modo preciso/simple
        },
        "counting_mode_persistence_failed": {
          "es": "No se pudo guardar el modo de conteo seleccionado. Se mantiene el modo anterior.",
          "en": "The selected counting mode could not be saved. The previous mode remains in use."
          // [PROPÓSITO] Informa que un cambio voluntario de modo fue rechazado al no poder persistirse.
          // [CONCEPTO_APP] modo de conteo
        },
        "preset_selection_persistence_failed": {
          "es": "Se mantiene el nuevo preset seleccionado, pero no se pudo confirmar que se guardara la selección.",
          "en": "The new preset remains selected, but saving the selection could not be confirmed."
          // [PROPÓSITO] La nueva selección está aplicada y su persistencia no quedó confirmada.
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "preset_selection_restored": {
          "es": "Se ha restablecido el preset anterior. No se pudo confirmar que se guardara la nueva selección.",
          "en": "The previous preset was restored. Saving the new selection could not be confirmed."
          // [PROPÓSITO] La interfaz ya restituyó la selección anterior.
        },
        "preview_spoiler_persistence_failed": {
          "es": "No se pudo guardar la preferencia de ocultar el segmento final de la vista previa. Se mantiene el valor anterior.",
          "en": "The preference to hide the final segment of the preview could not be saved. The previous value remains in use."
          // [PROPÓSITO] Informa que el cambio voluntario de ocultar el segmento final de la vista previa del texto actual fue revertido al no poder persistirse; el resto de la vista previa no se oculta por esta preferencia.
          // [CONCEPTO_APP] vista previa del texto actual; segmento final de la vista previa; spoiler
        },
        "crono_edit_rejected": {
          "es": "No se cambió el tiempo del cronómetro. Inténtalo de nuevo cuando el cronómetro esté detenido y termine la operación actual.",
          "en": "The stopwatch time was not changed. Try again when the stopwatch is stopped and the current operation has finished."
          // [PROPÓSITO] Informa que Main rechazó una edición manual del tiempo del cronómetro.
        },
        "crono_edit_indeterminate": {
          "es": "No se pudo confirmar el cambio del tiempo del cronómetro. El tiempo mostrado corresponde al último estado conocido.",
          "en": "The stopwatch time change could not be confirmed. The displayed time reflects the last known stopwatch state."
          // [PROPÓSITO] Informa que no se conoce el resultado de una edición manual; no afirma que se haya rechazado.
        },
        "current_text_results_terminal": {
          "es": "No se pudieron mostrar los resultados del texto actual. toT intentará cerrarse.",
          "en": "The current text results could not be displayed. toT will try to close."
          // [PROPÓSITO] Explica que no se pudieron presentar los resultados del texto actual y que se solicitará el cierre ordinario de la aplicación.
        },
        "crono_edit_unavailable": {
          "es": "La edición del tiempo del cronómetro no está disponible.",
          "en": "Editing the stopwatch time is unavailable."
          // [PROPÓSITO] La edición manual del tiempo no puede iniciarse en el contexto actual.
        },
        "spellcheck_availability_failed": {
          "es": "No se pudo determinar la disponibilidad del corrector ortográfico.",
          "en": "Spellcheck availability could not be determined."
          // [PROPÓSITO] Distingue un error inesperado de determinación de la indisponibilidad ordinaria del corrector.
          // [CONCEPTO_APP] corrector ortográfico
        },
        "editor_open_unavailable": {
          "es": "No está disponible la apertura del Editor de Texto.",
          "en": "Opening the Text Editor is unavailable."
        },
        "editor_open_failed": {
          "es": "No se pudo abrir el Editor de Texto.",
          "en": "The Text Editor could not be opened."
        },
        "editor_open_unconfirmed": {
          "es": "No se pudo confirmar la apertura del Editor de Texto.",
          "en": "Opening the Text Editor could not be confirmed."
          // [PROPÓSITO] Se desconoce el resultado de la solicitud de apertura.
        },
        "calculator_open_unavailable": {
          "es": "No está disponible la apertura de la calculadora rápida.",
          "en": "Opening the quick calculator is unavailable."
        },
        "calculator_open_failed": {
          "es": "No se pudo abrir la calculadora rápida.",
          "en": "The quick calculator could not be opened."
        },
        "calculator_open_unconfirmed": {
          "es": "No se pudo confirmar la apertura de la calculadora rápida.",
          "en": "Opening the quick calculator could not be confirmed."
        },
        "floating_window_unavailable": {
          "es": "No está disponible el control del Cronómetro Flotante.",
          "en": "The Floating Stopwatch window control is unavailable."
        },
        "floating_open_failed": {
          "es": "No se pudo abrir el Cronómetro Flotante.",
          "en": "The Floating Stopwatch could not be opened."
        },
        "floating_open_unconfirmed": {
          "es": "No se pudo confirmar la apertura del Cronómetro Flotante.",
          "en": "Opening the Floating Stopwatch could not be confirmed."
        },
        "floating_close_failed": {
          "es": "No se pudo solicitar el cierre del Cronómetro Flotante.",
          "en": "The Floating Stopwatch close request failed."
          // [PROPÓSITO] Falló la solicitud de cierre. No describe el estado de la ventana.
        },
        "floating_close_unconfirmed": {
          "es": "No se pudo confirmar la solicitud de cierre del Cronómetro Flotante.",
          "en": "The Floating Stopwatch close request could not be confirmed."
          // [PROPÓSITO] Se desconoce si se aceptó la solicitud de cierre.
        },
        "update_check_unavailable": {
          "es": "La búsqueda de actualizaciones no está disponible.",
          "en": "Checking for updates is unavailable."
        },
        "update_check_request_failed": {
          "es": "No se pudo realizar la solicitud de búsqueda de actualizaciones.",
          "en": "Could not request an update check."
          // [PROPÓSITO] La solicitud manual falló antes de que el propietario nativo se hiciera cargo de comunicar un resultado.
        },
        "update_check_unconfirmed": {
          "es": "No se pudo confirmar el resultado de la búsqueda de actualizaciones.",
          "en": "The update check result could not be confirmed."
          // [PROPÓSITO] Se desconoce el resultado. No atribuirlo a la conexión o a la ausencia de actualizaciones.
        },
        "current_text_recount_locked": {
          "es": "Los resultados del texto actual todavía se están recalculando. Las interacciones de la ventana principal quedan bloqueadas hasta que se asiente el último reconteo.",
          "en": "Current text results are still being recalculated. Main-window interactions are locked until the latest recount settles."
          // [PROPÓSITO] Alerta cuando el reconteo de resultados del texto actual bloquea temporalmente interacciones de la ventana principal.
          // [CONCEPTO_APP] texto actual
          // [NO_CONFUNDIR] No indica extracción, OCR ni aplicación de texto nuevo; indica reconteo pendiente.
        },
        "wip": {
          "design_skins": {
            "es": "El selector de skins no está disponible en esta versión.",
            "en": "The skins selector is unavailable in this version."
          },
          "floating_stopwatch": {
            "es": "La configuración del Cronómetro Flotante no está disponible en esta versión.",
            "en": "Floating Stopwatch settings are unavailable in this version."
            // [CONCEPTO_APP] Cronómetro Flotante
          },
          "fonts": {
            "es": "El selector de fuentes no está disponible en esta versión.",
            "en": "The font selector is unavailable in this version."
          },
          "colors": {
            "es": "El selector de colores no está disponible en esta versión.",
            "en": "The color selector is unavailable in this version."
          },
          "shortcuts": {
            "es": "La configuración de atajos de teclado no está disponible en esta versión.",
            "en": "Keyboard shortcut settings are unavailable in this version."
          }
        }
      }
    },
    "text_extraction": {
      "pdf_options": {
        "title": {
          "es": "Opciones de extracción del PDF",
          "en": "PDF extraction options"
          // [CONCEPTO_APP] extracción de texto; PDF fuente; selección de páginas PDF
          // [PROTEGIDO] `PDF`
        },
        "message": {
          "es": "Elige si quieres procesar todo el PDF o un rango contiguo de páginas antes de la extracción.",
          "en": "Choose whether to process the whole PDF or one contiguous page range before extraction."
          // [PROPÓSITO] Modal previo a la extracción PDF; define si se procesa todo el PDF o un rango contiguo de páginas.
          // [CONCEPTO_APP] PDF fuente; selección de páginas PDF
          // [PROTEGIDO] `PDF`
        },
        "file_label": {
          "es": "Archivo:",
          "en": "File:"
          // [CONCEPTO_APP] PDF fuente
        },
        "total_pages_label": {
          "es": "Páginas totales: ",
          "en": "Total pages: "
          // [CONCEPTO_APP] PDF fuente
        },
        "selection_legend": {
          "es": "Selección de páginas",
          "en": "Page selection"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "all_pages_label": {
          "es": "Todas las páginas",
          "en": "All pages"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "range_label": {
          "es": "Rango de páginas",
          "en": "Page range"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "from_page_label": {
          "es": "Desde la página",
          "en": "From page"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "to_page_label": {
          "es": "Hasta la página",
          "en": "To page"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "selected_page_count_label": {
          "es": "Páginas seleccionadas: ",
          "en": "Selected pages: "
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "keep_generated_pdf_label": {
          "es": "Conservar el PDF generado con las páginas seleccionadas después del procesamiento",
          "en": "Keep the generated selected-page PDF after processing"
          // [PROPÓSITO] Checkbox para conservar el PDF generado con páginas seleccionadas después de usarlo como insumo de extracción.
          // [CONCEPTO_APP] PDF generado; PDF guardado; selección de páginas PDF
          // [PROTEGIDO] `PDF`
        },
        "continue_button": {
          "es": "Continuar",
          "en": "Continue"
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "close_aria": {
          "es": "Cerrar ventana de opciones de extracción del PDF",
          "en": "Close PDF extraction options window"
          // [PROTEGIDO] `PDF`
        },
        "invalid_range": {
          "es": "Ingresa un rango contiguo de páginas entre 1 y {totalPages}.",
          "en": "Enter a contiguous page range between 1 and {totalPages}."
          // [PROPÓSITO] Validación del rango contiguo de páginas permitido por el total de páginas del PDF.
          // [CONCEPTO_APP] selección de páginas PDF
        }
      },
      "route_choice": {
        "title": {
          "es": "Elegir ruta de extracción",
          "en": "Choose extraction route"
          // [CONCEPTO_APP] ruta de extracción
        },
        "message": {
          "es": "Este PDF tiene disponibles ambas rutas de extracción. Elige una para continuar.",
          "en": "Both extraction routes are available for this PDF. Choose one to continue."
          // [PROPÓSITO] Ventana modal para PDFs donde están disponibles ruta nativa y OCR; obliga a elegir una ruta antes de continuar.
          // [CONCEPTO_APP] ruta de extracción; ruta nativa; OCR
          // [PROTEGIDO] `PDF`
        },
        "native_button": {
          "es": "Usar nativa",
          "en": "Use native"
          // [PROPÓSITO] Botón que selecciona la ruta nativa/local para continuar la extracción.
          // [CONCEPTO_APP] ruta nativa
        },
        "ocr_button": {
          "es": "Usar OCR",
          "en": "Use OCR"
          // [PROPÓSITO] Botón que selecciona la ruta OCR para continuar la extracción.
          // [CONCEPTO_APP] OCR
          // [PROTEGIDO] `OCR`
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "close_aria": {
          "es": "Cerrar ventana de ruta de extracción",
          "en": "Close extraction route window"
        }
      },
      "ocr_activation_disclosure": {
        "title": {
          "es": "Revisar la activación de Google OCR",
          "en": "Review Google OCR activation"
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `Google OCR`
        },
        "intro": {
          "es": "toT usa servicios de Google para OCR. Si continúas, se abrirá el navegador para que autorices esta app.",
          "en": "toT uses Google services for OCR. Continuing will open your browser so you can authorize this app."
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `toT`; `Google`; `OCR`
        },
        "selected_files": {
          "es": "Una vez habilitado Google OCR, los archivos que selecciones para extraer texto o sus derivados pueden enviarse automáticamente a Google cuando se procesen mediante OCR.",
          "en": "Once Google OCR is enabled, files you select for text extraction or files derived from them may be automatically sent to Google when processed through OCR."
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `Google`; `OCR`
        },
        "local_storage": {
          "es": "Esta app guarda las credenciales OAuth de Google para OCR, gestionadas por la app, y el estado local del token de Google en esta instancia.",
          "en": "This app saves app-managed Google OCR OAuth credentials and the local state of the Google token in this instance."
          // [CONCEPTO_APP] Google OCR; token local OCR; credenciales OAuth OCR
          // [PROTEGIDO] `OAuth`; `Google`; `OCR`
        },
        "remote_cleanup": {
          "es": "Después de exportar, la app intenta eliminar el documento temporal de Google de tu Google Drive.",
          "en": "After export, the app attempts to remove the temporary Google document from your Google Drive."
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `Google`; `Google Drive`
        },
        "disconnect": {
          "es": "Más tarde puedes desconectar esta conexión desde Preferencias > Desconectar Google OCR.",
          "en": "You can later disconnect via Preferences > Disconnect Google OCR."
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `Google OCR`
        },
        "proceed_button": {
          "es": "Continuar con Google",
          "en": "Continue to Google"
          // [CONCEPTO_APP] Google OCR
          // [PROTEGIDO] `Google`
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "privacy_link": {
          "es": "Abrir política de privacidad",
          "en": "Open privacy policy"
        },
        "close_aria": {
          "es": "Cerrar ventana de activación de Google OCR",
          "en": "Close OCR activation disclosure window"
          // [PROTEGIDO] `Google OCR`; `OCR`
        }
      },
      "apply_modal": {
        "title": {
          "es": "Aplicar texto extraído",
          "en": "Apply extracted text"
          // [CONCEPTO_APP] extracción de texto; texto actual
        },
        "message": {
          "es": "Elige cómo aplicar el texto extraído.",
          "en": "Choose how to apply the extracted text."
          // [PROPÓSITO] Ventana modal posterior a extracción; decide cómo incorporar el texto extraído al texto actual.
          // [CONCEPTO_APP] extracción de texto; texto actual
        },
        "no_text_message": {
          "es": "La extracción finalizó correctamente, pero no se obtuvo texto para aplicar.",
          "en": "Extraction completed successfully, but no text was obtained to apply."
          // [PROPÓSITO] Mensaje informativo de la ventana modal posterior a extracción cuando el resultado técnico no contiene texto aplicable.
          // [CONCEPTO_APP] extracción de texto; texto actual
        },
        "elapsed": {
          "es": "Tiempo de extracción: ",
          "en": "Extraction time: "
          // [PROPÓSITO] Señala cuánto tardó la extracción de texto
          // [CONCEPTO_APP] extracción de texto
        },
        "repeat_label": {
          "es": "Repeticiones",
          "en": "Repetitions"
          // [PROPÓSITO] Número de iteraciones en que se pega el texto extraído en el texto actual, reemplazándolo o agregándolo al final, dependiendo de la acción elegida por el usuario.
          // [CONCEPTO_APP] texto actual; repeticiones de pegado
        },
        "overwrite_button": {
          "es": "Reemplazar",
          "en": "Replace"
          // [PROPÓSITO] Aplica el texto extraído reemplazando el texto actual.
          // [CONCEPTO_APP] texto actual; reemplazar texto actual
        },
        "append_button": {
          "es": "Agregar",
          "en": "Append"
          // [PROPÓSITO] Aplica el texto extraído agregándolo al texto actual.
          // [CONCEPTO_APP] texto actual; agregar al texto actual
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "close_aria": {
          "es": "Cerrar ventana de aplicación del texto extraído",
          "en": "Close apply extracted text window"
        },
        "saved_pdf_message": {
          "es": "El PDF generado se conservó después de la extracción.",
          "en": "The generated PDF was kept after extraction."
          // [PROPÓSITO] Mensaje posterior a extracción cuando se conservó un PDF generado localmente.
          // [CONCEPTO_APP] extracción de texto; PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
        },
        "saved_pdf_label": {
          "es": "PDF guardado: ",
          "en": "Saved PDF: "
          // [PROPÓSITO] Label de nombre del PDF generado que quedó guardado.
          // [CONCEPTO_APP] PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
        },
        "reveal_saved_pdf_button": {
          "es": "Mostrar PDF guardado",
          "en": "Reveal saved PDF"
          // [PROPÓSITO] Acción para abrir en el sistema la carpeta del PDF generado guardado.
          // [CONCEPTO_APP] PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
          // [NO_CONFUNDIR] `Reveal` significa mostrar en el sistema de archivos, no abrir ni visualizar el PDF.
        }
      },
      "single_file_heavy": {
        "case_a_title": {
          "es": "PDF completo demasiado grande para OCR",
          "en": "Full PDF too large for OCR"
          // [PROPÓSITO] Caso en que el PDF fuente completo supera el límite OCR y puede procesarse por partes.
          // [CONCEPTO_APP] PDF fuente; PDF completo por partes; OCR
          // [PROTEGIDO] `PDF`; `OCR`
        },
        "case_a_message": {
          "es": "El PDF completo supera el límite del proveedor OCR ({providerLimitMb} MB). Puedes procesarlo automáticamente por partes, conservando el archivo original. Alternativamente, puedes usar la ruta de extracción nativa, si está disponible.",
          "en": "The full PDF exceeds the OCR provider limit ({providerLimitMb} MB). You can process it automatically in parts, keeping the original file. Alternatively, you can use the native extraction route, if available."
          // [PROPÓSITO] Explica que el PDF fuente completo supera el límite del proveedor OCR y ofrece alternativas.
          // [CONCEPTO_APP] PDF fuente; PDF completo por partes; OCR; ruta nativa
          // [PROTEGIDO] `PDF`; `OCR`; `MB`
          // [NO_CONFUNDIR] `procesar su extracción` es intencional: no promete extracción directa inmediata; anticipa el paso hacia el flujo/modal de procesamiento del PDF completo por partes.
        },
        "case_b_title": {
          "es": "PDF generado demasiado grande para OCR",
          "en": "Generated PDF too large for OCR"
          // [PROPÓSITO] Caso en que el PDF generado desde un rango seleccionado supera el límite OCR.
          // [CONCEPTO_APP] PDF generado; OCR
          // [PROTEGIDO] `PDF`; `OCR`
        },
        "case_b_message": {
          "es": "El PDF generado para el rango seleccionado supera el límite del proveedor OCR ({providerLimitMb} MB). No se subió. Puedes volver a la selección de páginas, usar la ruta nativa si está disponible o procesar el PDF completo por partes.",
          "en": "The generated PDF for the selected range exceeds the OCR provider limit ({providerLimitMb} MB). It was not uploaded. You can return to page selection, use the native route if available, or process the full PDF in parts."
          // [PROPÓSITO] Explica que el PDF generado para el rango no se subió por exceder el límite OCR y ofrece alternativas.
          // [CONCEPTO_APP] PDF generado; selección de páginas PDF; OCR; ruta nativa; PDF completo por partes
          // [PROTEGIDO] `PDF`; `OCR`; `MB`
        },
        "source_file_label": {
          "es": "PDF fuente:",
          "en": "Source PDF:"
          // [PROPÓSITO] Label del PDF fuente original en la ventana de PDF pesado.
          // [CONCEPTO_APP] PDF fuente
        },
        "selected_range_label": {
          "es": "Rango seleccionado:",
          "en": "Selected range:"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "generated_pdf_label": {
          "es": "PDF generado:",
          "en": "Generated PDF:"
          // [PROPÓSITO] Label del PDF generado desde selección de páginas en la ventana de PDF pesado.
          // [CONCEPTO_APP] PDF generado
          // [PROTEGIDO] `PDF`
        },
        "generated_pdf_size_label": {
          "es": "Tamaño del PDF generado:",
          "en": "Generated PDF size:"
          // [CONCEPTO_APP] PDF generado
          // [PROTEGIDO] `PDF`
        },
        "source_size_label": {
          "es": "Tamaño del PDF fuente:",
          "en": "Source PDF size:"
          // [CONCEPTO_APP] PDF fuente
        },
        "total_pages_label": {
          "es": "Páginas totales:",
          "en": "Total pages:"
          // [CONCEPTO_APP] PDF fuente
        },
        "split_button": {
          "es": "Procesar el PDF por partes",
          "en": "Process PDF in parts"
          // [PROPÓSITO] Acción para ir a la ventana modal de extracción del PDF completo por partes.
          // [CONCEPTO_APP] PDF completo por partes; PDF fuente
          // [PROTEGIDO] `PDF`
          // [NO_CONFUNDIR] Aunque el botón abre el camino de extracción por partes, su acción inmediata es procesar/planificar el PDF pesado por partes.
        },
        "return_to_pages_button": {
          "es": "Volver a páginas",
          "en": "Back to pages"
          // [PROPÓSITO] Acción para volver a la selección de páginas del PDF.
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "use_native_button": {
          "es": "Usar nativa",
          "en": "Use native"
          // [PROPÓSITO] Acción para usar ruta nativa como alternativa al OCR en este caso.
          // [CONCEPTO_APP] ruta nativa
        },
        "reveal_generated_pdf_button": {
          "es": "Mostrar PDF guardado",
          "en": "Reveal saved PDF"
          // [PROPÓSITO] Acción para mostrar la carpeta del PDF generado guardado, disponible si el usuario eligió conservarlo previamente.
          // [CONCEPTO_APP] PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
          // [NO_CONFUNDIR] `Reveal` significa mostrar en el sistema de archivos, no abrir ni visualizar el PDF.
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "close_aria": {
          "es": "Cerrar ventana de PDF pesado para OCR",
          "en": "Close heavy PDF for OCR window"
          // [PROTEGIDO] `PDF`; `OCR`
        }
      },
      "batch_plan": {
        "title": {
          "es": "Planificar extracción por lotes",
          "en": "Plan batch extraction"
          // [PROPÓSITO] Ventana modal donde se organiza la extracción por lotes antes de iniciar el procesamiento.
          // [CONCEPTO_APP] extracción por lotes
        },
        "single_file_title": {
          "es": "Procesar el PDF completo por partes",
          "en": "Process full PDF in parts"
          // [PROPÓSITO] Variante del plan de extracción por lotes cuando el texto de un PDF pesado se extrae completo vía OCR, pero dividido por partes. De esta manera la app sortea el límite de tamaño de subida por archivo que impone el proveedor Google OCR.
          // [CONCEPTO_APP] PDF completo por partes; PDF fuente; OCR
          // [PROTEGIDO] `PDF`
        },
        "pages_all": {
          "es": "Todas las páginas",
          "en": "All pages"
          // [CONCEPTO_APP] selección de páginas PDF
        },
        "tags_none": {
          "es": "Sin etiquetas",
          "en": "No tags"
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "heavy_pdf_badge": {
          "es": "PDF pesado",
          "en": "Heavy PDF"
          // [CONCEPTO_APP] PDF fuente; OCR
          // [PROTEGIDO] `PDF`
        },
        "generated_inputs_preview": {
          "es": "Partes previstas para la extracción:",
          "en": "Planned parts for extraction:"
          // [PROPÓSITO] Lista de los PDFs locales que la app prevé generar como ítems de extracción del texto del PDF pesado. Son nombres de archivos nuevos que representan rangos de páginas del PDF fuente preparados para subir al proveedor Google OCR.
          // [CONCEPTO_APP] PDF completo por partes; PDF fuente; ítem de extracción por lotes; Google OCR
        },
        "unit_label": {
          "es": "Unidad {index}",
          "en": "Unit {index}"
          // [PROPÓSITO] Nombre por defecto de una unidad de extracción por lotes.
          // [CONCEPTO_APP] unidad de extracción por lotes
        },
        "unit_counter": {
          "es": "Unidad {index}/{count}",
          "en": "Unit {index}/{count}"
          // [PROPÓSITO] Contador de progreso o posición de unidades de extracción por lotes.
          // [CONCEPTO_APP] unidad de extracción por lotes
        },
        "unit_name_placeholder": {
          "es": "Nombre opcional de la unidad",
          "en": "Optional unit name"
          // [PROPÓSITO] Campo opcional para nombrar una unidad de extracción por lotes.
          // [CONCEPTO_APP] unidad de extracción por lotes
        },
        "aria": {
          "route": {
            "es": "Ruta de extracción para {file}",
            "en": "Extraction route for {file}"
            // [PROPÓSITO] Nombre accesible parametrizado del selector de ruta de un ítem. `{file}` es un nombre técnico aislado con FSI/PDI por el consumidor.
            // [CONCEPTO_APP] extracción por lotes; ruta de extracción; ítem de extracción por lotes
            // [PROTEGIDO] `{file}`
          },
          "unit_assignment": {
            "es": "Unidad de destino para {file}",
            "en": "Destination unit for {file}"
            // [PROPÓSITO] Nombre accesible parametrizado del selector que asigna un ítem a una unidad. `{file}` es un nombre técnico aislado con FSI/PDI.
            // [CONCEPTO_APP] extracción por lotes; unidad de extracción por lotes; ítem de extracción por lotes
            // [PROTEGIDO] `{file}`
          },
          "unit_name": {
            "es": "Nombre opcional de la unidad {index} de {count}",
            "en": "Optional name for unit {index} of {count}"
            // [PROPÓSITO] Nombre accesible directo del campo de nombre opcional; no se deriva del encabezado visible ni del placeholder.
            // [CONCEPTO_APP] unidad de extracción por lotes
            // [PROTEGIDO] `{index}`; `{count}`
          }
        },
        "new_unit_option": {
          "es": "Crear nueva unidad",
          "en": "Create new unit"
          // [CONCEPTO_APP] unidad de extracción por lotes
        },
        "move_up": {
          "es": "Subir",
          "en": "Move up"
        },
        "move_down": {
          "es": "Bajar",
          "en": "Move down"
        },
        "remove_input": {
          "es": "Quitar",
          "en": "Remove"
          // [CONCEPTO_APP] ítem de extracción por lotes
        },
        "keep_generated_pdf": {
          "es": "Conservar cualquier PDF generado",
          "en": "Keep any generated PDFs"
          // [PROPÓSITO] Checkbox para conservar PDFs generados durante la extracción por lotes. La frase debe cubrir tanto un único PDF generado desde un rango de páginas como varios PDFs generados por división automática de un PDF pesado.
          // [CONCEPTO_APP] PDF generado; PDF guardado; extracción por lotes
          // [PROTEGIDO] `PDF`
        },
        "edit_tags": {
          "es": "Etiquetas",
          "en": "Tags"
          // [PROPÓSITO] Acción para editar etiquetas aplicables a snapshots de texto creados desde la unidad.
          // [CONCEPTO_APP] etiquetas de snapshot de texto; unidad de extracción por lotes
        },
        "tags_modal": {
          "title": {
            "es": "Etiquetas de la unidad",
            "en": "Unit tags"
            // [CONCEPTO_APP] etiquetas de snapshot de texto; unidad de extracción por lotes
          },
          "message": {
            "es": "Elige etiquetas opcionales para los snapshots de texto que se creen desde esta unidad durante la extracción por lotes.",
            "en": "Choose optional tags for text snapshots created from this unit during batch extraction."
            // [PROPÓSITO] Las etiquetas se aplican a snapshots de texto creados por la unidad durante la extracción por lotes.
            // [CONCEPTO_APP] etiquetas de snapshot de texto; snapshot de texto; unidad de extracción por lotes; extracción por lotes
          },
          "confirm_button": {
            "es": "Aplicar etiquetas",
            "en": "Apply tags"
            // [CONCEPTO_APP] etiquetas de snapshot de texto
          },
          "close_aria": {
            "es": "Cerrar ventana de etiquetas de la unidad",
            "en": "Close unit tags window"
          }
        },
        "single_unit_no_snapshot": {
          "es": "Una sola unidad: no se creará snapshot de texto automático.",
          "en": "Single unit: no automatic text snapshot will be created."
          // [PROPÓSITO] Aviso de que una extracción de una sola unidad no crea snapshot de texto automático.
          // [CONCEPTO_APP] unidad de extracción por lotes; snapshot de texto
        },
        "preset_all": {
          "es": "Todo junto",
          "en": "All together"
          // [PROPÓSITO] Preset de planificación que agrupa todos los archivos fuente en una misma unidad de extracción.
          // [CONCEPTO_APP] extracción por lotes; unidad de extracción por lotes
        },
        "preset_separate": {
          "es": "Cada archivo por separado",
          "en": "One file per unit"
          // [PROPÓSITO] Preset de planificación que crea una unidad separada por cada archivo fuente.
          // [CONCEPTO_APP] extracción por lotes; unidad de extracción por lotes
        },
        "failure_legend": {
          "es": "Comportamiento ante fallos",
          "en": "Failure behavior"
          // [CONCEPTO_APP] extracción por lotes; ítem de extracción por lotes; unidad de extracción por lotes
        },
        "failure_default": {
          "es": "Finalizar la unidad tras el último ítem exitoso y seguir con la siguiente",
          "en": "End the unit after the last successful item and continue with the next one"
          // [PROPÓSITO] Política de fallo de la extracción de texto que cierra la unidad tras el último ítem exitosamente extraído y continúa con la unidad siguiente.
          // [CONCEPTO_APP] extracción por lotes; ítem de extracción por lotes; unidad de extracción por lotes
        },
        "failure_continue": {
          "es": "Omitir el ítem fallido y seguir dentro de la misma unidad",
          "en": "Omit the failed item and continue inside the same unit"
          // [PROPÓSITO] Política de fallo de la extracción de texto que omite el ítem con extracción fallida y continúa dentro de la misma unidad.
          // [CONCEPTO_APP] extracción por lotes; ítem de extracción por lotes; unidad de extracción por lotes
        },
        "start_button": {
          "es": "Iniciar extracción",
          "en": "Start extraction"
          // [CONCEPTO_APP] extracción por lotes
        },
        "cancel_button": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "close_aria": {
          "es": "Cerrar planificación de extracción por lotes",
          "en": "Close batch extraction planning"
        }
      },
      "batch_report": {
        "title": {
          "es": "Informe final de la extracción por lotes",
          "en": "Batch extraction final report"
          // [PROPÓSITO] Informe mostrado al terminar una extracción por lotes.
          // [CONCEPTO_APP] extracción por lotes
        },
        "single_file_title": {
          "es": "Informe final de la extracción del PDF pesado",
          "en": "Heavy PDF extraction final report"
          // [PROPÓSITO] Informe mostrado al terminar la extracción de un PDF pesado procesado por partes.
          // [CONCEPTO_APP] PDF completo por partes; PDF fuente
          // [PROTEGIDO] `PDF`
        },
        "omitted": {
          "es": "omitido",
          "en": "omitted"
          // [PROPÓSITO] Estado de ítem cuya extracción fue omitida por la política de fallos.
          // [CONCEPTO_APP] extracción de texto; ítem de extracción por lotes
        },
        "reveal_generated_pdf": {
          "es": "Mostrar PDF guardado",
          "en": "Reveal saved PDF"
          // [PROPÓSITO] Acción para abrir en el sistema la carpeta de un PDF generado que fue conservado.
          // [CONCEPTO_APP] PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
          // [NO_CONFUNDIR] `Reveal` significa mostrar en el sistema de archivos, no abrir ni visualizar el PDF.
        },
        "current_text_has_output": {
          "es": "El texto actual fue modificado.",
          "en": "Current text was modified."
          // [PROPÓSITO] Resultado final que indica que el texto actual fue modificado por el proceso de extracción.
          // [CONCEPTO_APP] texto actual; extracción por lotes
        },
        "current_text_unchanged": {
          "es": "El texto actual no cambió.",
          "en": "Current text did not change."
          // [PROPÓSITO] Resultado final que indica que el proceso de extracción no modificó el texto actual.
          // [CONCEPTO_APP] texto actual; extracción por lotes
        },
        "snapshot_load_guidance": {
          "es": "Los snapshots de texto creados se pueden cargar desde la ventana principal con el botón Cargar snapshot de texto.",
          "en": "Created text snapshots can be loaded from the main window with the Load text snapshot button."
          // [PROPÓSITO] Guía para cargar los snapshots de texto creados por el proceso de extracción de texto.
          // [CONCEPTO_APP] snapshot de texto; extracción por lotes
        },
        "elapsed": {
          "es": "Tiempo total de extracción: ",
          "en": "Total extraction time: "
          // [PROPÓSITO] Señala cuánto tardó la extracción de texto
          // [CONCEPTO_APP] extracción por lotes
        },
        "copy_report": {
          "es": "Copiar informe",
          "en": "Copy report"
        },
        "open_snapshots_folder": {
          "es": "Abrir carpeta de snapshots de texto",
          "en": "Open text snapshots folder"
          // [CONCEPTO_APP] snapshot de texto
        },
        "ok_button": {
          "es": "Aceptar",
          "en": "OK"
        },
        "close_aria": {
          "es": "Cerrar informe final de extracción por lotes",
          "en": "Close batch extraction final report"
        },
        "failed_fallback": {
          "es": "falló",
          "en": "failed"
          // [CONCEPTO_APP] extracción de texto
        },
        "failed_with_description": {
          "es": "falló: {description}",
          "en": "failed: {description}"
          // [PROPÓSITO] Estado del informe con la descripción breve y localizada de la causa del fallo.
          // [CONCEPTO_APP] extracción de texto
          // [PROTEGIDO] `{description}`
        },
        "no_text": {
          "es": "Sin texto",
          "en": "No text"
          // [PROPÓSITO] Estado breve del informe final para una extracción técnicamente exitosa sin texto aplicable.
          // [CONCEPTO_APP] extracción por lotes; texto actual
        },
        "applied_truncated": {
          "es": "aplicado con truncamiento",
          "en": "applied with truncation"
          // [PROPÓSITO] Estado breve del informe final cuando el texto extraído de un ítem se aplicó al texto actual, pero fue truncado por límite de tamaño.
          // [CONCEPTO_APP] extracción por lotes; texto actual
        },
        "payload_too_large": {
          "es": "demasiado grande para aplicar",
          "en": "too large to apply"
          // [PROPÓSITO] Estado breve del informe final cuando el texto extraído de un ítem es demasiado grande para aplicarse al texto actual.
          // [CONCEPTO_APP] extracción por lotes; texto actual
        },
        "text_limit": {
          "es": "se alcanzó el límite de texto",
          "en": "text limit reached"
          // [PROPÓSITO] Estado breve del informe final cuando la extracción por lotes en una unidad alcanza el límite admitido para el texto actual.
          // [CONCEPTO_APP] extracción por lotes; texto actual
        },
        "cancelled_fallback": {
          "es": "cancelada",
          "en": "cancelled"
          // [CONCEPTO_APP] extracción de texto
        },
        "snapshot_not_created": {
          "es": "(no se creó snapshot de texto)",
          "en": "(no text snapshot created)"
          // [PROPÓSITO] Estado del informe cuando la unidad no produjo snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto; unidad de extracción por lotes
        },
        "snapshot_created": {
          "es": "{filename} creado",
          "en": "{filename} created"
          // [PROPÓSITO] Estado del informe cuando se creó un snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto; unidad de extracción por lotes
        },
        "snapshot_failed": {
          "es": "(falló la creación del snapshot de texto)",
          "en": "(text snapshot creation failed)"
          // [PROPÓSITO] Estado del informe cuando falló la creación del snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto; unidad de extracción por lotes
        }
      },
      "failure_descriptions": {
        "unsupported_format": {
          "es": "formato no admitido",
          "en": "unsupported format"
          // [PROPÓSITO] Descripción breve de fallo para planificación e informe, no una notificación independiente.
        },
        "unreadable_or_corrupt": {
          "es": "archivo ilegible o corrupto",
          "en": "unreadable or corrupt file"
        },
        "protected_pdf": {
          "es": "PDF protegido o cifrado",
          "en": "protected or encrypted PDF"
          // [PROTEGIDO] `PDF`
        },
        "page_count_unavailable": {
          "es": "número de páginas desconocido",
          "en": "unknown page count"
        },
        "page_selection_invalid": {
          "es": "rango de páginas inválido",
          "en": "invalid page range"
        },
        "pdf_generation_failed": {
          "es": "error al generar PDF",
          "en": "PDF generation error"
          // [PROTEGIDO] `PDF`
        },
        "ocr_activation_required": {
          "es": "OCR sin activar",
          "en": "OCR not enabled"
          // [PROTEGIDO] `OCR`
        },
        "credentials_missing": {
          "es": "credenciales OCR ausentes",
          "en": "missing OCR credentials"
          // [NO_CONFUNDIR] Distinguir credenciales ausentes de credenciales inválidas.
          // [PROTEGIDO] `OCR`
        },
        "credentials_invalid": {
          "es": "credenciales OCR inválidas",
          "en": "invalid OCR credentials"
          // [PROTEGIDO] `OCR`
        },
        "ocr_token_state_invalid": {
          "es": "sesión OCR inválida",
          "en": "invalid OCR sign-in state"
          // [PROTEGIDO] `OCR`
        },
        "ocr_communication_failed": {
          "es": "error de comunicación con OCR",
          "en": "OCR communication error"
          // [PROPÓSITO] Fallo de comunicación de red o del servidor, sin atribuir necesariamente la causa al usuario.
          // [PROTEGIDO] `OCR`
        },
        "ocr_usage_restricted": {
          "es": "restricciones de uso de OCR",
          "en": "OCR usage restrictions"
          // [PROPÓSITO] Restricciones del proveedor, incluidas cuotas, límites y facturación; no presumir temporalidad.
          // [PROTEGIDO] `OCR`
        },
        "ocr_unavailable": {
          "es": "OCR no disponible",
          "en": "OCR unavailable"
          // [PROTEGIDO] `OCR`
        },
        "preparation_error": {
          "es": "error de preparación",
          "en": "preparation error"
        },
        "execution_error": {
          "es": "error de ejecución",
          "en": "execution error"
        },
        "native_execution_error": {
          "es": "error de extracción nativa",
          "en": "native extraction error"
        },
        "ocr_execution_error": {
          "es": "error de extracción OCR",
          "en": "OCR extraction error"
          // [PROTEGIDO] `OCR`
        },
        "prepared_request_invalid": {
          "es": "solicitud preparada inválida",
          "en": "invalid prepared request"
          // [PROPÓSITO] La solicitud preparada ya no es válida y requiere una nueva preparación.
        },
        "route_unresolved": {
          "es": "ruta de extracción indeterminada",
          "en": "unresolved extraction route"
        },
        "ocr_image_too_large": {
          "es": "imagen demasiado grande para OCR",
          "en": "image too large for OCR"
          // [NO_CONFUNDIR] Límite de entrada de imagen para OCR, no límite de aplicación del texto.
          // [PROTEGIDO] `OCR`
        },
        "ocr_pdf_too_large": {
          "es": "PDF demasiado grande para OCR",
          "en": "PDF too large for OCR"
          // [NO_CONFUNDIR] Límite de entrada de PDF o fragmento para OCR, no límite de aplicación del texto.
          // [PROTEGIDO] `PDF`; `OCR`
        },
        "application_error": {
          "es": "error de aplicación del texto",
          "en": "text application error"
          // [NO_CONFUNDIR] Fallo al aplicar el texto, distinto del fallo al extraerlo.
        }
      },
      "alerts": {
        "overwrite_confirm": {
          "es": "Esto reemplazará el texto actual cuando comience la extracción. ¿Deseas continuar?",
          "en": "This will replace the current text when extraction starts. Do you want to continue?"
          // [PROPÓSITO] Confirmación previa al inicio de una extracción por lotes que aplicará el resultado reemplazando el texto actual.
          // [CONCEPTO_APP] extracción por lotes; texto actual; reemplazar texto actual
          // [NO_CONFUNDIR] No se refiere a sobrescribir archivos ni snapshots; se refiere al texto actual de la ventana principal.
        },
        "start_error": {
          "es": "Ocurrió un error al iniciar la extracción.",
          "en": "An error occurred while starting extraction."
          // [CONCEPTO_APP] extracción de texto
        },
        "prepare_error": {
          "es": "Ocurrió un error al preparar la extracción.",
          "en": "An error occurred while preparing the extraction."
          // [PROPÓSITO] Fallo genérico de preparación o inspección de la extracción.
        },
        "execution_error": {
          "es": "Ocurrió un error durante la ejecución de la extracción.",
          "en": "An error occurred during the extraction."
          // [PROPÓSITO] Fallo genérico del mecanismo de ejecución de la extracción.
        },
        "precondition_blocked": {
          "es": "Para iniciar la extracción, cierra todas las ventanas secundarias y detén el cronómetro.",
          "en": "To start text extraction, close all secondary windows and stop the stopwatch."
          // [PROPÓSITO] Bloqueo de inicio cuando hay ventanas secundarias abiertas y el cronómetro está en marcha.
          // [CONCEPTO_APP] extracción de texto; Cronómetro; ventanas secundarias
        },
        "precondition_windows_open": {
          "es": "Para iniciar la extracción, cierra todas las ventanas secundarias.",
          "en": "To start text extraction, close all secondary windows."
          // [PROPÓSITO] La única barrera es que hay ventanas secundarias abiertas.
        },
        "precondition_stopwatch_running": {
          "es": "Para iniciar la extracción, detén el cronómetro.",
          "en": "To start text extraction, stop the stopwatch."
          // [PROPÓSITO] La única barrera es que el cronómetro está en marcha.
        },
        "precondition_error": {
          "es": "Ocurrió un error al revisar las precondiciones de extracción.",
          "en": "An error occurred while checking text extraction preconditions."
          // [CONCEPTO_APP] extracción de texto; Cronómetro; ventanas secundarias
        },
        "processing_locked": {
          "es": "Hay una extracción en curso. Las interacciones de la ventana principal están bloqueadas hasta que termine la extracción o sea cancelada.",
          "en": "There is an extraction in progress. Main-window interactions are locked until the extraction finishes or is cancelled."
          // [PROPÓSITO] Alerta cuando una extracción en curso bloquea interacciones de la ventana principal.
          // [CONCEPTO_APP] extracción de texto
        },
        "operation_in_progress": {
          "es": "Ya hay otra extracción de texto en curso.",
          "en": "Another text extraction is already in progress."
          // [PROPÓSITO] Aviso no bloqueante cuando un segundo inicio independiente de extracción es rechazado mientras el ciclo de vida de otra extracción permanece activo.
          // [CONCEPTO_APP] extracción de texto; operación en curso
        },
        "abort_error": {
          "es": "Ocurrió un error al solicitar la cancelación.",
          "en": "An error occurred while requesting cancellation."
          // [CONCEPTO_APP] extracción de texto
        },
        "cancellation_requested": {
          "es": "Cancelación solicitada. Por favor, espera a que termine.",
          "en": "Cancellation requested. Please wait for it to finish."
          // [CONCEPTO_APP] extracción de texto
        },
        "cancellation_pending_locked": {
          "es": "Espera a que termine la cancelación de la extracción antes de volver a intentarlo.",
          "en": "Wait for extraction cancellation to finish before trying again."
          // [PROPÓSITO] Motivo de rechazo de otra actuación mientras termina la cancelación.
        },
        "cancellation_complete": {
          "es": "La cancelación terminó.",
          "en": "Cancellation finished."
          // [CONCEPTO_APP] extracción de texto
        },
        "drop_invalid_file": {
          "es": "El elemento soltado no es un archivo local válido.",
          "en": "Dropped item is not a valid local file."
          // [CONCEPTO_APP] extracción de texto
        },
        "cleanup_local_warning": {
          "es": "Es posible que hayan quedado archivos temporales locales sin eliminar.",
          "en": "Some local temporary files may not have been removed."
          // [PROPÓSITO] Advertencia de limpieza local no garantizada; no afirmar que existan archivos residuales.
          // [CONCEPTO_APP] extracción de texto; archivo temporal local
        },
        "cleanup_remote_warning": {
          "es": "Es posible que hayan quedado documentos temporales sin eliminar en Google Drive. Revisa tu Google Drive.",
          "en": "Some temporary documents may not have been removed from Google Drive. Check your Google Drive."
          // [PROPÓSITO] Advertencia de limpieza remota no garantizada o de resultado incierto; no afirmar que existan documentos residuales.
          // [CONCEPTO_APP] extracción de texto; documento temporal remoto
          // [PROTEGIDO] `Google Drive`
        },
        "route_choice_error": {
          "es": "No se pudieron mostrar las opciones de ruta de extracción.",
          "en": "Could not show the extraction route options."
          // [PROPÓSITO] Fallo de presentación de las opciones de ruta, distinto del fallo al determinar la ruta.
          // [CONCEPTO_APP] ruta de extracción
        },
        "route_resolution_failed": {
          "es": "No fue posible determinar la ruta de extracción.",
          "en": "The extraction route could not be determined."
          // [PROPÓSITO] No fue posible determinar la ruta de extracción; distinto del fallo de presentación del modal de elección.
        },
        "heavy_pdf_recovery_error": {
          "es": "No se pudieron mostrar las opciones de recuperación para este PDF.",
          "en": "Could not show the recovery options for this PDF."
          // [PROPÓSITO] Informa que no se pudo abrir el diálogo con las alternativas de recuperación para un PDF demasiado grande para OCR.
          // [CONCEPTO_APP] PDF fuente; ruta OCR
          // [PROTEGIDO] `PDF`; `OCR`
        },
        "picker_error": {
          "es": "No se pudo seleccionar el archivo para la extracción de texto.",
          "en": "Could not select the file for text extraction."
          // [PROPÓSITO] Fallo o resultado no confirmado del selector de archivos de extracción.
        },
        "batch_report_copied": {
          "es": "Se copió el informe de extracción.",
          "en": "Extraction report copied."
          // [PROPÓSITO] La copia del informe al portapapeles se completó.
        },
        "batch_report_copy_failed": {
          "es": "No se pudo copiar el informe de extracción.",
          "en": "Could not copy the extraction report."
          // [PROPÓSITO] Falló la copia del informe al portapapeles.
        },
        "batch_snapshot_folder_failed": {
          "es": "No se pudo abrir la carpeta de snapshots de texto.",
          "en": "Could not open the text snapshots folder."
          // [PROPÓSITO] Falló o no se confirmó la apertura de la carpeta solicitada desde el informe.
        },
        "generated_pdf_reveal_failed": {
          "es": "No se pudo mostrar la ubicación del PDF guardado en el explorador de archivos.",
          "en": "Could not show the saved PDF’s location in the file manager."
          // [PROPÓSITO] La solicitud de mostrar la ubicación del PDF guardado no se completó o no se pudo confirmar.
          // [CONCEPTO_APP] PDF generado; PDF guardado
          // [PROTEGIDO] `PDF`
        },
        "pdf_options_error": {
          "es": "No se pudieron mostrar las opciones de extracción del PDF.",
          "en": "Could not show the PDF extraction options."
          // [PROPÓSITO] Fallo de presentación de las opciones del PDF en la extracción individual.
          // [PROTEGIDO] `PDF`
        },
        "result_modal_error": {
          "es": "No se pudo mostrar el resultado de la extracción.",
          "en": "Could not show the extraction result."
          // [PROPÓSITO] Fallo de presentación del resultado, haya o no texto; distinto de un fallo de aplicación del texto.
        },
        "planning_modal_error": {
          "es": "No se pudieron mostrar las opciones de planificación de la extracción.",
          "en": "Could not show the extraction planning options."
          // [PROPÓSITO] Fallo de presentación de la planificación de lotes o de la división de un PDF pesado.
        },
        "final_report_error": {
          "es": "No se pudo mostrar el informe final de la extracción.",
          "en": "Could not show the final extraction report."
          // [PROPÓSITO] Fallo de presentación del informe final de lotes o de la división de un PDF pesado.
        },
        "apply_error": {
          "es": "Ocurrió un error al aplicar el texto extraído.",
          "en": "An error occurred while applying extracted text."
          // [CONCEPTO_APP] extracción de texto; texto actual
        },
        "apply_result_too_large": {
          "es": "La extracción produjo texto, pero el resultado es demasiado grande para incorporarlo al texto actual.",
          "en": "Extraction produced text, but the result is too large to apply to the current text."
          // [PROPÓSITO] Rechazo por tamaño al incorporar el resultado de una extracción individual.
        },
        "apply_result_append_limit": {
          "es": "La extracción produjo texto, pero no se pudo agregar porque el texto actual alcanzó el límite de tamaño.",
          "en": "Extraction produced text, but it could not be appended because the current text has reached its size limit."
          // [PROPÓSITO] Rechazo por falta de capacidad al añadir el resultado de una extracción individual.
        },
        "batch_tags_error": {
          "es": "No se pudo abrir el editor de etiquetas del lote.",
          "en": "Could not open the batch tag editor."
          // [PROPÓSITO] Informa que la edición opcional de etiquetas de una unidad de extracción por lotes no pudo abrirse; la planificación sigue disponible.
          // [CONCEPTO_APP] extracción por lotes; etiquetas de snapshot de texto; unidad de extracción por lotes
        },
        "prepare_invalid": {
          "es": "La solicitud preparada de extracción ya no es válida. Inicia el flujo nuevamente.",
          "en": "The prepared extraction request is no longer valid. Start the flow again."
          // [PROPÓSITO] Informa que el estado preparado para ejecutar la extracción ya no es válido o ya no coincide con el archivo fuente, por lo que el flujo debe iniciarse de nuevo.
          // [CONCEPTO_APP] extracción de texto; PDF fuente
        },
        "unsupported_format": {
          "es": "La extracción de texto no admite este formato de archivo.",
          "en": "Text extraction does not support this file format."
          // [CONCEPTO_APP] extracción de texto
        },
        "unreadable_or_corrupt": {
          "es": "El archivo seleccionado es ilegible o está corrupto. Revisa el archivo y vuelve a intentarlo.",
          "en": "The selected file is unreadable or corrupt. Check the file and try again."
          // [PROPÓSITO] Archivo ilegible o corrupto, con independencia de la ruta o del tipo de archivo.
        },
        "pdf": {
          "encrypted_or_password_protected": {
            "es": "Este PDF está cifrado o protegido por contraseña. Desbloquéalo y vuelve a intentarlo.",
            "en": "This PDF is encrypted or password-protected. Unlock it and try again."
            // [CONCEPTO_APP] PDF fuente
            // [PROTEGIDO] `PDF`
          },
          "page_count_unavailable": {
            "es": "No fue posible determinar el número de páginas de este PDF.",
            "en": "Could not determine the number of pages in this PDF."
            // [CONCEPTO_APP] PDF fuente
            // [PROTEGIDO] `PDF`
          },
          "page_selection_invalid": {
            "es": "El rango de páginas seleccionado para el PDF es inválido. Ajusta el rango y vuelve a intentarlo.",
            "en": "The selected PDF page range is invalid. Adjust the range and try again."
            // [PROPÓSITO] Alerta cuando la selección de páginas PDF no es válida para continuar.
            // [CONCEPTO_APP] selección de páginas PDF
            // [PROTEGIDO] `PDF`
          },
          "subset_creation_failed": {
            "es": "No fue posible crear el PDF de páginas seleccionadas para la extracción. Revisa el archivo y vuelve a intentarlo.",
            "en": "The selected-page PDF could not be created for extraction. Check the file and try again."
            // [PROPÓSITO] Alerta cuando falla la creación del PDF generado de páginas seleccionadas.
            // [CONCEPTO_APP] PDF generado; selección de páginas PDF
            // [PROTEGIDO] `PDF`
          }
        },
        "native": {
          "runtime_error": {
            "es": "Ocurrió un error en la ejecución de la extracción nativa.",
            "en": "A native extraction runtime error occurred."
            // [CONCEPTO_APP] ruta nativa; extracción de texto
          },
          "cancelled": {
            "es": "La extracción nativa fue cancelada.",
            "en": "Native extraction was cancelled."
            // [CONCEPTO_APP] ruta nativa; extracción de texto
          }
        },
        "ocr": {
          "unavailable": {
            "es": "OCR no está disponible.",
            "en": "OCR is unavailable."
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR
            // [PROTEGIDO] `OCR`
          },
          "activation_required": {
            "es": "Se requiere activar OCR. Inicia sesión en Google OCR y vuelve a intentarlo.",
            "en": "OCR activation is required. Sign in to Google OCR and try again."
            // [PROPÓSITO] Alerta durante extracción individual cuando OCR requiere activación/autenticación antes de continuar.
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR
            // [PROTEGIDO] `OCR`; `Google OCR`
          },
          "activation_success": {
            "es": "Activación OCR completada. Reintentando extracción.",
            "en": "OCR activation completed. Retrying extraction."
            // [PROPÓSITO] Alerta de activación OCR completada con reintento automático de extracción.
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR
            // [PROTEGIDO] `OCR`
          },
          "activation_cancelled": {
            "es": "La activación OCR fue cancelada. La extracción no continuó.",
            "en": "OCR activation was cancelled. Extraction did not continue."
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR
            // [PROTEGIDO] `OCR`
          },
          "token_state_invalid": {
            "es": "El estado guardado de inicio de sesión de Google OCR es inválido. Reconecta Google OCR y vuelve a intentarlo.",
            "en": "Saved Google OCR sign-in state is invalid. Reconnect Google OCR and try again."
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`
          },
          "activation_failed": {
            "es": "La activación OCR falló. Revisa la configuración/autenticación y vuelve a intentarlo.",
            "en": "OCR activation failed. Check setup/auth status and try again."
            // [CONCEPTO_APP] OCR; Google OCR; token local OCR; credenciales OAuth OCR
            // [PROTEGIDO] `OCR`
          },
          "enable_success": {
            "es": "Google OCR quedó activado.",
            "en": "Google OCR is now enabled."
            // [PROPÓSITO] Alerta de activación manual de Google OCR desde Preferencias.
            // [CONCEPTO_APP] Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`
          },
          "enable_cancelled": {
            "es": "La activación de Google OCR fue cancelada.",
            "en": "Google OCR activation was cancelled."
            // [CONCEPTO_APP] Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`
          },
          "enable_failed": {
            "es": "No se pudo activar Google OCR. Revisa la configuración/autenticación y vuelve a intentarlo.",
            "en": "Google OCR could not be enabled. Check setup/auth status and try again."
            // [CONCEPTO_APP] Google OCR; token local OCR; credenciales OAuth OCR
            // [PROTEGIDO] `Google OCR`
          },
          "disconnect_success": {
            "es": "Google OCR fue desconectado. El token guardado de Google fue revocado y se eliminó el estado local de inicio de sesión.",
            "en": "Google OCR was disconnected. The saved Google token was revoked and the local sign-in state was removed."
            // [PROPÓSITO] Alerta de desconexión manual de Google OCR con revocación/eliminación del estado local.
            // [CONCEPTO_APP] Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`; `Google`
          },
          "disconnect_not_connected": {
            "es": "Google OCR no está conectado actualmente en esta instancia de la app.",
            "en": "Google OCR is not currently connected in this app instance."
            // [CONCEPTO_APP] Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`
          },
          "disconnect_revocation_unconfirmed": {
            "es": "No se pudo completar o confirmar la revocación de Google OCR. Se conservó el estado local de inicio de sesión.",
            "en": "Google OCR revocation could not be completed or confirmed. The local sign-in state was kept."
            // [PROPÓSITO] La desconexión no alcanzó el borrado local.
          },
          "disconnect_local_cleanup_failed": {
            "es": "Se revocó la autorización de Google OCR, pero no se pudo eliminar el estado local de inicio de sesión.",
            "en": "Google OCR authorization was revoked, but the local sign-in state could not be removed."
            // [PROPÓSITO] La revocación se completó antes de que fallara el borrado local.
          },
          "disconnect_outcome_unknown": {
            "es": "No se pudo confirmar el resultado de la desconexión de Google OCR.",
            "en": "The outcome of the Google OCR disconnection could not be confirmed."
            // [PROPÓSITO] La respuesta no permite establecer el resultado de la desconexión.
          },
          "disconnect_failed": {
            "es": "No se pudo desconectar Google OCR.",
            "en": "Could not disconnect Google OCR."
            // [CONCEPTO_APP] Google OCR; token local OCR
            // [PROTEGIDO] `Google OCR`
          },
          "operation_in_progress": {
            "es": "Ya hay una activación o desconexión de Google OCR en curso. Espera a que termine y vuelve a intentarlo.",
            "en": "A Google OCR activation or disconnection is already in progress. Wait for it to finish, then try again."
            // [PROPÓSITO] Solicitud de activación o desconexión rechazada porque otra operación de conexión de OCR sigue en curso.
            // [CONCEPTO_APP] Google OCR
            // [PROTEGIDO] `Google OCR`
          },
          "connectivity_failed": {
            "es": "No se pudo completar la comunicación con Google OCR. Revisa tu conexión a internet o vuelve a intentarlo más tarde.",
            "en": "Communication with Google OCR could not be completed. Check your internet connection or try again later."
            // [PROPÓSITO] Fallo de comunicación de red o del servidor; no atribuir necesariamente la causa a la conexión del usuario.
            // [CONCEPTO_APP] OCR; Google OCR
            // [PROTEGIDO] `OCR`
          },
          "setup_missing_credentials": {
            "es": "OCR no está disponible en este build de la app porque faltan las credenciales OAuth de Google incluidas con la app.",
            "en": "OCR is unavailable in this app build because the bundled Google OAuth credentials are missing."
            // [CONCEPTO_APP] OCR; Google OCR; credenciales OAuth OCR
            // [PROTEGIDO] `OCR`; `OAuth`; `Google`
          },
          "setup_invalid_credentials": {
            "es": "OCR no está disponible en este build de la app porque las credenciales OAuth de Google incluidas con la app son inválidas.",
            "en": "OCR is unavailable in this app build because the bundled Google OAuth credentials are invalid."
            // [CONCEPTO_APP] OCR; Google OCR; credenciales OAuth OCR
            // [PROTEGIDO] `OCR`; `OAuth`; `Google`
          },
          "quota_or_rate_limited": {
            "es": "Google OCR no está disponible debido a restricciones de uso del proveedor.",
            "en": "Google OCR is unavailable due to provider usage restrictions."
            // [PROPÓSITO] Restricciones de uso del proveedor, incluidas cuotas, límites y facturación; no presumir temporalidad.
            // [CONCEPTO_APP] OCR; Google OCR
            // [PROTEGIDO] `OCR`
          },
          "image_upload_too_large": {
            "es": "El archivo de imagen a subir excede el tamaño aceptado por Google OCR.",
            "en": "The image file to upload exceeds the size accepted by Google OCR."
            // [CONCEPTO_APP] OCR; Google OCR; archivo de imagen; subida efectiva
            // [NO_CONFUNDIR] No describe un PDF pesado ni un ítem de reporte por lotes. Esta clave es solo para la alerta individual en la ruta OCR de imágenes.
            // [PROTEGIDO] `Google OCR`; `OCR`
          },
          "runtime_error": {
            "es": "Ocurrió un error de ejecución de OCR durante la extracción.",
            "en": "An OCR runtime error occurred during extraction."
            // [CONCEPTO_APP] OCR; extracción de texto
            // [PROTEGIDO] `OCR`
          },
          "cancelled": {
            "es": "La extracción OCR fue cancelada.",
            "en": "OCR text extraction was cancelled."
            // [CONCEPTO_APP] OCR; extracción de texto
            // [PROTEGIDO] `OCR`
          },
          "batch_ocr": {
            "review_plan": {
              "es": "Revisa el plan de extracción por lotes actualizado antes de continuar.",
              "en": "Review the updated batch plan before continuing."
              // [PROPÓSITO] La preparación actualizada tras recuperar OCR cambió una decisión del plan o dejó un ítem sin preparar.
              // [CONCEPTO_APP] extracción por lotes; OCR
            },
            "activation_required": {
              "es": "Este lote incluye ítems con OCR que requieren activar Google OCR.",
              "en": "This batch includes OCR items that require Google OCR activation."
              // [PROPÓSITO] Aviso de preflight si el lote todavía requiere activación y la validación no puede continuar con el plan vigente.
              // [CONCEPTO_APP] extracción por lotes; ítem de extracción por lotes; OCR; Google OCR; token local OCR
              // [PROTEGIDO] `OCR`; `Google OCR`
            },
            "credentials_missing": {
              "es": "Este lote incluye ítems con OCR, pero faltan las credenciales OAuth de Google incluidas con la app.",
              "en": "This batch includes OCR items, but the bundled Google OAuth credentials are missing."
              // [PROPÓSITO] Alerta previa al lote cuando las credenciales OAuth incluidas con la app son ausentes.
              // [CONCEPTO_APP] extracción por lotes; OCR; credenciales OAuth OCR
              // [PROTEGIDO] `OCR`; `OAuth`; `Google`
            },
            "credentials_invalid": {
              "es": "Este lote incluye ítems con OCR, pero las credenciales OAuth de Google incluidas con la app son inválidas.",
              "en": "This batch includes OCR items, but the bundled Google OAuth credentials are invalid."
              // [PROPÓSITO] Alerta previa al lote cuando las credenciales OAuth incluidas con la app son inválidas.
              // [CONCEPTO_APP] extracción por lotes; OCR; credenciales OAuth OCR
              // [PROTEGIDO] `OCR`; `OAuth`; `Google`
            },
            "token_state_invalid": {
              "es": "Este lote incluye ítems con OCR, pero el estado guardado de inicio de sesión de Google OCR no es válido.",
              "en": "This batch includes OCR items, but the saved Google OCR sign-in state is invalid."
              // [PROPÓSITO] Aviso de preflight si el estado guardado de inicio de sesión aún impide continuar con el plan vigente.
              // [CONCEPTO_APP] extracción por lotes; OCR; Google OCR; token local OCR
              // [PROTEGIDO] `OCR`; `Google OCR`
            },
            "connectivity_failed": {
              "es": "Este lote incluye ítems con OCR, pero no se pudo completar la comunicación con Google OCR. Revisa tu conexión a internet o vuelve a intentarlo más tarde.",
              "en": "This batch includes OCR items, but communication with Google OCR could not be completed. Check your internet connection or try again later."
              // [PROPÓSITO] Fallo previo al lote al comunicar con OCR; puede deberse a la red o al servidor.
              // [CONCEPTO_APP] extracción por lotes; OCR; Google OCR
              // [PROTEGIDO] `OCR`
            },
            "quota_or_rate_limited": {
              "es": "Este lote incluye ítems con OCR, pero Google OCR no está disponible debido a restricciones de uso del proveedor.",
              "en": "This batch includes OCR items, but Google OCR is unavailable due to provider usage restrictions."
              // [PROPÓSITO] Restricciones de uso del proveedor, incluidas cuotas, límites y facturación; no presumir temporalidad.
              // [CONCEPTO_APP] extracción por lotes; OCR; Google OCR
              // [PROTEGIDO] `OCR`
            },
            "unavailable": {
              "es": "Este lote incluye ítems con OCR, pero Google OCR no está disponible.",
              "en": "This batch includes OCR items, but Google OCR is unavailable."
              // [PROPÓSITO] Alerta previa a lote cuando OCR no está disponible para ítems que lo requieren.
              // [CONCEPTO_APP] extracción por lotes; OCR; Google OCR; token local OCR
              // [PROTEGIDO] `OCR`; `Google OCR`
            }
          }
        }
      }
    },
    "editor": {
      "title": {
        "es": "toT — Editor de Texto",
        "en": "toT — Text Editor"
        // [PROPÓSITO] Nombre compartido del documento y del encabezado principal accesible del Editor de Texto.
        // [CONCEPTO_APP] Editor de Texto
        // [PROTEGIDO] `toT`
      },
      "placeholder": {
        "es": "Escribe o pega aquí...",
        "en": "Type or paste here..."
        // [CONCEPTO_APP] Editor de Texto
      },
      "textarea_aria": {
        "es": "Texto del editor",
        "en": "Editor text"
        // [PROPÓSITO] Nombre accesible del área de lectura y escritura del Editor de Texto; independiente del texto de ayuda mostrado cuando está vacía.
        // [CONCEPTO_APP] Editor de Texto
      },
      "calc_button": {
        "es": "Aplicar",
        "en": "Apply"
        // [PROPÓSITO] En el Editor de Texto, guarda o actualiza manualmente el texto editado como texto actual de la app, lo que recalcula el tiempo estimado de lectura. Layout estrecho.
        // [CONCEPTO_APP] Editor de Texto; texto actual
      },
      "calc_while_typing": {
        "es": "Auto",
        "en": "Auto"
        // [PROPÓSITO] Checkbox para activar/desactivar el 'Aplicar' / `Apply` automático mientras se escribe en el Editor de Texto. Layout estrecho.
        // [CONCEPTO_APP] Editor de Texto; texto actual
      },
      "spellcheck": {
        "es": "Ortografía",
        "en": "Spellcheck"
        // [PROPÓSITO] Checkbox para activar/desactivar el corrector ortográfico del Editor de Texto. Layout estrecho.
        // [CONCEPTO_APP] Editor de Texto
      },
      "help": {
        "apply": {
          "es": "Aplicar el texto del editor como texto actual",
          "en": "Apply the editor text as the current text"
          // [PROPÓSITO] Fuente compartida por la descripción accesible y el tooltip visual del botón compacto Aplicar; su nombre visible sigue siendo `Aplicar` / `Apply`.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "auto_apply": {
          "es": "Aplicar automáticamente los cambios del editor al texto actual mientras escribes",
          "en": "Automatically apply editor changes to the current text while typing"
          // [PROPÓSITO] Fuente compartida por la descripción accesible y el tooltip visual del checkbox Auto.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "spellcheck": {
          "es": "Activar o desactivar el corrector ortográfico en el texto del editor",
          "en": "Turn spellcheck on or off for the editor text"
          // [PROPÓSITO] Fuente compartida por la descripción accesible y el tooltip visual del checkbox Ortografía / Spellcheck.
          // [CONCEPTO_APP] Editor de Texto
        }
      },
      "text_size_label": {
        "es": "Tamaño",
        "en": "Size"
        // [PROPÓSITO] Etiqueta visible y fuente del nombre accesible del grupo de tamaño y de su valor.
      },
      "bottom_bar_label": {
        "es": "Controles del editor",
        "en": "Editor controls"
        // [PROPÓSITO] Nombre accesible de la región de controles inferior del Editor de Texto.
        // [CONCEPTO_APP] Editor de Texto
      },
      "decrease_text_size": {
        "es": "Reducir tamaño del texto",
        "en": "Decrease text size"
      },
      "increase_text_size": {
        "es": "Aumentar tamaño del texto",
        "en": "Increase text size"
      },
      "reset_text_size": {
        "es": "Restablecer tamaño del texto",
        "en": "Reset text size"
      },
      "read_progress_label": {
        "es": "Leído",
        "en": "Read"
        // [PROPÓSITO] Label del progreso porcentual de lectura dentro del editor, no una métrica de extracción.
        // [CONCEPTO_APP] Editor de Texto
        // [NO_CONFUNDIR] `Read` aquí es participio/progreso ya leído, no una acción o imperativo de leer.
      },
      "column_width_name": {
        "es": "Ancho de la columna de texto",
        "en": "Text column width"
        // [PROPÓSITO] Nombre accesible del separador que ajusta el ancho de la columna central del Editor de Texto maximizado.
        // [CONCEPTO_APP] Editor de Texto
      },
      "column_width_instructions": {
        "es": "Usa las flechas izquierda y derecha para ajustar el ancho. Mantén Mayús para ajustes finos. Pulsa Intro para restablecerlo.",
        "en": "Use Left and Right Arrow to adjust the width. Hold Shift for fine adjustments. Press Enter to reset."
        // [PROPÓSITO] Descripción accesible del separador: las flechas ajustan el ancho, Mayús/Shift permite ajustes finos e Intro/Enter lo restablece.
        // [CONCEPTO_APP] Editor de Texto
        // [NO_CONFUNDIR] El control ajusta el ancho de la columna completa; no cambia el tamaño de la fuente.
      },
      "clear": {
        "es": "Vaciar",
        "en": "Clear"
        // [PROPÓSITO] Nombre accesible y tooltip visual compartido por el botón iconográfico que borra el Editor de Texto.
        // [CONCEPTO_APP] Editor de Texto
      },
      "editor_find": {
        "input_placeholder": {
          "es": "Buscar...",
          "en": "Find..."
        },
        "input_aria": {
          "es": "Buscar en el texto",
          "en": "Find in text"
        },
        "replace_placeholder": {
          "es": "Reemplazar...",
          "en": "Replace..."
        },
        "replace_aria": {
          "es": "Texto de reemplazo",
          "en": "Replacement text"
        },
        "replace": {
          "es": "Reemplazar",
          "en": "Replace"
          // [NO_CONFUNDIR] Aquí `Replace` pertenece a buscar/reemplazar dentro del Editor de Texto, no a la acción reemplazar/agregar del texto actual.
        },
        "replace_all": {
          "es": "Reemplazar todo",
          "en": "Replace all"
          // [NO_CONFUNDIR] Aquí `Replace all` reemplaza coincidencias de búsqueda dentro del Editor de Texto, no el texto actual completo.
        },
        "names": {
          "show_replace": {
            "es": "Mostrar reemplazo",
            "en": "Show replace controls"
          },
          "hide_replace": {
            "es": "Ocultar reemplazo",
            "en": "Hide replace controls"
          },
          "previous_match": {
            "es": "Coincidencia anterior",
            "en": "Previous match"
          },
          "next_match": {
            "es": "Coincidencia siguiente",
            "en": "Next match"
          },
          "close": {
            "es": "Cerrar barra de búsqueda",
            "en": "Close find bar"
          }
          // [PROPÓSITO] Nombres accesibles de los controles iconográficos de Buscar; esta ventana no presenta tooltips visuales.
        },
        "help": {
          "replace_current": {
            "es": "Reemplazar coincidencia actual",
            "en": "Replace current match"
            // [PROPÓSITO] Descripción accesible estable del botón visible `Reemplazar` / `Replace`.
          },
          "replace_all": {
            "es": "Reemplazar todas las coincidencias",
            "en": "Replace all matches"
            // [PROPÓSITO] Descripción accesible estable del botón visible `Reemplazar todo` / `Replace all`.
          }
        },
        "replace_timeout": {
          "es": "El reemplazo tardó demasiado. Inténtalo de nuevo.",
          "en": "Replace timed out. Try again."
        },
        "status_no_matches": {
          "es": "Sin coincidencias",
          "en": "No matches"
        },
        "status_searching": {
          "es": "Buscando…",
          "en": "Searching…"
          // [PROPÓSITO] Estado de búsqueda todavía no completada en la barra Buscar del Editor de Texto.
        },
        "status_unavailable": {
          "es": "Búsqueda no disponible",
          "en": "Search unavailable"
          // [PROPÓSITO] La búsqueda no pudo establecer un resultado disponible.
        },
        "status_match_position": {
          "es": "Coincidencia {current} de {total}",
          "en": "Match {current} of {total}"
          // [PROPÓSITO] Texto accesible para el contador visual compacto de coincidencias.
          // [VARIABLES] {current}: posición activa; {total}: número total de coincidencias.
        },
        "status_match_count_one": {
          "es": "{count} coincidencia",
          "en": "{count} match"
          // [VARIABLES] {count}: número de coincidencias cuando no se conoce la posición activa.
        },
        "status_match_count": {
          "es": "{count} coincidencias",
          "en": "{count} matches"
          // [VARIABLES] {count}: número de coincidencias cuando no se conoce la posición activa.
        },
        "status_empty_query": {
          "es": "Escribe para buscar",
          "en": "Type to search"
        }
      },
      "alerts": {
        "paste_too_big": {
          "es": "Texto demasiado grande para pegar directamente. Usa los botones de la ventana principal.",
          "en": "Text too large to paste directly. Use the main window buttons."
          // [CONCEPTO_APP] Editor de Texto
        },
        "drop_too_big": {
          "es": "Texto arrastrado demasiado grande. Usa los botones de la ventana principal.",
          "en": "Dropped text is too large. Use the main window buttons to add large text."
          // [CONCEPTO_APP] Editor de Texto
        },
        "paste_no_text": {
          "es": "El portapapeles no contiene texto plano.",
          "en": "Clipboard does not contain plain text."
          // [CONCEPTO_APP] Editor de Texto
        },
        "drop_no_text": {
          "es": "Arrastrar y soltar: no se detectó texto plano.",
          "en": "Drag and drop: no plain text detected."
          // [CONCEPTO_APP] Editor de Texto
        },
        "type_limit": {
          "es": "No es posible escribir más texto: ya se alcanzó el tamaño máximo permitido.",
          "en": "Cannot type more text: maximum size reached."
          // [CONCEPTO_APP] Editor de Texto
        },
        "paste_limit": {
          "es": "No es posible pegar más texto: ya se alcanzó el tamaño máximo permitido.",
          "en": "Cannot paste more text: maximum size reached."
          // [CONCEPTO_APP] Editor de Texto
        },
        "drop_limit": {
          "es": "No es posible soltar más texto: ya se alcanzó el tamaño máximo permitido.",
          "en": "Cannot drop more text: maximum size reached."
          // [CONCEPTO_APP] Editor de Texto
        },
        "paste_truncated": {
          "es": "El texto pegado se ha truncado para no exceder el máximo permitido.",
          "en": "Pasted text was truncated to avoid exceeding the maximum."
          // [CONCEPTO_APP] Editor de Texto
        },
        "drop_truncated": {
          "es": "El texto arrastrado excedía el espacio disponible y fue truncado.",
          "en": "Dragged text exceeded the available space and was truncated."
          // [CONCEPTO_APP] Editor de Texto
        },
        "text_truncated": {
          "es": "El texto fue truncado para ajustarse al límite máximo de la app.",
          "en": "Text was truncated to fit the app limit."
          // [PROPÓSITO] Alerta de resguardo para un estado anómalo; parece duplicar una alerta normal, pero cubre un camino excepcional distinto.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "sync_isolated": {
          "es": "La sincronización de texto se suspendió para proteger el texto actual. Puedes seguir editando y copiar texto, pero los cambios locales no se sincronizan y pueden perderse al cerrar el Editor de Texto. Copia o guarda el texto que quieras conservar antes de cerrar o volver a abrir el Editor de Texto.",
          "en": "Text synchronization was suspended to protect the current text. You can keep editing and copy text, but local changes are not synchronized and may be lost when the Text Editor closes. Copy or save any text you want to keep before closing or reopening the Text Editor."
          // [PROPÓSITO] Alerta bloqueante única después de aislar la sincronización del Editor de Texto por una actualización canónica que no produjo el contenido esperado.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "calc_error": {
          "es": "Ocurrió un error al guardar el texto como texto actual.",
          "en": "An error occurred while saving the text as the current text."
          // [PROPÓSITO] Alerta de fallo al guardar desde el Editor de Texto hacia el texto actual con `Aplicar` o auto-aplicar.
          // [CONCEPTO_APP] Editor de Texto; texto actual
        },
        "spellcheck_save_failed": {
          "es": "No se pudo guardar la preferencia de ortografía.",
          "en": "The spellcheck preference could not be saved."
          // [PROPÓSITO] Toast de fallo único para un cambio voluntario de la preferencia de ortografía del Editor de Texto que no se pudo persistir y cuya UI se restaura.
          // [CONCEPTO_APP] Editor de Texto; ortografía
        },
        "font_size_save_failed": {
          "es": "No se pudo guardar la preferencia de tamaño del texto.",
          "en": "The text size preference could not be saved."
          // [PROPÓSITO] Toast de fallo único para un cambio voluntario del tamaño del texto, iniciado por un botón o un atajo nativo, que no se pudo persistir y cuya UI se restaura.
          // [CONCEPTO_APP] Editor de Texto; tamaño del texto
        },
        "maximized_text_width_not_persisted": {
          "es": "El ancho del texto cambió para esta sesión, pero no se pudo guardar.",
          "en": "The text width was changed for this session but could not be saved."
          // [PROPÓSITO] Toast de advertencia único tras completar un ajuste o reinicio del ancho del texto maximizado que se conserva durante la sesión aunque falle su persistencia.
          // [CONCEPTO_APP] Editor de Texto; ancho del texto maximizado
        }
      }
    },
    "snapshots": {
      "title": {
        "es": "Guardar snapshot de texto",
        "en": "Save text snapshot"
        // [CONCEPTO_APP] snapshot de texto; etiquetas de snapshot de texto
      },
      "message": {
        "es": "Puedes nombrar, describir el origen y etiquetar este snapshot de texto antes de elegir dónde guardarlo.",
        "en": "You can optionally name, describe the source of, and tag this text snapshot before choosing where to save it."
        // [PROPÓSITO] Modal previo a guardar snapshot; permite asignar un nombre, un comentario sobre el origen y etiquetas opcionales antes de elegir ubicación.
        // [CONCEPTO_APP] snapshot de texto; etiquetas de snapshot de texto
      },
      "search": {
        "placeholder": {
          "es": "Escribe para filtrar opciones",
          "en": "Type to filter options"
        },
        "no_results": {
          "es": "No hay opciones coincidentes",
          "en": "No matching options"
        },
        "create": {
          "es": "Crear \"{label}\"",
          "en": "Create \"{label}\""
        }
      },
      "chips": {
        "remove_aria": {
          "es": "Quitar etiqueta \"{label}\"",
          "en": "Remove tag \"{label}\""
          // [PROPÓSITO] Nombre accesible de un botón que elimina solo la etiqueta indicada del borrador del snapshot.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
          // [PROTEGIDO] `{label}`
        }
      },
      "labels": {
        "name": {
          "es": "Nombre (opcional)",
          "en": "Name (optional)"
          // [PROPÓSITO] Nombre libre del snapshot de texto; puede orientar el nombre de archivo predeterminado sin sustituir la ruta elegida por la persona.
          // [CONCEPTO_APP] snapshot de texto
        },
        "source_comment": {
          "es": "Origen (opcional)",
          "en": "Origin (optional)"
          // [PROPÓSITO] Comentario libre que registra de dónde proviene o cómo se creó el snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto
          // [NO_CONFUNDIR] No es el comentario de una fila de lectura del Editor de Tareas.
        },
        "language": {
          "es": "Idioma",
          "en": "Language"
          // [PROPÓSITO] Etiqueta opcional del snapshot de texto; clasifica el idioma del texto guardado.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "type": {
          "es": "Tipo",
          "en": "Type"
          // [PROPÓSITO] Etiqueta opcional del snapshot de texto; clasifica el tipo de texto guardado, como por ejemplo `ficción` o `no-ficción`.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "difficulty": {
          "es": "Dificultad",
          "en": "Difficulty"
          // [PROPÓSITO] Etiqueta opcional del snapshot de texto; clasifica la dificultad del texto guardado.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        }
      },
      "placeholders": {
        "name": {
          "es": "Lectura",
          "en": "Reading"
          // [PROPÓSITO] Ejemplo breve para el nombre libre de un snapshot de texto.
          // [CONCEPTO_APP] snapshot de texto
        },
        "source_comment": {
          "es": "capítulo-1.pdf, Unidad 1 o texto importado",
          "en": "chapter-1.pdf, Unit 1, or imported text"
          // [PROPÓSITO] Ejemplos de procedencia para el comentario libre del snapshot.
          // [CONCEPTO_APP] snapshot de texto
          // [PROTEGIDO] Las extensiones y nombres de archivo se tratan como valores técnicos.
        }
      },
      "metrics": {
        "include_count": {
          "es": "Incluir recuento de palabras",
          "en": "Include word count"
          // [PROPÓSITO] Casilla del modal de guardado manual que controla si el snapshot incluye el recuento de palabras y el modo de conteo utilizado.
          // [CONCEPTO_APP] snapshot de texto
        },
        "include_reading": {
          "es": "Incluir tiempo estimado de lectura y WPM",
          "en": "Include reading estimate and WPM"
          // [PROPÓSITO] Casilla del modal de guardado manual que controla si el snapshot incluye el tiempo estimado de lectura y la velocidad WPM actual.
          // [CONCEPTO_APP] snapshot de texto; tiempo estimado de lectura; velocidad de lectura
          // [PROTEGIDO] `WPM`
        }
      },
      "manager": {
        "title": {
          "es": "Gestionar etiquetas de snapshot de texto",
          "en": "Manage text snapshot tags"
          // [PROPÓSITO] Título del modal que edita el catálogo visible de etiquetas usado por snapshots de texto y unidades de extracción por lotes.
          // [CONCEPTO_APP] etiquetas de snapshot de texto; unidad de extracción por lotes
        },
        "message": {
          "es": "Gestiona las etiquetas visibles usadas para snapshots de texto y unidades de extracción por lotes.",
          "en": "Manage the visible tags used for text snapshots and batch extraction units."
          // [CONCEPTO_APP] etiquetas de snapshot de texto; unidad de extracción por lotes
        },
        "done": {
          "es": "Listo",
          "en": "Done"
        },
        "close_aria": {
          "es": "Cerrar gestor de etiquetas de snapshot de texto",
          "en": "Close text snapshot tag manager"
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "new_tag": {
          "es": "Nueva etiqueta",
          "en": "New tag"
        },
        "new_tag_placeholder": {
          "es": "Nombre de etiqueta",
          "en": "Tag label"
        },
        "new_tag_input_aria": {
          "es": "Nombre de etiqueta nueva",
          "en": "New tag label"
          // [PROPÓSITO] Nombre accesible directo del campo dinámico para crear una etiqueta; no se deriva del placeholder.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "add_tag": {
          "es": "Agregar etiqueta",
          "en": "Add tag"
        },
        "cancel_draft": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "sort_alphabetically": {
          "es": "Ordenar A-Z",
          "en": "Sort A-Z"
        },
        "restore_hidden_defaults": {
          "es": "Restaurar etiquetas por defecto",
          "en": "Restore default tags"
          // [PROPÓSITO] Restaura al catálogo visible las etiquetas por defecto ocultas dentro de esa categoría.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "empty_category": {
          "es": "No hay etiquetas visibles en esta categoría.",
          "en": "No visible tags in this category."
        },
        "move_up": {
          "es": "Subir \"{label}\"",
          "en": "Move \"{label}\" up"
        },
        "move_down": {
          "es": "Bajar \"{label}\"",
          "en": "Move \"{label}\" down"
        },
        "hide_default": {
          "es": "Ocultar etiqueta por defecto \"{label}\"",
          "en": "Hide default tag \"{label}\""
          // [PROPÓSITO] Acción sobre una etiqueta canónica de catálogo; no la borra definitivamente, solo la oculta del catálogo visible.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "delete_custom": {
          "es": "Eliminar etiqueta personalizada \"{label}\"",
          "en": "Delete custom tag \"{label}\""
          // [PROPÓSITO] Acción destructiva sobre una etiqueta creada por el usuario.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "confirm_hide_default": {
          "es": "¿Ocultar etiqueta por defecto \"{label}\"? Se quitará de la lista visible de etiquetas y podrá restaurarse más adelante.",
          "en": "Hide default tag \"{label}\"? It will be removed from the visible tag list and can be restored later."
          // [PROPÓSITO] Confirmación antes de ocultar una etiqueta canónica sin reescribir snapshots existentes.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "confirm_delete_custom": {
          "es": "¿Eliminar etiqueta personalizada \"{label}\" permanentemente? Los snapshots de texto existentes no se reescribirán.",
          "en": "Delete custom tag \"{label}\" permanently? Existing text snapshots will not be rewritten."
          // [PROPÓSITO] Confirmación antes de eliminar una etiqueta personalizada; aclara que los snapshots existentes no se modifican retroactivamente.
          // [CONCEPTO_APP] etiquetas de snapshot de texto; snapshot de texto
        },
        "validation": {
          "empty": {
            "es": "El nombre de etiqueta no puede estar vacío.",
            "en": "Tag label cannot be empty."
          },
          "control_characters": {
            "es": "El nombre de etiqueta no puede contener tabulaciones, saltos de línea ni otros caracteres de control.",
            "en": "Tag label cannot contain tabs, line breaks, or other control characters."
          },
          "too_long": {
            "es": "El nombre de etiqueta no puede superar los {max} caracteres.",
            "en": "Tag label cannot exceed {max} characters."
          },
          "duplicate": {
            "es": "Ya existe una etiqueta con ese nombre en esta categoría.",
            "en": "A tag with that label already exists in this category."
          }
        }
      },
      "buttons": {
        "manage": {
          "es": "Gestionar etiquetas",
          "en": "Manage tags"
          // [PROPÓSITO] Botón del modal de guardado de snapshot que abre el gestor compartido de etiquetas.
          // [CONCEPTO_APP] etiquetas de snapshot de texto
        },
        "confirm": {
          "es": "Guardar snapshot de texto",
          "en": "Save text snapshot"
          // [CONCEPTO_APP] snapshot de texto; etiquetas de snapshot de texto
        },
        "cancel": {
          "es": "Cancelar",
          "en": "Cancel"
        }
      },
      "close_aria": {
        "es": "Cerrar ventana de guardado de snapshot de texto",
        "en": "Close save text snapshot window"
      },
      "options": {
        "language": {
          "ar": {
            "es": "Árabe",
            "en": "Arabic"
          },
          "arn": {
            "es": "Mapudungun",
            "en": "Mapudungun"
          },
          "ay": {
            "es": "Aimara",
            "en": "Aymara"
          },
          "bn": {
            "es": "Bengalí",
            "en": "Bengali"
          },
          "ca": {
            "es": "Catalán",
            "en": "Catalan"
          },
          "de": {
            "es": "Alemán",
            "en": "German"
          },
          "en": {
            "es": "Inglés",
            "en": "English"
          },
          "es": {
            "es": "Español",
            "en": "Spanish"
          },
          "eu": {
            "es": "Euskera",
            "en": "Basque"
          },
          "fa": {
            "es": "Persa",
            "en": "Persian"
          },
          "fr": {
            "es": "Francés",
            "en": "French"
          },
          "gn": {
            "es": "Guaraní",
            "en": "Guarani"
          },
          "hi": {
            "es": "Hindi",
            "en": "Hindi"
          },
          "ht": {
            "es": "Criollo haitiano",
            "en": "Haitian Creole"
          },
          "id": {
            "es": "Indonesio",
            "en": "Indonesian"
          },
          "it": {
            "es": "Italiano",
            "en": "Italian"
          },
          "ja": {
            "es": "Japonés",
            "en": "Japanese"
          },
          "ko": {
            "es": "Coreano",
            "en": "Korean"
          },
          "mi": {
            "es": "Maorí",
            "en": "Māori"
          },
          "pcm": {
            "es": "Pidgin de Nigeria",
            "en": "Nigerian Pidgin"
          },
          "pt": {
            "es": "Portugués",
            "en": "Portuguese"
          },
          "qu": {
            "es": "Quechua",
            "en": "Quechua"
          },
          "ru": {
            "es": "Ruso",
            "en": "Russian"
          },
          "sv": {
            "es": "Sueco",
            "en": "Swedish"
          },
          "sw": {
            "es": "Suajili",
            "en": "Swahili"
          },
          "tr": {
            "es": "Turco",
            "en": "Turkish"
          },
          "ur": {
            "es": "Urdu",
            "en": "Urdu"
          },
          "vi": {
            "es": "Vietnamita",
            "en": "Vietnamese"
          },
          "zh_hans": {
            "es": "Chino simplificado",
            "en": "Chinese (Simplified)"
          },
          "zh_hant": {
            "es": "Chino tradicional",
            "en": "Chinese (Traditional)"
          },
          "zu": {
            "es": "Zulú",
            "en": "Zulu"
          }
        },
        "type": {
          "fiction": {
            "es": "Ficción",
            "en": "Fiction"
          },
          "non_fiction": {
            "es": "No ficción",
            "en": "Non-fiction"
          }
        },
        "difficulty": {
          "easy": {
            "es": "Fácil",
            "en": "Easy"
          },
          "normal": {
            "es": "Normal",
            "en": "Normal"
          },
          "hard": {
            "es": "Difícil",
            "en": "Hard"
          }
        }
      },
      "alerts": {
        "save_success": {
          "es": "Snapshot de texto guardado.",
          "en": "Text snapshot saved."
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "save_error": {
          "es": "No se pudo confirmar que el snapshot de texto se haya guardado.",
          "en": "Could not confirm that the text snapshot was saved."
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "load_success": {
          "es": "Snapshot de texto cargado.",
          "en": "Text snapshot loaded."
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "load_error": {
          "es": "No se pudo cargar el snapshot de texto.",
          "en": "Could not load the text snapshot."
          // [CONCEPTO_APP] snapshot de texto; texto actual
        },
        "outside": {
          "es": "El snapshot de texto debe estar dentro de la carpeta de snapshots.",
          "en": "The text snapshot must be inside the snapshots folder."
          // [CONCEPTO_APP] snapshot de texto
        },
        "unavailable": {
          "es": "La función de snapshots de texto no está disponible.",
          "en": "Text snapshot functionality is unavailable."
          // [CONCEPTO_APP] snapshot de texto
        },
        "catalog_load_error": {
          "es": "No se pudo cargar el catálogo de etiquetas de snapshot de texto.",
          "en": "Could not load the text snapshot tag catalog."
          // [PROPÓSITO] Fallo de carga del catálogo antes de presentar el selector o gestor de etiquetas.
        },
        "catalog_update_error": {
          "es": "No se pudieron actualizar las etiquetas de snapshot de texto.",
          "en": "Could not update text snapshot tags."
          // [PROPÓSITO] Error al guardar cambios del catálogo de etiquetas, incluso si hay un cierre o una confirmación pendiente.
          // [CONCEPTO_APP] etiquetas de snapshot de texto; unidad de extracción por lotes
        }
      }
    },
    "tasks": {
      "title": {
        "es": "toT — Editor de Tareas",
        "en": "toT — Task Editor"
        // [PROPÓSITO] Título de la ventana y encabezado accesible de su contenido principal.
        // [CONCEPTO_APP] tarea
        // [PROTEGIDO] `toT`
      },
      "readings_title": {
        "es": "Lecturas",
        "en": "Readings"
        // [PROPÓSITO] Encabezado accesible de la sección y nombre de la tabla de lecturas de la tarea.
      },
      "name": {
        "es": "Nombre",
        "en": "Name"
        // [CONCEPTO_APP] tarea
      },
      "name_placeholder": {
        "es": "Ej.: Plan de lectura",
        "en": "e.g., Reading plan"
        // [PROPÓSITO] Ejemplo breve para el campo Nombre cuando una tarea nueva todavía no tiene nombre. No sustituye el label visible.
        // [CONCEPTO_APP] tarea
      },
      "save_button": {
        "es": "Guardar",
        "en": "Save"
        // [PROPÓSITO] Guardar tarea.
        // [CONCEPTO_APP] tarea
      },
      "delete_button": {
        "es": "Eliminar",
        "en": "Delete"
        // [PROPÓSITO] Eliminar tarea.
        // [CONCEPTO_APP] tarea.
      },
      "summary_total": {
        "es": "Total",
        "en": "Total"
        // [PROPÓSITO] Tiempo total de la tarea. Es la suma del tiempo estimado de cada fila de lectura de la tarea.
        // [CONCEPTO_APP] tarea; fila de lectura
      },
      "summary_left": {
        "es": "Falta",
        "en": "Left"
        // [PROPÓSITO] Tiempo total restante de la tarea. Es la suma del tiempo restante de cada fila/lectura de la tarea.
        // [CONCEPTO_APP] tarea; fila de lectura
        // [NO_CONFUNDIR] `Left` significa restante/faltante, no lado izquierdo.
      },
      "add_row_button": {
        "es": "Agregar fila",
        "en": "Add row"
        // [PROPÓSITO] Agregar una fila nueva a la tabla.
        // [CONCEPTO_APP] fila de lectura
      },
      "add_files_button": {
        "es": "Agregar archivos",
        "en": "Add files"
        // [PROPÓSITO] Abrir un picker nativo multi-select para crear una fila de lectura por cada archivo local elegido.
        // [CONCEPTO_APP] fila de lectura
      },
      "open_library_button": {
        "es": "Abrir biblioteca",
        "en": "Open reading library"
        // [PROPÓSITO] Abrir ventana modal de la biblioteca de lecturas, para seleccionar una fila guardada y agregarla a la tabla.
        // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
      },
      "columns": {
        "texto": {
          "es": "Lectura",
          "en": "Reading"
          // [CONCEPTO_APP] fila de lectura
        },
        "tiempo": {
          "es": "Tiempo",
          "en": "Time"
          // [PROPÓSITO] Columna de tiempo estimado asociado a una fila de lectura.
          // [CONCEPTO_APP] fila de lectura
        },
        "percent": {
          "es": "%",
          "en": "%"
          // [CONCEPTO_APP] fila de lectura
          // [PROTEGIDO] `%`
        },
        "falta": {
          "es": "Falta",
          "en": "Left"
          // [PROPÓSITO] Columna de tiempo restante de una fila de lectura.
          // [CONCEPTO_APP] fila de lectura
          // [NO_CONFUNDIR] `Left` significa restante/faltante, no lado izquierdo.
        },
        "enlace": {
          "es": "Enlace o ruta local",
          "en": "Link or local path"
          // [CONCEPTO_APP] fila de lectura
        },
        "comentario": {
          "es": "C+S",
          "en": "C+S"
          // [PROPÓSITO] Columna estrecha para acciones opcionales de comentario y snapshot asociadas a la fila. `C+S` es un rótulo compacto decidido para ES/EN porque sus iniciales corresponden a los conceptos visibles. Otros idiomas deben decidir su propio rótulo breve y no copiar `C+S` sin revisión lingüística.
          // [CONCEPTO_APP] fila de lectura; snapshot de texto
        },
        "acciones": {
          "es": "Acciones",
          "en": "Actions"
          // [PROPÓSITO] Columna con los botones de cada fila para: subir en la tabla, bajar en la tabla, guardar en biblioteca y eliminar de la tabla.
          // [CONCEPTO_APP] fila de lectura; biblioteca de lecturas
        },
        "header_names": {
          "tiempo": {
            "es": "Tiempo estimado de lectura",
            "en": "Estimated reading time"
            // [PROPÓSITO] Nombre accesible expandido y tooltip visual del encabezado abreviado.
            // [CONCEPTO_APP] fila de lectura; tiempo estimado de lectura
          },
          "percent": {
            "es": "Porcentaje completado",
            "en": "Percentage completed"
            // [PROPÓSITO] Nombre accesible expandido y tooltip visual del encabezado abreviado que muestra el avance.
            // [CONCEPTO_APP] fila de lectura
          },
          "falta": {
            "es": "Tiempo estimado restante",
            "en": "Estimated time remaining"
            // [PROPÓSITO] Nombre accesible expandido y tooltip visual del encabezado de tiempo restante.
            // [CONCEPTO_APP] fila de lectura
          },
          "comentario": {
            "es": "Comentario y snapshot de texto",
            "en": "Comment and text snapshot"
            // [PROPÓSITO] Nombre accesible expandido y tooltip visual del encabezado compacto `C+S`; describe la columna, no su botón.
            // [CONCEPTO_APP] fila de lectura; snapshot de texto
          }
        },
        "names": {
          "file_select": {
            "es": "Seleccionar archivo local",
            "en": "Select local file"
            // [PROPÓSITO] Nombre accesible y tooltip visual de la acción iconográfica que asocia un archivo local.
            // [CONCEPTO_APP] fila de lectura
          },
          "link_open": {
            "es": "Abrir enlace o ruta local",
            "en": "Open link or local path"
          },
          "snapshot_load": {
            "es": "Cargar snapshot como texto actual",
            "en": "Load text snapshot as current text"
            // [PROPÓSITO] Nombre accesible base de la acción iconográfica; su descripción y tooltip con ruta tienen fuentes separadas abajo.
            // [CONCEPTO_APP] snapshot de texto; texto actual; fila de lectura
          },
          "comment": {
            "es": "Agregar un comentario o un snapshot de texto",
            "en": "Add a comment or a text snapshot"
            // [PROPÓSITO] Nombre accesible y tooltip visual de la acción por fila para comentario/snapshot.
            // [CONCEPTO_APP] fila de lectura; snapshot de texto
          },
          "move_up": {
            "es": "Subir fila",
            "en": "Move up"
            // [CONCEPTO_APP] fila de lectura
          },
          "move_down": {
            "es": "Bajar fila",
            "en": "Move down"
            // [CONCEPTO_APP] fila de lectura
          },
          "library_row_save": {
            "es": "Guardar lectura en la biblioteca",
            "en": "Save reading to the library"
            // [CONCEPTO_APP] fila de lectura; biblioteca de lecturas
          },
          "delete_row": {
            "es": "Eliminar fila",
            "en": "Delete row"
            // [CONCEPTO_APP] fila de lectura
          }
        },
        "descriptions": {
          "snapshot_path": {
            "es": "Ruta del snapshot asociado: {path}",
            "en": "Associated text snapshot path: {path}"
            // [PROPÓSITO] Descripción accesible estable del botón de cargar snapshot. `{path}` es una ruta técnica renderizada estructuralmente dentro de `<bdi dir="ltr">`; no añadas comillas ni cambies el placeholder.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
            // [PROTEGIDO] `{path}`
          }
        },
        "tooltips": {
          "snapshot_load_with_path": {
            "es": "Cargar snapshot como texto actual · Ruta asociada: {path}",
            "en": "Load text snapshot as current text · Associated path: {path}"
            // [PROPÓSITO] Tooltip visual combinado del botón iconográfico de carga. `{path}` se entrega aislado con FSI/PDI para conservar la dirección de la ruta en texto plano.
            // [CONCEPTO_APP] snapshot de texto; texto actual; fila de lectura
            // [PROTEGIDO] `{path}`; `·`
          }
        }
      },
      "comentario_modal": {
        "close_aria": {
          "es": "Cerrar comentario",
          "en": "Close comment"
          // [PROPÓSITO] Nombre accesible del botón iconográfico que cierra el diálogo de comentario; no lleva tooltip visual redundante.
          // [CONCEPTO_APP] fila de lectura
        },
        "comment_title": {
          "es": "Comentario",
          "en": "Comment"
        },
        "comment_placeholder": {
          "es": "Escribe un comentario...",
          "en": "Add a comment..."
          // [PROPÓSITO] Placeholder del campo de texto libre para añadir o editar el comentario asociado a una fila de lectura.
          // [CONCEPTO_APP] fila de lectura
        },
        "snapshot_select": {
          "es": "Seleccionar snapshot",
          "en": "Select text snapshot"
          // [PROPÓSITO] Acción para asociar un snapshot de texto a una fila de lectura.
          // [CONCEPTO_APP] snapshot de texto; fila de lectura
        },
        "snapshot_clear": {
          "es": "Quitar snapshot seleccionado de esta fila",
          "en": "Remove selected snapshot from this row"
          // [PROPÓSITO] Acción para quitar de la fila la asociación con un snapshot seleccionado.
          // [CONCEPTO_APP] snapshot de texto; fila de lectura
          // [NO_CONFUNDIR] Quitar el snapshot de la fila no elimina el snapshot guardado; elimina solo la asociación con esa fila.
        },
        "snapshot_source_reminder": {
          "title": {
            "es": "Recordatorio del origen del snapshot",
            "en": "Snapshot source reminder"
            // [PROPÓSITO] Título del recordatorio mostrado antes del picker nativo de archivo local cuando el snapshot asociado a la fila tiene comentario de origen.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "message": {
            "es": "Esta fila está asociada a un snapshot de texto. Revisa su comentario de origen antes de seleccionar un archivo local.",
            "en": "This row is associated with a text snapshot. Check its source comment before selecting a local file."
            // [PROPÓSITO] Explica que el comentario de origen sirve como referencia para elegir el archivo local deseado; no solicita aplicar datos del snapshot ni cambiar la fila.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "source_comment": {
            "es": "Comentario de origen del snapshot:",
            "en": "Snapshot source comment:"
            // [PROPÓSITO] Label del comentario de origen guardado en el snapshot asociado, mostrado como valor de solo lectura dentro del recordatorio.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
            // [NO_CONFUNDIR] No es el comentario editable de la fila de lectura ni una instrucción para crear o modificar el snapshot.
          },
          "select_file": {
            "es": "Seleccionar archivo local",
            "en": "Select local file"
            // [PROPÓSITO] Confirma el recordatorio y continúa hacia el picker nativo de un archivo local para la fila.
            // [CONCEPTO_APP] fila de lectura
          },
          "cancel": {
            "es": "Cancelar",
            "en": "Cancel"
          },
          "close_aria": {
            "es": "Cerrar el recordatorio del origen del snapshot",
            "en": "Close snapshot source reminder"
          }
        },
        "snapshot_details_confirm": {
          "title": {
            "es": "¿Usar la información del snapshot de texto seleccionado?",
            "en": "Use data from selected text snapshot?"
            // [PROPÓSITO] Título de la confirmación mostrada al guardar el Comentario cuando el snapshot seleccionado aporta un nombre, una estimación de lectura, o ambos, que pueden aplicar a la fila.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura; texto; tiempo estimado de lectura
          },
          "message": {
            "es": "Revisa los datos disponibles del snapshot de texto seleccionado antes de aplicarlos a esta lectura.",
            "en": "Review the available data from the selected text snapshot before applying it to this reading."
            // [PROPÓSITO] Explica los datos disponibles del snapshot antes de aplicar uno o ambos a la fila.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "replace_reading_name": {
            "es": "Reemplazar nombre de lectura",
            "en": "Replace reading name"
            // [PROPÓSITO] Etiqueta de la casilla que reemplaza el nombre no vacío de la fila por el nombre guardado del snapshot.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "set_reading_name": {
            "es": "Establecer nombre de lectura",
            "en": "Set reading name"
            // [PROPÓSITO] Etiqueta de la casilla que establece el nombre de una fila vacía con el nombre guardado del snapshot.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "current_name": {
            "es": "Nombre actual",
            "en": "Current name"
            // [PROPÓSITO] Label del nombre ya presente en la fila de lectura antes de decidir si se reemplaza.
            // [CONCEPTO_APP] fila de lectura
          },
          "snapshot_name": {
            "es": "Nombre del snapshot",
            "en": "Snapshot name"
            // [PROPÓSITO] Label del nombre guardado en el snapshot de texto seleccionado que se puede copiar a la fila.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura
          },
          "empty": {
            "es": "(vacío)",
            "en": "(empty)"
            // [PROPÓSITO] Valor atenuado que indica que el nombre actual de la fila está vacío.
            // [CONCEPTO_APP] fila de lectura
          },
          "replace_time": {
            "es": "Reemplazar tiempo estimado",
            "en": "Replace estimated time"
            // [PROPÓSITO] Etiqueta de la casilla que reemplaza el tiempo estimado de la fila por la estimación del snapshot.
            // [CONCEPTO_APP] snapshot de texto; fila de lectura; tiempo estimado de lectura
          },
          "current_time": {
            "es": "Tiempo actual",
            "en": "Current time"
            // [PROPÓSITO] Label del valor de tiempo ya presente en la fila de lectura antes de decidir si se reemplaza.
            // [CONCEPTO_APP] fila de lectura; tiempo estimado de lectura
          },
          "snapshot_estimate": {
            "es": "Estimación del snapshot",
            "en": "Snapshot estimate"
            // [PROPÓSITO] Label del tiempo estimado calculado y guardado en el snapshot de texto seleccionado.
            // [CONCEPTO_APP] snapshot de texto; tiempo estimado de lectura
          },
          "reading_speed": {
            "es": "Velocidad de lectura",
            "en": "Reading speed"
            // [PROPÓSITO] Label del WPM con que se calculó la estimación mostrada del snapshot.
            // [CONCEPTO_APP] snapshot de texto; velocidad de lectura; tiempo estimado de lectura
            // [PROTEGIDO] `WPM`
          },
          "apply": {
            "es": "Aplicar",
            "en": "Apply"
            // [PROPÓSITO] Acción que aplica el único dato disponible de la confirmación.
          },
          "apply_selected": {
            "es": "Aplicar selección",
            "en": "Apply selected"
            // [PROPÓSITO] Acción que aplica solo las casillas seleccionadas cuando hay más de un dato disponible.
          },
          "keep": {
            "es": "Conservar valores actuales",
            "en": "Keep current values"
            // [PROPÓSITO] Acción que guarda la asociación con el snapshot sin aplicar ninguno de sus datos a la fila.
          },
          "close_aria": {
            "es": "Cerrar la confirmación de datos del snapshot",
            "en": "Close snapshot details confirmation"
          }
        }
      },
      "biblioteca": {
        "close_aria": {
          "es": "Cerrar biblioteca de lecturas",
          "en": "Close reading library"
          // [PROPÓSITO] Nombre accesible del botón iconográfico que cierra la biblioteca; no lleva tooltip visual redundante.
          // [CONCEPTO_APP] biblioteca de lecturas
        },
        "library_title": {
          "es": "Biblioteca de lecturas",
          "en": "Reading library"
          // [CONCEPTO_APP] biblioteca de lecturas
        },
        "search": {
          "es": "Buscar",
          "en": "Search"
          // [CONCEPTO_APP] biblioteca de lecturas
        },
        "search_placeholder": {
          "es": "Buscar en la biblioteca...",
          "en": "Search library..."
          // [CONCEPTO_APP] biblioteca de lecturas
        },
        "empty": {
          "es": "(vacío)",
          "en": "(empty)"
          // [PROPÓSITO] Biblioteca de lecturas no tiene filas que mostrar, ya sea porque no hay filas guardadas o porque no hay coincidencias de búsqueda.
          // [CONCEPTO_APP] biblioteca de lecturas
        },
        "loading": {
          "es": "Cargando la biblioteca de lecturas…",
          "en": "Loading the reading library…"
          // [PROPÓSITO] Estado integrado mientras se consulta la lista.
        },
        "unavailable": {
          "es": "No se pudo actualizar la biblioteca de lecturas. Vuelve a abrirla para intentarlo de nuevo.",
          "en": "Could not refresh the reading library. Reopen it to try again."
          // [PROPÓSITO] La lista no está disponible y no puede usarse como vigente.
        },
        "deleted_refresh_error": {
          "es": "Se eliminó la lectura, pero no se pudo actualizar la biblioteca. Vuelve a abrirla para intentarlo de nuevo.",
          "en": "The reading was deleted, but the library could not be refreshed. Reopen it to try again."
          // [PROPÓSITO] Se confirmó el borrado antes de que fallara la consulta.
        },
        "library_row_load": {
          "es": "Cargar lectura en la tarea",
          "en": "Load reading to the task"
          // [PROPÓSITO] Agregar una fila guardada a la tabla desde la biblioteca de lecturas.
          // [CONCEPTO_APP] fila de lectura; biblioteca de lecturas
          // [NO_CONFUNDIR] Cargar una fila desde la biblioteca no carga una tarea completa; agrega una fila guardada a la tabla.
        },
        "library_row_delete": {
          "es": "Eliminar lectura de la biblioteca",
          "en": "Delete reading from the library"
          // [CONCEPTO_APP] fila de lectura; biblioteca de lecturas
          // [NO_CONFUNDIR] Eliminar de biblioteca borra la fila guardada reutilizable; no elimina una tarea completa ni necesariamente la fila de la tabla abierta.
        }
      },
      "guardar_lectura_modal": {
        "close_aria": {
          "es": "Cerrar guardado en biblioteca",
          "en": "Close save-to-library dialog"
          // [PROPÓSITO] Nombre accesible del botón iconográfico que cierra este diálogo; no lleva tooltip visual redundante.
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
        },
        "library_save_title": {
          "es": "Guardar lectura en la biblioteca",
          "en": "Save reading to the library"
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
        },
        "library_save_question": {
          "es": "¿Incluir el comentario? Si esta lectura tiene un snapshot de texto seleccionado, su asociación se guardará de todos modos.",
          "en": "Include the comment? If this reading has a selected text snapshot, its association will be saved either way."
          // [PROPÓSITO] Pregunta si el comentario de la fila debe incluirse al guardar en biblioteca y aclara que la asociación con un snapshot de texto seleccionado se guarda de todos modos.
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura; snapshot de texto
        },
        "yes": {
          "es": "Sí",
          "en": "Yes"
        },
        "no": {
          "es": "No",
          "en": "No"
        },
        "cancel": {
          "es": "Cancelar",
          "en": "Cancel"
        }
      },
      "alerts": {
        "task_unavailable": {
          "es": "Funcionalidad de tareas no disponible.",
          "en": "Task functionality is unavailable."
          // [CONCEPTO_APP] tarea
        },
        "task_open_error": {
          "es": "No se pudo abrir el Editor de Tareas.",
          "en": "Could not open the Task Editor."
        },
        "task_load_error": {
          "es": "No se pudo cargar la tarea.",
          "en": "Could not load the task."
          // [CONCEPTO_APP] tarea
        },
        "task_save_error": {
          "es": "No se pudo confirmar que se haya guardado la tarea.",
          "en": "Could not confirm that the task was saved."
          // [CONCEPTO_APP] tarea
        },
        "task_save_success": {
          "es": "Tarea guardada.",
          "en": "Task saved."
          // [CONCEPTO_APP] tarea
        },
        "task_delete_error": {
          "es": "No se pudo confirmar que se haya eliminado la tarea.",
          "en": "Could not confirm that the task was deleted."
          // [CONCEPTO_APP] tarea
        },
        "task_delete_unavailable": {
          "es": "No hay una tarea guardada para eliminar.",
          "en": "No saved task to delete."
          // [CONCEPTO_APP] tarea
        },
        "task_add_row_limit": {
          "es": "La tarea admite hasta {limit} filas. No se añadió ninguna de las filas solicitadas.",
          "en": "A task can contain up to {limit} rows. None of the requested rows were added."
          // [PROPÓSITO] Rechazo íntegro antes de añadir filas a la tarea.
          // [PROTEGIDO] `{limit}`
        },
        "task_save_row_limit": {
          "es": "No se guardó la tarea porque contiene más de {limit} filas.",
          "en": "The task was not saved because it contains more than {limit} rows."
          // [PROPÓSITO] Rechazo del guardado por el límite canónico de filas.
          // [PROTEGIDO] `{limit}`
        },
        "task_file_row_limit": {
          "es": "No se cargó la tarea porque el archivo contiene más de {limit} filas.",
          "en": "The task was not loaded because the file contains more than {limit} rows."
          // [PROPÓSITO] Rechazo de un archivo de tarea que supera el límite canónico de filas.
          // [PROTEGIDO] `{limit}`
        },
        "task_invalid_file": {
          "es": "Archivo de tarea inválido.",
          "en": "Invalid task file."
          // [CONCEPTO_APP] tarea
        },
        "task_invalid_rows": {
          "es": "Hay filas inválidas en la tarea.",
          "en": "There are invalid rows in the task."
          // [CONCEPTO_APP] tarea; fila de lectura
        },
        "task_duration_too_large": {
          "es": "El tiempo estimado total de la tarea es demasiado grande.",
          "en": "The task's total estimated duration is too large."
          // [PROPÓSITO] Rechazo recuperable de una edición que excede el rango seguro del resumen temporal agregado.
          // [CONCEPTO_APP] tarea
        },
        "task_path_outside": {
          "es": "El archivo debe estar dentro de la carpeta de tareas.",
          "en": "The file must be inside the tasks folder."
          // [CONCEPTO_APP] tarea
        },
        "name_required": {
          "es": "El nombre de la tarea es obligatorio.",
          "en": "Task name is required."
          // [CONCEPTO_APP] tarea
        },
        "row_text_required": {
          "es": "El nombre de la fila no puede quedar vacío.",
          "en": "Row name cannot be empty."
          // [PROPÓSITO] El `nombre` / `name` de la fila se refiere al texto de la fila en la primera columna `Lectura` / `Reading`.
          // [CONCEPTO_APP] fila de lectura
        },
        "file_select_error": {
          "es": "No se pudo completar la selección de archivos.",
          "en": "Could not complete file selection."
          // [PROPÓSITO] Error del flujo de picker local de archivos para tareas, ya sea desde la toolbar batch o desde la selección por fila.
          // [CONCEPTO_APP] fila de lectura
        },
        "library_capacity": {
          "es": "No se pudo guardar la lectura. La biblioteca alcanzó o supera su capacidad máxima.",
          "en": "Could not save the reading. The library is at or over its capacity limit."
          // [PROPÓSITO] Tanto el rechazo de una adición como la indisponibilidad de un archivo que supera el límite.
        },
        "library_entry_missing": {
          "es": "La lectura ya no está en la biblioteca.",
          "en": "The reading is already absent from the library."
          // [PROPÓSITO] El borrado no operó porque Main constató que la lectura ya no existía.
        },
        "library_save_error": {
          "es": "No se pudo confirmar que la lectura se haya guardado en la biblioteca.",
          "en": "Could not confirm that the reading was saved to the library."
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
        },
        "library_save_success": {
          "es": "Lectura guardada en la biblioteca.",
          "en": "Reading saved to the library."
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
        },
        "library_delete_error": {
          "es": "No se pudo confirmar que la lectura se haya eliminado de la biblioteca.",
          "en": "Could not confirm that the reading was deleted from the library."
          // [CONCEPTO_APP] biblioteca de lecturas; fila de lectura
        },
        "column_layout_save_error": {
          "es": "No se pudo guardar la disposición de columnas y puede que no se conserve la próxima vez.",
          "en": "The column layout could not be saved and may not be retained next time."
          // [CONCEPTO_APP] tarea
        },
        "snapshot_missing": {
          "es": "El snapshot de texto seleccionado ya no existe.",
          "en": "The selected text snapshot no longer exists."
          // [CONCEPTO_APP] snapshot de texto; fila de lectura
        },
        "snapshot_invalid": {
          "es": "El snapshot de texto seleccionado no es válido.",
          "en": "The selected text snapshot is invalid."
          // [CONCEPTO_APP] snapshot de texto; fila de lectura
        },
        "snapshot_select_error": {
          "es": "No se pudo seleccionar el snapshot de texto.",
          "en": "Could not select the text snapshot."
          // [PROPÓSITO] Fallo del selector de snapshots para asociar a una fila.
        },
        "snapshot_load_unconfirmed": {
          "es": "No se pudo confirmar que el snapshot se haya cargado como texto actual.",
          "en": "Could not confirm that the snapshot was loaded as the current text."
          // [PROPÓSITO] Respuesta perdida o no interpretable al cargar el snapshot asociado a una fila.
        },
        "snapshot_read_error": {
          "es": "No se pudo leer el snapshot de texto seleccionado.",
          "en": "Could not read the selected text snapshot."
          // [CONCEPTO_APP] snapshot de texto; fila de lectura
        },
        "link_blocked": {
          "es": "Enlace bloqueado.",
          "en": "Link blocked."
        },
        "link_missing": {
          "es": "Archivo no encontrado.",
          "en": "File not found."
        },
        "link_unavailable": {
          "es": "No está disponible la apertura de enlaces o archivos desde las filas.",
          "en": "Opening links or files from task rows is unavailable."
          // [PROPÓSITO] Indisponibilidad del método de apertura para una fila.
        },
        "link_open_unconfirmed": {
          "es": "No se pudo confirmar la apertura del enlace o archivo.",
          "en": "Could not confirm that the link or file opened."
          // [PROPÓSITO] Resultado no confirmado tras entregar la solicitud al bridge.
        },
        "link_trust_unconfirmed": {
          "es": "No se pudo confirmar que se guardara la confianza en este host.",
          "en": "Could not confirm that trust for this host was saved."
          // [PROPÓSITO] Fallo de persistencia de una preferencia de confianza explícita, independiente de la apertura.
        },
        "link_error": {
          "es": "Error al abrir enlace o ruta local.",
          "en": "Error opening link or local path."
        },
        "close_unsaved": {
          "es": "Hay cambios sin guardar. ¿Cerrar sin guardar?",
          "en": "There are unsaved changes. Close without saving?"
          // [CONCEPTO_APP] tarea
        }
      }
    },
    "text_time_calculator": {
      "title": {
        "es": "toT — Calculadora rápida",
        "en": "toT — Quick calculator"
        // [CONCEPTO_APP] calculadora rápida
        // [PROTEGIDO] `toT`
      },
      "calculate_label": {
        "es": "Calcular",
        "en": "Calculate"
        // [CONCEPTO_APP] calculadora rápida
      },
      "targets": {
        "words": {
          "es": "Palabras",
          "en": "Words"
        },
        "time": {
          "es": "Tiempo",
          "en": "Time"
        },
        "wpm": {
          "es": "WPM",
          "en": "WPM"
          // [PROTEGIDO] `WPM`
        }
      },
      "labels": {
        "words": {
          "es": "Palabras",
          "en": "Words"
        },
        "time": {
          "es": "Tiempo",
          "en": "Time"
        },
        "wpm": {
          "es": "WPM",
          "en": "WPM"
          // [PROTEGIDO] `WPM`
        }
      },
      "validation": {
        "words": {
          "es": "Ingresa un número entero no negativo.",
          "en": "Enter a non-negative whole number."
        },
        "time": {
          "es": "Ingresa el tiempo con formato H+:MM:SS.",
          "en": "Enter time in H+:MM:SS format."
        },
        "wpm": {
          "es": "Ingresa un número entero positivo.",
          "en": "Enter a positive whole number."
        },
        "formula": {
          "es": "No se puede obtener un resultado válido con los valores ingresados.",
          "en": "A valid result cannot be calculated from the entered values."
        }
      }
    },
    "reading_test": {
      "entry": {
        "title": {
          "es": "Test de velocidad de lectura",
          "en": "Reading speed test"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "show_instructions": {
          "es": "Mostrar instrucciones",
          "en": "Show instructions"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "hide_instructions": {
          "es": "Ocultar instrucciones",
          "en": "Hide instructions"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "intro": {
          "es": "Este test sirve para estimar tu velocidad real de lectura con una sesión guiada. La app abrirá el texto y esperará a que pulses Play (▶) en el Cronómetro Flotante cuando estés listo para empezar. Una vez que el test haya empezado, no pulses Pausa (⏸) hasta terminar de leer: Pausa termina el test; no pone el cronómetro en pausa. Usa Detener/Restablecer (⏹) solo si quieres cancelar el test. Después podrás revisar preguntas de comprensión si el texto las incluye y, al final, crear un preset con el resultado.\nAntes de empezar, ten en cuenta que estos textos de prueba suelen requerir entre 5 y 15 minutos de concentración continua, sin interrupciones.\nEste pool usa textos breves, así que interpreta el resultado con cautela. No debería extrapolarse directamente a textos largos, donde suelen entrar en juego factores positivos, como la adquisición de fluidez y de contexto, y factores negativos, como la recapitulación mental y la fatiga.",
          "en": "This test is meant to estimate your real reading speed through a guided session. The app will open the text and wait for you to press Play (▶) in the Floating Stopwatch when you're ready to begin. Once the test has started, do not press Pause (⏸) until you finish reading: Pause ends the test; it does not pause the stopwatch. Use Stop/Reset (⏹) only if you want to cancel the test. Afterwards, you may review comprehension questions if the text includes them and, at the end, create a preset from the result.\nBefore you begin, keep in mind that these test texts usually require between 5 and 15 minutes of uninterrupted concentration.\nThis pool uses short texts, so treat the result with caution. It should not be directly extrapolated to long texts, where positive factors such as flow and contextual buildup, and negative factors such as mental recapitulation and fatigue, usually come into play."
          // [PROPÓSITO] Introducción completa del flujo guiado; explica inicio con Cronómetro Flotante, preguntas opcionales y creación posterior de preset.
          // [CONCEPTO_APP] Test de velocidad de lectura; Cronómetro Flotante; pool del test; preset de velocidad de lectura; Editor de Texto
          // [PROTEGIDO] `▶`; `⏸`; `⏹`
        },
        "pool_refreshing": {
          "es": "Actualizando los archivos del pool…",
          "en": "Refreshing the test pool…"
          // [PROPÓSITO] Estado integrado durante una operación o una nueva consulta del pool.
        },
        "pool_unavailable": {
          "es": "No se pudo actualizar el pool. Cierra y vuelve a abrir este diálogo para volver a consultar los archivos.",
          "en": "The test pool could not be refreshed. Close and reopen this dialog to check the files again."
          // [PROPÓSITO] Estado integrado que sustituye datos cuya vigencia no pudo establecerse.
        },
        "eligible_count": {
          "es": "Archivos elegibles:",
          "en": "Eligible files:"
          // [PROPÓSITO] Conteo de archivos del pool que cumplen los filtros/estado actual para iniciar el test.
          // [CONCEPTO_APP] pool del test; archivos de test
        },
        "show_bundled_entries": {
          "es": "Tests incorporados",
          "en": "Built-in tests"
          // [PROPÓSITO] Control de inclusión de archivos de test iniciales que vienen incorporados en el build de la app.
          // [CONCEPTO_APP] archivos de test; pool del test; tests incorporados
        },
        "get_more_files": {
          "es": "Obtener más archivos",
          "en": "Get more files"
          // [PROPÓSITO] Acción para obtener más archivos de test desde la fuente externa configurada. Abre una carpeta de Google Drive en el navegador del sistema.
          // [CONCEPTO_APP] archivos de test; pool del test
        },
        "import_files_button": {
          "es": "Importar archivos",
          "en": "Import files"
          // [PROPÓSITO] Acción para importar archivos de test desde el dispositivo al pool local.
          // [CONCEPTO_APP] archivos de test; pool del test
        },
        "start_random_text_button": {
          "es": "Iniciar con texto aleatorio",
          "en": "Start with random text"
          // [PROPÓSITO] Inicia el test reemplazando el texto actual por un texto elegible aleatorio del pool.
          // [CONCEPTO_APP] Test de velocidad de lectura; pool del test; texto actual
        },
        "start_current_text_button": {
          "es": "Iniciar con texto actual",
          "en": "Start with current text"
          // [PROPÓSITO] Inicia el test usando el texto actual, no un archivo del pool.
          // [CONCEPTO_APP] Test de velocidad de lectura; texto actual
        },
        "pool_exhausted_message": {
          "es": "No quedan archivos de test sin usar. Restablece el pool o agrega más archivos.",
          "en": "There are no remaining unused test files. Reset the pool or add more files."
          // [PROPÓSITO] Estado en que no quedan archivos de test sin usar en el pool.
          // [CONCEPTO_APP] pool del test; archivos de test
        },
        "visible_empty_bundled_hidden_message": {
          "es": "Los archivos de test incorporados están desactivados y no quedan archivos visibles sin usar. Vuelve a activarlos o importa más archivos para continuar.",
          "en": "The built-in test files are disabled and there are no remaining unused files. Re-enable them or import more files to continue."
          // [PROPÓSITO] Estado en que los tests incorporados están desactivados y no quedan archivos visibles sin usar.
          // [CONCEPTO_APP] pool del test; archivos de test; tests incorporados
        },
        "close_aria": {
          "es": "Cerrar ventana de test de velocidad de lectura",
          "en": "Close reading speed test window"
        },
        "start_random_confirm": {
          "es": "Esto reemplazará el texto actual con un texto aleatorio elegible del pool. ¿Deseas continuar?",
          "en": "This will replace the current text with a random eligible text from the pool. Do you want to continue?"
          // [PROPÓSITO] Confirmación porque iniciar con texto aleatorio reemplaza el texto actual.
          // [CONCEPTO_APP] texto actual; pool del test
          // [NO_CONFUNDIR] Este reemplazo no es la acción `Replace` del par reemplazar/agregar; iniciar con texto aleatorio carga otro texto como texto actual.
        },
        "reset_confirm": {
          "es": "Esto restablecerá todo el pool del test y volverá a marcar todos sus archivos como no usados. ¿Deseas continuar?",
          "en": "This will reset the whole test pool and mark all of its files as unused again. Do you want to continue?"
          // [PROPÓSITO] Confirmación para restablecer el estado de uso de todo el pool del test.
          // [CONCEPTO_APP] pool del test; archivos de test
        },
        "help": {
          "show_bundled_entries": {
            "es": "Incluir en el pool los archivos de test iniciales incorporados en la app",
            "en": "Include the app's bundled starter test files in the pool"
            // [CONCEPTO_APP] archivos de test; pool del test; tests incorporados
          },
          "get_more_files": {
            "es": "Obtener más archivos de test desde la carpeta de Google Drive",
            "en": "Get more test files from the Google Drive folder"
            // [CONCEPTO_APP] archivos de test; pool del test
            // [PROTEGIDO] `Google Drive`
          },
          "import_files": {
            "es": "Importar archivos de test desde tu dispositivo",
            "en": "Import test files from your device"
            // [CONCEPTO_APP] archivos de test; pool del test
          },
          "start_random_text": {
            "es": "Iniciar el test con un texto aleatorio elegible del pool",
            "en": "Start the test with a random eligible text from the pool"
            // [CONCEPTO_APP] Test de velocidad de lectura; pool del test
          },
          "start_current_text": {
            "es": "Usar el texto actual sin reemplazarlo ni consumir un archivo del pool",
            "en": "Use the current text without replacing it or consuming a pool file"
            // [PROPÓSITO] Fuente compartida por descripción accesible y tooltip visual; aclara explícitamente que esta variante no reemplaza el texto actual ni consume el pool.
            // [CONCEPTO_APP] Test de velocidad de lectura; texto actual; pool del test
          }
        },
        "names": {
          "reset_pool": {
            "es": "Restablecer pool del test",
            "en": "Reset test pool"
            // [PROPÓSITO] Nombre accesible y tooltip visual compartido deliberadamente por el botón iconográfico de restablecimiento.
            // [CONCEPTO_APP] pool del test; archivos de test
          }
        },
        "import": {
          "summary_with_details": {
            "es": "{summary}\n\n{details}",
            "en": "{summary}\n\n{details}"
            // [PROPÓSITO] Compone un solo aviso con el resumen localizado y los detalles localizados de los fallos posteriores.
          },
          "pool_refresh_failed": {
            "es": "Tampoco se pudo actualizar la lista de archivos del pool en pantalla.",
            "en": "The on-screen list of test files could not be refreshed."
            // [PROPÓSITO] La consulta posterior de la vista falló. El resultado de importación sigue aplicándose.
          },
          "import_summary": {
            "es": "Importación finalizada.\nImportados: {imported}.\nDuplicados omitidos: {skippedDuplicates}.\nValidaciones fallidas: {failedValidation}.\nEntradas de archivo comprimido fallidas: {failedArchiveEntries}.\nEscrituras fallidas: {failedWrites}.",
            "en": "Import finished.\nImported: {imported}.\nSkipped duplicates: {skippedDuplicates}.\nFailed validation: {failedValidation}.\nFailed archive entries: {failedArchiveEntries}.\nFailed writes: {failedWrites}."
            // [PROPÓSITO] Resumen posterior a importar archivos de test al pool.
            // [CONCEPTO_APP] pool del test; archivos de test
            // [PROTEGIDO] Conservar los saltos de línea: una introducción y una línea por cada uno de los cinco resultados; una línea puede ajustarse visualmente si es necesario.
          }
        }
      },
      "prestart": {
        "title": {
          "es": "Preparación del test de lectura",
          "en": "Reading test preparation"
          // [PROPÓSITO] Nombre accesible del diálogo previo al inicio; el recordatorio visible es su descripción independiente.
          // [CONCEPTO_APP] test de lectura
        },
        "reminder": {
          "es": "Pulsa Play (▶) en el Cronómetro Flotante cuando estés listo para empezar. Una vez que el test haya empezado, no pulses Pausa (⏸) hasta terminar de leer: Pausa termina el test; no pone el cronómetro en pausa. Pulsa Detener (⏹) solo para cancelar el test.",
          "en": "Press Play (▶) in the Floating Stopwatch when you're ready to begin. Once the test has started, do not press Pause (⏸) until you finish reading: Pause ends the test; it does not pause the stopwatch. Press Stop (⏹) only if you want to cancel the test."
          // [PROPÓSITO] Instrucción previa al test: el usuario debe iniciar la medición con Play en el Cronómetro Flotante; Pausa termina el test.
          // [CONCEPTO_APP] Test de velocidad de lectura; Cronómetro Flotante
          // [PROTEGIDO] `▶`; `⏸`; `⏹`
        }
      },
      "questions": {
        "title": {
          "es": "Preguntas de comprensión lectora",
          "en": "Reading comprehension questions"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "intro": {
          "es": "Responder estas preguntas de comprensión lectora es opcional y no afecta tu puntaje final. Solo sirven para ayudarte a evaluar la dificultad del texto y si tu ritmo y estilo de lectura te permitieron alcanzar un nivel básico de comprensión. Tus respuestas no se guardan ni se envían a los desarrolladores ni a ninguna otra persona.",
          "en": "Answering these reading comprehension questions is optional and does not affect your final score. They are only meant to help you assess the text's difficulty and whether your reading pace and style allowed you to reach a basic level of comprehension. Your answers are not saved or sent to the developers or to anyone else."
          // [PROPÓSITO] Explica que las preguntas de comprensión son opcionales, no afectan el WPM y no se guardan/envían.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "random_title": {
          "es": "Línea base de azar",
          "en": "Random guess baseline"
          // [PROPÓSITO] Sección estadística de referencia para comparar el resultado contra azar.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "random_value": {
          "es": "Puntaje esperado al responder al azar: {percentage}",
          "en": "Expected score under random guessing: {percentage}"
          // [PROPÓSITO] Valor esperado si las preguntas se respondieran al azar.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "feedback_title": {
          "es": "Feedback",
          "en": "Feedback"
        },
        "feedback_prefix": {
          "es": "Para reclamos:",
          "en": "For complaints:"
        },
        "question_heading": {
          "es": "{number}. {prompt}",
          "en": "{number}. {prompt}"
        },
        "incomplete_warning": {
          "es": "Debes responder todas las preguntas antes de evaluar.",
          "en": "All questions must be answered before evaluating."
        },
        "result_summary": {
          "es": "{correct} de {total} correctas ({percentage})",
          "en": "{correct} out of {total} correct ({percentage})"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "chance_at_least_observed": {
          "es": "Probabilidad de obtener al menos este puntaje al responder al azar: {percentage}",
          "en": "Chance of getting at least this score by random guessing: {percentage}"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "fatal_invalid": {
          "es": "La carga de preguntas es inválida.",
          "en": "The questions data is invalid."
        },
        "check_button": {
          "es": "Ver resultado",
          "en": "Check result"
        },
        "continue_button": {
          "es": "Continuar",
          "en": "Continue"
        }
      },
      "result": {
        "title": {
          "es": "Resultado de velocidad de lectura",
          "en": "Reading speed result"
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "pending": {
          "es": "Esperando el resultado…",
          "en": "Waiting for the result…"
          // [PROPÓSITO] La ventana está abierta y todavía no ha recibido los datos de la medición.
        },
        "invalid": {
          "es": "No se pudo mostrar un resultado válido del test.",
          "en": "A valid test result is unavailable."
          // [PROPÓSITO] Los datos recibidos no permiten presentar una medición válida.
        },
        "preset_adjustment": {
          "es": "Para crear un preset se usará inicialmente {presetWpm} WPM, dentro del intervalo permitido.",
          "en": "The preset will start at {presetWpm} WPM, within the allowed range."
          // [PROPÓSITO] Acompaña al resultado medido cuando se ha ajustado el valor inicial del preset.
        },
        "measured_wpm": {
          "es": "WPM medidos",
          "en": "Measured WPM"
          // [PROPÓSITO] Resultado de velocidad medido por el test, expresado en WPM.
          // [CONCEPTO_APP] Test de velocidad de lectura; velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "elapsed_time": {
          "es": "Tiempo",
          "en": "Time"
          // [PROPÓSITO] Label del tiempo que duró el test.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "word_count": {
          "es": "Palabras",
          "en": "Words"
          // [PROPÓSITO] Label de la cantidad de palabras del texto del test.
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "summary_aria": {
          "es": "Resumen del test",
          "en": "Test summary"
          // [PROPÓSITO] Nombre accesible (categoría `name`) de la región de resumen del resultado (`.reading-test-result__meta`); no hay un encabezado visible equivalente que pueda nombrarla.
        },
        "continue_button": {
          "es": "Continuar",
          "en": "Continue"
        }
      },
      "alerts": {
        "unavailable": {
          "es": "La funcionalidad del test de velocidad de lectura no está disponible.",
          "en": "The reading speed test feature is unavailable."
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "precondition_blocked": {
          "es": "El test de velocidad de lectura no está disponible mientras haya otra operación en curso.",
          "en": "The reading speed test is unavailable while another operation is in progress."
          // [PROPÓSITO] Rechazo de admisión por otra operación activa, incluida la terminación.
        },
        "secondary_windows_open": {
          "es": "Cierra las ventanas secundarias para iniciar el test de velocidad de lectura.",
          "en": "Close the secondary windows to start the reading speed test."
          // [PROPÓSITO] Condición de admisión específica por ventanas abiertas.
        },
        "stopwatch_not_reset": {
          "es": "Para iniciar el test, el cronómetro debe estar detenido y en cero.",
          "en": "To start the test, the stopwatch must be stopped and at zero."
          // [PROPÓSITO] Condición de admisión específica del cronómetro.
        },
        "pool_reset_success": {
          "es": "Se restableció el pool del test.",
          "en": "The test pool was reset."
          // [PROPÓSITO] El restablecimiento se confirmó aunque pueda fallar la consulta posterior.
        },
        "pool_reset_failed": {
          "es": "El restablecimiento del pool del test no se completó correctamente.",
          "en": "The test pool reset did not complete successfully."
          // [PROPÓSITO] Fallo informado por Main. No certifica el estado previo del archivo.
        },
        "pool_reset_unconfirmed": {
          "es": "No se pudo confirmar si se restableció el pool del test.",
          "en": "The test pool reset could not be confirmed."
          // [PROPÓSITO] No se recibió un resultado válido del restablecimiento.
        },
        "pool_import_unconfirmed": {
          "es": "No se pudo confirmar el resultado de la importación de archivos de test.",
          "en": "The test file import result could not be confirmed."
          // [PROPÓSITO] No se recibió un resultado válido de la importación.
        },
        "bundled_visibility_restored": {
          "es": "No se pudo guardar el cambio. Se restableció el valor anterior de visibilidad de los tests incorporados.",
          "en": "The change could not be saved. The previous visibility setting for built-in tests was restored."
          // [PROPÓSITO] La consulta posterior confirmó el valor anterior tras el fallo.
        },
        "bundled_visibility_unconfirmed": {
          "es": "No se pudo confirmar que se guardara el cambio de visibilidad de los tests incorporados.",
          "en": "Saving the visibility setting for built-in tests could not be confirmed."
          // [PROPÓSITO] Falló o se perdió la escritura y no se afirma la restitución del valor anterior.
        },
        "pool_error": {
          "es": "Ocurrió un error al revisar el pool del test de velocidad de lectura.",
          "en": "An error occurred while checking the reading speed test pool."
          // [CONCEPTO_APP] pool del test
        },
        "no_matching_files": {
          "es": "No quedan archivos de test sin usar que coincidan con la selección actual.",
          "en": "There are no remaining unused test files that match the current selection."
          // [CONCEPTO_APP] pool del test; archivos de test
        },
        "visible_empty_bundled_hidden": {
          "es": "Los archivos de test incorporados están desactivados y no hay archivos disponibles sin usar. Vuelve a activarlos o importa más archivos para continuar.",
          "en": "The built-in test files are disabled and there are no remaining unused files. Re-enable them or import more files to continue."
          // [PROPÓSITO] Alerta de resguardo para un estado anómalo; parece duplicar una alerta normal, pero cubre un camino excepcional distinto.
          // [CONCEPTO_APP] pool del test; archivos de test; tests incorporados
        },
        "current_text_empty": {
          "es": "El texto actual está vacío. Carga o escribe un texto antes de iniciar el test con texto actual.",
          "en": "The current text is empty. Load or type text before starting the test with current text."
          // [PROPÓSITO] Alerta específica de inicio del test con texto actual vacío.
          // [CONCEPTO_APP] Test de velocidad de lectura; texto actual
        },
        "finish_failed_before_measurement": {
          "es": "No se pudo finalizar el test ni calcular la velocidad de lectura.",
          "en": "The test could not finish, and the reading speed could not be calculated."
          // [PROPÓSITO] Excepción de finalización antes de obtener una medición.
        },
        "finish_failed_after_measurement": {
          "es": "Se calculó la velocidad de lectura, pero el test no pudo completar los pasos restantes.",
          "en": "The reading speed was calculated, but the test could not complete its remaining steps."
          // [PROPÓSITO] Excepción de finalización después de obtener una medición.
        },
        "cancelled_pool_used": {
          "es": "Se canceló el test. El archivo del pool ya se había marcado como usado y seguirá así.",
          "en": "The test was cancelled. The pool file was already marked as used and will remain used."
          // [PROPÓSITO] Cancelación voluntaria durante la medición de un texto del pool.
        },
        "result_invalid": {
          "es": "El resultado del test no pudo convertirse en un WPM válido. El flujo terminó sin abrir la ventana de preset.",
          "en": "The test result could not be converted into a valid WPM. The flow ended without opening the preset window."
          // [PROPÓSITO] Alerta cuando el resultado del test no puede convertirse en un WPM válido y la ventana modal para creación de un preset de velocidad se deja sin abrir.
          // [CONCEPTO_APP] Test de velocidad de lectura; preset de velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "result_unavailable": {
          "es": "No se pudo mostrar el resultado de velocidad de lectura. El flujo continuó.",
          "en": "The reading speed result could not be shown. The flow continued."
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "preset_unavailable": {
          "es": "Se calculó la velocidad de lectura, pero no se pudo abrir la ventana de preset. Si anotaste el resultado, puedes crear un preset desde la ventana principal.",
          "en": "The reading speed was calculated, but the preset window could not open. If you noted the result, you can create a preset from the main window."
          // [CONCEPTO_APP] Test de velocidad de lectura; preset de velocidad de lectura
        },
        "questions_unavailable": {
          "es": "No se pudieron mostrar las preguntas de comprensión. El flujo continuó.",
          "en": "The comprehension questions could not be shown. The flow continued."
          // [PROPÓSITO] Alerta cuando no pueden mostrarse las preguntas y el flujo del test continúa.
          // [CONCEPTO_APP] Test de velocidad de lectura; preset de velocidad de lectura
        },
        "pool_import_failed": {
          "es": "No se pudieron importar los archivos del test de velocidad de lectura.",
          "en": "The reading speed test files could not be imported."
          // [CONCEPTO_APP] pool del test; archivos de test
        },
        "pool_import_state_cleanup_failed": {
          "es": "Se importaron los archivos del test de velocidad de lectura, pero no se pudo actualizar por completo el estado del pool.",
          "en": "The reading speed test files were imported, but the pool state could not be fully updated."
          // [CONCEPTO_APP] pool del test; archivos de test
          // [NO_CONFUNDIR] No describe una importación revertida ni un fallo de borrado físico de archivos; se refiere al estado persistido del pool (uso/visibilidad/metadata local).
        },
        "start_failed": {
          "es": "No se pudo iniciar el test de velocidad de lectura.",
          "en": "The reading speed test could not be started."
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "cancelled": {
          "es": "El test de velocidad de lectura fue cancelado.",
          "en": "The reading speed test was cancelled."
          // [CONCEPTO_APP] Test de velocidad de lectura
        },
        "cancelled_window_closed": {
          "es": "El test de velocidad de lectura fue cancelado porque una de sus ventanas de sesión se cerró.",
          "en": "The reading speed test was cancelled because one of its session windows closed."
          // [PROPÓSITO] Alerta de cancelación del test causada por cierre de una ventana de sesión.
          // [CONCEPTO_APP] Test de velocidad de lectura
        }
      }
    },
    "presets": {
      "preset_modal": {
        "title_new": {
          "es": "Nuevo preset",
          "en": "New preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "title_edit": {
          "es": "Editar preset",
          "en": "Edit preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "reading_test_adjustment": {
          "es": "El test midió {measuredWpm} WPM. El valor inicial del preset se ajustó a {presetWpm} WPM para respetar el intervalo permitido.",
          "en": "The test measured {measuredWpm} WPM. The starting preset value was adjusted to {presetWpm} WPM to fit the allowed range."
          // [PROPÓSITO] Explica el ajuste junto al WPM inicial de un preset originado en Reading Test.
        },
        "heading_new": {
          "es": "Crear nuevo preset",
          "en": "Create new preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "heading_edit": {
          "es": "Editar preset seleccionado",
          "en": "Edit selected preset"
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "name": {
          "es": "Nombre:",
          "en": "Name:"
        },
        "name_placeholder": {
          "es": "Nombre del preset",
          "en": "Preset name"
        },
        "wpm": {
          "es": "WPM:",
          "en": "WPM:"
          // [CONCEPTO_APP] preset de velocidad de lectura; velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "description": {
          "es": "Descripción:",
          "en": "Description:"
        },
        "description_placeholder": {
          "es": "Descripción breve...",
          "en": "Short description..."
        },
        "char_count": {
          "es": "Caracteres restantes: {remaining}",
          "en": "Remaining characters: {remaining}"
        },
        "hint": {
          "es": "Los presets personalizados se guardan en la configuración del usuario.",
          "en": "Custom presets are stored in user settings."
        },
        "cancel": {
          "es": "Cancelar",
          "en": "Cancel"
        },
        "save": {
          "es": "Guardar",
          "en": "Save"
        }
      },
      "alerts": {
        "not_found": {
          "es": "Preset seleccionado no encontrado.",
          "en": "Selected preset not found."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "delete_error": {
          "es": "Ocurrió un error al borrar el preset.",
          "en": "An error occurred while deleting the preset."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "restore_error": {
          "es": "Ocurrió un error al restaurar presets.",
          "en": "An error occurred while restoring presets."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "open_folder_unsupported": {
          "es": "No es posible abrir la carpeta de presets en este entorno.",
          "en": "Cannot open presets folder in this environment."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "open_folder_error": {
          "es": "No se pudo confirmar la apertura de la carpeta de presets por defecto.",
          "en": "Could not confirm whether the default presets folder opened."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "open_default_folder_failed": {
          "es": "No se pudo abrir la carpeta de presets por defecto.",
          "en": "Could not open the default presets folder."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "catalog_operation_unavailable": {
          "es": "No se pudo realizar la operación porque el catálogo de presets por defecto no está disponible.",
          "en": "The operation could not proceed because the default preset catalog is unavailable."
          // [PROPÓSITO] Una solicitud concreta de eliminar o restaurar fue rechazada.
        },
        "restore_success": {
          "es": "Se restauraron los presets por defecto.",
          "en": "Default presets were restored."
          // [PROPÓSITO] Main confirmó la restauración.
        },
        "save_context_changed": {
          "es": "El preset o su ámbito de idioma cambió durante la confirmación. Revisa el formulario e inténtalo de nuevo.",
          "en": "The preset or its language scope changed during confirmation. Review the form and try again."
          // [PROPÓSITO] El formulario se conserva y la autorización anterior no se aplicó.
        },
        "catalog_load_partial": {
          "es": "No se pudieron cargar uno o más archivos del catálogo de presets por defecto. toT continuará con los presets por defecto disponibles y con cualquier preset personalizado que se haya podido recibir. El preset seleccionado o el WPM pueden diferir de la configuración.",
          "en": "One or more default preset catalog files could not be loaded. toT will continue with the available default presets and any custom presets that were delivered. The selected preset or WPM may differ from the configuration."
          // [PROPÓSITO] Aviso recuperable de fallo parcial de recursos configurados del catálogo de presets por defecto. Distingue que siguen utilizándose los presets disponibles y los personalizados entregados, sin afirmar corrupción, pérdida, restauración ni respaldo de archivos de configuración independientes.
          // [CONCEPTO_APP] preset de velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "catalog_load_complete": {
          "es": "No se pudo cargar el catálogo de presets por defecto. toT continuará con cualquier preset personalizado que se haya podido recibir. El preset seleccionado o el WPM pueden diferir de la configuración.",
          "en": "The default preset catalog could not be loaded. toT will continue with any custom presets that were delivered. The selected preset or WPM may differ from the configuration."
          // [PROPÓSITO] Aviso recuperable de fallo completo de recursos configurados del catálogo de presets por defecto. No afirma corrupción, pérdida, restauración ni respaldo de archivos de configuración independientes.
          // [CONCEPTO_APP] preset de velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "unavailable": {
          "es": "La ventana de preset no está disponible en esta build de la app.",
          "en": "The preset window is unavailable in this app build."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "open_error": {
          "es": "Ocurrió un error al abrir la ventana de preset.",
          "en": "An error occurred while opening the preset window."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "name_empty": {
          "es": "El nombre no puede estar vacío.",
          "en": "Name cannot be empty."
          // [PROPÓSITO] Error integrado junto al campo de nombre en el formulario de preset.
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "wpm_invalid": {
          "es": "WPM debe ser un número entre {min} y {max}.",
          "en": "WPM must be a number between {min} and {max}."
          // [PROPÓSITO] Error integrado junto al campo de WPM en el formulario de preset.
          // [CONCEPTO_APP] preset de velocidad de lectura; velocidad de lectura
          // [PROTEGIDO] `WPM`
        },
        "create_error": {
          "es": "Ocurrió un error al crear el preset.",
          "en": "An error occurred while creating the preset."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "edit_error": {
          "es": "Ocurrió un error al editar el preset.",
          "en": "An error occurred while editing the preset."
          // [CONCEPTO_APP] preset de velocidad de lectura
        },
        "process_error": {
          "es": "Ocurrió un error al procesar el preset.",
          "en": "An error occurred while processing the preset."
          // [CONCEPTO_APP] preset de velocidad de lectura
        }
      }
    },
    "browser_extension": {
      "title": {
        "es": "Tiempo de lectura",
        "en": "Reading time"
        // [PROPÓSITO] Nombre de la extensión de navegador dentro de la ventana informativa. En otros idiomas, a menos que se decida lo contrario se debe usar `Tiempo de lectura`, en español.
        // [CONCEPTO_APP] extensión del navegador
      },
      "subtitle": {
        "es": "Extensión del navegador",
        "en": "Browser extension"
        // [CONCEPTO_APP] extensión del navegador
      },
      "availability": {
        "es": "Disponible ahora en Chrome. Más navegadores pronto.",
        "en": "Available on Chrome now. More browsers coming soon."
        // [CONCEPTO_APP] extensión del navegador
        // [PROTEGIDO] `Chrome`
      },
      "chrome_store_aria": {
        "es": "Abrir página de Chrome Web Store de la extensión",
        "en": "Open the extension Chrome Web Store page"
        // [CONCEPTO_APP] extensión del navegador
        // [PROTEGIDO] `Chrome Web Store`
      },
      "close_aria": {
        "es": "Cerrar ventana de extensión del navegador",
        "en": "Close browser extension window"
        // [CONCEPTO_APP] extensión del navegador
      },
      "alerts": {
        "modal_open_blocked": {
          "es": "Termina o cierra el diálogo o la operación actual y vuelve a intentar abrir la ventana de la extensión.",
          "en": "Finish or close the current dialog or operation, then try opening the extension window again."
          // [CONCEPTO_APP] extensión del navegador
        }
      }
    },
    "info": {
      "loading": {
        "es": "Cargando...",
        "en": "Loading..."
      },
      "missing_content": {
        "es": "No hay contenido disponible para \"{name}\".",
        "en": "No content is available for \"{name}\"."
      },
      "close_aria": {
        "es": "Cerrar información",
        "en": "Close information"
        // [PROPÓSITO] Nombre accesible del botón iconográfico que cierra el modal de información; no lleva tooltip visual redundante.
      },
      "media_lightbox": {
        "open_aria": {
          "es": "Ampliar imagen:",
          "en": "Enlarge image:"
          // [PROPÓSITO] Acción del botón que amplía una imagen del manual; se combina con el texto alternativo de la imagen para identificar el destino.
        },
        "title": {
          "es": "Vista previa ampliada de captura de pantalla",
          "en": "Expanded screenshot preview"
          // [PROPÓSITO] Nombre accesible del diálogo que amplía una captura de pantalla de la documentación.
        },
        "close_aria": {
          "es": "Cerrar vista previa",
          "en": "Close preview"
          // [PROPÓSITO] Nombre accesible del botón iconográfico de cierre; no lleva tooltip visual redundante.
        }
      },
      "external": {
        "blocked": {
          "es": "Enlace bloqueado",
          "en": "Link blocked"
          // [PROPÓSITO] Bloquea cuando se intenta abrir un enlace externo no admitido por la app. No debería suceder normalmente.
        },
        "error": {
          "es": "Error al abrir enlace",
          "en": "Error opening link"
        }
      },
      "appdoc": {
        "blocked": {
          "es": "Documento bloqueado",
          "en": "Document blocked"
          // [PROPÓSITO] Bloquea cuando se intenta abrir un documento en una ruta local no admitida por la app. No debería suceder normalmente.
        },
        "missing": {
          "es": "Documento no disponible",
          "en": "Document unavailable"
          // [PROPÓSITO] No se puede abrir un documento de la aplicación porque no se encontró o no está disponible en el entorno de desarrollo o en la plataforma actual.
        },
        "error": {
          "es": "Error al abrir documento",
          "en": "Error opening document"
        }
      },
      "acerca_de": {
        "title": {
          "es": "Acerca de",
          "en": "About"
        },
        "version": {
          "unavailable": {
            "es": "No disponible",
            "en": "Unavailable"
          }
        },
        "env": {
          "unavailable": {
            "es": "No disponible",
            "en": "Unavailable"
          }
        }
      },
      "instrucciones": {
        "title": {
          "es": "¿Cómo usar la app?",
          "en": "How to use"
        }
      },
      "links_interes": {
        "title": {
          "es": "Enlaces de interés",
          "en": "Useful links"
        },
        "section_biblio_label": {
          "es": "Referencias bibliográficas",
          "en": "Bibliographic references"
        }
      }
    }
  }
}
```
