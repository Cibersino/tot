# Checklist operativo de release — reglas y plantilla

## Parte A. Reglas del procedimiento (no reproducir en los documentos versionados)

### Responsabilidades y documentos

Este checklist rige la preparación, validación, autorización, publicación y cierre de los releases de toT. Los requisitos especializados de seguridad y legalidad se establecen en `docs/releases/security_baseline.md` y `docs/releases/legal_baseline.md`. La validación funcional se rige por `docs/test_suite.md` y el procedimiento técnico de generación, por la guía de packaging de cada plataforma.

Crear al definir el release los tres documentos versionados en `docs/releases/<release-id>/`:

- `release_checklist_<release_file_id>.md`

- `security_baseline_<release_file_id>.md`

- `legal_baseline_<release_file_id>.md`

`<release_file_id>` es el identificador del release normalizado para nombre de archivo. Reproducir de cada plantilla únicamente su Parte B, desde el encabezado del documento versionado hasta el final. Estas reglas generales se aplican a los tres documentos; las plantillas rectoras contienen requisitos estables, no datos ni excepciones particulares de un release.

El checklist es responsable de la identidad, alcance, candidato, freeze, generación de artefactos, validación general y publicación. El baseline de seguridad es responsable de los hechos y evaluaciones técnicos de su ámbito: superficies de exposición, composición del runtime, persistencia, flujos de datos y material sensible o controlado. El baseline legal es responsable de la clasificación y evaluación legal de componentes, assets, servicios, flujos de datos y material controlado, así como de las obligaciones de redistribución, permisos, documentos legales y disclosures.

Los tres documentos comparten el Release ID, la referencia exacta de comparación, el commit freeze y el conjunto de artefactos destinados a publicación por nombre y SHA-256. Los baselines acreditan sus gates previos para el candidato identificado en el checklist. Referenciar la información especializada en su documento responsable, sin duplicar datos ni mantener otro registro independiente del candidato. Los datos pueden compartirse entre revisiones antes de su registro definitivo, sin exigir otro documento de intercambio.

### Cumplimentación y acreditación

Completar progresivamente los registros versionados con los hechos, resultados acreditados y decisiones vigentes del release, no con el historial de su preparación. Rellenar los campos cuando se conozcan los datos correspondientes; no anticipar resultados de operaciones pendientes. Distinguir un campo pendiente de la ausencia comprobada de elementos o de la no aplicabilidad: dejar constancia de estas últimas cuando no se desprendan inequívocamente de la información ya registrada. Mantener encabezados y controles. Añadir solo la evidencia requerida que no conste ya en un registro inequívocamente relacionado.

Registrar los diagnósticos, hallazgos, deliberaciones y su tratamiento exclusivamente en documentos de trabajo separados. No trasladar ese contenido ni referencias a esos documentos a los registros versionados. Incorporar o actualizar los inventarios y resultados de cada revisión especializada solo después de resolver todos sus hallazgos, tanto en el gate previo al packaging como en el del artefacto final. Excluir los resultados y referencias específicos de candidatos o artefactos descartados.

Un control se marca únicamente cuando su cumplimiento está acreditado o su no aplicabilidad ha sido verificada. La falta de evidencia mantiene el control sin marcar. La no aplicabilidad requiere justificación si no se desprende inequívocamente de los datos registrados; una excepción admisible o un riesgo residual aceptado no equivale a no aplicabilidad. No exigir registros adicionales de estado por control.

Identificar el objeto evaluado, alcance efectivo y resultado. Registrar las suites automáticas ejecutadas y el código exacto probado, la ejecución y alcance de Release Smoke y regresión manual, el artefacto probado por nombre y SHA-256 y las excepciones admisibles. Una referencia inequívoca a evidencia ya registrada sustituye su repetición. No reproducir logs completos ni explicaciones innecesarias.

