# Checklist operativo de release — reglas y plantilla

## Parte A. Reglas del proceso (no reproducir en el documento versionado)

### Uso y mantenimiento

- Este checklist coordina el orden del release. Los controles específicos corresponden a `docs/releases/security_baseline.md`, `docs/releases/legal_baseline.md` y `docs/test_suite.md`; el procedimiento técnico de build, a la guía de packaging de cada plataforma.
- Crear los tres documentos versionados al iniciar la preparación del release y completarlos progresivamente con los resultados acreditados del release. El checklist se guarda en `docs/releases/<release-id>/release_checklist_<release_file_id>.md`, donde `<release_file_id>` es el identificador del release normalizado para nombre de archivo.
- Copiar únicamente la parte B, desde el encabezado `# Checklist operativo de release` hasta el final del archivo. Conservar sus encabezados y casillas. Completar los campos con datos del release y mantener pendientes los que aún no tengan evidencia. Sustituir cada indicación «Registro requerido en el documento versionado» por la evidencia concreta del inventario; no conservar esa instrucción en el registro final.
- Los tres documentos versionados deben apuntar al mismo `release-id`, al mismo `commit freeze` y al mismo conjunto de artefactos inspeccionados. No registrar datos mutables ni evidencia específica de un release en este documento rector.
- Las excepciones de un release se documentan en su registro versionado. Actualizar estas reglas y la plantilla cuando cambie el proceso base, conservando la evidencia del proceso realmente ejecutado.

### Orden y condiciones de avance

- Revisar los controles previos de seguridad y legalidad del candidato. Resolver todos los hallazgos de cada revisión antes de incorporar sus resultados al baseline versionado correspondiente. Finalizar la documentación del delta después de resolver los hallazgos de ambas revisiones. Cerrar esos gates tras comprobar su vigencia para el candidato y su documentación definitivos.
- No realizar el freeze definitivo sin cerrar la sección 3 de la plantilla. Empaquetar el candidato a publicación únicamente desde el commit freeze registrado, no desde el HEAD cambiante de una rama.
- Preparar el inventario de publicación antes de autorizarla; completarlo con los resultados efectivos después. No crear el tag público ni publicar sin cerrar las secciones 3 a 5 y registrar la autorización en la sección 6. Comprobar el tag, las notas y los adjuntos antes de hacer pública la GitHub Release. Registrar después los resultados del cierre en la sección 7.

No autorizar la publicación si ocurre cualquiera:

- `security_baseline` o `legal_baseline` del release no llegan a `PASS`.
- El tag previsto o existente no apunta al `commit freeze`, o el artefacto final no corresponde a ese commit.
- Falta algún inventario exigible antes de publicar, incluido el registro de la publicación prevista.
- Queda un riesgo residual relevante sin decisión explícita o sin el seguimiento requerido.
- El changelog y las notas públicas no representan el delta real del release.
- El build que se pretende publicar no es el mismo que fue validado.
- Existe un blocker abierto en pruebas, packaging, seguridad o legalidad.

### Cambios y revalidación

Cualquier cambio posterior a una revisión del candidato requiere verificar la vigencia de sus resultados y volver a ejecutar los controles afectados. Si se modifica el candidato versionado después del freeze, reabrir la preparación y establecer un nuevo freeze. Actualizar los registros del release no exige un nuevo freeze mientras no se modifique el candidato ni el artefacto. Si cambian las condiciones o insumos del packaging, revisar los controles afectados. Si se reempaqueta, repetir la validación manual aplicable y los gates completos del artefacto final de seguridad y legalidad. Conservar la evidencia previa solo si sigue siendo aplicable y queda justificado. Una modificación que invalide las condiciones de avance deja sin efecto la autorización de empaquetado o publicación correspondiente: se reabren los controles afectados y se renueva la autorización antes de continuar.

---

## Parte B. Plantilla reproducible

# Checklist operativo de release

## Campos mínimos del release versionado

- Fecha de ejecución: `<YYYY-MM-DD>`
- Release ID: `<release-id>`
- Commit freeze: `<sha>`
- Artefactos inspeccionados: `<artifacto-1>, <artifacto-2>`
- Hashes de artefacto: `<sha256>`
- Referencia base para comparar delta: `<release-id|commit>`
- Veredicto final: `<PASS | BLOCKER | PENDING>`

## 1. Criterio de cierre

- [ ] El baseline versionado de seguridad termina en `PASS`.
- [ ] El baseline versionado legal termina en `PASS`.
- [ ] El artefacto publicado es exactamente el artefacto inspeccionado por los tres documentos.
- [ ] El `commit freeze` corresponde al build empaquetado.

## 2. Inventarios obligatorios del release

- [ ] Identidad del release cerrada.
Registro requerido en el documento versionado: fuente de verdad de versión, tag, commit freeze, plataformas y arquitecturas objetivo, nombres exactos de artefacto, hashes, canal de publicación y relación entre release ID y tag público.

- [ ] Delta del release cerrado.
Registro requerido en el documento versionado: funcionalidades nuevas, modificadas, retiradas, corregidas o postergadas; riesgos aceptados; issues o follow-ups abiertos; y referencia exacta usada para comparar contra el release anterior.

- [ ] Inventario de build y packaging cerrado.
Registro requerido en el documento versionado: comandos usados para generar el build, archivos/configuración de packaging tocados, dependencias runtime cambiadas, diferencias relevantes de contenido empaquetado y cualquier cambio de plataforma o formato de artefacto.

