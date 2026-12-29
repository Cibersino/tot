# Baseline operativo legal de release — requisitos y plantilla

## Parte A. Requisitos legales (no reproducir en el documento versionado)

### Objeto y modelo de redistribución

Este baseline establece los requisitos especializados para determinar si los artefactos del release de toT son legalmente redistribuibles. `docs/releases/release_checklist.md` rige la cumplimentación, la separación de las investigaciones, la reutilización de evaluaciones, las condiciones de avance, la revalidación y el significado de los veredictos. El veredicto legal se refiere a los artefactos finales y a las obligaciones documentales correspondientes, no solo al código fuente, y no constituye una autorización de publicación.

- toT se distribuye como aplicación de escritorio empaquetada, que puede incorporar runtime, dependencias de producción, recursos visuales, documentación in-app y otros materiales entregados al usuario.

- Las superficies legales, informativas y de privacidad comprenden el artefacto distribuido, la documentación del repositorio, la información in-app y el sitio web público.

- Los servicios externos y los flujos de datos a terceros deben tener una cobertura legal y documental coherente con su funcionamiento real.

### Inventarios especializados

El baseline legal es responsable de la clasificación y evaluación legal de los elementos pertinentes y de sus obligaciones y cobertura documental. La titularidad de los hechos técnicos sobre composición del runtime, conectividad, flujos de datos, material sensible o controlado e insumos no versionados relevantes del build corresponde a seguridad. Utilizar la información y evidencia técnica disponible durante la revisión legal, sin esperar a que se incorporen al baseline de seguridad. Incorporar los resultados legales una vez resueltos todos los hallazgos de su propia revisión, identificando inequívocamente los elementos evaluados y sin duplicar los inventarios técnicos. Antes del cierre definitivo de los gates, comprobar la correspondencia de los hechos y acreditaciones compartidos en ambos documentos conforme al checklist rector. Integrar la clasificación, tratamiento legal y obligaciones pertinentes de los insumos no versionados en el inventario que corresponda a su naturaleza.

- **Componentes redistribuidos de terceros:** clasificar todos los componentes previstos para redistribución y reconciliar esa clasificación con los efectivamente redistribuidos, incluidas las dependencias transitivas distribuidas y los módulos nativos. Vincular cada clasificación con el nombre y versión exacta o identificador inequívoco del componente, registrar origen, licencia o términos aplicables, decisión justificada de redistribución, obligaciones de notice, atribución, copia de licencia u otros textos y demás condiciones pertinentes, y el archivo o superficie que cubre cada obligación. Agrupar elementos solo si se conserva la correspondencia inequívoca entre cada componente, sus condiciones y su cobertura.

- **Assets, fonts y marcas de terceros:** identificar todas las fuentes, imágenes, íconos, logos y demás assets no propios previstos para distribución con la app o inclusión en el sitio público pertinente, así como los efectivamente distribuidos o incluidos. Registrar su procedencia, permiso de uso y, cuando corresponda, de redistribución, obligaciones documentales y ubicaciones en el repositorio y previstas en el artefacto o sitio público, según corresponda. Acreditar las ubicaciones efectivas en el artefacto tras su inspección y distinguir las ubicaciones previstas de las publicadas en el sitio, sin duplicar las coincidentes. Referenciar los datos o las condiciones ya registrados para componentes que los incorporen cuando esa clasificación y cobertura sean suficientes para los assets específicos.

- **Servicios externos, privacidad y disclosures:** identificar los terceros con los que interactúa la app y relacionarlos con los servicios, flujos conectados y aperturas pertinentes del inventario de seguridad. Evaluar los términos y obligaciones aplicables al uso de esos servicios y al tratamiento de los datos. Registrar la evaluación y la cobertura documental del propósito, el dato que sale del dispositivo, su destinatario, la condición que dispara el envío y los requisitos de cuenta, permisos, scopes, consentimiento o autenticación cuando correspondan, por referencia a los hechos técnicos de seguridad, sin volver a inventariarlos.

- **Material controlado por la aplicación:** identificar por referencia a seguridad las credenciales, configuraciones u otros materiales distribuidos intencionalmente por el responsable de la app. Registrar la razón de su inclusión, su admisibilidad legal, las condiciones aplicables a su uso y distribución y su tratamiento separado de los notices de terceros. Acreditar, por referencia al baseline de seguridad, la coherencia de las políticas técnicas de inclusión y exclusión en Git y packaging y de rotación (o la no aplicabilidad acreditada de esta última) con el modelo del producto y las condiciones legales aplicables, sin revelar valores sensibles.

