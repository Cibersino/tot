# Baseline operativo de seguridad de release — requisitos y plantilla

## Parte A. Requisitos de seguridad (no reproducir en el documento versionado)

### Objeto y modelo de seguridad

Este baseline establece los requisitos especializados para determinar si los artefactos del release de toT son suficientemente seguros para distribuirse. `docs/releases/release_checklist.md` rige la cumplimentación, la separación de las investigaciones, la reutilización de evaluaciones, las condiciones de avance, la revalidación y el significado de los veredictos. El veredicto de seguridad se refiere a los artefactos finales, no solo al código fuente, y no constituye una autorización de publicación.

- toT es una aplicación de escritorio Electron con proceso `main`, ventanas `renderer` y `preload` como puente de capacidades privilegiadas.

- La UI distribuida opera con contenido local incluido en el build. El renderer es una superficie no confiable; la decisión de seguridad corresponde a `main`.

- Las operaciones sobre la red, el navegador externo y el sistema operativo forman parte de las capacidades privilegiadas que deben revisarse.

- El estado mutable del usuario y la persistencia del runtime se mantienen fuera del árbol versionado y se distinguen del material distribuido por la aplicación.

### Inventarios especializados

Los inventarios contienen los hechos técnicos vigentes que sustentan los controles de seguridad y, cuando corresponda, la evaluación legal. Identificar superficies y componentes con sus datos exactos y referencias técnicas necesarias, sin reproducir un mismo hecho en varios inventarios. Registrar los insumos no versionados relevantes de los que depende el build y su tratamiento técnico en el inventario que corresponda a su naturaleza. Registrar la composición prevista en la revisión previa al packaging y la efectiva en la del artefacto final, conforme a las condiciones de incorporación de resultados del checklist rector. Los hechos comunes a varios artefactos pueden registrarse una sola vez indicando a cuáles corresponden; identificar las diferencias.

- **Ventanas y preloads:** cada ventana renderer vigente, propósito, HTML, preload asociado, lugar de configuración y controles de aislamiento, contenido, navegación y apertura de ventanas. Registrar los datos propios de cada preload una sola vez, incluso si es compartido; sus capacidades y canales se detallan en el inventario de capacidades privilegiadas.

- **Capacidades privilegiadas:** APIs expuestas al renderer, canales IPC, operaciones sensibles, controles de validación, límites y campos admitidos, validación de origen o `sender` cuando corresponda, y controles de los flujos de varios pasos. Relacionar las capacidades con los preloads o superficies pertinentes e identificar dónde se implementan los controles, sin volcar el código ni repetir la identificación de las ventanas y preloads.

- **Persistencia y fronteras de archivo:** datos persistidos, ubicaciones, responsables de escritura, entradas no confiables que llegan a disco, flujos con diálogos del sistema, validaciones de inputs, restricciones de ruta, destinos permitidos y política de duplicados y sobrescritura. Referenciar el inventario de material sensible para los datos y el ciclo de vida de sus elementos persistidos, sin volver a registrarlos.

- **Conectividad y aperturas externas:** servicios, endpoints, hosts y esquemas, propósito e iniciador de cada flujo, datos salientes y condición que dispara su envío, autenticación, permisos o scopes y desconexión o revocación cuando corresponda. Referenciar el inventario de material sensible para las credenciales y tokens utilizados, sin reproducir sus datos técnicos. Identificar también las aperturas externas que no constituyan un flujo conectado y su mediación y política de destinos.

- **Material sensible o controlado:** identificar secretos, credenciales, configuraciones empaquetadas, tokens locales del usuario y material controlado. Registrar origen, ubicación, responsable de escritura y ciclo de vida del material sensible local (eliminación, rotación o invalidación, según corresponda); distinguir material controlado por la aplicación del estado mutable del usuario. Indicar su tratamiento técnico y política de inclusión y exclusión en el repositorio y artefacto. Documentar la política de rotación del material controlado distribuido intencionalmente cuando corresponda, o justificar su no aplicabilidad. Identificar la naturaleza y ubicación técnica de las credenciales sin revelar sus valores secretos ni los de ningún otro material sensible en el documento público.