Cada riesgo residual aceptado requiere decisión explícita y justificación de su admisibilidad para el release. Registrar el seguimiento exigido o indicar expresamente que no se requiere. Las excepciones particulares se registran en el documento versionado responsable con su justificación y condiciones vigentes. Clasificar todas las incidencias detectadas en la validación en el ámbito correspondiente, con referencia concreta, como bloqueantes, aceptadas para el release o postergadas. El checklist registra las referencias y decisiones vigentes sobre las incidencias abiertas de validación general y las razones por las que las aceptadas o postergadas no bloquean. Acreditar las correcciones mediante los resultados vigentes de los controles afectados, sin registrar su historial.

### Aprovechamiento de evaluaciones anteriores

Consultar las investigaciones, evaluaciones, decisiones y evidencia pertinentes del desarrollo y de releases anteriores, versionadas o no. Orientar la búsqueda por el delta, las superficies y los requisitos del release; comprobar la suficiencia y vigencia de lo disponible e investigar únicamente lo no suficientemente resuelto o acreditado.

Reutilizar y actualizar los inventarios y evaluaciones previos según corresponda. El inventario del release debe ser completo y vigente, no un delta ni una cadena de referencias históricas. No repetir investigaciones válidas ni exigir una declaración individual de ausencia de cambios cuando la vigencia pueda acreditarse de manera proporcional.

Distinguir decisiones generales, específicas de un release y condicionadas. Mantener las decisiones anteriores, incluidos riesgos residuales aceptados, solo mientras su alcance, fundamentos y compromisos de seguimiento sigan siendo aplicables y estén satisfechos. Considerar tanto cambios internos como externos relevantes, incluidos el estado de seguridad de dependencias, condiciones de servicios, obligaciones de redistribución y seguimiento de riesgos. La ausencia de cambios en el código no acredita por sí sola la vigencia de una evaluación.

El aprovechamiento de conocimiento previo no exime de resolver los hallazgos de la revisión actual ni de ejecutar los controles obligatorios sobre el artefacto final. Ninguna decisión anterior constituye autorización para publicar el nuevo release.

### Delta y documentación

Comparar los tres documentos con una referencia común, exacta e inequívoca del release anterior. El checklist registra el delta general y cada baseline su delta especializado: cambios efectivos que condicionan materialmente las pruebas, los riesgos, la seguridad, la legalidad, el packaging, la distribución o la publicación, incluidos los cambios externos relevantes. Agruparlos a un nivel útil para la evaluación, sin reproducir los changelogs o inventarios. Mantener los tres deltas vigentes hasta el cierre del release, incorporando las diferencias materiales acreditadas tras el packaging cuando corresponda, conforme a las reglas de revalidación. Las funcionalidades postergadas sin cambios efectivos entre versiones se reflejan en el alcance o las cuestiones abiertas, cuando sean relevantes.

Los riesgos, decisiones y asuntos abiertos pertinentes a la evaluación deben quedar identificados en el registro responsable, sin repetirlos en el delta cuando ya consten en otro registro. La selectividad del delta no reduce el alcance de los inventarios ni de las comprobaciones obligatorias. Los changelogs deben describir el delta real del release, incluidos los cambios resultantes de las revisiones.

Registrar los cambios o `sin delta` de `CHANGELOG.md`, `docs/changelog_detailed.md`, `README.md`, `PRIVACY.md`, `public/info/**`, `website/public/**`, `docs/tree_folders_files.md` y demás superficies user-facing o internas afectadas. Las superficies sin cambios pueden agruparse en un único registro; la evaluación legal y de seguridad de su contenido corresponde a los baselines.

### Secuencia y condiciones de avance

El candidato es un estado exacto e invariable del producto sometido a acreditación. Identificarlo por su commit o, si hay cambios pendientes de commit, por su contenido exacto verificable respecto del commit de referencia. Identificar también los insumos no versionados relevantes, sin duplicar los datos ya registrados inequívocamente en los baselines. Un listado de archivos modificados no basta. No registrar como candidatos los estados de trabajo intermedios.

Las siguientes condiciones determinan el orden de cierre de las etapas de la Parte B. La preparación anticipada de tareas no acredita resultados ni habilita el avance.