- **Documentos legales e información al usuario:** identificar los documentos, notices, atribuciones y demás textos exigibles para el release, así como las superficies legales o informativas expuestas por la app o el sitio público. Distinguir los documentos que deben acompañar al artefacto de las demás formas de entrega o puesta a disposición. Registrar la cobertura prevista y el lugar o modo de entrega exigido en cada caso, distinguiendo las obligaciones exigibles antes de autorizar la publicación de las que deban cumplirse durante ella. Registrar la presencia, ubicación y accesibilidad efectivas de los documentos y notices que deban acompañar al artefacto tras su inspección; cuando coincidan con lo previsto, acreditar la correspondencia sin duplicar la lista.

El inventario legal efectivo del artefacto queda constituido por la clasificación de los componentes y assets efectivamente redistribuidos, la evaluación del material sensible o controlado observado y los documentos y notices efectivamente presentes. Relacionar estos resultados con cada artefacto destinado a publicación; compartir los datos comunes sin repetirlos. La acreditación definitiva se vincula con la composición técnica efectiva del mismo conjunto en seguridad. Registrar las diferencias legales pertinentes respecto de lo previsto, de forma que pueda determinarse la cobertura legal de todo el conjunto.

### Delta y decisiones legales

El delta legal recoge, agrupadas por su relevancia para la evaluación, las diferencias respecto de la referencia común que afectan materialmente a las condiciones legales o documentales de redistribución, uso de terceros, privacidad o publicación. Considerar incorporaciones, modificaciones y retiradas de componentes y assets de terceros, servicios externos, disclosures, documentos legales y material controlado, cambios en la postura pública del release y cambios externos relevantes de los términos, permisos u obligaciones aplicables. Identificar sus consecuencias para la evaluación y las comprobaciones legales, sin reproducir los inventarios ni el delta general.

Justificar explícitamente la admisibilidad legal del delta mediante los resultados acreditados y las decisiones vigentes, refiriéndose a las justificaciones que ya consten en esos registros. Registrar en el apartado de decisiones los riesgos residuales, las excepciones admisibles y las demás decisiones legales que no consten ya en los inventarios, con la justificación, condiciones y seguimiento exigidos por el checklist rector. Una decisión de aceptación no sustituye una autorización, permiso u obligación legal exigible.

### Requisitos previos al packaging

Cada control de los gates de la Parte B acredita todos los requisitos de su ámbito definidos en esta Parte A. Añadir, junto al control correspondiente, la evidencia necesaria que no conste ya en los inventarios u otros registros inequívocamente relacionados. El gate previo solo se cierra cuando sus resultados son vigentes para el candidato definitivo identificado en el checklist y su documentación.

#### Redistribución de terceros

- Clasificar legalmente todo componente de terceros cuya redistribución esté prevista, incluidos los assets y materiales de terceros, y acreditar que la distribución o el uso previstos están autorizados por los permisos, licencias o términos aplicables. No dejar elementos sin clasificación o de admisibilidad ambigua.

- Acreditar la cobertura prevista de cada obligación de notice, atribución, copia de licencia, texto de terceros y demás condiciones de redistribución o uso. La mera identificación de una licencia o un permiso no acredita por sí sola el cumplimiento de sus obligaciones.

#### Servicios externos, privacidad y disclosures

- Cada servicio externo y flujo conectado debe estar cubierto por una descripción user-facing coherente con la implementación real. La documentación aclara qué datos salen del dispositivo, por qué acción o condición y hacia qué tercero, y documenta los requisitos de cuenta, permisos, scopes, consentimientos y pasos de autenticación cuando correspondan.

- Evaluar la admisibilidad legal de los flujos y las condiciones aplicables a los servicios y datos, y acreditar la cobertura de las obligaciones pertinentes. No prometer comportamiento offline, local-only, sin terceros o equivalente si existen excepciones no descritas.

- La identidad del operador, los canales de soporte, el correo de contacto, el tracker público y las rutas oficiales de descarga deben ser coherentes entre sí.

#### Material controlado por la aplicación

- La inclusión intencional de cada elemento de material sensible o controlado debe estar justificada y revisada desde el ámbito legal, separada de los notices de terceros; su tratamiento y obligaciones deben ser coherentes con las políticas técnicas acreditadas en seguridad conforme al inventario.

#### Documentos legales y alineación documental