- **Composición técnica del runtime:** identificar los componentes de runtime y dependencias de producción previstos para redistribución y los efectivamente redistribuidos (incluidas dependencias transitivas distribuidas), por nombre y versión exacta o identificador inequívoco. Identificar módulos nativos, carpetas desempaquetadas y recursos ejecutables relevantes, su ubicación y particularidades de inclusión o exclusión, así como los demás recursos incluidos necesarios para reconciliar el contenido de la distribución. Referenciar el material controlado ya identificado en su inventario. La composición efectiva debe ser completa y atribuible a cada artefacto destinado a publicación. Cuando coincida con la prevista, acreditar la correspondencia sin duplicar el inventario; cuando difiera, registrar las diferencias de forma que pueda determinarse la composición efectiva completa.

El baseline de seguridad es la fuente de estos hechos técnicos; la clasificación legal, permisos, licencias, atribuciones y obligaciones de redistribución corresponden al baseline legal. No reproducir los registros generales del checklist.

### Delta y decisiones de seguridad

El delta de seguridad recoge, agrupadas por su relevancia para la evaluación, las diferencias entre el release y la referencia común que afectan materialmente a la seguridad o a su validación: superficies de exposición, capacidades privilegiadas, persistencia, conectividad, material controlado y composición del runtime, incluidas incorporaciones, modificaciones y retiradas. Incluye cambios externos que afecten materialmente a la vigencia de las evaluaciones, en particular los que afecten a la seguridad de dependencias o servicios. Identificar sus consecuencias para la evaluación y la validación de seguridad, sin reproducir los inventarios ni el delta general.

La admisibilidad del delta debe quedar explícitamente justificada por los resultados acreditados y las decisiones de seguridad vigentes. Referenciar las justificaciones que ya consten en esos registros y añadir solo lo necesario para acreditar dicha admisibilidad. Registrar los riesgos residuales y excepciones admisibles en su registro específico, con las decisiones, justificaciones, condiciones y seguimiento que exige el checklist rector, sin trasladar los hallazgos ni su resolución.

### Requisitos previos al packaging

Cada control de los gates de la Parte B acredita todos los requisitos de su ámbito definidos en esta Parte A. Los inventarios sustentan las condiciones que permiten acreditar; añadir, junto al control correspondiente, la evidencia necesaria que no se desprenda de los datos y referencias ya registrados. El gate previo solo se cierra cuando sus resultados son vigentes para el candidato definitivo identificado en el checklist y su documentación.

#### Aislamiento, contenido y navegación

- Toda ventana renderer debe utilizar `contextIsolation: true`, `nodeIntegration: false` y `sandbox: true`. Una desviación requiere una excepción específicamente revisada y justificada dentro de un rediseño de seguridad aprobado; la mera aceptación de riesgo no sustituye ese requisito.

- No introducir `webview` ni superficies equivalentes privilegiadas sin revisión específica de seguridad. La UI distribuida no carga contenido remoto arbitrario para operar.

- Las superficies HTML mantienen una política de contenido y ejecución coherente con el modelo local. Cualquier relajación relativa a scripts remotos, inline o mecanismos equivalentes requiere una excepción revisada y justificada explícitamente.

- La navegación y la apertura de ventanas secundarias se deniegan por defecto o pasan por un control explícito y acotado. El renderer no toma decisiones de confianza por sí solo.

#### Preloads, IPC y capacidades privilegiadas

- Cada preload expone una API pequeña, de propósito explícito y sin primitivas genéricas de privilegio. No se expone `ipcRenderer` crudo, `require`, `process`, `fs` ni capacidades equivalentes al renderer.

- Todo canal u operación sensible valida la forma del payload, tipos, límites de tamaño y campos admitidos. Las operaciones sensibles circunscritas a una ventana o flujo validan origen o `sender` cuando corresponde.

- Los flujos de varios pasos mantienen su estado autoritativo en `main`, no confían en payloads reinyectados por el renderer y revalidan antes de ejecutar cuando el riesgo lo exige.

- Los fallos se devuelven de forma estructurada, sin ampliar la superficie de privilegio mediante fallbacks implícitos.

#### Persistencia, archivos e inputs no confiables

- Las escrituras persistentes se limitan al almacenamiento propio de la aplicación o a destinos elegidos explícitamente por el usuario. El renderer no puede imponer rutas privilegiadas arbitrarias a `main`.

- Los flujos de importación, drag-drop, picker, OCR, archivos comprimidos, documentos, URLs y demás inputs externos están sometidos a validación explícita y a una política clara de duplicados y sobrescritura cuando corresponda.

#### Material sensible o controlado

- El ciclo de vida de todo material sensible local está identificado y documentado conforme al inventario. El material empaquetado intencionalmente bajo control de la aplicación se identifica y documenta por separado del estado mutable del usuario, con su tratamiento técnico y las políticas de inclusión, exclusión y rotación revisadas conforme al inventario, incluida la no aplicabilidad acreditada de la rotación cuando proceda.