- **Definición y preparación:** las revisiones de seguridad y legalidad pueden realizarse en cualquier orden o en paralelo. Cada una puede incorporar sus resultados una vez resueltos todos sus hallazgos, sin esperar a la otra ni dar por cerrado su gate. Si el build depende de material controlado o insumos no versionados, seguridad registra los hechos técnicos y legal acredita su clasificación, tratamiento y obligaciones pertinentes por referencia a seguridad. Después de resolver todos los hallazgos de ambas revisiones, completar los deltas y la documentación exigibles antes del freeze. Cerrar los gates previos tras comprobar su vigencia para el candidato definitivo y su documentación. Todos los controles y pruebas exigibles antes del freeze deben estar acreditados para ese mismo candidato.

- **Freeze y empaquetado:** el cierre conjunto de las etapas 1 y 2 habilita el freeze. Empaquetar únicamente desde el commit freeze exacto, verificado como correspondiente al candidato acreditado e integrado conforme al flujo Git del proyecto; nunca desde el HEAD cambiante de una rama. Comprobar que los insumos no versionados relevantes efectivamente utilizados corresponden a los evaluados. Registrar guía, comandos, commit construido y cambios de archivos o configuración de packaging, plataforma y formato, sin reproducir el delta. Referirse al baseline de seguridad para los cambios de dependencias runtime y las diferencias relevantes de contenido empaquetado, sin duplicar sus datos técnicos. Identificar por nombre y SHA-256 cada artefacto de la generación vigente, distinguiendo el conjunto destinado a publicación. Acreditar la correspondencia completa de este conjunto con la versión, plataformas, arquitecturas y formatos definidos para el release. Identificar no equivale a inspeccionar.

- **Validación:** los controles generales y los gates finales de ambos baselines deben cubrir el mismo conjunto exacto destinado a publicación. Verificar la vigencia y suficiencia de las pruebas previas para el código congelado, sin repetir su registro. Acreditar las pruebas automáticas adicionales necesarias, incluidas las que requieran el build empaquetado, y la validación manual del artefacto final.

- **Autorización:** exigir las etapas 1 a 4 acreditadas, los baselines en `PASS` y la preparación de la publicación completa (notas públicas, sitio web, descargas, milestone, roadmap/project e issues, sin duplicar datos ya registrados), incluidas las actuaciones acreditadas como preparadas para cumplir las obligaciones legales exigibles durante la publicación. No autorizar si falta un inventario exigible, una decisión justificada de riesgo residual o su seguimiento cuando corresponda; si no se cumplen las condiciones de aceptación exigibles antes de publicar; si existe un blocker de pruebas, packaging, seguridad o legalidad; si el tag previsto tiene otro destino o el existente no apunta al freeze; si el build no corresponde al freeze o no es el validado; o si los changelogs y notas públicas no representan el release real. Exigir además una decisión expresa e independiente del responsable del release, vinculada al commit freeze y a los artefactos autorizados por nombre exacto y SHA-256.

- **Publicación y cierre:** no crear el tag público ni publicar antes de registrar la autorización. Comprobar el tag, las release notes y los adjuntos antes de hacer pública la GitHub Release. Cumplir las obligaciones legales en el momento en que resulten exigibles y completar en el baseline legal su acreditación efectiva al cierre, por referencia a los registros de publicación cuando corresponda. Verificar después la publicación efectiva, incluida la correspondencia de las superficies públicas de distribución con el contenido del release acreditado antes de la autorización, y completar el cierre, registrando los resultados de GitHub Release, notas, adjuntos, sitio web, descargas, milestone, roadmap/project e issues sin duplicar información vigente.

### Cambios y revalidación coordinada

Ante cambios posteriores a una revisión, comprobar la vigencia de sus resultados y repetir los controles afectados. Si debe modificarse el candidato identificado, sustituirlo. Para sustituir el commit freeze, reabrir coordinadamente la preparación en los tres documentos y cerrar nuevamente los controles previos. Evaluar las consecuencias de los cambios de datos compartidos en los ámbitos general, de seguridad y legal.