- Debe existir una lista explícita de los documentos que han de entregarse con el artefacto, incluyendo al menos `LICENSE` y `PRIVACY.md`, así como los notices y demás textos de distribución obligatoria. La disponibilidad de esos documentos en otras superficies no sustituye su inclusión en el build.

- Las superficies in-app, `README.md`, changelogs, sitio web público y notas públicas que describan el release deben ser coherentes con su postura legal y de privacidad real. Si cambia dicha postura, reflejar el cambio en la documentación pública e interna pertinente.

- Las rutas de ayuda, privacidad, soporte y documentación enlazadas desde la app o el sitio deben ser válidas para el release.

El control de correspondencia documental previo al packaging cubre la documentación exigible en esa etapa y las afirmaciones de las notas públicas ya disponibles, sin exigir finalizar anticipadamente esas notas. Antes de autorizar la publicación, acreditar también la coherencia de las afirmaciones incorporadas o modificadas posteriormente, actualizando la acreditación del control conforme a las reglas de revalidación del checklist rector. La verificación técnica de las afirmaciones de seguridad y privacidad pertenece al baseline de seguridad; su evaluación y cobertura legal corresponden a este baseline.

#### Configuración de packaging

- Verificar que la configuración prevista incluye los documentos legales, notices y demás textos que deban distribuirse y que el contenido previsto puede reconciliarse con la clasificación legal de componentes, assets, documentos y material controlado.

- Acreditar que la configuración prevista excluye borradores, backups, secretos accidentales o no admitidos, tokens mutables del usuario final, estado personal, evidencia interna y demás materiales no distribuibles. Utilizar la evidencia técnica compartida para las exclusiones comunes, conforme a las reglas de disponibilidad e incorporación de resultados; revisar adicionalmente las exclusiones y condiciones específicamente legales.

### Requisitos de validación del artefacto final

El gate del artefacto final cubre todo el conjunto exacto destinado a publicación identificado por nombre y SHA-256. Registrar el alcance, método y resultados de la inspección legal y de la comprobación de las superficies documentales del build empaquetado para los artefactos correspondientes. Si una inspección o prueba técnica sirve a varios ámbitos, utilizar la evidencia compartida disponible durante la revisión y acreditar aquí su resultado para los requisitos legales; referenciar la evidencia en su documento responsable en lugar de reproducirla. Aplicar las reglas de revalidación del checklist rector.

- Inspeccionar el contenido empaquetado real contra el inventario legal previsto. Reconciliar los componentes runtime, dependencias, módulos nativos, fonts, assets y demás materiales redistribuidos efectivamente observados con su clasificación legal, permisos y obligaciones. Acreditar la clasificación y cobertura de todo el contenido efectivo y resolver las discrepancias antes de cerrar el gate, aplicando la revalidación coordinada cuando afecten a controles ya acreditados. No rectificar lo previsto por el mero hecho de que el resultado del packaging difiera.

- Verificar que los documentos legales, notices, atribuciones, copias de licencias y demás textos que deban distribuirse están efectivamente presentes en el build final, son los exigibles y resultan razonablemente accesibles para el usuario. Para las demás formas de entrega o puesta a disposición, acreditar el cumplimiento de las exigibles antes de la autorización y la preparación de las que deban materializarse durante la publicación. Satisfacerlas cuando resulten exigibles y completar al cierre del release los inventarios y la acreditación de su cumplimiento efectivo, por referencia a los registros de publicación del checklist cuando corresponda.

- Verificar que se cumplen las exclusiones de materiales no distribuibles y que el artefacto no contiene terceros no inventariados o sin clasificación aplicable, tokens mutables del usuario, estado personal, secretos accidentales ni material sensible no declarado. El material controlado intencionalmente distribuido debe coincidir con el evaluado y cumplir las condiciones legales pertinentes. Utilizar la evidencia compartida de la inspección técnica para las exclusiones comunes, sin sustituir la reconciliación legal del contenido real.

- Comprobar en el build empaquetado que las superficies in-app que abren documentos legales o páginas públicas apuntan a destinos válidos para el release.

### Condiciones de bloqueo y veredicto especializado

El incumplimiento conocido de un requisito legal exigible para la distribución constituye una condición de bloqueo. En particular:

- Uso o redistribución, previstos o efectivos, de un componente o asset de terceros cuando la evaluación determine que no se dispone de licencia, permiso o términos aplicables suficientes para sustentarlos, o constate el incumplimiento de sus condiciones.

- Falta de un notice, atribución, copia de licencia, documento legal u otra cobertura obligatoria para el release en la etapa en que resulte exigible.

