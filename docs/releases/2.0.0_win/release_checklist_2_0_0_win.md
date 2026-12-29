# Checklist operativo de release

## Campos mínimos del release versionado

- Fecha de ejecución: `2026-12-27`
- Release ID: `v2.0.0`
- Commit freeze: Pendiente de cierre definitivo (candidato examinado: `bfb0cd51b2be0a2a4937728c2e7808fb1a504707`)
- Artefactos inspeccionados: `toT-2.0.0-win-x64.zip` (candidato examinado)
- Hashes de artefacto: `01AF1CFF164742D0336348F5F8F956C10CA0A968DC1709F53B6EB7ADBDC9A84C` (candidato examinado)
- Referencia base para comparar delta: `v1.5.0|a4ae6c1985403a3024ab9328299193dc531e1720`
- Veredicto final: `PENDING`

El commit y el ZIP registrados corresponden al candidato ya construido e inspeccionado parcialmente. Las comprobaciones de ese candidato se conservan como evidencia; su freeze y su artefacto no se consideran definitivos mientras permanezca abierta la preparación de la sección 3. La evidencia deberá confirmarse o revalidarse según los cambios que se introduzcan.

## 1. Criterio de cierre

- [ ] El baseline versionado de seguridad termina en `PASS`.
- [ ] El baseline versionado legal termina en `PASS`.
- [ ] El artefacto publicado es exactamente el artefacto inspeccionado por los tres documentos.
- [ ] El `commit freeze` corresponde al build empaquetado.

## 2. Inventarios obligatorios del release

- [ ] Identidad del release cerrada.
  - Versión `2.0.0` desde `package.json`; Release ID y tag previsto `v2.0.0`.
  - Plataforma objetivo: Windows x64. Canal de publicación: GitHub Releases.
  - Se generó un único artefacto, identificado por commit, nombre y SHA-256 en los campos iniciales.
  - Pendiente de confirmar la identidad definitiva del release tras cerrar la preparación.

- [ ] Delta del release cerrado.
  Pendiente de completar el delta respecto de `v1.5.0|a4ae6c1985403a3024ab9328299193dc531e1720`, incluidas las decisiones derivadas de la revisión de seguridad y legalidad.

- [ ] Inventario de build y packaging cerrado.
  - Build generado desde un clon limpio, con `HEAD` verificado en el commit del candidato examinado y `git status --short` sin cambios antes de la preparación del build.
  - Entorno de empaquetado: Windows x64, Node.js `26.15.1`, npm `12.2.3` y bsdtar `3.8.9`.
  - Electron `45.8.2` y electron-builder `26.18.1`.
  - Instalación mediante `npm ci --strict-allow-scripts`.
  - Empaquetado mediante `npm run dist:win`, completado con código de salida `0`.
  - Artefacto ZIP portable sin firma de código.
  - Presencia verificada de `INSTALL.txt`, `toT.exe` y `resources/app.asar`.
  - Inclusión verificada de `electron/assets/ocr_google_drive/credentials.json` en `app.asar`.
  - Presencia verificada de `sharp-win32-x64-0.35.6.node`, `libvips-42.dll` y `libvips-cpp-8.18.8.dll` en `app.asar.unpacked`.
  - Pendiente de completar el delta de packaging, dependencias runtime y contenido redistribuido respecto de `v1.5.0`.
  - El inventario deberá confirmarse para el build definitivo.

- [ ] Inventario de validación cerrado.
  Controles del candidato examinado:

  - Pruebas unitarias: 1892 pruebas, 1888 aprobadas, 4 omitidas y 0 fallidas.
  - Pruebas smoke automatizadas: 49 aprobadas de 49.
  - ESLint: 0 errores y 21 warnings `no-unused-vars`, todos en `electron/text_extraction_platform/vendor/openjpeg_wasm_runtime.bundle.js`; código de salida `0`.
  - `git diff --check` y `git diff --cached --check` sin incidencias.
  - `npm audit --omit=dev`: 0 vulnerabilidades.
  - Auditoría del árbol completo durante `npm ci`: 11 vulnerabilidades (6 moderadas y 5 altas), pendientes de evaluación en el baseline de seguridad.
  - Ejecución de la aplicación empaquetada: apertura, comprobación de versión y cierre correctos.
  - El HEAD registrado antes del commit documental de preparación era `462242665852b4b91022d786ca4aa381ea33853f`. El commit `bfb0cd51b2be0a2a4937728c2e7808fb1a504707` añadió cambios únicamente a `CHANGELOG.md` y `docs/changelog_detailed.md`.
  - Validación manual del ZIP identificado: se confirmaron resultados satisfactorios en las comprobaciones ejecutadas. Se verificó el inicio con un perfil aislado, la selección del español y la persistencia del idioma tras reiniciar. Pendiente consolidar los casos exactos y su alcance.
  - Pendiente completar los baselines de seguridad y legalidad y acreditar el inventario de validación del candidato definitivo.