Si cambian los insumos o condiciones de packaging, revisar los controles afectados. Si se genera otro artefacto para incorporarlo al conjunto destinado a publicación, repetir íntegramente, para el nuevo conjunto, los gates del artefacto final de ambos baselines, la validación manual aplicable y las comprobaciones automáticas del build que correspondan. La generación de artefactos que se descarten sin alterar ese conjunto no invalida por sí sola sus acreditaciones. Si cambia la selección sin generar otro artefacto, revisar las acreditaciones para el nuevo conjunto y completar todos los controles exigibles que falten. Conservar evidencia anterior solo si sigue siendo aplicable y se justifica su vigencia.

Cuando una acreditación pierde vigencia, desmarcar los controles afectados, retirar los resultados inaplicables y actualizar los veredictos en los documentos correspondientes. Reacreditar las condiciones invalidadas antes de avanzar y retirar la autorización de publicación que pierda vigencia; renovarla antes de publicar. La mera actualización de registros o la generación de otro artefacto desde el mismo candidato congelado no exige por sí sola otro freeze.

### Veredictos y mantenimiento

- `BLOCKER`: existe una condición de bloqueo conocida; prevalece sobre `PENDING`.

- `PENDING`: falta evaluación o acreditación de algún requisito, sin una condición de bloqueo conocida.

- `PASS`: todos los requisitos correspondientes están satisfechos, incluidos los controles aplicables y la no aplicabilidad acreditada cuando proceda.

Actualizar el veredicto durante todo el procedimiento. Una condición de bloqueo conocida determina `BLOCKER` aunque todavía no corresponda incorporar los resultados de la revisión; no trasladar los hallazgos al registro versionado.

Los baselines solo pueden terminar en `PASS` con sus inventarios y deltas completos, el gate previo al packaging vigente para el candidato que corresponde al commit freeze, el gate final acreditado para el conjunto exacto de artefactos de ese freeze destinado a publicación y sin blockers abiertos. Para el baseline legal, la completitud previa a la autorización comprende los requisitos e inventarios exigibles hasta esa etapa y la preparación acreditada de las obligaciones cuya ejecución corresponda a la publicación, no su cumplimiento efectivo futuro. El `PASS` de ambos baselines es requisito previo a la autorización de publicación, no una autorización por sí mismo.

El checklist solo termina en `PASS` cuando están completas las seis etapas, ambos baselines tienen veredicto `PASS`, los tres registros versionados contienen la información exigible y son coherentes entre sí, el conjunto efectivamente publicado es exactamente el validado y no queda ningún blocker abierto. Actualizar las reglas y las plantillas rectoras cuando cambie el proceso general o el modelo especializado correspondiente; conservar en los documentos de cada release la evidencia del procedimiento realmente ejecutado.

---

## Parte B. Plantilla reproducible

# Checklist operativo de release

## 1. Definición del release

- Fecha de ejecución:

- Release ID:

- Versión y fuente de verdad:

- Tag público previsto:

- Plataformas, arquitecturas y formatos objetivo:

- Referencia base exacta para comparar delta:

- Canal de publicación:

- Alcance del release (milestone, roadmap/project e issues relevantes):

- [ ] La identidad y el alcance del release están definidos, incluida la relación entre Release ID, versión y tag público.

- [ ] Los tres documentos versionados están creados en el directorio del release.

## 2. Preparación del candidato

### Código y revisiones especializadas

- [ ] La versión de `package.json` corresponde al release y `package-lock.json` está alineado cuando cambia la versión o las dependencias.

- [ ] Se han resuelto todos los hallazgos de las revisiones previas de seguridad y legalidad.

- Riesgos residuales, excepciones y cuestiones abiertas de alcance general (decisiones y seguimiento):

### Delta y documentación

- Delta general:

- [ ] El delta general recoge los cambios relevantes respecto de la referencia base.

- Cambios documentales y superficies `sin delta`:

- [ ] La documentación pertinente está actualizada y es coherente con el candidato definitivo; `CHANGELOG.md` y `docs/changelog_detailed.md` reflejan el delta real del release.