- Existencia de un servicio externo o flujo de datos a terceros sin disclosure coherente o que incumpla una obligación legal aplicable.

- Inclusión en la distribución de tokens mutables del usuario, estado personal, un secreto accidental o material sensible no declarado.

- Contradicción entre la documentación pública o in-app y la postura legal o de privacidad real del release.

Distinguir una carencia o un incumplimiento legal comprobado de la mera falta de completar una clasificación, evaluación o acreditación, o de incorporar sus resultados al registro versionado. Una clasificación legal aún en curso, por sí sola, no constituye una condición de bloqueo; si se determina que falta un fundamento legal suficiente para el uso o la redistribución, existe un bloqueo aunque otras evaluaciones continúen pendientes. En ausencia de una condición de bloqueo conocida, la falta de clasificación legal cerrada de un componente, servicio o material controlado, de inventarios o delta exigibles, de decisiones justificadas sobre riesgos residuales con el seguimiento exigido o la indicación expresa de que no se requiere, o de la acreditación vigente de cualquiera de los gates impide el `PASS`. Aplicar los criterios de veredicto y las reglas de separación de la investigación del checklist rector.

---

## Parte B. Plantilla reproducible

# Baseline operativo legal de release

## Identificación

- Fecha de ejecución:

- Release ID:

- Referencia base exacta para comparar delta:

- Commit freeze:

- Artefactos destinados a publicación (nombre exacto y SHA-256):

## 1. Inventarios legales

### Componentes redistribuidos de terceros

- Clasificación, decisiones de redistribución, obligaciones y cobertura (composición prevista y efectiva):

### Assets, fonts y marcas de terceros

- Procedencia, permisos, obligaciones, cobertura y ubicaciones (previstas y efectivas cuando corresponda):

### Servicios externos, privacidad y disclosures

- Evaluación legal de servicios y flujos de datos y cobertura documental:

### Material controlado por la aplicación

- Justificación de inclusión, admisibilidad, obligaciones y tratamiento legal:

### Documentos legales e información al usuario

- Documentos y notices exigibles y cobertura prevista:

- Documentos y notices efectivamente distribuidos y cumplimiento efectivo de las demás formas de entrega o puesta a disposición:

- Superficies legales e informativas, identidad, contacto y rutas públicas:

## 2. Delta y decisiones legales

- Delta legal e implicaciones para su evaluación:

- Riesgos residuales, excepciones vigentes y demás decisiones legales no registradas en los inventarios (decisión, justificación, condiciones y seguimiento):

## 3. Gate previo al packaging

- Candidato del gate previo (referencia inequívoca a su identificación en el checklist):

- [ ] Los componentes y assets de terceros previstos tienen clasificación legal, permisos o términos aplicables, decisiones de redistribución o uso y cobertura prevista de sus obligaciones acreditados.

- [ ] Los servicios externos y flujos de datos cumplen las condiciones legales y tienen disclosures coherentes y suficientes.

- [ ] La inclusión intencional del material controlado de distribución está justificada legalmente y su tratamiento cumple las condiciones aplicables.

- [ ] La cobertura de los documentos legales exigibles y la coherencia y validez de las superficies legales e informativas, datos de contacto y rutas pertinentes están acreditadas hasta la etapa en curso.

- [ ] La configuración de packaging satisface los requisitos legales de inclusión, cobertura, correspondencia y exclusión.

- [ ] Los inventarios y el delta exigibles antes del packaging están completos y vigentes para el candidato definitivo y su documentación; las decisiones legales, riesgos residuales y excepciones satisfacen las condiciones aplicables.

## 4. Gate del artefacto final

- Inspección legal del contenido empaquetado (artefactos, alcance, método y resultado):

- [ ] El contenido real de todo el conjunto destinado a publicación ha sido inspeccionado y reconciliado con la clasificación legal, decisiones y obligaciones aplicables, con las discrepancias resueltas.

- [ ] Los documentos legales, notices y demás textos que deben acompañar al artefacto están presentes en el build final y son razonablemente accesibles; están acreditados el cumplimiento de las demás formas de entrega o puesta a disposición exigibles hasta la etapa en curso y la preparación de las exigibles durante la publicación.

- [ ] El conjunto inspeccionado cumple las condiciones de exclusión y de tratamiento del material sensible o controlado.

- Comprobación de superficies legales en el build empaquetado (artefactos, alcance, método y resultados):

- [ ] Las superficies in-app que abren documentos legales o páginas públicas apuntan a destinos válidos para el release.

## 5. Veredicto legal

- Veredicto final: `PENDING`