- La distribución no incorpora tokens mutables del usuario, su estado personal ni secretos accidentales. La inclusión intencional de material controlado exige una decisión de seguridad explícita sobre su tratamiento y admisibilidad; no se presume admisible por el mero hecho de aparecer en la configuración de packaging.

#### Conectividad, servicios externos y aperturas

- Todos los flujos conectados tienen destino, propósito, iniciador, modelo de autenticación, datos salientes y condición de envío identificados en el inventario. El renderer no puede elegir arbitrariamente proveedor, host, endpoint, scope, permiso o credencial.

- La apertura de URLs externas, `mailto:` y documentos de la aplicación se media por `main` y se restringe mediante una política explícita.

- El updater o verificador de releases no descarga ni ejecuta código en silencio, salvo revisión específica de seguridad y decisión explícitamente documentada en el registro vigente.

#### Composición prevista, packaging y supply chain

- El build incluye exclusivamente contenido necesario para distribuir la aplicación. Excluir herramientas locales, backups, dumps, carpetas de evidencia, salidas temporales, `.env`, estado mutable del usuario y cualquier otro material no distribuible.

- Revisar la composición prevista y el conjunto de dependencias runtime antes del empaquetado, incluida la vigencia de la evaluación de su seguridad y los cambios externos relevantes. Los módulos nativos y las carpetas desempaquetadas previstos reciben revisión explícita cuando formen parte de la distribución.

- La configuración distribuible no abre DevTools automáticamente ni deja habilitados hooks de debug no intencionales para el usuario final.

#### Correspondencia con la documentación

Las afirmaciones de seguridad y privacidad de `PRIVACY.md`, `README.md`, documentación in-app, sitio web y release notes deben coincidir con el comportamiento real del release. El control previo al packaging cubre la documentación exigible en esa etapa y las afirmaciones de las notas públicas que ya estén disponibles; no exige finalizar anticipadamente esas notas. Antes de autorizar la publicación, acreditar también la concordancia de las afirmaciones incorporadas o modificadas posteriormente, actualizando la acreditación de este control y aplicando las reglas de revalidación del checklist rector. Evaluar las afirmaciones técnicas en este baseline; las obligaciones y la cobertura documental legal corresponden al baseline legal.

### Requisitos de validación del artefacto final

El gate del artefacto final cubre todo el conjunto exacto destinado a publicación identificado por nombre y SHA-256. Registrar el alcance, método y resultado de la inspección y de la smoke validation de seguridad para los artefactos correspondientes; compartir evidencia con la validación general por referencia inequívoca cuando una misma prueba sustente ambos controles. Aplicar las reglas de revalidación del checklist rector.

- Inspeccionar todo el contenido real de cada artefacto, incluidos `app.asar`, `app.asar.unpacked` o equivalentes y el contenido situado fuera de esos contenedores, contra la composición prevista. Acreditar la composición efectivamente redistribuida conforme al inventario de runtime. Evaluar y resolver las discrepancias antes de cerrar el gate; no modificar la composición prevista por el mero hecho de que el resultado del packaging difiera. Si la evaluación afecta a controles ya acreditados, aplicar la revalidación coordinada del checklist rector.

- Verificar que el artefacto no contiene ninguno de los materiales no distribuibles excluidos en los requisitos de packaging, ni ejecutables, scripts, credenciales o configuraciones inesperados, tokens del usuario, estado personal, secretos accidentales, logs, backups o material de desarrollo. El material controlado intencionalmente distribuido debe corresponder exactamente a lo inventariado y evaluado.

- Verificar mediante smoke validation del build empaquetado que el renderer no expone Node ni primitivas equivalentes de privilegio.

- Verificar mediante smoke validation del build empaquetado que las aperturas externas, los flujos conectados y la persistencia conservan el modelo de confianza acreditado antes del packaging.

### Condiciones de bloqueo y veredicto especializado

El incumplimiento conocido de un requisito de seguridad exigible para la distribución, sin una excepción admisible conforme a este baseline, constituye una condición de bloqueo. En particular:

- Ruptura del aislamiento básico del renderer (`contextIsolation`, `nodeIntegration`, `sandbox`) sin rediseño aprobado.

- Exposición de privilegios genéricos o insuficientemente validados a través de preload, IPC o capacidades equivalentes.

- Presencia en el artefacto de material sensible no admitido, material de desarrollo no distribuible o dependencias runtime ajenas a la composición técnica evaluada para su distribución.