### Candidato definitivo y controles previos al freeze

- Identificación exacta del candidato definitivo:

- Pruebas automáticas previas al freeze (suites, código probado, resultados y excepciones admisibles):

- [ ] Los gates previos al packaging de ambos baselines, con sus deltas e inventarios exigibles en esta etapa, están cerrados y vigentes para el candidato definitivo, incluida su documentación.

- [ ] Las pruebas automáticas pertinentes al delta están acreditadas para el candidato definitivo identificado, sin fallos bloqueantes.

## 3. Freeze y empaquetado

- Commit freeze:

- [ ] El commit freeze está integrado conforme al flujo Git del proyecto y corresponde al candidato preparado, revisado y validado de la etapa 2.

- Generación del build (guía, comandos, commit construido y correspondencia de los insumos no versionados relevantes):

- Cambios de build y packaging:

- [ ] El build se ha generado desde el commit freeze exacto, conforme a la guía de packaging aplicable y con los insumos no versionados relevantes evaluados.

- Artefactos destinados a publicación (nombre exacto y SHA-256):

- Otros artefactos generados (nombre exacto y SHA-256):

- [ ] El conjunto generado y el conjunto destinado a publicación están identificados inequívocamente y este último corresponde íntegramente a la versión, plataformas, arquitecturas y formatos objetivo definidos para el release.

## 4. Validación del artefacto

- Pruebas automáticas adicionales del código congelado o del build empaquetado, cuando correspondan (suites, objeto probado, resultados y excepciones admisibles):

- [ ] Las pruebas automáticas previas son válidas para el código congelado y se han acreditado las comprobaciones adicionales aplicables, incluidas las que requieren el build empaquetado.

- Validación manual (artefactos, alcance de Release Smoke y regresión, resultados):

- [ ] La app empaquetada se ha ejecutado al menos una vez en modo `packaged` y el conjunto destinado a publicación ha sido sometido a la validación manual aplicable conforme a `docs/test_suite.md`, incluido Release Smoke y la regresión según el riesgo del release.

- Incidencias, riesgos residuales y excepciones vigentes de validación general (referencia, clasificación, decisión, fundamento y seguimiento):

- [ ] Las incidencias de validación general han sido clasificadas y no queda ningún blocker abierto en ese ámbito.

- [ ] Los gates finales de seguridad y legalidad están cerrados sobre el conjunto exacto destinado a publicación; ambos baselines tienen veredicto `PASS`.

## 5. Autorización de publicación

- Notas públicas y actuaciones previstas de publicación:

- [ ] Se cumplen las condiciones de autorización del checklist rector.

- Decisión expresa de autorización (responsable, fecha, decisión, commit freeze y artefactos autorizados por nombre y SHA-256):

- [ ] La publicación está expresamente autorizada para el commit freeze y el conjunto exacto validado.

## 6. Publicación y cierre

- [ ] El tag público apunta al commit freeze y se han comprobado el tag, las notas coherentes con `CHANGELOG.md` y los nombres y hashes SHA-256 de los adjuntos antes de hacer pública la GitHub Release.

- GitHub Release publicada (URL y resultado de la verificación):

- [ ] La GitHub Release publicada utiliza el tag correcto, las notas públicas comprobadas y coherentes con `CHANGELOG.md`, y exactamente los artefactos autorizados, verificados por nombre y SHA-256.

- Sitio web y rutas públicas de descarga (cambios efectivos o `sin delta`):

- [ ] Se ha verificado que las superficies públicas de distribución están actualizadas cuando corresponde y que el contenido publicado relativo al release corresponde al acreditado antes de la autorización.

- Estado final de milestone, roadmap/project e issues del release:

- [ ] El milestone, roadmap/project y los issues del release están reconciliados.

- [ ] Los registros exigibles para el cierre, incluida la acreditación del cumplimiento efectivo de las obligaciones legales de publicación, están completos y son consistentes entre sí; ambos baselines tienen veredicto `PASS` y los tres documentos versionados están guardados en el directorio del release.

- Veredicto final: `PENDING`