- [ ] Inventario documental cerrado.
  La revisión documental del candidato anterior se dio por completada. Pendiente registrar el delta documental por superficie y actualizar, si corresponde, la documentación y los changelogs tras resolver los hallazgos de seguridad y legalidad. El estado definitivo de los changelogs, incluida su fecha de publicación, permanece pendiente.

- [ ] Inventario de publicación cerrado.
  - Tag previsto: `v2.0.0`. Pendientes su creación y verificación, las notas públicas, los adjuntos definitivos, la publicación de la GitHub Release y la actualización del sitio web y/o rutas de descarga que corresponda.
  - El milestone 21, anteriormente identificado como 1.6.0, fue renombrado a 2.0.0; el Project fue actualizado.
  - Pendiente la conciliación final del milestone, roadmap/project e issues del release.

## 3. Preparación antes del freeze

- [ ] Los tres documentos versionados están creados en `docs/releases/2.0.0_win/`.
- [x] La versión, las plataformas y arquitecturas objetivo y la referencia de comparación están identificadas.
- [ ] El scope del release está cerrado contra milestone, roadmap y issues relevantes.
- [x] `package.json` refleja la versión que se pretende publicar.
- [x] `package-lock.json` está alineado con `package.json` cuando el release cambia versión o dependencias.
- [ ] El delta y los inventarios de seguridad y legalidad revisables antes del packaging están documentados para el candidato identificado por commit o estado exacto del código.
- [ ] Si el build depende de material controlado o archivos no versionados, ese hecho queda inventariado en los baselines legal y de seguridad del release.
- [ ] Se han revisado los gates previos al packaging de seguridad y legalidad y resuelto sus hallazgos bloqueantes; los riesgos residuales admisibles tienen decisión explícita y seguimiento cuando corresponde.
- [ ] `CHANGELOG.md` y `docs/changelog_detailed.md` describen el delta real del release, incluidos los cambios derivados de las revisiones.
- [ ] La documentación user-facing e interna tocada por el release está actualizada, incluyendo cualquier cambio relevante en `README.md`, `PRIVACY.md`, `public/info/**`, `website/public/**` o `docs/tree_folders_files.md`.
- [ ] Los gates previos al packaging de ambos baselines están cerrados para el candidato definitivo, incluida su documentación actualizada.
- [ ] Las pruebas automáticas relevantes para el delta se ejecutan sobre el candidato definitivo, sin fallos bloqueantes y con las excepciones admisibles documentadas.
- [ ] Está identificado el estado exacto del candidato que se va a congelar, incluidos los cambios pendientes de commit cuando existan; corresponde al código revisado y validado, con su evidencia registrada.

El checklist y el baseline de seguridad versionados están creados; el baseline legal está pendiente. La revisión de seguridad del candidato examinado continúa abierta.

## 4. Freeze y build

- [ ] Existe un `commit freeze` explícito, registrado e integrado conforme al flujo Git del proyecto, que corresponde al candidato revisado y validado.
- [ ] El build se genera según la guía de packaging de la plataforma desde el `commit freeze` exacto; el commit construido está verificado y registrado.
- [ ] Cada artefacto generado queda identificado por nombre exacto y hash SHA-256.
- [ ] El release registra si hubo un solo artefacto o más de uno y cuál de ellos fue inspeccionado.

Se registró el freeze anterior, se realizó el merge y se generó el ZIP desde ese commit exacto. La identidad y el inventario de build conservan la evidencia; el freeze definitivo permanece pendiente.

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
- [ ] Los tres documentos versionados del release quedan guardados en `docs/releases/2.0.0_win/`.

## 8. Cierre del veredicto

El release queda en `PASS` únicamente cuando:

- Los tres documentos versionados están completos y consistentes entre sí.
- El mismo conjunto de artefactos fue validado por release, legal y seguridad.
- No queda ningún blocker abierto para publicación.
- La autorización de publicación, la publicación y el cierre (secciones 6 y 7) están completados.

El veredicto permanece en `PENDING` mientras falte algún requisito de cierre, o en `BLOCKER` si existe un bloqueante abierto.