- Existencia comprobada de flujos conectados o aperturas externas ajenos al inventario técnico sometido a evaluación, o cuyo control sea ambiguo.

- Contradicciones entre las afirmaciones documentales de seguridad o privacidad y el comportamiento real del release.

No convertir una condición de bloqueo en riesgo residual aceptado. Las excepciones solo son admisibles conforme a las condiciones específicas de los requisitos anteriores y a las reglas de decisión del checklist rector.

Distinguir las omisiones comprobadas de componentes o flujos reales en los inventarios técnicos evaluados de la mera falta de completar la evaluación, acreditar un control o incorporar sus resultados al registro versionado. Esta última, por sí sola, no constituye una condición de bloqueo. Sin un bloqueo conocido, impiden el `PASS` la falta de los inventarios o el delta exigibles, de una decisión justificada sobre riesgos residuales con el seguimiento exigido o la indicación expresa de que no se requiere, o de la acreditación vigente de cualquiera de los gates. Aplicar los criterios de veredicto y las reglas de separación de la investigación del checklist rector.

---

## Parte B. Plantilla reproducible

# Baseline operativo de seguridad de release

## Identificación

- Fecha de ejecución:

- Release ID:

- Referencia base exacta para comparar delta:

- Commit freeze:

- Artefactos destinados a publicación (nombre exacto y SHA-256):

## 1. Inventarios de seguridad

### Ventanas y preloads

- Ventanas renderer y preloads asociados:

- Preloads:

### Capacidades privilegiadas

- APIs, IPC y operaciones sensibles:

### Persistencia y fronteras de archivo

- Datos persistidos y responsables de escritura:

- Inputs no confiables, destinos y controles de archivo:

### Conectividad y aperturas externas

- Flujos conectados y servicios:

- Aperturas externas:

### Material sensible o controlado

- Material sensible local:

- Material controlado por la aplicación:

### Composición técnica del runtime

- Composición prevista y demás insumos no versionados relevantes del build:

- Composición efectivamente redistribuida:

## 2. Delta y decisiones de seguridad

- Delta de seguridad e implicaciones para su evaluación:

- Riesgos residuales y excepciones vigentes (decisión, justificación, condiciones y seguimiento):

## 3. Gate previo al packaging

- Candidato del gate previo (referencia inequívoca a su identificación en el checklist):

- [ ] El aislamiento, las políticas de contenido y la navegación de las ventanas cumplen el modelo de seguridad.

- [ ] Los preloads, IPC, demás capacidades privilegiadas, flujos de varios pasos y tratamiento de fallos cumplen los requisitos de mediación y validación.

- [ ] La persistencia, las fronteras de archivo y los inputs no confiables cumplen los requisitos de confinamiento y validación.

- [ ] El material sensible local y el material controlado de distribución tienen tratamiento y ciclo de vida revisados conforme a sus requisitos, incluidas las políticas de inclusión, exclusión y rotación aplicables.

- [ ] Los flujos conectados, aperturas externas y mecanismos de actualización o comprobación de releases cumplen los requisitos de seguridad.

- [ ] La composición prevista, el estado de seguridad de las dependencias runtime, módulos nativos, carpetas desempaquetadas, exclusiones y configuración distribuible cumplen los requisitos de packaging y supply chain.

- [ ] Las afirmaciones de seguridad y privacidad exigibles hasta la etapa en curso coinciden con la implementación real.

- [ ] Los inventarios y el delta exigibles antes del packaging están completos y vigentes para el candidato definitivo y su documentación; las decisiones sobre riesgos residuales y excepciones satisfacen las condiciones aplicables.

## 4. Gate del artefacto final

- Inspección del contenido empaquetado (artefactos, alcance, método y resultado):

- [ ] Se ha inspeccionado el contenido real de todo el conjunto destinado a publicación, acreditando la composición efectiva frente a la prevista y resolviendo las discrepancias.

- [ ] El conjunto inspeccionado cumple las condiciones de exclusión de materiales no distribuibles, sensibles no admitidos y contenido inesperado.

- Smoke validation de seguridad (artefactos, alcance, método y resultados):

- [ ] La smoke validation confirma que el renderer no expone Node ni primitivas equivalentes de privilegio.

- [ ] La smoke validation confirma que las aperturas externas, los flujos conectados y la persistencia mantienen el modelo de confianza acreditado antes del packaging.

## 5. Veredicto de seguridad

- Veredicto final: `PENDING`