- [ ] Inventario de validación cerrado.
Registro requerido en el documento versionado: suites automáticas corridas y código probado, smoke/regression manual ejecutado y hash del artefacto probado, alcance real cubierto, issues encontrados, issues aceptados y criterio por el cual no bloquean publicación.

- [ ] Inventario documental cerrado.
Registro requerido en el documento versionado: cambios o `sin delta` para `CHANGELOG.md`, `docs/changelog_detailed.md`, `README.md`, `PRIVACY.md`, `public/info/**`, `website/public/**`, `docs/tree_folders_files.md` y cualquier otra superficie user-facing o interna que el release haya tocado.

- [ ] Inventario de publicación cerrado.
Registro requerido en el documento versionado: GitHub Release, notas públicas, adjuntos, cambios en sitio web o descargas, milestone, roadmap/project y estado final de los issues del release.

## 3. Preparación antes del freeze

- [ ] Los tres documentos versionados están creados en `docs/releases/<release-id>/`.
- [ ] La versión, las plataformas y arquitecturas objetivo y la referencia de comparación están identificadas.
- [ ] El scope del release está cerrado contra milestone, roadmap y issues relevantes.
- [ ] `package.json` refleja la versión que se pretende publicar.
- [ ] `package-lock.json` está alineado con `package.json` cuando el release cambia versión o dependencias.
- [ ] Se han revisado los gates previos al packaging de seguridad y legalidad y resuelto sus hallazgos bloqueantes; los riesgos residuales admisibles tienen decisión explícita y seguimiento cuando corresponde.
- [ ] El delta y los inventarios de seguridad y legalidad revisables antes del packaging están documentados para el candidato identificado por commit o estado exacto del código.
- [ ] Si el build depende de material controlado o archivos no versionados, ese hecho queda inventariado en los baselines legal y de seguridad del release.
- [ ] `CHANGELOG.md` y `docs/changelog_detailed.md` describen el delta real del release, incluidos los cambios derivados de las revisiones.
- [ ] La documentación user-facing e interna tocada por el release está actualizada, incluyendo cualquier cambio relevante en `README.md`, `PRIVACY.md`, `public/info/**`, `website/public/**` o `docs/tree_folders_files.md`.
- [ ] Los gates previos al packaging de ambos baselines están cerrados para el candidato definitivo, incluida su documentación actualizada.
- [ ] Las pruebas automáticas relevantes para el delta se ejecutan sobre el candidato definitivo, sin fallos bloqueantes y con las excepciones admisibles documentadas.
- [ ] Está identificado el estado exacto del candidato que se va a congelar, incluidos los cambios pendientes de commit cuando existan; corresponde al código revisado y validado, con su evidencia registrada.

## 4. Freeze y build

- [ ] Existe un `commit freeze` explícito, registrado e integrado conforme al flujo Git del proyecto, que corresponde al candidato revisado y validado.
- [ ] El build se genera según la guía de packaging de la plataforma desde el `commit freeze` exacto; el commit construido está verificado y registrado.
- [ ] Cada artefacto generado queda identificado por nombre exacto y hash SHA-256.
- [ ] El release registra si hubo un solo artefacto o más de uno y cuál de ellos fue inspeccionado.

## 5. Validación del release

- [ ] La app empaquetada se ejecuta al menos una vez en modo `packaged`.
- [ ] Las pruebas automáticas correspondientes al código congelado están acreditadas, incluyendo las que requieran el build empaquetado cuando corresponda.
- [ ] La validación manual se corre contra el artefacto empaquetado usando `docs/test_suite.md`, con Release Smoke y regresión según el nivel de riesgo del release.
- [ ] Todo issue encontrado durante la validación queda clasificado como `blocker`, `aceptado para este release` o `postergado`, con referencia concreta.
- [ ] Los gates del artefacto final de ambos baselines (seguridad y legalidad) se ejecutan sobre el mismo artefacto exacto que se pretende publicar.

## 6. Autorización de publicación

- [ ] Cualquier riesgo residual aceptado queda consignado como follow-up explícito y no como texto abierto o ambiguo.
- [ ] La autorización de publicación está acreditada para el commit freeze y el conjunto exacto de artefactos inspeccionados, conforme a las condiciones del proceso.

## 7. Publicación y cierre

- [ ] El tag público apunta al `commit freeze`.
- [ ] La GitHub Release usa el mismo tag y los mismos artefactos inspeccionados, verificados por nombre y SHA-256.
- [ ] Las release notes públicas son coherentes con `CHANGELOG.md`.
- [ ] El sitio web y/o las rutas de descarga públicas se actualizan cuando el release lo requiere, o el documento versionado deja constancia explícita de `sin delta`.
- [ ] Milestone, roadmap/project e issues del release quedan reconciliados al cerrar la publicación.
- [ ] Los tres documentos versionados del release quedan guardados en `docs/releases/<release-id>/`.

## 8. Cierre del veredicto

El release queda en `PASS` únicamente cuando:

- Los tres documentos versionados están completos y consistentes entre sí.
- El mismo conjunto de artefactos fue validado por release, legal y seguridad.
- No queda ningún blocker abierto para publicación.
- La autorización de publicación, la publicación y el cierre (secciones 6 y 7) están completados.

El veredicto permanece en `PENDING` mientras falte algún requisito de cierre, o en `BLOCKER` si existe un bloqueante abierto.
