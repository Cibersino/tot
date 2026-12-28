# App-level Manual Test Suite (Release Smoke + Regression)

**Purpose:** Provide a single, stable, app-level manual test suite to run:
- **Before every release** (fast “Release smoke” subset).
- **After high-risk refactors** (full regression).

**Scope coverage (app-level):**
- Startup + first-run language selection
- Text extraction from file picker + multi-select + drag/drop
- PDF inspect/options flow (`All pages` vs contiguous `Page range`) + single-file heavy-PDF OCR guardrails
- Native extraction routes (`txt`, `md`, `html`, `docx`, `epub`, PDF text layer)
- Google-backed extraction routes (`rtf`, `odt`, OCR-capable images including `.jp2`, PDFs requiring OCR), including OCR activation/disconnect
- Text extraction route choice, batch planning/final report, per-unit auto snapshots, shared unit-tag prompt reuse, generated-PDF retain/reveal path, processing progress, processing lock, and abort flow
- Clipboard overwrite/append (including repetition by input N), empty text, automatic count/time calculation
- Counting mode (simple/precise) + consistency
- Presets CRUD + defaults restore + persistence
- Quick calculator window (launcher, derivation, inline validation, target switching, live i18n/number-format refresh)
- Manual editor window (open/edit/apply semantics, spellcheck, text-size controls, editor-only zoom shortcuts)
- Text snapshot feature (save, load, editable tag catalog, persistence)
- Reading speed test (pool filters, guided session, optional questions modal, preset handoff, pool reset/persistence)
- Reading speed test pool acquisition/import (Google Drive link, `.json`/`.zip` import, duplicate handling, picker-state persistence)
- Task editor window (task lists, library, links, column widths, window geometry).
- Stopwatch (velocity) + floating window behavior (unfocused app)
- Menu actions: Guide/Instructions/FAQ/About (+ link routing)
- Persistence sanity (settings/current_text/editor_state)
- i18n: language switching + number formatting consistency
- Updater check (manual)

---

## 0) Definitions

- **Release smoke:** 5–15 minutes, minimum confidence gate for publishing.
- **Full regression:** 45–90 minutes, end-to-end validation across all primary windows/flows.

### 0.1 Automated coverage status

This document remains the **manual** app-level source of truth.

The automated suites do **not** replace the release smoke or full regression flows in this document. They cover focused unit/renderer contracts and several local Electron smoke paths, including normal startup and injected startup failures. Their evidence is limited to the behavior exercised by each harness.

Ownership for test-related docs:

* `docs/test_suite.md` owns manual release smoke/regression expectations and the high-level statement of automated coverage and gaps.
* `test/README.md` owns automated test layout and runner entrypoints.
* `tools_local/coding_rules/automated_test_policy.md` owns test design policy and rules for production-code changes made in support of testing.

Update this document when a change affects:

* manual release validation scope
* documented automated coverage claims or limitations
* the documented boundary between manual coverage and automated coverage

Do not update this document for routine test implementation changes unless those documented claims change.

Current automated coverage maps back to this manual suite roughly as follows:

* `test/unit/shared/combobox.test.js`
  * covers the production `RendererCombobox` contract in `select` and `editable` modes: ARIA/open state, value and action activation, pointer-hover active state, disabled options, one-open behavior, outside click, keyboard navigation/type-ahead, committed-text restoration, updates, focus, and destruction
  * supports the shared selector behavior exercised by `SM-07`, `SM-07A`, `SM-10A`, `SM-13`, `REG-PRESETS`, `REG-CALCULATOR`, `REG-IMPORT-08C`, and `REG-SNAPSHOTS`
* `test/unit/shared/language_window.test.js`
  * covers fixed-bilingual markup/status ownership, search normalization and catalog terms, ID filtering, selectable order, canonical-ID activation, first-run empty selection, persisted selection vs roving focus, keyboard activation, required-catalog failure, report-before-close ordering, and selection failure followed by a successful retry
  * supports parts of `REG-FR-01` and `REG-I18N-01`; it does not replace the documented screen-reader or real-window checks
* `electron/settings.js`
  * supports parts of `REG-PERSIST`
  * supports parts of `REG-I18N`
  * supports parts of `REG-EDITOR`
* `test/unit/electron/fs_storage.test.js`
  * covers JSON read-status classification and strict storage operations relevant to initial settings admission
  * supports parts of `REG-PERSIST` and `EDGE-03`
* `test/unit/electron/settings.test.js`
  * covers initial settings admission/rejection, startup backup and strict-write behavior, exact declared IDs, independent preference scopes, and graph-derived number-format defaults
  * supports parts of `REG-MODE-01`
  * supports parts of `REG-MODE-02`
  * supports parts of `REG-PRESETS-07`
  * supports parts of `REG-PERSIST-01`
  * supports parts of `REG-PERSIST-02`
  * supports the narrow current-language read used by `REG-FR-01` and `REG-I18N-01`
  * supports the settings-admission checks in `EDGE-03`
* `test/unit/electron/language_preload.test.js`
  * covers the Language Window's narrow available/current-language reads and exact trimmed application-ID forwarding
  * supports parts of `REG-FR-01` and `REG-I18N-01`
* `test/unit/electron/preload.test.js`
  * supports parts of `SM-07A`
  * supports parts of `REG-CALCULATOR-01`
* `test/unit/electron/text_time_calculator_preload.test.js`
  * supports parts of `REG-CALCULATOR-01`
  * supports parts of `REG-I18N-02`
* `test/unit/shared/stopwatch_time_core.test.js`
  * supports parts of `REG-CALCULATOR-02`
  * supports parts of `REG-CALCULATOR-03`
  * supports parts of `REG-CRONO-01`
* `test/unit/electron/stopwatch_main.test.js` and `test/unit/electron/main_startup_order.test.js`
  * exercise stopwatch state transitions, interval cleanup and main IPC wiring with controlled timers and simulated windows
  * support parts of `REG-CRONO-01`; they do not verify native window delivery or Reading Test timing
* `test/unit/shared/text_time_calculator_core.test.js`
  * supports parts of `SM-07A`
  * supports parts of `REG-CALCULATOR-02`
  * supports parts of `REG-CALCULATOR-03`
* `test/unit/shared/text_time_calculator_launcher.test.js`
  * supports parts of `SM-07A`
  * supports parts of `REG-CALCULATOR-01`
* `test/unit/shared/text_time_calculator.test.js`
  * supports parts of `SM-07A`
  * supports parts of `REG-CALCULATOR-01`
  * supports parts of `REG-CALCULATOR-02`
  * supports parts of `REG-CALCULATOR-03`
  * supports parts of `REG-I18N-02`
* `electron/spellcheck.js`
  * supports parts of `REG-EDITOR`
  * supports parts of `REG-I18N`
  * supports parts of `REG-PERSIST`
* `test/unit/shared/editor_find_replace_core.test.js`
  * supports parts of `REG-EDITOR-05C`
  * supports parts of `REG-EDITOR-05D`
* `test/unit/shared/editor_find_renderer.test.js`
  * supports parts of `REG-EDITOR-05`
  * supports parts of `REG-EDITOR-05B`
  * supports parts of `REG-EDITOR-05C`
  * supports parts of `REG-EDITOR-05D`
* `test/unit/shared/editor_engine_commit_policy.test.js`
  * supports parts of `REG-EDITOR-05D`
* `test/unit/electron/editor_find_main.test.js`
  * supports parts of `REG-EDITOR-05A`
  * supports parts of `REG-EDITOR-05C`
  * supports parts of `REG-EDITOR-05D`
* `test/unit/electron/editor_find_preload.test.js`
  * checks Find listener delivery, validation, and teardown in a preload harness; it does not verify Electron window delivery
* `test/unit/electron/preset_preload.test.js`
  * checks synchronous cached init delivery, live listener isolation and teardown in a preload harness; it does not verify Electron window delivery
* `test/smoke/electron_launch_smoke.test.js`
  * supports a minimal real-renderer startup slice of `SM-01`
  * supports parts of `REG-PERSIST` by asserting startup tolerates the current persisted-settings schema
* `test/smoke/main_entry_failure.test.js`
  * checks the protected Main entry response to injected synchronous load failures, including termination when the notice succeeds or fails
  * checks that a launch denied profile ownership exits before evaluating Main
  * supports the startup failure boundary relevant to `SM-01`
* `test/smoke/main_startup_failure.test.js`
  * exercises Main startup admission, managed termination, first-run fallback persistence/continuation, and renderer-startup event authorization through an Electron-process probe with simulated windows, dialogs, and renderer IPC
  * supports parts of `SM-01`, `REG-FR-03`, `REG-PERSIST`, and `EDGE-03`
* `test/unit/electron/application_termination.test.js` and `test/unit/electron/application_termination_renderer_bridge.test.js`
  * exercise focused coordination and renderer communication contracts using simulated dependencies; native window behavior still requires manual verification (`REG-LIFECYCLE-01`)
* `electron/text_extraction_platform/text_extraction_supported_formats.js`
  * supports parts of `SM-09`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT/EXTRACT`
* `electron/text_extraction_platform/ocr_image_normalization.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `electron/text_extraction_platform/ocr_jp2_normalization.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `electron/text_extraction_platform/epub_text_extraction.js`
  * supports parts of `SM-09`
  * supports parts of `REG-IMPORT/EXTRACT`
* `electron/text_extraction_platform/text_extraction_pdf_selection_pipeline.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-05`
  * supports parts of `REG-IMPORT-06A`
  * supports parts of `REG-IMPORT-08A`
  * supports parts of `REG-IMPORT-09`
* `electron/text_extraction_platform/text_extraction_prepare_execute_core.js`
  * supports parts of `SM-09`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/electron/text_extraction_prepare_execute_core.test.js`
  * supports parts of `SM-10`
  * supports parts of `SM-10B`
  * supports parts of `REG-IMPORT/EXTRACT`
  * supports parts of `REG-OCR`
* `test/unit/electron/epub_text_extraction.test.js`
  * supports parts of `SM-09`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/electron/native_extraction_route.test.js`
  * supports parts of `SM-09`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/electron/text_extraction_prepare_ipc.test.js`
  * supports parts of `REG-IMPORT-06A`
  * supports parts of `REG-IMPORT-08B`
  * supports parts of `REG-IMPORT-08C`
* `electron/text_extraction_platform/text_extraction_heavy_pdf_split_core.js`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/electron/text_extraction_heavy_pdf_split_core.test.js`
  * supports parts of `SM-10B`
  * supports parts of `REG-IMPORT-08B`
  * supports parts of `REG-IMPORT-08C`
* `public/js/lib/snapshot_tag_catalog.js`
  * supports parts of `SM-13`
  * supports parts of `REG-SNAPSHOTS-01`
  * supports parts of `REG-SNAPSHOTS-02`
  * supports parts of `REG-SNAPSHOTS-04`
* `electron/snapshot_tag_settings.js`
  * supports parts of `SM-13`
  * supports parts of `REG-PERSIST-03B`
  * supports parts of `REG-SNAPSHOTS-02`
* `electron/current_text_snapshots_main.js`
  * supports parts of `SM-13`
  * supports parts of `REG-PERSIST-03`
  * supports parts of `REG-SNAPSHOTS-04`
* `test/unit/electron/fs_storage.test.js`
  * supports parts of `REG-PERSIST`
* `test/unit/electron/current_text_snapshots_main.test.js`
  * supports parts of `SM-13`
  * supports parts of `REG-IMPORT-08D`
  * supports parts of `REG-PERSIST-03A`
  * supports parts of `REG-SNAPSHOTS-04`
* `test/unit/shared/snapshot_tag_catalog.test.js`
  * supports parts of `REG-SNAPSHOTS-01`
  * supports parts of `REG-SNAPSHOTS-02`
  * supports parts of `REG-SNAPSHOTS-04`
* `test/unit/shared/snapshot_save_tags_modal.test.js`
  * supports parts of `SM-13`
  * supports parts of `REG-SNAPSHOTS-01`
  * supports parts of `REG-SNAPSHOTS-02`
* `test/unit/electron/snapshot_tag_settings.test.js`
  * supports parts of `REG-PERSIST-03B`
  * supports parts of `REG-SNAPSHOTS-02`
  * checks startup rejection of invalid snapshot-tag preferences without rewriting the rejected file (`EDGE-03`)
* `test/unit/shared/notify.test.js`
  * supports parts of `REG-SNAPSHOTS-02`
* `test/unit/shared/text_extraction_status_ui.test.js`
  * supports parts of `SM-09`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/shared/text_extraction_entry.test.js`
  * supports parts of `SM-10B`
  * supports parts of `REG-IMPORT-08B`
  * supports parts of `REG-OCR`
* `test/unit/shared/text_extraction_batch_flow.test.js`
  * supports parts of `SM-10A`
  * supports parts of `REG-IMPORT-01A`
  * supports parts of `REG-IMPORT-02A`
  * supports parts of `REG-IMPORT-08C`
  * supports parts of `REG-IMPORT-08D`
  * supports parts of `REG-SNAPSHOTS-03`
* `test/unit/shared/text_extraction_batch_planning_modal.test.js`
  * supports parts of `REG-IMPORT-08C`
* `test/unit/shared/text_extraction_batch_final_modal.test.js`
  * supports parts of `REG-IMPORT-08D`
* `test/unit/shared/text_extraction_single_file_heavy_pdf_modal.test.js`
  * supports parts of `SM-10B`
  * supports parts of `REG-IMPORT-08B`
* `test/unit/electron/text_extraction_preconditions_ipc.test.js`
  * supports parts of `REG-IMPORT-04`
* `test/unit/electron/native_pdf_selectable_text_probe.test.js`
  * supports parts of `REG-IMPORT-06`
  * supports parts of `REG-IMPORT-07`
* `test/unit/electron/text_extraction_generated_pdf_reveal_ipc.test.js`
  * supports parts of `REG-IMPORT-08A`
* `electron/text_extraction_platform/text_extraction_prepared_store.js`
  * supports parts of `REG-IMPORT/EXTRACT`
* `test/unit/electron/ocr_google_drive_token_storage.test.js`
  * uses synthetic credentials and scratch files to check async storage, provider policy, atomic replacement, rotation, cancellation, and setup failure classification
* `electron/text_extraction_platform/ocr_google_drive_provider_failure.js`
  * supports parts of `REG-OCR`
* `electron/text_extraction_platform/ocr_google_drive_provider_failure_classification.js`
  * supports parts of `REG-OCR`
* `test/unit/electron/ocr_google_drive_provider_failure_classification.test.js` and `test/unit/shared/text_extraction_ocr_refresh_recovery.test.js`
  * exercise the string-valued OAuth `invalid_grant` response, distinguish it from other HTTP 400 failures, and verify authentication classification and recovery disclosure in individual and mixed batch extraction through a controlled transport; the saved synthetic token remains unchanged when disclosure is declined
  * support `REG-OCR-04A`; they do not revoke a live Google authorization or verify a successful live sign-in
* `electron/text_extraction_platform/ocr_google_drive_route.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `test/unit/electron/ocr_image_normalization.test.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `test/unit/electron/ocr_jp2_normalization.test.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `test/unit/electron/ocr_google_drive_route.test.js`
  * supports parts of `SM-10`
  * supports parts of `REG-IMPORT-07`
  * supports parts of `REG-OCR`
* `test/unit/electron/link_openers.test.js`
  * supports parts of `REG-MENU-03`
* `test/unit/electron/tasks_main_task_list_save.test.js`
  * supports parts of `REG-TASKS-02`
  * supports parts of `REG-TASKS-04`
  * supports parts of `REG-PERSIST-04`
* `test/unit/electron/tasks_main_column_layout.test.js`
  * covers the strict Task Editor column-layout persistence contract
  * supports parts of `REG-TASKS-05`
  * supports parts of `REG-PERSIST-04`
* `test/unit/shared/task_editor_column_layout.test.js`
  * covers responsive width calculation, divider constraints/cancellation, and save-queue ordering
  * supports parts of `REG-TASKS-05`
* `test/unit/electron/reading_test_pool.test.js`
  * supports parts of `SM-15`
  * supports parts of `REG-READING-TEST-06`
  * supports parts of `REG-PERSIST-06`
* `test/unit/electron/reading_test_pool_import.test.js`
  * supports parts of `SM-15`
  * supports parts of `REG-READING-TEST-07`
  * supports parts of `REG-PERSIST-07`
* `test/unit/electron/reading_test_session.test.js`
  * supports parts of `SM-14`
  * supports parts of `REG-READING-TEST-01`
  * supports parts of `REG-READING-TEST-02`
  * covers completion with and without questions, unchanged Main WPM/selection, and preset opening failure at the session-controller boundary
  * supports parts of `REG-READING-TEST-06`
* `test/unit/electron/reading_test_session_flow.test.js`
  * supports parts of `REG-READING-TEST-03`

Important limitations:

* local Electron smoke coverage includes the normal launch and injected Main-entry/startup-failure paths, but it does not replace the manual smoke steps in this document; failure probes simulate `BrowserWindow`, menu, native dialogs, and renderer IPC, so they do not demonstrate actual native-dialog presentation or full Chromium-renderer failure delivery;
* the editor still has no renderer/UI automation for the spellcheck checkbox, text-size controls, editor-only zoom shortcuts, narrow-width bottom-bar layout, underline rendering, live cross-language spellcheck behavior, find/replace window shortcut routing, focus routing between query and replace fields, visible re-sync after refocusing Find, and single-step undo behavior for Replace / Replace All;
* the quick calculator now has contract-style automation for launcher wiring, preload surfaces, shared stopwatch/calculation rules, renderer invalid-state behavior, and live language/number-format refresh, but real BrowserWindow creation/focus/reuse behavior, launcher placement in the main `RESULTS` area, and native layout/scroll verification are still primarily validated through the manual suite;
* reading-test automation covers pool, entry, session-state and selected completion contracts; real modal interaction, guided session windows, stopwatch handoff, comprehension UI, and the cross-window preset workflow are still primarily validated through the manual suite;
* OCR network/provider behavior is still primarily validated through the manual suite, even though JP2 normalization, OCR route contracts, and the single-file oversized-image alert path now have unit coverage;
* even with contract-style unit coverage for the batch planner/final report, single-file heavy-PDF modal, and status-bar progress text, the integrated picker/drag-drop entrypoints, PDF options modal, route-choice modal, apply modal reveal path, batch execution handoff, and real window/focus behavior are still primarily validated through the manual suite;
* the editable snapshot-tag catalog now has contract coverage for catalog derivation, renderer modal behavior, permissive snapshot save/load validation, and the shared combobox keyboard/focus contract, but native save/load dialogs, integrated visual placement, and the full cross-window batch-tag flow are still primarily validated through the manual suite;
* packaged-build behaviors in this document are still manual-only.

---

## 1) Preconditions / Test Environments

### 1.1 Supported environments (minimum)

- OS: Windows 10/11.
- Build: Prefer **packaged ZIP build** for “Release smoke”.
  - Dev mode is acceptable for most UI flows, but **some doc-opening behaviors differ** (see 1.3).

### 1.2 Required conditions

- Clipboard access available (to test overwrite/append).
- A local sample-file set available for text extraction:
  - native samples: `txt`, `md`, `html`, `docx`, `epub`, PDF with selectable text
  - Google-backed document samples: `rtf`, `odt`
  - OCR samples: at least one image (`jpg`/`jpeg`/`png`/`webp`/`bmp`/`tif`/`tiff`/`jp2`) and one scanned PDF without detectable embedded text
- Network access available for updater check (GitHub API), OCR activation/runtime checks, and first-time Electron spellchecker dictionary downloads on Windows/Linux.

### 1.3 Dev vs packaged caveats (important)

- `open-app-doc` behavior differs in dev for some documents:
  - Electron/Chromium license docs are explicitly “not available in dev” per policy; validate those in packaged build.
- Updater check depends on `app.getVersion()` and GitHub latest release tag; packaged build gives the most realistic signal.

---

## 2) Test State Variants (must support both)

You must run tests under both:
1) **Clean first-run** (no config present)
2) **Existing user state** (config present)

### 2.1 Where user state lives

Config is stored under Electron `app.getPath('userData')/config` and includes:
- `user_settings.json` (`language`, `modeConteo`, preset selection buckets, etc.)
- `snapshot_tags.json` (editable snapshot-tag catalog preferences: custom tags, hidden defaults, visible order)
- `current_text.json`
- `editor_state.json` (window geometry/maximization plus `spellcheckEnabled` and `editorFontSizePx`)
- `task_editor_state.json` (Task Editor geometry/maximization and utility column widths)
- `text_extraction_state.json` (last picker directory)
- `presets_defaults/*.json` (runtime defaults copies)
- `saved_current_texts/*.json` (saved text snapshots)
  - `saved_current_texts/reading_speed_test_pool/*.json` (runtime reading-test pool content files; optional `readingTest`, no inline usage state)
- `reading_test_pool_state.json` (external reading-test pool state: `showBundledEntries`, `used` rows, and managed bundled starter hashes)
- `reading_test_pool_import_state.json` (last picker directory for reading-test pool import)
- `ocr_google_drive/token.json` (encrypted local OCR sign-in state after activation). The client configuration is read directly from `electron/assets/ocr_google_drive/credentials.json` in the app resources.
- `tasks/` (created on first use of the task editor)
  - `tasks/lists/*.json` (saved task lists)
  - `tasks/library.json` (task row library)
  - `tasks/allowed_hosts.json` (allowlist for https link opening)

**Windows example (typical):**
`%APPDATA%\@cibersino\tot\config\...`

### 2.2 How to force Clean first-run

1. Fully close the app.
2. Rename or delete the `config/` directory described above.
3. Launch the app.

Expected: language selection path should be reachable on first run (see FR-01).

### 2.3 How to launch independent profiles (Windows, dev mode)

To test a clean first run without changing existing user state, or to run independent instances concurrently:

1. Keep the normal instance open if the test requires it.
2. Open a separate PowerShell terminal at the repository root and launch toT with an explicit user-data directory:

   ```powershell
   npm start -- "--user-data-dir=$env:TEMP\toT-ocr-test"
   ```

3. Verify that a separate instance opens. With a previously unused directory, it should show first-run language selection.

Use a different, unused directory for each additional clean profile. Reuse the same directory on subsequent launches when testing persistence. Launches using the same effective profile are subject to the single-instance lock.

This procedure keeps the normal profile untouched by local test-state changes. Close the test instance before removing its disposable directory; do not remove the normal profile. Local profile isolation does not isolate remote Google OAuth authorizations (see [REG-OCR](#reg-ocr--activation-disconnect-and-ocr-specific-outcomes)).

---

## 3) Test Data (use consistent inputs)

Use the following test text(s) for repeatability.

### 3.1 Small text (multiline + punctuation)

```
¡!
Buen día niñ@s.
Esto es una prueba: 1,234.56 — ¿funciona?
👨‍👩‍👧‍👦 👨‍👩‍👧 👨‍👩 👨 . . . . . . . ... ///   
```

### 3.2 Large text (edge-case only)

Any text large enough to stress editor limits and truncation messaging (see Edge cases).

### 3.3 Text extraction sample files

Prepare a small local sample set whose expected text is known ahead of time:
- Native text docs:
  - `sample.txt`
  - `sample.md`
  - `sample.html`
  - `sample.docx`
  - `sample.epub`
- Google-backed document samples:
  - `sample.rtf`
  - `sample.odt`
- PDFs:
  - `sample_selectable.pdf` (contains embedded text expected to be detected by the native PDF probe and enough pages to test `All pages` vs contiguous `Page range`)
  - `sample_scanned.pdf` (image/scanned PDF; no usable text layer and enough pages to test OCR on a selected range)
  - optional: `sample_mixed.pdf` (small PDF with one page containing detectable embedded text and another whose text is represented only as an image, to verify page-range-aware route triage)
  - `sample_heavy_full.pdf` (PDF above the current OCR provider limit of `50 MB`, with enough pages to trigger the heavy-PDF split planner from the single-file OCR flow)
  - optional: `sample_heavy_range.pdf` or a known large range inside `sample_heavy_full.pdf` whose generated subset also exceeds `50 MB`, to test the post-subset heavy-PDF recovery modal
- OCR images:
  - at least one of `sample.jpg`, `sample.png`, `sample.webp`, `sample.bmp`, `sample.tif`, `sample.tiff`, or `sample.jp2`
  - optional: one OCR-capable image sample whose effective Google OCR upload file is known to be at or above `10 MB`
- Batch sets:
  - at least one folder containing two or more supported files that can be selected together from the picker
  - preferably one mixed set such as `sample.txt` + `sample_selectable.pdf`, and one set that includes a heavy PDF when available

Recommended content for the text-like samples:
- reuse the “Small text” content from 3.1 so count/preview expectations are easy to compare
- for PDF/image OCR samples, use content that is visibly legible and easy to recognize after extraction

### 3.4 Optional snapshot-tag fixtures

Prepare these only if you plan to run the deeper snapshot-tag compatibility checks:
- `snapshot_non_catalog_language.json`
  - `{"type":"text snapshot","meta":{"savedAt":"2026-08-03T00:00:00.000Z","savedWith":"toT (totapp.org)"},"text":"Fixture text","tags":{"language":["es-cl","fr-CA"]}}`
- `snapshot_unknown_custom_tag.json`
  - `{"type":"text snapshot","meta":{"savedAt":"2026-08-03T00:00:00.000Z","savedWith":"toT (totapp.org)"},"text":"Fixture text","tags":{"type":["custom:type:short-story","custom:type:essay"]}}`

Notes:
- the second fixture is most useful when `custom:type:short-story` is not currently visible in the editable catalog;
- both fixtures should still be stored under `config/saved_current_texts/` so they can be loaded through the normal snapshot picker path.

### 3.5 Reading speed test pool data

Prefer the seeded runtime pool under:
- `config/saved_current_texts/reading_speed_test_pool/`

Us as starter pool:
- two entries with comprehension questions
- two speed-only entries without questions

This is enough to validate:
- normal entry/filter behavior
- questions-modal insertion
- speed-only completion path
- pool exhaustion + reset

---

## 4) Release Smoke (5–15 minutes)

Record each test as Pass/Fail. If Fail, file an issue and reference it in the run log.

### SM-01 Startup + main window ready
**Goal:** app opens and main UI is usable.
1. Launch the app.
2. Confirm main window shows text preview + results section + stopwatch section.

**Expected:**
- No blocking modal/errors.
- Main controls exist (Overwrite/Append, Editor, Trash, Load/Save snapshots, Precise toggle, Presets controls, Quick calculator, Stopwatch controls).

### SM-02 First-run language selection reachable (clean run only)
**Goal:** first-run language path is reachable and applies.
1. (Clean run) Launch app after removing config.
2. If language window appears, search/filter list and select **Español (`es`)** (or any other language available).
3. Confirm window closes and app continues.

**Expected:**
- On a genuine clean first run, the language picker appears before the main window. A missing picker is a failure of this test, not something remedied by opening Language from the menu later.
- A successful selection is applied and startup continues without crash.

### SM-03 Clipboard overwrite + automatic results
**Goal:** overwrite-from-clipboard (with repeat input) updates preview + counts + time.
1. Copy text to clipboard.
2. Set repeat input (`clipboardRepeatInput`) to `2` and click **Overwrite clipboard** (`clipboard-overwrite` SVG icon) once.
3. Observe preview and results.

**Expected:**
- Preview shows start/end of the text (or full if short).
- Words/chars/time update immediately.
- With `N=2`, one click on **Overwrite clipboard** (`clipboard-overwrite` SVG icon) writes two repeated clipboard blocks in a single overwrite.

### SM-04 Append clipboard (+ newline semantics + repeat input)
**Goal:** append-from-clipboard adds new content with correct newline/repeat semantics and updates counts.
1. Copy text to clipboard.
2. Set repeat input (`clipboardRepeatInput`) to `1` and click **Append clipboard** (`clipboard-append` SVG icon).
3. Set repeat input to `2` and click **Append clipboard** (`clipboard-append` SVG icon) once.
4. Observe preview and results.

**Expected:**
- Text length increases; preview changes accordingly.
- Counts/time increase.
- With `N=2`, one click behaves like two consecutive appends using the same clipboard content.

### SM-05 Empty current text
**Goal:** clearing current text updates text-derived results.
1. Set non-empty current text (SM-03).
2. Click the **Clear current text** button (`trash` SVG icon) on the main window.
3. Observe the preview, counts, and estimated reading time.

**Expected:**
- Preview shows the empty-state label.
- Words, characters, and estimated reading time are zero.

### SM-06 Counting mode toggle (precise/simple)
**Goal:** toggle works and results remain coherent.
1. Set non-empty text (SM-03).
2. Toggle “Modo preciso” on/off.
3. Observe that results change only in ways consistent with mode differences.

**Expected:**
- Toggle state changes and is preserved during session.
- No NaN/blank results.

### SM-07 Presets: select an existing preset updates time
**Goal:** selecting a preset changes WPM and time estimate.
1. In the preset selector, choose a preset (e.g., “default” or any available).
2. Observe WPM input/slider and time estimate.

**Expected:**
- WPM input/slider reflect preset WPM.
- Time estimate recalculates (same words, different time).

### SM-07A Quick calculator: launch + one derivation
**Goal:** the quick calculator opens from `RESULTS` and derives one value without blocking the main window.
1. Confirm the calculator button is visible in the `RESULTS` area immediately left of the help/tips `?` button.
2. Click the calculator button.
3. Confirm a separate quick-calculator window opens and the main window remains usable.
4. Confirm the selector order is `Words`, `Time`, `WPM` and the default selection is `WPM`.
5. Enter `600` in `Words` and `00:03:00` in `Time`.
6. Observe the derived result, then close the calculator.

**Expected:**
- The quick calculator opens as a non-blocking secondary window.
- Exactly two rows are editable; the selected target row is shown as derived output.
- The derived WPM is `200`.
- Closing the calculator returns cleanly to the main window without side effects.

### SM-08 Editor window open + edit sync
**Goal:** editor opens, exposes the bottom-bar controls, and changes propagate to main.
1. Click the **Text Editor** button (`text-editor` SVG icon).
2. Confirm the bottom bar shows the spellcheck checkbox plus text-size controls (`A-`, readout, `A+`, reset).
3. Modify text.
4. Toggle spellcheck off and back on once.
5. Click `A+` once, then reset the text size once.
6. Observe main window preview/results.
7. Close editor.

**Expected:**
- Main window reflects editor changes.
- Spellcheck toggle is visible and does not block editing.
- Text-size controls are visible and affect only the editor textarea text, not the whole window UI.
- If the current app language resolves to a supported Electron dictionary, disabling spellcheck removes underline markers from the textarea and re-enabling restores them.
- No crash; no stuck “editor loader”.

### SM-09 Text extraction: supported non-PDF quick check
**Goal:** picker-based text extraction works for a supported non-PDF file and reaches the apply modal.
1. Click **Text extraction** (`text-extraction-wide` SVG icon).
2. Select a supported non-PDF file such as `sample.txt`, `sample.md`, `sample.html`, `sample.docx`, `sample.epub`, `sample.rtf`, or `sample.odt`.
3. If the apply modal appears, leave repetitions at `1` and choose **Sobrescribir**.
4. Observe preview and results.

**Expected:**
- File picker opens and accepts supported formats.
- The app may briefly show prepare/progress UI during the run.
- The apply modal appears after successful extraction.
- After **Sobrescribir**, preview/results reflect the extracted text.
- OCR-only non-PDF inputs such as `.jp2` are covered by `SM-10` / `REG-IMPORT-07`, not by this native/Google-backed quick check.

### SM-10 Text extraction: PDF page-range + OCR/route-choice quick check
**Goal:** OCR-capable files and dual-route PDFs respect the PDF options step and can be applied.
1. Click **Text extraction** (`text-extraction-wide` SVG icon) and select either:
   - an OCR-capable image such as `sample.jp2`, `sample.tif`, or `sample.tiff`, or
   - a PDF containing embedded text expected to be detected by the native PDF probe, with the OCR route supported.
2. If the file is a PDF, confirm the PDF options modal appears before route choice.
3. For the PDF path, select either:
   - `All pages`, or
   - `Page range` with a valid contiguous range.
4. If route choice appears, choose either **Usar nativa** or **Usar OCR** as appropriate for the file being tested.
5. If OCR activation disclosure appears, confirm it is understandable and either complete activation or cancel deliberately.
6. On success, apply the extracted text with **Sobrescribir** or **Agregar**.

**Expected:**
- PDF inputs show the PDF options step before prepare/route execution.
- `All pages` hides range-only controls; `Page range` reveals them.
- OCR-only files do not offer the native route.
- Dual-route PDFs show the route-choice modal.
- OCR activation/disclosure appears only when required.
- Successful extraction reaches the apply modal and updates current text after apply.

### SM-10A Text extraction: multi-file batch quick check
**Goal:** selecting multiple files enters the batch planner and completes through the batch final report.
1. Click **Text extraction** (`text-extraction-wide` SVG icon) and select at least two supported files from the same folder.
2. Confirm the batch planning modal appears instead of the single-file apply flow.
3. Leave the default grouping or choose **One file per unit**, then click **Start extraction**.
4. Wait for completion and review the final report.

**Expected:**
- Multi-select enters the shared batch planner.
- Successful completion ends in the batch final report, not the single-file apply modal.
- If more than one unit produced text, the final report includes snapshot guidance for the created JSON snapshots.
- The final report exposes **Copy report** and **Open snapshots folder**.

### SM-10B Text extraction: heavy-PDF OCR recovery quick check
**Goal:** oversized OCR PDFs fail with the specific heavy-PDF recovery flow instead of a generic extraction error.
1. If a heavy sample is available, start text extraction on `sample_heavy_full.pdf` or another PDF known to exceed the current `50 MB` OCR provider limit.
2. Choose the OCR path that should trigger the limit (`All pages` for the full-source case, or a known large range for the generated-subset case).
3. When the heavy-PDF modal appears, verify the file/range context and test one recovery branch:
   - **Back to pages**, or
   - **Split and plan the full PDF**, or
   - **Use native** when native extraction is available.

**Expected:**
- The app shows the dedicated heavy-PDF modal with the provider-limit guidance instead of a generic OCR failure.
- **Back to pages** returns to PDF options.
- **Split and plan the full PDF** opens the shared planner with the single-file split title and planned generated-PDF preview.
- **Use native** is offered only when native extraction is actually available.

### SM-11 Stopwatch + floating window quick check
**Goal:** stopwatch runs and floating window reflects state.
1. With non-empty text, start the stopwatch using the `play` SVG icon.
2. Wait ~2–3 seconds; pause using the `pause` SVG icon.
3. Toggle floating window (label may appear as **VF**/**FW** depending language).
4. Confirm floating window shows same time/state; try start/pause from floating window.

**Expected:**
- Stopwatch display increments while running.
- Main and floating window remain synchronized after pause/resume actions from either window.

### SM-12 Menu: About + Updater
**Goal:** About modal loads and updater check is reachable.
1. Menu → open **About**.
2. Confirm modal opens and contains content.
3. Menu → run **Actualizar versión**.

**Expected:**
- About modal opens and content is readable; version/environment fields hydrate when available.
- Updater shows a dialog (up-to-date / update available / failure).

### SM-13 Current text snapshots (Save/Load)
**Goal:** save and load snapshots, including the editable tag entrypoints.
1. Set non-empty text (SM-03).
2. Click **Save text snapshot** (`text-snapshot-save` SVG icon) and verify an in-app modal appears before any native save dialog.
3. Confirm the modal exposes a visible **Manage tags** button; open it once and close it with **Done** or the close affordance.
4. Leave all selectors empty, click **Save Text Snapshot**, and save as `smoke_snapshot.json` under `config/saved_current_texts/`.
5. Repeat **Save text snapshot** (`text-snapshot-save` SVG icon), type a new `type` label such as `Short story`, choose **Create "Short story"**, and save as `smoke_snapshot_custom.json`.
6. Change current text (SM-04 or edit in editor).
7. Click **Load text snapshot** (`text-snapshot-load` SVG icon), select `smoke_snapshot.json`, and confirm overwrite.
8. Repeat load with `smoke_snapshot_custom.json` and confirm overwrite.

**Expected:**
- Snapshot save modal appears before the native save dialog.
- **Manage tags** opens the shared tag manager and returns cleanly to the snapshot-save flow.
- Inline custom-tag creation works without closing the snapshot-save modal.
- Snapshot files are created.
- Tagged snapshot JSON persists the selected tags, including the custom tag created inline.
- Current text is overwritten; preview/results update.
- Tagged snapshot metadata is not transferred into current-text state.

### SM-14 Reading speed test quick path
**Goal:** the guided reading-test flow reaches the preset handoff cleanly, with or without the inserted questions step.
1. Record Main's current WPM and selected preset, then click the reading speed test button in the main window.
2. If the modal shows that no unused pool files remain, use **Reset pool** and confirm.
3. Confirm the modal shows a live eligible-file count.
4. Select any combination that leaves at least one eligible file, then click **Start**.
5. Confirm the current text is overwritten, the Editor opens, the Floating Window opens, and the main window becomes blocked.
6. Use the Floating Window to finish the session with **Pause**.
7. If a questions modal appears, answer the questions, click **Check result**, then continue with **Continue** or the window close affordance.
8. Confirm the preset modal opens with a prefilled test preset and a WPM value.
9. Close the modal without saving and confirm Main retains its prior WPM and preset selection. Repeat the test, edit the proposed WPM, and save the new preset.

**Expected:**
- The entry modal opens even if the pool is exhausted; the reset path is available inline in the same modal.
- The guided session owns current text + stopwatch state until finish/cancel.
- `Pause` closes the Editor and Floating Window before advancing.
- If the chosen file has questions, the questions modal appears before the preset modal.
- If the chosen file has no questions, the flow continues directly to preset creation.
- The preset modal receives a valid WPM even when the raw measured speed would fall outside the preset range (clamped to supported preset bounds).
- Opening or canceling the preset modal does not apply the measurement to Main; saving and selecting the preset applies its saved WPM.

### SM-15 Reading speed test pool acquisition/import
**Goal:** the pool modal can acquire additional files and refresh the pool in place.
1. Open the reading speed test entry modal.
2. Confirm the pool-management row exposes `Get more files`, `Import files...`, and `Reset pool`.
3. Click `Get more files`.
4. Confirm the official Google Drive folder opens in the browser through the normal external-link path.
5. Click `Import files...` and select a valid `.json` file whose destination filename does not yet exist in the runtime pool.
6. Confirm a summary toast reports the import and that the open modal refreshes immediately.
7. Click `Import files...` again and select a file whose destination filename already exists in the runtime pool.
8. Confirm duplicate handling appears and that both `Skip duplicates` and `Replace duplicates` complete with a summary toast.

**Expected:**
- The pool-management row exposes acquisition/import entry points without leaving the modal.
- The Drive link opens externally using the app's normal allowlisted external-link path.
- Valid imports update the pool in place without forcing the user to close/reopen the modal.
- Duplicate handling uses the filesystem-resolved destination in the runtime pool. Case variants of the same destination count as one conflict, and the first candidate retains its place in the batch.
- Replace applies to the destinations counted before confirmation. A conflict that appears later is skipped. Cancel leaves the pool entries untouched.

### SM-16 Task editor: open + basic save
**Goal:** save and load tasks.
1. From the main window, click **New task** (`task-new` SVG icon) to open the task editor.
2. Add one row with required text (and any numeric fields as desired).
3. Save the task list (accept the save dialog; choose a name).
4. Close the task editor, click **Load task** (`task-load` SVG icon), and verify the saved data is present.

**Expected:** 
- task editor opens
- save/load round-trip works

---

## 5) Full Regression Suite (30–60 minutes)

### REG-FR — First-run & language selection

#### REG-FR-01 Clean run: language picker behavior
**Goal:** first-run supports fixed-bilingual, accessible language selection without depending on an active application language.
1. Remove config (2.2).
2. Launch app.
3. Confirm keyboard focus starts in the existing `Buscar / Search` filter and that no new visible filter label or compressed layout appears.
4. With a screen reader, confirm the dialog heading and filter name announce both their Spanish and English fragments and respect each fragment's language metadata.
5. Enter a query with no matches and confirm the bilingual no-match status is announced outside an otherwise empty listbox; clear the query.
6. Press Arrow Down to enter the language list. Use Arrow Up/Down and Home/End to move focus, then Enter or Space to select a language.

**Expected:**
- The existing visible layout and `Buscar / Search` placeholder remain unchanged; no tooltip appears.
- First run does not expose any option as selected.
- Filtering and keyboard navigation work; moving focus does not change selected state.
- Selection applies and the window closes.

#### REG-FR-02 Existing state: no first-run surprises
**Goal:** existing config loads without resets.
1. Launch app normally with existing config.
2. Confirm last-used language/text/presets/mode are consistent with prior run.

**Expected:**
- No unexpected resets of presets/text unless intentionally cleared.

#### REG-FR-03 First-run fallback when closing language window
**Goal:** voluntary closure continues startup only after the default language has been durably established.
1. Use an isolated, disposable test profile with no config (clean-state criteria in 2.2).
2. Launch the app and close the language window without selecting a language.
3. Confirm the main window becomes usable, then inspect `config/user_settings.json`.
4. Close and relaunch the app using the same test profile.

**Expected:**
- Startup reaches the main window without a startup-failure notice or deadlock.
- The default language (`es`) is present in `user_settings.json` when the main window becomes usable and remains selected on relaunch; the initial chooser does not reappear.
- Failure to persist the required fallback is not a permissible continuation: it requires a user-facing startup-failure notice and managed termination before READY. This failure case requires separate controlled fault injection to verify.

---

### REG-MAIN — Main window counting, preview, and consistency

#### REG-MAIN-01 Preview behavior (short vs long)
**Goal:** preview reflects correct short/long logic.
1. Set small text → confirm preview shows full (if within inline threshold).
2. Append small text repeatedly until preview truncates.
3. Observe preview shows “start… | …end” style.

**Expected:**
- Short text shows fully; long text shows start/end preview.

#### REG-MAIN-02 Overwrite vs append semantics
**Goal:** overwrite replaces, append adds with newline intent.
1. Overwrite with small text; capture counts.
2. Append small text; counts increase.
3. Overwrite again with small text; counts return near original.

**Expected:**
- Overwrite does not keep previous text; append does.

#### REG-MAIN-03 Snapshots: overwrite + cancel semantics
**Goal:** load behaves like an overwrite flow; cancels are no-ops.
1. Set a known text `T1` (SM-03).
2. Click **Save text snapshot** (`text-snapshot-save` SVG icon) → `reg_T1.json` under `config/saved_current_texts/`.
3. Change current text to `T2`.
4. Click **Load text snapshot** (`text-snapshot-load` SVG icon) → select `reg_T1.json` → **cancel** overwrite confirmation.
5. Click **Load text snapshot** (`text-snapshot-load` SVG icon) again → select `reg_T1.json` → **confirm** overwrite.

**Expected:**
- After cancel: current text remains `T2`.
- After confirm: current text becomes `T1` and UI updates.

#### REG-MAIN-04 Clipboard repeat input normalization/clamp
**Goal:** invalid/overflow values in clipboard repeat input are normalized safely.
1. Copy a short text to clipboard.
2. Set repeat input to each value and click **Overwrite clipboard** (`clipboard-overwrite` SVG icon) once per case: `''`, `0`, `-3`, `3.7`, `abc`.
3. Repeat step 2 with **Append clipboard** (`clipboard-append` SVG icon).
4. Set repeat input to a very large value (e.g., `100000`) and click **Overwrite clipboard** (`clipboard-overwrite` SVG icon) and **Append clipboard** (`clipboard-append` SVG icon).

**Expected:**
- Invalid values (`''`, `0`, `-3`, decimal, text) are treated as `N=1` (no crash, no broken flow).
- Values above max are clamped to the app max (`MAX_CLIPBOARD_REPEAT` / UI max).
- Both clipboard actions still use a single IPC write path (observable as normal success/failure behavior, not repeated dialog/error bursts).

---

### REG-IMPORT/EXTRACT — Picker, drag/drop, routes, apply, and processing mode

#### REG-IMPORT-01 Picker entry + supported format list
**Goal:** the main text extraction entrypoint is available and the picker accepts the supported file set.
1. Click **Text extraction** (`text-extraction-wide` SVG icon).
2. Inspect the native picker filter and confirm it allows supported native and OCR-capable formats.
3. Cancel the picker.

**Expected:**
- The button is present in the main controls row.
- The picker opens to a reasonable default/persisted folder.
- Supported formats include native text docs, Google-backed document formats, and OCR-capable images/PDFs.
- OCR-capable image formats include `.jp2` in addition to the existing raster image set.
- Cancelling the picker is a no-op.

#### REG-IMPORT-01A Picker multi-selection enters the batch planner
**Goal:** selecting multiple supported files from the picker starts the shared batch-planning flow.
1. Click **Text extraction** (`text-extraction-wide` SVG icon).
2. Select two or more supported files in one picker action.
3. Confirm the batch planning modal appears.
4. Cancel the planner once.

**Expected:**
- The native picker allows multi-selection.
- A multi-file selection opens the batch planner instead of the single-file PDF/apply flow.
- Cancelling the planner is a no-op.

#### REG-IMPORT-02 Drag/drop happy path
**Goal:** dropping one supported local file starts the same shared flow as the picker.
1. Drag one supported local file over the main window.
2. Confirm the full-window drop affordance appears.
3. Drop the file.
4. Complete the flow through apply.

**Expected:**
- Overlay appears only while a valid file drag is active.
- Drop starts prepare/execution/apply without opening the file picker.
- Result matches the same file processed through the picker path.

#### REG-IMPORT-02A Multi-file drag/drop enters the batch planner
**Goal:** dropping multiple supported local files starts the same batch-planning flow as picker multi-selection.
1. Drag two or more supported local files over the main window.
2. Confirm the full-window drop affordance appears.
3. Drop the files.
4. Confirm the batch planning modal appears, then cancel once.

**Expected:**
- Multi-file drop is accepted.
- Drop starts the shared batch-planning flow without opening the file picker.
- Cancelling the planner leaves current text unchanged.

#### REG-IMPORT-03 Drag/drop invalid payload guardrails
**Goal:** drag/drop rejects unsupported payload shapes safely.
1. Drag a non-file payload (if available, e.g. selected text from another app) over the window.
2. If feasible, drag an item that resolves to no valid local path.
3. If feasible, drag an unsupported file type or a directory-like payload.

**Expected:**
- Non-file drags do not start text extraction.
- Invalid local-path resolution fails safely with user feedback.
- Unsupported payloads do not leave the drop overlay or processing state stuck.

#### REG-IMPORT-04 Preconditions block text extraction
**Goal:** text extraction refuses to start when a secondary window is open or the stopwatch is running.
1. Start the stopwatch and try **Text extraction** (`text-extraction-wide` SVG icon).
2. Stop the stopwatch.
3. Open a secondary window (editor, task editor, quick calculator, or floating window if it counts in the current build) and try **Text extraction** (`text-extraction-wide` SVG icon) again.

**Expected:**
- The flow does not start while blocked.
- User-facing guidance indicates that secondary windows must be closed and the stopwatch stopped before text extraction can start.

#### REG-IMPORT-05 Supported text/document extraction across declared formats
**Goal:** each declared text/document format extracts text and reaches the apply modal.
1. Run text extraction for:
   - `sample.txt`
   - `sample.md`
   - `sample.html`
   - `sample.docx`
   - `sample.epub`
   - `sample.rtf`
   - `sample.odt`
   - `sample_selectable.pdf`
2. For each successful run, use **Sobrescribir** with repetitions `1`.

**Expected:**
- `sample.txt`, `sample.md`, `sample.html`, `sample.docx`, `sample.epub`, and `sample_selectable.pdf` complete through the native route unless the user explicitly chooses OCR for the PDF.
- `sample.rtf` and `sample.odt` complete through the connected Google-backed extraction path.
- OCR-only image inputs such as `sample.jp2` are validated separately in `REG-IMPORT-07` and do not participate in the native-route expectations of this test.
- Extracted text is normalized into usable app text (preview/counts/time update).
- `sample_selectable.pdf` does not require OCR if native text is available and OCR is not explicitly chosen.

#### REG-IMPORT-06 PDF route choice when both routes are available
**Goal:** a dual-route PDF requires an explicit route choice and both choices are honored.
1. Use a PDF containing embedded text expected to be detected by the native PDF probe, with Google OCR ready.
2. Start text extraction and confirm the PDF options modal appears before route choice.
3. Leave the default `All pages` path once and continue until the route-choice modal appears.
4. Cancel once.
5. Start again, choose a valid `Page range`, then choose **Usar nativa**, complete apply, note the result.
6. Start again, choose a valid `Page range`, then choose **Usar OCR**, complete apply, note the result.

**Expected:**
- PDF options appear before the route-choice modal for PDFs.
- Route-choice modal appears only for PDFs with both native and OCR routes available.
- Cancel is a no-op.
- Native and OCR choices both execute the selected route and reach the apply modal.

#### REG-IMPORT-06A PDF options modal semantics
**Goal:** the pre-prepare PDF options modal cleanly separates `All pages` from `Page range`.
1. Start text extraction on a PDF.
2. Confirm the PDF options modal appears and shows total pages plus the file basename.
3. Leave `All pages` selected.
4. Confirm range-only controls are hidden.
5. Switch to `Page range`.
6. Confirm the range inputs appear, selected-page feedback can appear, and the keep-generated-PDF option is visible only in range mode.
7. Enter invalid ranges such as `5-2`, `0-1`, and `1-(totalPages+1)`.
8. Enter a valid contiguous range and continue.
9. Re-open the same PDF options flow and switch back to `Page range`.

**Expected:**
- `All pages` and `Page range` are mutually exclusive and visually unambiguous.
- `All pages` hides range-only controls.
- `Page range` reveals the range inputs and range-only controls.
- Invalid ranges are blocked in-modal and do not continue to prepare/execute.
- A valid range continues to the next step.
- On each fresh open, the keep-generated-PDF checkbox starts from the default unchecked/delete state; the choice is per-run and is not persisted as a user preference.

#### REG-IMPORT-07 OCR-only routing for images and PDF ranges without detectable embedded text
**Goal:** OCR-only inputs skip native route selection and use the OCR path.
1. Run text extraction on one OCR-capable image, ideally including `sample.jp2` plus one of `sample.tif` or `sample.tiff`.
2. Run text extraction on `sample_scanned.pdf`.
3. If the scanned PDF has multiple pages, repeat with a selected page range.
4. If `sample_mixed.pdf` is available, test the image-only page range and the range containing detectable embedded text separately.

**Expected:**
- No native-route option is offered for OCR-only inputs.
- `.jp2` is accepted by the picker/drag-drop shared flow as an OCR-only image input and does not introduce a separate route or UI branch.
- If OCR is ready, extraction proceeds to the apply modal.
- If OCR is not ready, the app surfaces the correct OCR setup/activation failure instead of a generic error.
- For an OCR-only PDF range, OCR processes the selected pages rather than the whole document.
- If `sample_mixed.pdf` is used, route availability follows the selected range, not whole-document heuristics.

#### REG-IMPORT-08 Apply modal semantics
**Goal:** apply modal supports overwrite/append/cancel and repeat normalization.
1. Complete an extraction successfully so the apply modal appears.
2. Cancel once and confirm current text does not change.
3. Re-run extraction and choose **Sobrescribir** with repetitions `1`.
4. Re-run extraction and choose **Agregar** with repetitions `2`.
5. Re-run extraction and test invalid repeat values (`0`, `-1`, `abc`, decimal, very large number`) before blur/submit.

**Expected:**
- Cancel is a no-op.
- Overwrite replaces current text; append adds to it.
- Repeat input normalizes/clamps like the canonical text-apply path.
- On successful apply, preview/results update through the normal current-text subscription flow.

#### REG-IMPORT-08A Generated subset retention + reveal path
**Goal:** range-based PDF runs can retain generated subset PDFs intentionally and expose a precise reveal action.
1. Start text extraction on a multi-page PDF.
2. Choose `Page range` and a valid contiguous range.
3. Enable the keep-generated-PDF option.
4. Complete a successful run and wait for the apply modal.
5. Confirm the apply modal shows the retained generated-PDF section with the subset filename.
6. Trigger the reveal action once.
7. Repeat the same flow with `All pages`.

**Expected:**
- The retained generated-PDF section appears only when a range-based run actually retained a generated subset.
- The reveal action points to the exact retained file, not just a generic folder and not the original selected PDF.
- `All pages` does not imply a generated subset exists and does not show the retained generated-PDF section.

#### REG-IMPORT-08B Single-file heavy-PDF OCR size recovery
**Goal:** PDFs that exceed the OCR upload limit surface the dedicated recovery modal and honor each recovery branch.
1. Use `sample_heavy_full.pdf` or another PDF known to exceed the current `50 MB` OCR provider limit.
2. Case A: choose `All pages`, then choose the OCR route if route choice is offered.
3. Confirm the heavy-PDF modal appears before OCR upload and shows the source file name, source size, total pages, and provider-limit guidance.
4. Test **Back to pages** once.
5. Repeat Case A and test **Split and plan the full PDF** once.
6. If native extraction is available, repeat Case A and test **Use native** once.
7. Case B: choose a known large `Page range` whose generated subset also exceeds the limit.
8. If available, enable keep-generated-PDF before continuing.
9. Confirm the heavy-PDF modal appears after subset generation and shows the selected range plus generated-PDF size.
10. If the modal exposes **Reveal generated PDF**, trigger it once.

**Expected:**
- Heavy-PDF OCR limit failures are surfaced through the dedicated modal, not a generic extraction error.
- **Back to pages** returns to the PDF options modal.
- **Split and plan the full PDF** opens the shared planner for a synthetic single-file split flow.
- **Use native** is offered only when native extraction is actually available and re-runs the same source through the native route.
- The Case B reveal action appears only when a retained generated PDF actually exists.

#### REG-IMPORT-08C Batch planning modal semantics
**Goal:** multi-file batch planning and synthetic single-file heavy split both expose the intended planner controls and validation.
1. Enter the planner either by picker multi-select, multi-file drag/drop, or the heavy-PDF split handoff.
2. Confirm the title is:
   - **Plan batch extraction** for ordinary multi-file entry
   - **Plan automatic PDF split** for the synthetic single-file heavy split flow
3. For an ordinary PDF input, switch between `All pages` and `Page range`.
4. Confirm invalid visible page drafts block **Start extraction** until corrected.
5. Confirm the keep-generated-PDF control appears only for ordinary range PDFs and heavy-split entries.
6. Use **All together** and **One file per unit** once each.
7. Rename one unit, move one input, and reassign one input to another unit or to a new unit.
8. Open **Tags** for a multi-unit plan and apply tags.
9. For a heavy-PDF input, confirm pages are fixed to `All pages`, its normal unit-assignment combobox remains available, and its planned generated-PDF preview is shown directly beneath that source input.
10. Put an ordinary input and a heavy PDF in one unit, then put two heavy PDFs in one unit and confirm each heavy source keeps its own preview.
11. Confirm generated preview rows cannot be assigned, moved, or regrouped independently.
12. Repeat the planner with a non-PDF input included.
13. Close the planner, reopen the same batch entry flow, and re-check the keep-generated-PDF toggles.

**Expected:**
- Ordinary PDFs expose editable `All pages` / `Page range` controls directly inside the planner.
- Start is blocked while a visible range draft is invalid.
- Unit rename, move, and reassignment controls update immediately and stay coherent after rerenders.
- Automatic split boundaries and full-source page selection remain fixed while heavy splitting is active, but the heavy source input otherwise participates in normal unit grouping, naming, tags, and ordering.
- Generated PDF previews remain children of their corresponding heavy source input and never become planner inputs.
- Non-PDF inputs do not show a fake pages summary.
- Unit tags are available only where unit-level auto-snapshot tagging is meaningful.
- When the unit tags prompt is opened, it reuses the same effective snapshot-tag catalog, labels, and visible order as the current-text snapshot-save modal.
- Keep-generated-PDF toggles persist only inside the currently open planner state; reopening the planner starts from the default delete state again.

#### REG-IMPORT-08D Batch execution, final report, and auto snapshots
**Goal:** batch execution uses the shared processing session correctly, produces the final report, and writes per-unit snapshots when required.
1. Build a plan with at least two units that can both succeed.
2. Run batch extraction and watch the processing bar during execution.
3. Confirm the first copy row can show unit progress, file progress, and route label while the displayed filename remains a basename only.
4. After completion, review the final report:
   - unit titles
   - per-input success/failed/cancelled/omitted states
   - generated-file status rows nested beneath their heavy source input when applicable
   - elapsed time
   - current-text changed/unchanged summary
   - snapshot guidance when auto snapshots were created
5. Use **Copy report** once.
6. Use **Open snapshots folder** once.
7. If retained generated PDFs are listed, trigger each reveal action once.
8. Dismiss the report.
9. Inspect `config/saved_current_texts/`.
10. Load one created batch snapshot from the main window.

**Expected:**
- Batch execution stays inside one shared processing session and the bar shows accurate unit/file progress plus route context.
- The final report summarizes per-unit/per-input outcomes, keeps every heavy PDF as its source input row, and nests generated split-child statuses beneath that row without flat duplicates.
- **Copy report** preserves the same unit/source/generated-child hierarchy with indentation and includes failure codes when applicable.
- **Open snapshots folder** opens the snapshots root, not a random last-used folder.
- Multi-unit runs that produced text create per-unit JSON snapshots automatically; single-unit runs do not.
- Created batch snapshots are loadable through the normal **Load text snapshot** (`text-snapshot-load` SVG icon) flow.

#### REG-IMPORT-09 Processing mode lock + abort
**Goal:** processing mode blocks main-window interactions until completion or abort, and abort exits cleanly.
1. Start a text extraction run that lasts long enough to observe the processing bar (OCR path is the easiest).
2. While processing is active, try other main-window actions such as clipboard overwrite, editor open, snapshot load, or task open.
3. If a batch run is available, repeat with batch extraction and observe the progress labels.
4. Click **Abort extraction** (`abort-extraction` SVG icon) to abort.

**Expected:**
- Main controls are replaced by the processing UI while active.
- The processing bar keeps the abort button visible and stable at the far right.
- The first copy row shows the current processing status plus the `processingInputFile` basename only, never a full path.
- During batch execution, the first copy row can include `Unit x/y`, `File x/y`, and the selected route label before the basename.
- Short basenames remain fully visible when they fit; longer basenames truncate without destabilizing the bar.
- Main-window actions are blocked with user-facing feedback until processing ends or abort is requested.
- Abort stops the run, exits processing mode, restores normal controls, and leaves current text unchanged by the cancelled run.
- If a cancelled run is followed immediately by a second run, the first run must not later surface stale success/failure/apply UI and must not clear the second run’s processing bar.

#### REG-IMPORT-10 Delayed OCR waiting copy
**Goal:** long OCR runs update the waiting copy without breaking elapsed-time reporting.
1. Start a long OCR run and wait at least ~60 seconds if possible.
2. Observe the processing label and elapsed text while the run is active.

**Expected:**
- The first copy row keeps showing `status · basename.ext` while the OCR status wording changes at the long-running threshold.
- The second copy row remains elapsed-time only, stays visible during processing, and keeps updating.
- OCR waiting copy shifts to the delayed wording after the long-running threshold without moving the abort button.

---

### REG-OCR — Activation, disconnect, and OCR-specific outcomes

Separate local profiles isolate saved token files. They can still share a Google OAuth authorization when they use the same Google account and OAuth project. Disconnecting one instance can invalidate the other instance's tokens remotely while its local token file remains intact. Use a separate test account or OAuth project when revocation tests require independent authorizations. [Google OAuth revocation](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke)

#### REG-OCR-01 Activation disclosure + cancel path
**Goal:** first OCR use can require activation, shows disclosure, and honors cancel safely.
1. Ensure OCR is not yet connected in this app instance (or disconnect first).
2. Start an OCR-required text extraction run.
3. When the disclosure modal appears, review:
   - intro copy
   - selected-files disclosure
   - local-storage disclosure
   - remote-cleanup disclosure
   - disconnect guidance
4. Click the privacy-policy link.
5. Cancel the disclosure.

**Expected:**
- Disclosure modal appears before browser OAuth launch.
- Privacy policy opens through the app-doc path.
- Cancel leaves OCR disconnected and the text extraction flow does not continue.

#### REG-OCR-02 Activation success + automatic retry
**Goal:** successful OCR activation retries the blocked extraction automatically.
1. Start an OCR-required text extraction run while disconnected.
2. Accept the disclosure and complete Google auth in the system browser.
3. Return to the app and observe the original extraction flow.

**Expected:**
- Activation success is surfaced to the user.
- The app retries preparation automatically after activation.
- The original OCR extraction continues without requiring manual restart.

#### REG-OCR-03 Token-invalid recovery path
**Goal:** invalid saved OCR sign-in state produces recovery instead of a dead-end generic error.
1. In a disposable profile, make the saved token envelope syntactically invalid.
2. Start an OCR-required text extraction run.

**Expected:**
- The app identifies invalid OCR sign-in state.
- Recovery path routes back through activation/disclosure instead of silently failing.

#### REG-OCR-03A Image upload hard cap at the effective upload boundary
**Goal:** OCR-capable images at or above the Google image upload cap fail before upload, without changing the heavy-PDF flow used for oversized PDFs.
1. Use an OCR-capable image sample prepared for this suite whose effective Google OCR upload file is known to be at or above `10 MB`.
2. Run it through the normal single-file OCR extraction flow.
3. If practical, repeat with an image case that requires normalization before OCR and with the same oversized image included in a multi-file batch.

**Expected:**
- The app cancels the OCR image run before Google upload.
- In the single-file flow, the app shows the simple oversized-image OCR alert.
- The limit is enforced against the effective upload file, not only the original source file.
- The existing `50 MB` oversized-input behavior remains reserved for PDFs and other non-image OCR inputs.
- In batch, no dedicated alert or modal appears; the failure is reported through the existing final-report row for that file.

#### REG-OCR-03B Unavailable secure token storage
**Goal:** storage trouble leaves the saved connection state intact and keeps native extraction usable.
1. In a disposable profile with a synthetic keyring-backed token, launch with the relevant keyring unavailable. On Linux, also exercise a keyring-free session that produces the weak `v10` format.
2. Request an OCR-required extraction and check batch OCR availability. Observe the corresponding native route for a document with selectable text.
3. Compare the token file with the original and retry after restoring the keyring and restarting the app.

**Expected:**
- OCR reports unavailability. It does not automatically ask the user to reconnect or alter the stored token.
- Linux refuses weak or unverified ciphertext. Native extraction remains available where supported.
- Once the matching OS key is available, local OCR validation can read the original token again.

#### REG-OCR-03C OCR recovery during batch planning

1. With Google OCR disconnected in a disposable profile, open the planner with two OCR-only inputs. Confirm **Continue** is available once the plan is valid.
2. Repeat with a native text file and a scanned PDF. Set a valid page range and generated PDF retention on the scan, and name or tag a unit.
3. Select **Continue**, dismiss the OCR disclosure with Escape, and verify that focus returns to the planner with the same inputs, units, and settings. Verify that processing has not started.
4. Select **Continue** again and complete Google sign-in. With a plan whose scope stays the same, verify that the affected row becomes ready and the normal overwrite confirmation appears if current text exists. Confirm and check that the chosen range and retention were used.
5. Repeat with a scanned PDF large enough to require automatic splitting. After sign-in, verify that the planner shows the updated full-source split preview and waits for another **Continue** before processing.
6. While the disclosure is open, request app termination. Verify the disclosure and planner settle without starting processing. Repeat while browser authorization is pending.

#### REG-OCR-04 Disconnect from Preferences
**Goal:** the Preferences menu disconnect action revokes the saved sign-in state and reports the result clearly.
1. Ensure OCR is connected.
2. Menu → Preferences → **Disconnect Google OCR**.
3. Cancel once.
4. Run the same menu action again and confirm disconnect.
5. Attempt an OCR-required text extraction run after disconnect.

**Expected:**
- Cancel leaves OCR connected.
- Confirm disconnect removes the saved OCR sign-in state and shows success feedback.
- A later OCR run requires activation again.

#### REG-OCR-04A Remote revocation with an intact local token

Automated tests exercise Google's HTTP 400 response with a string-valued `error: "invalid_grant"` through a controlled OAuth transport. They cover authentication classification and the disclosure in both extraction flows. Use a dedicated test authorization because disconnect affects both instances.

1. Launch two disposable profiles (on Windows, see [2.3](#23-how-to-launch-independent-profiles-windows-dev-mode)). Activate Google OCR in both with the same Google account and OAuth project. Verify an OCR extraction in each. Record a checksum of the saved token in the first profile without recording its contents.
2. Confirm **Disconnect Google OCR** in the second instance. Keep the first profile and its saved token intact. Verify that its token file still matches the recorded checksum.
3. In the first instance, start an OCR-only individual extraction. Allow for revocation propagation and, if an existing access token still works, wait for the app to need a refresh. Verify that recovery is offered and record the `invalid_grant` rejection and resulting `auth_failed` classification. Cancel the disclosure without signing in, then repeat with a mixed native/OCR batch.
4. Verify that the batch offers the existing OCR disclosure from Continue. Cancel and verify that the same plan remains open and the saved token is unchanged. Select Continue again, accept recovery and verify that both inputs are processed successfully after sign-in.

**Recorded live validation (2026-12-26, Windows dev mode):** The maintainer reported that two instances with independent profiles (the normal profile and an additional test profile) both performed OCR before disconnecting the second. The first instance then offered activation for an individual image and a mixed image/text-file batch. Cancelling and retrying preserved the plan; reauthentication and processing both files succeeded. The functional recovery passed. Token checksums and direct inspection of the provider error and classification in logs were not performed in this live run; the controlled-transport tests cover those classification and token-preservation assertions with synthetic data.

#### REG-OCR-05 Disconnect when not connected
**Goal:** disconnect behaves safely when there is no saved OCR token.
1. Ensure OCR is not connected.
2. Menu → Preferences → **Disconnect Google OCR**.

**Expected:**
- The app reports that Google OCR is not connected in this app instance.
- No crash and no misleading success state.

---

### REG-MODE — Counting mode (simple/precise)

#### REG-MODE-01 Toggle persistence in-session
**Goal:** toggle affects counting without breaking formatting.
1. With non-empty text, toggle precise mode on/off multiple times.
2. Observe counts update each time and remain formatted.

**Expected:**
- No blank results; mode toggles reliably.

#### REG-MODE-02 Mode persisted across restart (existing-config)
**Goal:** mode stored in settings persists.
1. Set mode to “simple”.
2. Close app, relaunch.
3. Confirm mode toggle state matches prior selection.

**Expected:**
- Mode is restored from settings and reflected in UI toggle.

---

### REG-COMBOBOX — Shared selector placement, scrolling, and input behavior

#### REG-COMBOBOX-01 Popup placement and fixed height
**Goal:** every shared selector popup opens below its trigger and long lists scroll internally.
1. Open the main preset selector with enough presets to exceed the visible popup limit.
2. Open a batch route selector and destination-unit selector, including the **New unit** option.
3. Open the quick-calculator target selector.
4. Open each searchable snapshot-tag selector and enter a query that shows value, clear, create, or no-results states as applicable.

**Expected:**
- Every popup opens below its trigger; none flips upward or detaches into a portal.
- Popup content stops at `160px` and scrolls vertically when its options exceed that height.
- Hovering a selectable option moves the active highlight to it without committing; the committed selection remains distinct through its subtle background, weight, and inline accent, disabled options do not become active, and keyboard navigation can take control again.
- Mouse and keyboard selection, Escape/Tab dismissal, disabled state, active-option visibility, and one-open-at-a-time behavior remain usable.
- Presentation remains usable in light/dark themes, RTL languages, and existing modal scrolling containers.

---

### REG-PRESETS — Presets CRUD, defaults, and persistence

#### REG-PRESETS-01 Create preset
**Goal:** create a new preset and verify selection.
1. Click **Nuevo**.
2. Enter name (e.g., `test`), WPM 300, with a description (optional).
3. Save.

**Expected:**
- Preset appears in select list and becomes selectable.
- Selecting it updates WPM + time estimate.

#### REG-PRESETS-02 Edit preset
**Goal:** edit an existing preset and verify it updates.
1. Select `test`.
2. Click **Editar**.
3. Change WPM to 275 and save.
4. Save and confirm dialog.

**Expected:**
- Preset now shows updated WPM and affects time estimate.

#### REG-PRESETS-03 Change language
1. Change app language to another base language and open the preset dropdown list. 

**Expected:**
- New and edited preset is not showing.

#### REG-PRESETS-04 Delete preset
**Goal:** delete a user preset and verify it disappears.
1. Go back to the previous language.
2. Select `test`.
3. Click the **Delete preset** control (`trash` SVG icon).
4. Save and confirm dialog.

**Expected:**
- Preset no longer appears.
- App selects a safe fallback preset (e.g., “default” or first available).

#### REG-PRESETS-05 Repeat REG-01 to REG-04 with default presets
1. Repeat edit/delete flows with a **general default** preset (e.g., `default`).
2. Repeat edit/delete flows with a **language default** preset (if present in current language).
3. After deleting a default preset in current language, switch to another language and verify it is not globally removed.
4. Run **Restore defaults (R)** and verify removed defaults reappear for current language.

**Expected:**
- Default preset edit/delete flows complete without corruption/crash.
- Deletion of defaults respects language scoping (no unintended cross-language removal).
- Restore defaults recovers removed defaults for the active language.

#### REG-PRESETS-06 Restore defaults
**Goal:** restoring defaults yields a sane list and selection.
1. Click **R** (reset defaults).
2. Verify preset list repopulates.

**Expected:**
- Defaults restored; selection remains valid or falls back safely.

#### REG-PRESETS-07 Persistence across sessions
**Goal:** selected preset persists for language base.
1. Create or edit a preset.
2. Select it.
3. Close app; relaunch.
4. Verify the same preset is selected and applied.

**Expected:**
- Selected preset persisted and reapplied.

---

### REG-CALCULATOR — Quick calculator window

#### REG-CALCULATOR-01 Launcher, single-window reuse, and default layout
**Goal:** the quick calculator opens from the main `RESULTS` area as one reusable secondary window with the expected default target/layout.
1. In the main window, confirm the calculator button is immediately left of the help/tips `?` button.
2. Click the calculator button once.
3. Confirm the quick calculator opens as a separate non-modal window.
4. Click the calculator launcher again while that window is still open.
5. Confirm the existing calculator window is focused/reused instead of spawning a duplicate.
6. In the calculator, confirm the selector order is `Words`, `Time`, `WPM`.
7. Confirm the default selection is `WPM`.
8. Confirm `Words` and `Time` are editable while `WPM` is shown only as the derived row.

**Expected:**
- The launcher is present in the `RESULTS` area and opens the quick calculator cleanly.
- The feature reuses a single calculator window.
- The default target is `WPM`.
- Exactly two rows are editable at a time; the selected target row is rendered as derived output instead of a duplicate input.

#### REG-CALCULATOR-02 Target switching, derivations, and raw-value preservation
**Goal:** each target computes correctly and switching targets preserves the raw editable values.
1. Open the quick calculator.
2. Select target `Time`, enter `600` in `Words`, and enter `200` in `WPM`.
3. Confirm the derived time is `00:03:00`.
4. Switch target to `Words`.
5. Confirm the existing `WPM` raw value is preserved, then enter `00:03:00` in `Time`.
6. Confirm the derived words value is `600`.
7. Switch target to `WPM`.
8. Confirm the previously entered `Words` and `Time` raw values are still present and the derived WPM is `200`.

**Expected:**
- `Words + WPM -> Time`, `Time + WPM -> Words`, and `Words + Time -> WPM` all compute correctly.
- Time derivation is rendered in `HH:MM:SS`.
- Switching targets preserves the raw editable values and re-evaluates immediately.

#### REG-CALCULATOR-03 Validation, stopwatch grammar, and zero-value semantics
**Goal:** malformed input shows inline invalid state, while valid zero-value cases remain supported.
1. Open the quick calculator and select target `Time`.
2. Enter `-5` in `Words` and a valid integer in `WPM`.
3. Confirm the `Words` field shows inline invalid state and no derived result appears.
4. Switch to target `Words`, enter malformed time such as `5:0:00`, and confirm the `Time` field shows inline invalid state.
5. Switch to target `WPM`, enter `1000` in `Words` and `00:00:00` in `Time`.
6. Confirm the shared formula message appears and the derived output stays empty.
7. Switch back to target `Time`, enter `0` in `Words` and `250` in `WPM`, and confirm the derived time is `00:00:00`.
8. Switch to target `Words`, enter `00:00:00` in `Time` and `250` in `WPM`, and confirm the derived words value is `0`.

**Expected:**
- Negative or otherwise invalid editable values show field-local inline validation with no derived output.
- Editable time must follow stopwatch grammar `H+:MM:SS`.
- Zero time is accepted as editable input, but deriving `WPM` from `00:00:00` produces only the shared formula-invalid message.
- Valid zero-value derivations remain supported (`0` words can derive `00:00:00`; `00:00:00` plus valid WPM can derive `0` words).

---

### REG-EDITOR — Manual editor flows and semantics

#### REG-EDITOR-01 Open editor and initial content
**Goal:** editor opens with current text.
1. Set a known text in main.
2. Open editor.
3. Verify editor area contains the same text.

**Expected:**
- Editor initializes from current text.

#### REG-EDITOR-02 Edit and propagate
**Goal:** editor edits update main view.
1. Modify text in manual editor (add/remove a line).
2. Paste/drop any text directly.
3. Overwrite/append with main window buttons.
4. Observe main window updates (wait 1 second or after apply/close).

**Expected:**
- Main reflects updated text and recounts results.

#### REG-EDITOR-03 CALCULAR
1. Uncheck automatic calculation in manual editor.
2. Modify text and wait.
3. Press CALCULAR.

**Expected:**
- Main reflects updated text only after you press the button.

#### REG-EDITOR-04 Editor clear
**Goal:** clearing inside editor only clears the editor textarea.
1. Use editor clear control (trash/clear).
2. Confirm the editor textarea becomes empty.
3. Confirm the main window current text remains unchanged.

**Expected:**
- Editor clear is local-only and does not send a current-text update to main.

#### REG-EDITOR-05 Find (Ctrl+F) — dedicated find window + navigation + highlight
**Goal:** Find works on textarea content through the dedicated find window, scrolls to matches, and keeps the match highlight visible while focus stays in the find input.
1. Ensure editor has a text with repeated terms across multiple lines (use Small text, then add a repeated word like `prueba` in several lines).
2. Press **Ctrl+F** (or Cmd+F on macOS).
3. Type a query that has multiple matches.
4. Navigate:
   - **Enter** = next
   - **Shift+Enter** = previous
   - **F3** / **Shift+F3** = next/previous
5. While Find is open:
   - Keep focus in the find window and verify **Enter** / **Shift+Enter** stay bound to next/previous navigation.
   - Then click back into the textarea and verify normal editor input/paste/drop behavior still follows the regular editor handlers.
6. Confirm visibility:
   - Match highlight must be visible even when focus is in the find input.
   - Use Next/Prev to jump to matches that are off-screen; verify internal textarea scroll moves to the match.
7. Scroll the textarea manually (mouse wheel / scrollbar) while Find remains open.
8. Hover and keyboard-focus the expand/collapse, Previous, Next, Close, Replace, and Replace All controls. With a screen reader or accessibility inspector, verify the icon-only controls retain their action names and the two replacement actions retain their descriptions.

**Expected:**
- Find opens as a dedicated secondary window and focuses the find input.
- Navigation selects the match and scrolls the textarea so the match is in view.
- While the find input has focus, **Enter** / **Shift+Enter** and **F3** / **Shift+F3** navigate matches instead of editing text.
- The editor is not forced into `readOnly`; if focus returns to the textarea, normal editing/paste/drop behavior remains available.
- The find input itself remains a plain search control; it must not show spellcheck underlines.
- Match highlight remains visible while focus stays in the find input.
- No visual tooltip appears from any Editor Find control on hover or focus.
- The icon-only controls keep their translated accessible names, and Replace / Replace All keep their translated accessible descriptions.
- **Esc** closes Find and restores focus to the editor.

#### REG-EDITOR-05A Find re-sync on find-window refocus
**Goal:** the current query reruns against the current editor text when the dedicated find window regains focus.
1. In the editor, enter a text with several repeated matches such as `prueba`.
2. Open Find with **Ctrl+F** (or Cmd+F on macOS) and search for that repeated term.
3. Leave the find window open and click back into the editor textarea.
4. Change the text so the match count definitely changes:
   - delete one existing match, or
   - add one new match.
5. Click the dedicated find window again so it regains focus.
6. Observe the status/count and then navigate once with **Enter** or **F3**.

**Expected:**
- Refocusing the find window reruns the current query on the current editor text.
- The visible count/status updates to the new match total.
- Navigation after refocus uses the refreshed match set, not stale pre-edit results.
- The re-sync itself does not modify editor text.

#### REG-EDITOR-05B Find/Replace shell open, expand, and focus routing
**Goal:** the dedicated find window opens in the correct mode and routes focus to the correct field.
1. With the find window closed, press **Ctrl+H** (or Cmd+Option+F on macOS).
2. Confirm the dedicated find window opens already expanded and the replace row is visible immediately.
3. With no current query, confirm focus lands in the search field.
4. Close the find window.
5. Press **Ctrl+F** (or Cmd+F on macOS), type a non-empty query, and leave the window collapsed.
6. Press **Ctrl+H** (or Cmd+Option+F on macOS) while that same find window is still open.
7. Confirm the current window expands in place and focus moves to the replace field.
8. Use the leftmost expand/collapse toggle once in each direction.

**Expected:**
- `Ctrl+H` / `Cmd+Option+F` opens the dedicated find window already expanded on first open.
- `Ctrl+F` still opens the normal collapsed find window.
- Expanding an already-open collapsed window reuses the same window instead of spawning another one.
- With an empty query, expanded open focuses the search field.
- With an existing query, expanded open focuses the replace field.
- The leftmost toggle collapses and re-expands the same window cleanly.

#### REG-EDITOR-05C Single Replace in expanded Find
**Goal:** `Replace` changes only the current match, refreshes Find state, and remains individually undoable.
1. In the editor, enter text with at least three repeated literal matches such as `prueba`.
2. Open expanded Find with **Ctrl+H** (or Cmd+Option+F on macOS).
3. Search for the repeated term and enter a distinct replacement such as `cambio`.
4. Click **Replace** once.
5. Confirm only the current match changes.
6. Click **Replace** again and confirm the next current match changes.
7. Press **Ctrl+Z** once.

**Expected:**
- Each `Replace` action changes only one current match.
- After each replace, the find count/status refreshes against the current editor text.
- One `Ctrl+Z` undoes one `Replace` action.
- `Replace` does not mutate unrelated matches.

#### REG-EDITOR-05D Replace All in expanded Find
**Goal:** `Replace All` updates every match in one action and is undoable in one step.
1. In the editor, enter a short text with several repeated literal matches such as `prueba`.
2. Open expanded Find with **Ctrl+H** (or Cmd+Option+F on macOS).
3. Search for that repeated term and enter a distinct replacement such as `cambio`.
4. Click **Replace All** once.
5. Confirm every match changes and the find count/status refreshes.
6. Press **Ctrl+Z** once.

**Expected:**
- `Replace All` changes all matches for the current literal query in one action.
- The find status/count refreshes after the bulk replacement.
- One `Ctrl+Z` reverts the whole `Replace All`.
- No extra partial undos are required for the same bulk action.

#### REG-EDITOR-06 Undo/Redo semantics (including Find not polluting edits)
**Goal:** Undo/Redo behaves predictably for edits and is not affected by Find navigation.
1. In editor, type a short string (e.g., `AAA`) in the middle of the text.
2. Press **Ctrl+Z** (undo) → verify the insertion is reverted.
3. Press **Ctrl+Y** (redo) (or Ctrl+Shift+Z depending on OS/browser behavior) → verify the insertion returns.
4. Paste a short string (Ctrl+V) in the middle; undo/redo it.
5. Open Find (**Ctrl+F**), search and navigate multiple times (Enter/F3), then close Find (Esc).
6. Press **Ctrl+Z** once.

**Expected:**
- Undo/Redo works for typing edits and paste edits in the textarea.
- Find open/navigate/close does not modify the document.
- After using Find, **Ctrl+Z** undoes the last real edit (not “selection movement” from Find), and the text remains intact.

#### REG-EDITOR-07 Spellcheck toggle + persistence
**Goal:** spellcheck is limited to the editor textarea; its toggle applies immediately and persists.
1. Set the app language to a spellcheck-supported UI language such as `English` or `Español`.
2. Open editor and confirm the spellcheck checkbox is present.
3. Type a short line with at least one obvious misspelling and one ordinary word.
4. Uncheck spellcheck.
5. Re-check spellcheck.
6. Close and reopen the editor.
7. Close and relaunch the app, then reopen the editor.
8. With spellcheck enabled, enter an obvious misspelling in Language Window search, Editor Find and Replace, a task name or comment, and a snapshot tag picker or new tag field. Repeat with the editor preference disabled.

**Expected:**
- The spellcheck toggle is visible and interactive in the editor bottom bar.
- Enabled/disabled state applies immediately to the editor textarea without requiring reopen.
- When the current app language resolves to a supported Electron dictionary, obvious misspellings are underlined only while spellcheck is enabled.
- On clean/default settings, the toggle starts enabled.
- The toggle state persists across editor reopen and app restart.
- None of the other fields shows spellcheck underlines in either preference state.

#### REG-EDITOR-08 Spellcheck follows app language and rejects OS fallback for unsupported app tags
**Goal:** editor spellcheck follows the active app language rather than the OS locale.
1. Set the app language to `Español` and open the editor.
2. Type `corazón neighborhood zzzxxyyqqq`.
3. Leave the editor open and change the app language to `English`.
4. Observe the same text again.
5. Change the app language to `Mapudungun` (or another UI language that resolves to `arn`).
6. Observe the same text and type another obvious nonsense token.

**Expected:**
- The editor remains open and updates its translated UI labels after each language change.
- Supported app-language changes update spellcheck behavior live without requiring the editor to reopen.
- In Spanish mode, English-only words such as `neighborhood` should normally be underlined while native Spanish words such as `corazón` should normally not be; in English mode the inverse is expected.
- In unsupported app-language tags such as `arn` or `es-cl`, spellcheck is disabled entirely instead of silently falling back to the OS locale.

#### REG-EDITOR-09 Text size controls + shortcuts + persistence
**Goal:** manual-editor text scaling affects only the textarea, supports shortcuts, and persists.
1. Open the editor with a medium-length text.
2. Confirm the bottom bar shows `A-`, a size readout, `A+`, and reset.
3. Click `A+` twice and confirm only the textarea text grows.
4. Click `A-` once and confirm only the textarea text shrinks.
5. Press `Ctrl+=` (or `Ctrl++`), `Ctrl+-`, and `Ctrl+0`.
6. Open Find with `Ctrl+F` and repeat `Ctrl+=`, `Ctrl+-`, and `Ctrl+0` while the find UI is open.
7. Close the editor, reopen it, then close and relaunch the app and reopen the editor again.

**Expected:**
- The text-size controls are visible and interactive in the editor bottom bar.
- Only the editor textarea text changes size; the rest of the editor window does not zoom.
- The size readout updates after button and keyboard actions.
- `Ctrl+=`/`Ctrl++`, `Ctrl+-`, and `Ctrl+0` work both in the editor and while the find UI is open.
- The chosen size persists across editor reopen and full app restart.

#### REG-EDITOR-10 Narrow-width editor layout
**Goal:** the editor bottom bar remains usable when the editor window becomes narrow.
1. Open the editor and keep the bottom bar visible.
2. Resize the editor window narrower until the left-side bottom-bar controls wrap.
3. Observe the layout around the text-size controls and the clear button.
4. While narrow, use `A+`, `A-`, reset, spellcheck, and clear once each.

**Expected:**
- The left-side controls may wrap, but the layout remains readable and usable.
- The clear button stays visually anchored in the corner instead of collapsing into an orphan row with a large empty gap.
- No controls overlap, disappear, or become unreachable.

#### REG-EDITOR-11 Text Editor readiness, first presentation, and reopen
**Goal:** the Editor does not admit editing controls until its required initial text and
semantics are established, and later opens remain independent live presentations.
1. Start with a known current text and open the Editor in a normally sized window.
2. Confirm the text area and bottom-bar controls become available together only after
   the initial text and translated semantics are visible; then edit once.
3. Close the Editor, change the current text from the main window, and reopen it.
4. Save a maximized Editor presentation by maximizing it, closing it, then
   reopening it; verify the next first presentation uses that saved maximized state.
5. Open Find while the Editor is ready; use Tab/Shift+Tab, Enter/Space, and Escape.

**Expected:**
- There is no editable or actionable half-initialized Editor surface.
- The first ready surface contains the exact current text once; reopening uses the
  then-current text and does not retain or append a previous opening's seed.
- Both reduced and maximized first presentations are usable, with no duplicate
  startup message.
- Find keeps its Close/Escape route usable and exposes its translated names and
  descriptions while its semantic controls are available.

#### REG-Q008 — Text Editor readiness and accessibility sign-off matrix
**Goal:** exercise Q-008's dynamic readiness/unavailability behavior in the supported
Electron/Chromium runtime before release sign-off. Record the actual Electron and
Chromium versions from the running app, operating system, and at least one supported
screen-reader stack (for example, Windows Narrator with the installed Edge/WebView
accessibility stack) with the run evidence.

1. With keyboard only, open Editor, Find, Task Editor, Reading Test Questions,
   Quick Calculator, and an Info/About document. For each surface, traverse with
   Tab/Shift+Tab, invoke its normal actions with Enter/Space, and leave it through
   its available Escape/Close route.
2. Where an initializing or unavailable state can be observed safely, confirm native
   fields and normal actions are truthfully disabled or the owned region is inert;
   do not use DevTools or production-state mutation to force failures. Confirm the
   required Close/Continue/Escape route remains usable where that owner provides one.
3. With a screen reader or accessibility inspector, verify the announced names and
   descriptions of dynamically admitted controls, Find replacement controls, Task
   controls, and the Info document's localized unavailable view. Move focus while a
   region changes from initializing to ready or to unavailable and verify focus is
   not stranded in an inert region.
4. Keep each applicable surface open while changing the app language. Confirm Editor,
   Find, Questions, Calculator, Task Editor, and Info refresh their renderer-owned
   semantics without losing their permitted close route. For About, request a
   non-Spanish language and confirm the Spanish document is presented with its actual
   document language metadata while surrounding modal controls use the active UI
   language.
5. In Task Editor, test a clean close, a dirty close with Keep/Cancel, and a dirty
   close with Discard. Repeat the close request from the main/application close path
   while another window or active processing is present when practical. Verify the
   native default/cancel action preserves the Task, and explicit Discard is required
   before a potentially dirty draft can be disposed.

**Expected:**
- Keyboard traversal, accessible names/descriptions, and focus restoration remain
  truthful across readiness changes; no normal action is usable before its owner has
  admitted it.
- A real language change updates live renderer semantics without enabling an owner
  that has become terminally unavailable.
- Task Keep, cancellation, dialog failure, or missing authorization preserves the
  Task and prevents destructive parent/application shutdown consequences; only
  explicit discard authorization permits the relevant close.
- Record exceptional startup, timeout, terminal, and native-dialog-failure branches
  that cannot be induced safely as runtime limits rather than simulating them in the
  product.

---

### REG-TASKS — Task editor (lists, library, links)

#### REG-TASKS-01 Open new task editor + close guard
**Goal:** Task editor window open/close correctly.
1. From the main window, click **New task** (`task-new` SVG icon).
2. Verify the task editor window opens and is interactive (you can add/edit rows).
3. Attempt to close with unsaved changes:
   - Cancel keeps the window open.
   - Confirm closes the window.

**Expected:**
- Window opens.
- Close confirmation behaves correctly.

#### REG-TASKS-02 Save + load task list
**Goal:** saved list can be reopened.
1. Open the Task Editor with **New task** (`task-new` SVG icon).
2. Add 2 rows with distinct values.
3. Save as a new list (name: e.g., "demo").
4. Close editor.
5. Click **Load task** (`task-load` SVG icon) to load a Task in the saved folder.
6. Click Save again and choose the same filename (overwrite).

**Expected:**
- Loaded list shows the same rows + meta name.
- Overwrite confirmation: at most one confirmation (OS dialog); no additional in-app overwrite prompt.

#### REG-TASKS-03 Delete task list
**Goal:** Delete a task is working.
1. Load a previously saved list so a source path is present.
2. Trigger delete; accept the confirmation.
3. Try loading the same list again.

**Expected:**
- Delete removes the file.
- Deleted list is no longer available in the open dialog (or, if force-selected by path, load fails safely with user-facing notice).

#### REG-TASKS-04 Library save/load/delete
**Goal:** Save and load a text row to general library.
1. Save a row to the library (once without comment, once with comment if supported).
2. Open the library modal and verify the saved entry appears.
3. Insert/apply the library entry into the current task list.
4. Delete the library entry and verify it disappears.

**Expected:**
- Library list/save/delete works.
- Confirmation deny is a no-op.

#### REG-TASKS-05 Column widths persistence
**Goal:** Verify exact responsive widths, accessible resizing, and persistence.
1. Open a fresh Task Editor layout with no `task_editor_state.json`.
2. With no vertical scrollbar, inspect the table at a wrapper `clientWidth` of 1093 px.
3. Add enough rows to create a vertical scrollbar and verify the wrapper changes to 1077 px on the reviewed Windows environment.
4. Resize at least two utility columns with pointer input; verify only the target utility column and Reading column change.
5. Focus a divider and exercise Arrow Left, Arrow Right, and Shift+Arrow.
6. During an active pointer drag, try an Arrow key and, on a touch-capable system, a second pointer on another divider.
7. Interrupt a pointer drag with window blur or a window-size change.
8. Narrow the wrapper below the current table minimum, then widen it again.
9. Close and reopen the Task Editor.

**Expected:**
- At 1093 px and 1077 px with fresh defaults, Reading is exactly 420 px and 404 px respectively; the utility total is 672 px.
- The explicit table widths are 1092 px and 1076 px respectively, equal the sum of all seven rendered columns, and leave no horizontal scroll range.
- Pointer and keyboard resizing respect the 250 px Reading minimum and each utility minimum.
- An active pointer drag retains sole ownership: Arrow keys and additional pointers do not modify, replace, cancel, or persist its provisional widths.
- Interrupted pointer resizing restores the pre-drag widths and is not persisted.
- A narrow wrapper shows horizontal scrolling and disables all six dividers; widening re-enables them.
- The Comment and Actions controls remain on one row without clipping or intrinsic column expansion.
- The table order is Text, Comment, Time, %, Left, Link, Actions; the Text width is recalculated from the current wrapper width.
- The six utility widths restore on reopen. After a presentation change, `task_editor_state.json` contains `maximized`, `reduced`, and `columnWidths`; `columnWidths` contains exactly `comentario`, `tiempo`, `percent`, `falta`, `enlace`, and `acciones`, in that canonical order, and no Text width.

#### REG-TASKS-06 Link opening
**Goal:** link opening respects https + allowlist rules.
1. Open Tasks editor and add a row with Link populated.
2. Test cases:
   a) https://example.com (first time): confirm dialog; can "trust host"; opens.
   b) https://example.com (after trusting): opens without confirm.
   c) http://example.com: blocked; show "Link blocked."
   d) Local absolute path (e.g., C:\Users\...\file.pdf):
      - With an existing file: confirm dialog; opens if accepted.
      - With a missing file: show "File not found."

**Expected:**
- Confirm prompt appears for (a) and (d) and not for (b).
- (c) is blocked with user-visible notice.
- Local path opens only if the file exists and the user confirms.

#### REG-TASKS-07 Task editor window geometry persistence
**Goal:** Task editor geometry keeps the same size/position after close.
1. Open the task editor, move it to a noticeable position, and resize it to a distinctive size.
2. Close and reopen the task editor.
3. Verify the position and size are restored.

**Expected:**
- Position and reduced size are restored.

#### REG-TASKS-08 Task input validation and radical-cutover persistence
**Goal:** Task Editor input behavior matches the approved contract and rejects
nonconforming persisted data without migration or repair.
1. Open a new Task Editor with one reading row.
2. In Time, enter `1:2:03`; verify invalid feedback, then blur the field.
3. Enter `1:02:03` and commit it with Enter.
4. In %, enter `101%`, then blur; repeat with `25` and commit it.
5. Clear the task name and the reading text, click Save, then correct each
   field and save a valid task.
6. Close the Task Editor and reopen the valid task; verify its Time and %
   values round trip unchanged.
7. With a copy of that saved task file, change one persisted row value to a
   decimal (for example, `"tiempoSeconds": 12.5`) or add an unknown row
   property. Attempt to load it, then inspect the file again.
8. With a copy of `tasks/library.json`, make one library entry nonconforming
   in the same way. Open the reading library and inspect the file again.

**Expected:**
- `1:2:03` and `101%` show invalid styling and `aria-invalid="true"` while
  editing; blur restores the prior canonical values.
- Valid Time uses `HH:MM:SS`; valid Percentage uses `N%` and stores an integer.
- A failed save marks the required empty field, moves focus to the first
  failure, and retains the existing user-facing notice.
- Invalid task or library data is rejected with no migration, compatibility
  fallback, repair, or rewrite. The original file bytes remain unchanged.

---

### REG-CRONO — Stopwatch + floating window

#### REG-CRONO-01 Start/pause/reset in main
**Goal:** stopwatch controls behave correctly.
1. Start (`play` SVG icon), wait, pause (`pause` SVG icon), then stop/reset (`stop` SVG icon).
2. Confirm display changes as expected.

**Expected:**
- Time increments while running; reset returns to 00:00:00.

#### REG-CRONO-02 Stopwatch independence from current text
**Goal:** current-text changes preserve stopwatch state, while Real WPM follows the text and accumulated elapsed time.
1. Set non-empty current text and start the stopwatch; allow time to accumulate.
2. While running, replace the text with other non-empty text; confirm the stopwatch keeps advancing.
3. Clear current text (trash in Main); confirm the stopwatch continues and Real WPM is blank.
4. Load non-empty current text while still running, then pause the stopwatch.
5. Confirm Real WPM uses the new text's word count and the full accumulated time.
6. Clear the text while paused; confirm elapsed time and paused state are preserved and Real WPM is blank.
7. Load non-empty text while still paused; confirm Real WPM recalculates without changing elapsed time.

**Expected:**
- Text replacement, append, and clearing do not start, pause, or reset the stopwatch.
- Real WPM is blank with no words; when text is available, calculation uses current words and cumulative elapsed time according to the existing running/paused update rules.

#### REG-CRONO-03 Floating window state sync + unfocused behavior
**Goal:** floating window remains usable when main is unfocused.
1. Enable floating window (label may appear as **VF**/**FW** depending language).
2. Alt-tab away (unfocus app), then interact with floating window (play/pause/stop).
3. Verify state remains consistent when returning to main.

**Expected:**
- Floating window remains usable while main is unfocused and stays synchronized with main stopwatch state.

---

### REG-SNAPSHOTS — Snapshot save modal, editable tags, and shared catalog semantics

#### REG-SNAPSHOTS-01 Multi-select chips, inline custom-tag creation, and normalized duplicate suppression
**Goal:** each category accepts multiple tags, retains unavailable values as removable chips, and exposes inline creation only when no normalized exact match already exists.
1. Set non-empty text and open **Save text snapshot** (`text-snapshot-save` SVG icon).
2. In the `Language` selector, choose two values consecutively. Confirm each becomes a removable chip, the selector stays open, and neither chosen value remains available in its list.
3. Remove one chip with the pointer and another with keyboard activation; confirm focus returns to that category's selector and the removed value is offered again.
4. In the `Type` selector, type `Short story`.
5. Confirm the first visible option is **Create "Short story"**.
6. Activate it and confirm `Short story` becomes a chip without closing the modal or selector.
7. Cancel and reopen **Save text snapshot** (`text-snapshot-save` SVG icon). Confirm no draft chips are restored, while `Short story` remains available as a normal catalog option in the `Type` selector.
8. Type variants such as `short story` and ` short   story ` into the same selector.
9. In a default-tag case, type `ficcion` and inspect the same list.
10. With a custom tag selected, open **Manage tags**, remove that custom tag from the visible catalog, return to the save prompt, and confirm its chip remains visible and removable.
11. While an inline custom tag is being saved, use **Confirm**, **Cancel**, and **Manage tags** in separate attempts; confirm the latest request takes effect after the save settles. Simulate one failed catalog save and confirm a deferred **Confirm** leaves the draft open without committing it.

**Expected:**
- The create affordance appears first and only when there is no normalized exact match in the current category.
- Chosen values are represented by independently removable icon-named chips; each category's selector remains a one-value-at-a-time candidate picker.
- Creating the tag selects it immediately and keeps the modal usable; it does not lose selections made in other categories.
- Canceling the modal discards its draft assignments; reopening starts without chips, while successfully created custom tags remain normal catalog options.
- Normalized duplicates are suppressed for existing custom tags and for existing default labels.
- Deferred actions occur only after the serialized catalog writes settle; cancellation still closes after a failed save, while a deferred confirm after a failed save does not commit the draft.

#### REG-SNAPSHOTS-02 Tag manager create/hide/restore/order semantics
**Goal:** the dedicated manager owns tag administration, reversible hiding of defaults, and persisted visible order.
1. Open **Save text snapshot** (`text-snapshot-save` SVG icon) and confirm the main prompt exposes a normal-size localized **Manage tags** button instead of an icon-only affordance.
2. Open the manager and confirm **New tag**, **Sort A-Z**, and **Restore hidden defaults** are normal-size text buttons.
3. Click **New tag**, type a draft label, then press `Escape`.
4. Confirm only the draft is cancelled and the manager remains open.
5. Reopen **New tag**, create a distinctive custom tag in one category, and confirm it appears at the end of that category.
6. Hide one default tag and accept the confirmation.
7. Use **Restore hidden defaults** for that category.
8. Use **Sort A-Z**, then move one visible tag manually.
9. Close the manager, reopen **Save text snapshot** (`text-snapshot-save` SVG icon), and inspect the same category order.

**Expected:**
- The manager opens as a shared renderer modal and moves focus into a manager control on open.
- `Escape` inside the draft input cancels only the draft, not the whole manager.
- Hide/delete confirmations are explicit and do not close the surrounding flow unexpectedly.
- New custom tags append at the end of the visible category order.
- Restored hidden defaults append at the end of the category; if several are restored at once, they follow that category's baseline default order.
- `Sort A-Z` is a real persisted reorder, and later manual moves become the authoritative visible order.
- The snapshot-save selectors reflect the same category order immediately after the manager closes.

#### REG-SNAPSHOTS-03 Shared batch unit-tag prompt reuses the editable catalog
**Goal:** batch unit tagging reuses the same snapshot-tag prompt, manager access path, labels, and effective catalog as current-text snapshot save.
1. Ensure at least one distinctive custom snapshot tag exists from REG-SNAPSHOTS-01 or REG-SNAPSHOTS-02.
2. Enter the batch planner with a multi-unit plan.
3. Open **Tags** for one eligible unit.
4. Confirm the same custom tag appears in the matching category and uses the same visible ordering as the current-text snapshot-save modal.
5. Open **Manage tags** from the batch tag prompt, make one safe catalog change, return to the prompt, and inspect the selector again.
6. Apply multiple tags in at least one category and return to the planner summary.

**Expected:**
- The batch unit-tag flow reuses the same effective snapshot-tag catalog and prompt contract as the current-text snapshot-save flow.
- Custom labels resolve from the current editable snapshot-tag preferences, not from raw canonical values.
- Manager changes made from the batch prompt are reflected immediately in the same prompt and in the planner's tag summary, which lists the selected labels grouped by category.

#### REG-SNAPSHOTS-04 Snapshot load compatibility with custom or non-catalog tags
**Goal:** canonical current-text snapshots accept semantically valid custom or non-catalog tags.
1. Prepare the optional fixtures from 3.4 or equivalent real files under `config/saved_current_texts/`.
2. Load `snapshot_non_catalog_language.json` through the normal **Load text snapshot** (`text-snapshot-load` SVG icon) flow.
3. Load `snapshot_unknown_custom_tag.json` through the normal **Load text snapshot** (`text-snapshot-load` SVG icon) flow.
4. If either custom fixture tag is currently visible in the manager, remove it from the editable catalog, then load the file again.

**Expected:**
- Snapshot load accepts valid metadata arrays such as `es-cl` and `fr-CA` even though those values are outside the default language catalog.
- Snapshot load also accepts valid custom tag arrays even when their values are no longer present in the current editable catalog.
- In all cases, only the snapshot `text` is applied to current-text state; tag metadata is not imported into live UI state.

---

### REG-READING-TEST — Guided reading speed test flow

#### REG-READING-TEST-01 Entry modal: real combinations, live count, and inline exhaustion reset
**Goal:** the entry modal reflects the actual remaining pool and never strands the user in an impossible state.
1. Open the reading speed test entry modal.
2. If the pool is exhausted, confirm the warning appears **inside the modal**, then use **Reset pool** and confirm.
3. Note the current eligible-file count.
4. Select two tag values in one category and confirm entries matching either value remain eligible; then select a tag value in a second category and confirm only entries matching both category conditions remain eligible.
5. Check and uncheck several other filter boxes in different categories.
6. Try to reach a combination that would leave zero matching files.

**Expected:**
- The modal opens even when the pool is exhausted.
- The exhaustion message appears inline in the modal, not as a separate alert.
- Reset is reachable from the same modal and recomputes availability immediately after confirmation.
- The eligible-file count updates live as filters change.
- Multiple selected values within one tag category are ORed; selected tag categories are ANDed with each other and with the existing filters.
- Checkbox interaction locks briefly during recomputation/stabilization.
- Impossible boxes end up disabled instead of allowing a dead-end selection.

#### REG-READING-TEST-02 Entry preconditions block the feature cleanly
**Goal:** the reading test cannot start from a conflicting app state.
1. Start the main stopwatch and try to open the reading speed test.
2. Stop the stopwatch.
3. Open a conflicting secondary window (for example, the editor, task editor, quick calculator, floating window, or preset modal if reachable), then try to open the reading speed test again.

**Expected:**
- The entry modal does not open while preconditions are blocked.
- The user receives one generic blocked-state advice, not a granular breakdown of reasons.
- No reading-test session starts.

#### REG-READING-TEST-03 Start session + active-session ownership + cancel path
**Goal:** once started, the guided session owns the relevant surfaces and cancel works through the Floating Window.
1. Open the reading test entry modal and choose any available combination.
2. Click **Start**.
3. Confirm the Editor opens, the Floating Window opens, and the main window becomes blocked.
4. Try to use normal main-window interactions while the session is active.
5. Use **Reset/Stop** from the Floating Window to cancel the session.

**Expected:**
- Starting the test overwrites the current text with the selected pool file.
- The Editor acts as the reading surface and the Floating Window acts as the session-control surface.
- Main-window interactions, including main stopwatch controls, are blocked while the session is active.
- Cancel closes the Editor and Floating Window, resets the stopwatch, clears current text, and returns the main window to normal interaction.
- Cancel does **not** roll back the consumed pool entry; its row remains `used: true` in `config/reading_test_pool_state.json`.

#### REG-READING-TEST-04 Finish path with questions modal
**Goal:** question-backed pool entries insert the comprehension step before preset creation.
1. Reset the pool if needed.
2. Start the reading test with a pool entry that has questions.
3. Finish the session from the Floating Window with **Pause**.
4. In the questions modal, press **Check result** with at least one unanswered question.
5. Answer all questions, press **Check result**, then change one or more answers and press **Check result** again.
6. Continue by using either the dedicated **Continue** button or the normal window close affordance.
7. Close the preset modal without saving and verify Main's WPM and selected preset. Repeat the flow, change the proposed WPM, and save the preset.

**Expected:**
- `Pause` stops the session and closes the Editor and Floating Window before the questions modal appears.
- The modal shows single-choice questions, a random-guess baseline, and the developer feedback email.
- Incomplete answers are rejected for scoring until every question has one selected option.
- Results are aggregate only (`X / T` and percentage), plus the chance of getting at least that score by random guessing; the UI does not reveal which answers were right or wrong.
- Re-checking updates the aggregate result without altering the overall guided path.
- Closing the questions modal behaves the same as pressing **Continue**.
- After the questions step resolves, the preset modal opens with the normalized measured WPM as an editable proposal; Main's WPM and preset selection remain unchanged until a preset is selected.
- Closing without saving preserves Main's WPM and preset selection; saving and selecting the new preset applies the saved WPM, including an edited value.

#### REG-READING-TEST-05 Finish path without questions modal
**Goal:** entries without valid questions skip the inserted step and go directly to preset creation.
1. Reset the pool if needed.
2. Start the reading test with a pool entry that does **not** have questions.
3. Finish the session from the Floating Window with **Pause**.

**Expected:**
- The Editor and Floating Window close.
- No questions modal appears.
- The flow continues directly to the preset modal.
- If the measured raw WPM falls outside the preset range, the value is clamped rather than aborting the flow.

#### REG-READING-TEST-06 Pool persistence, exhaustion, reset, and snapshot compatibility
**Goal:** reading-test pool state persists on disk and remains compatible with the normal snapshot flow.
1. Use or cancel enough reading-test runs to consume all starter pool entries.
2. Open the reading test again.
3. Confirm the modal shows the exhausted-pool warning inline and still exposes **Reset pool**.
4. Inspect `config/reading_test_pool_state.json` and locate one consumed pool entry.
5. Confirm that entry contains `"used": true`.
6. Inspect the corresponding pool JSON file under `config/saved_current_texts/reading_speed_test_pool/`.
7. Confirm the file contains no inline `testUsed`.
8. Use **Reset pool** and confirm.
9. Inspect the same state entry again and confirm `"used": false`.
10. Load one of the pool JSON files through the normal **Load snapshot** flow.

**Expected:**
- Exhaustion is handled inside the entry modal, not by blocking entry with a separate alert.
- Pool reset clears external `used` state without rewriting the content files in the dedicated pool folder.
- Pool files use the canonical text-snapshot schema and may include the optional validated `readingTest` field, but never inline usage state.
- Normal snapshot loading accepts pool files with optional `readingTest` and applies only the `text` to current text.

#### REG-READING-TEST-07 Pool acquisition/import via Drive link and native picker
**Goal:** additional pool files can be acquired/imported without manual filesystem navigation.
1. Open the reading speed test entry modal.
2. Click `Get more files`.
3. Confirm the official Google Drive folder opens externally.
4. Click `Import files...` and choose a valid standalone `.json` whose destination filename is new to the runtime pool.
5. Confirm the summary toast reports the import and that the live pool state updates in the still-open modal.
6. Click `Import files...` again and select a `.zip` containing:
   - at least one valid pool `.json`
   - at least one invalid/broken `.json`
7. Confirm the summary distinguishes imported items from validation/archive failures.
8. Re-import a filename that already exists in the runtime pool and test both duplicate branches:
   - `Skip duplicates`
   - `Replace duplicates`

**Expected:**
- The Drive link uses the app's normal external-link behavior.
- The native picker accepts mixed `.json`/`.zip` selections.
- Valid imported files are installed into `config/saved_current_texts/reading_speed_test_pool/`.
- Invalid JSON/invalid pool candidates are rejected without crashing the flow.
- Duplicate handling is explicit and keyed by destination filename in the runtime pool.
- After import, the open modal recomputes the eligible count and available combinations immediately.

---

### REG-LIFECYCLE — Application termination and window behavior

#### REG-LIFECYCLE-01 Close, Quit, and session preservation
**Goal:** termination respects active work; visibility changes and auxiliary-window closure do not terminate the app.
1. With a dirty Task Editor, request Main close and refuse disposal; verify the draft and app remain available. Repeat and discard; verify the app exits. Test explicit Quit separately where available.
2. In separate sessions, request termination during extraction and during a pool-sourced Reading Test. Relaunch and check current text: a cancelled extraction must not apply; Reading Test clears pool text in `arming`/`running` and retains it in `result`/`questions`/`preset`.
3. Close an auxiliary window while Main remains open. Start the stopwatch, minimize and restore Main, and check the session. On macOS also test Hide, Hide Others, and Dock reactivation; record actual window visibility and focus.

**Expected:**
- Main close and explicit Quit use the same orderly termination path; Task refusal prevents termination, while approval closes dependent windows and exits the process.
- Auxiliary close, minimize, and native Hide do not terminate the application. A Reading Test window may still perform its normal feature-specific cancellation.
- Record platform and actual native behavior; automated simulations do not verify window-manager routing or remote cleanup.

#### REG-LIFECYCLE-02 One active instance per profile
**Goal:** a repeated launch preserves the active session and never starts a second Main for the same profile.
1. Start toT in a disposable profile, minimize Main, and launch toT again with that profile. On Windows repeat with source and portable launches sharing the same effective profile.
2. Repeat during first-run language selection and while the existing Main Window is handling a quit attempt. Confirm the second process cannot restart startup or change the quit decision.
3. Quit the original process and reopen that profile. Launch another explicitly isolated profile in parallel.

**Expected:**
- The first process owns the profile until it exits. The second launch requests presentation of the existing window, subject to operating-system focus rules, and creates no second Main Window.
- The same process can still open its ordinary auxiliary windows. Distinct profiles have independent ownership.

---

### REG-MENU — Menu actions and routing (Guide/Instructions/FAQ/About)

#### REG-MENU-01 Open Guide/Instructions/FAQ
**Goal:** info modal loads content and scrolls to section.
1. Open Guide (guia_basica), then Instructions, then FAQ via menu.
2. Confirm correct section visible.

**Expected:**
- Info modal opens; content loads from `public/info/*` and scroll targeting works.

#### REG-MENU-02 About modal hydration
**Goal:** About shows version + runtime info when available.
1. Open About.
2. Confirm version and environment fields are populated (or show N/A safely).

**Expected:**
- No crash; safe fallback when APIs unavailable.

#### REG-MENU-03 Link opening restrictions
**Goal:** external links are restricted; app docs open properly (packaged preferred).
1. From About (or other UI link points), attempt to open:
   - GitHub release/docs links (allowed host)
   - DOI links from “Enlaces de interés” (allowed host)
2. (Packaged build) open bundled docs (LICENSE, PRIVACY, JP2/OpenJPEG runtime license/provenance docs, etc.) if wired in UI.

**Expected:**
- Only HTTPS + allowlisted hosts are opened externally (GitHub/DOI set).
- App docs open via OS viewer; missing docs yield safe failure.
- JP2/runtime legal-provenance entries, when present in About, open through the same `open-app-doc` path as the rest of the packaged app docs.

#### REG-MENU-04 OCR disconnect menu action reachable
**Goal:** Preferences exposes the OCR disconnect action when the feature is present.
1. Open the Preferences menu.
2. Locate **Disconnect Google OCR**.
3. Trigger it and follow either the cancel path or the success/not-connected path.

**Expected:**
- Menu action is reachable from Preferences.
- It routes into the same disconnect flow covered by REG-OCR-04/05.

---

### REG-PERSIST — Persistence sanity

#### REG-PERSIST-01 Files created as expected (clean run)
**Goal:** app creates minimal state files.
1. Clean run launch.
2. Perform: set text, change mode, select a preset, open editor once, toggle editor spellcheck once, change editor text size once, and complete one valid picker-based text extraction selection.
3. Close app.
4. Verify config files exist (`user_settings.json`, `snapshot_tags.json`, `current_text.json`, `editor_state.json`, `text_extraction_state.json`).

**Expected:**
- Files exist; JSON is valid; no zero-byte corruption.
- `user_settings.json` reflects the current language/mode; `editor_state.json` reflects the current Editor spellcheck and text-size preferences.

#### REG-PERSIST-02 Restore with existing config
**Goal:** relaunch loads last state.
1. Relaunch app.
2. Confirm:
   - last text restored
   - last language/mode restored
   - selected preset restored
   - last spellcheck preference restored
   - last editor text size restored

**Expected:**
- State matches prior session (unless intentionally cleared).

#### REG-PERSIST-03 Snapshots folder + subfolder load (relaunch)
**Goal:** snapshots work under `config/saved_current_texts/` (including subfolders) across relaunch.
1. Set a known text `TP1`.
2. Click **Save text snapshot** (`text-snapshot-save` SVG icon) and save as `sub/persist_TP1.json` under `config/saved_current_texts/` (create `sub/` if needed).
3. Close app and relaunch.
4. Click **Load text snapshot** (`text-snapshot-load` SVG icon), select `sub/persist_TP1.json`, confirm overwrite.

**Expected:**
- Snapshot remains on disk after relaunch.
- Loading from a descendant subfolder works and overwrites current text.

#### REG-PERSIST-03A Batch auto-snapshot naming and collision safety
**Goal:** repeated batch auto-snapshot saves do not overwrite earlier files and remain usable after relaunch.
1. Run a multi-unit batch that produces at least one automatic snapshot.
2. Note the created snapshot filename(s) under `config/saved_current_texts/`.
3. Run the same batch again without deleting the earlier snapshot files.
4. Confirm the second run creates new files instead of overwriting the previous ones.
5. Close the app and relaunch.
6. Load one of the collision-suffixed batch snapshot files through **Load text snapshot** (`text-snapshot-load` SVG icon).

**Expected:**
- Batch auto snapshots are created under `config/saved_current_texts/`.
- Repeated runs with the same unit names create deterministic collision-safe filenames, for example by adding a suffix such as `_2`.
- Existing snapshot files are not overwritten silently.
- Collision-suffixed snapshots remain loadable after relaunch.

#### REG-PERSIST-03B Snapshot tag catalog persistence
**Goal:** custom snapshot tags, hidden defaults, and per-category order survive app restart.
1. Create at least one custom snapshot tag, hide at least one default tag, and reorder one category through **Manage tags**.
2. Close the app fully.
3. Relaunch the app and open **Save text snapshot** (`text-snapshot-save` SVG icon), then **Manage tags** again.
4. Inspect `snapshot_tags.json` if you need on-disk confirmation.

**Expected:**
- The custom tag still exists after relaunch.
- Hidden defaults remain hidden until explicitly restored.
- The saved visible order for each touched category is preserved after relaunch.
- `snapshot_tags.json`, when inspected, stores the snapshot-tag preferences separately from `user_settings.json`, snapshot files, and i18n bundles.

#### REG-PERSIST-04 Tasks: task persistence and Task Editor presentation state
**Goal:** task feature state and Task Editor presentation preferences reload correctly after restart.
1. Click **New task** (`task-new` SVG icon) to open Tasks editor.
2. Resize at least two columns to non-default widths.
3. Add a row with a distinctive Text + Time and an optional Comment.
4. Save the list (name: e.g., "persist_demo").
5. Save the same row into Library (choose Include comment = Yes).
6. Open an https link to a new host and choose "Trust this host from now on".
7. Move the Tasks editor window to a distinctive position; close the editor; quit the app.
8. Inspect `config/tasks/` and `config/` on disk:
   - `lists/persist_demo.json` exists
   - `library.json` exists
   - `allowed_hosts.json` exists
   - `task_editor_state.json` exists under `config/`
   - `task_editor_state.json` contains `maximized`, `reduced`, and `columnWidths`; `columnWidths` contains exactly `comentario`, `tiempo`, `percent`, `falta`, `enlace`, and `acciones`, in that order, and no Text width
9. Relaunch the app.
10. Open Tasks editor and verify:
    - Window size/position restored and fully visible.
    - Column widths restored.
    - Library entry still present.
    - Opening a link to the trusted host does not prompt again.

**Expected:**
- All files above exist and are valid JSON.
- Tasks state (window geometry, column widths, library, allowed hosts) persists across restart.

#### REG-PERSIST-05 Text extraction picker + OCR runtime state persistence
**Goal:** text extraction persists its picker folder and OCR runtime state files correctly.
1. Use **Text extraction** (`text-extraction-wide` SVG icon) to open a file from a non-default folder and complete or cancel the run after selection.
2. If possible, complete one successful range-based PDF run with the keep-generated-PDF option enabled.
3. If OCR is part of the build, complete OCR activation once.
4. Close the app.
5. Inspect config:
   - `text_extraction_state.json` exists and records the last used directory
   - `ocr_google_drive/token.json` exists after successful OCR activation
   - if keep-mode PDF retention was used, the generated subset PDF exists under the app-owned generated-PDF folder rooted at `app.getPath('userData')/tot-generated-pdfs/`
6. Relaunch the app and open **Text extraction** (`text-extraction-wide` SVG icon) again.
7. Re-open a range-based PDF flow and inspect the keep-generated-PDF control state.

**Expected:**
- Picker state persists and reopens in the last-used directory when that directory still exists.
- Successful OCR activation persists the encrypted token in the profile. The client configuration is read from the app resources.
- Keep-mode retained subset PDFs are stored under the app-owned generated-PDF root, not beside the original source PDF.
- The retained PDF artifact can persist on disk after the run, but the keep-generated-PDF choice itself is not persisted in config and should reopen at the default unchecked/delete state after restart.
- Relaunch preserves OCR-connected state until disconnect is requested.

#### REG-PERSIST-06 Reading speed test pool persistence
**Goal:** the guided reading-test flow persists its pool state, bundled-visibility preference, and seeded runtime folder correctly across restart.
1. Start from a config where `config/saved_current_texts/reading_speed_test_pool/` and `config/reading_test_pool_state.json` do not exist yet, then launch the app.
2. Before opening the reading speed test entry modal, inspect config on disk.
3. Confirm the runtime pool folder now exists under `config/saved_current_texts/` and that `config/reading_test_pool_state.json` was also created.
4. Complete one reading-test run or cancel one after text reveal.
5. Uncheck `Show built-in test files`.
6. Close the app and relaunch.
7. Re-open the reading test entry modal and inspect `config/reading_test_pool_state.json`.

**Expected:**
- The runtime reading-test pool folder is created/seeded automatically at startup, before the entry modal is opened.
- `reading_test_pool_state.json` is also created at startup and stores `used` separately from the pool JSON content.
- The same file persists `showBundledEntries`, which defaults to `true` on first run and remains `false` after restart if the user disabled built-in test files.
- Used entries persist across app restart until a pool reset is requested.
- The relaunch does not silently restore consumed entries to unused state.

#### REG-PERSIST-07 Reading speed test pool import picker state
**Goal:** the reading-test pool import picker remembers its last successful directory independently of text extraction.
1. Open the reading speed test entry modal.
2. Use `Import files...` to select any valid import candidate from a non-default folder.
3. Close the app.
4. Inspect config and confirm `reading_test_pool_import_state.json` exists.
5. Relaunch the app, reopen the reading speed test entry modal, and click `Import files...` again.

**Expected:**
- `reading_test_pool_import_state.json` persists the last successful import directory.
- The next import picker opens in that same directory when it still exists.
- This state is separate from `text_extraction_state.json`.

---

### REG-I18N — Language switching and number formatting

#### REG-I18N-01 Switch language via Preferences menu
**Goal:** language selection window is reachable and applies.
1. Menu → Preferences → Language.
2. Confirm the existing filter has focus and, with a screen reader or accessibility inspector, that the exact persisted current-language option is selected.
3. Move keyboard focus to another option and confirm focus movement does not change the selected state.
4. Select a different language with Enter or Space.
5. Confirm UI text changes and number formatting remains consistent. Reopen the selector, including after selecting an unfamiliar UI language, and verify that its bilingual shell remains usable.
6. Search `maori`, `espanol`, `中文`, `zh-Hans`, `chino`, `Chinese`, `mandarín`, `Mandarin`, and both qualified Chinese names. Verify the expected options, unchanged autonyms, ordering, and no duplicates; try a query with no results and clear it.
7. Select an option found by an alternative term with the keyboard, reopen the selector, and confirm the canonical option remains selected. Repeat a selection using the pointer.
8. Repeat the search and selection checks in the initial first-run chooser using an isolated fresh profile. Inspect focus and selected state with a supported screen reader or accessibility inspector.

**Expected:**
- Language Window shell remains fixed Spanish/English and does not depend on the active renderer language.
- Current selection is exposed through `aria-selected` without a new visual selection style.
- Language selection works and UI strings update; alternative terms select and persist the original catalog ID, while clear restores all selectable options.
- Shared Chinese terms show both script options; qualified terms distinguish them. Non-selectable overlays remain absent.
- Numbers use correct separators per language settings.

#### REG-I18N-02 Cross-window i18n consistency
**Goal:** editor/preset/flotante/quick-calculator reflect language updates.
1. Change language.
2. Open editor, preset modal, floating window, quick calculator, and task editor.
3. In the quick calculator, if needed, derive a large integer result (for example, target `Words` with `00:10:00` and `2500` WPM) so the active thousands separator is visible.

**Expected:**
- Each window applies translations without crash.
- In the editor, the spellcheck toggle label and text-size control labels/tooltips update with the rest of the window text.
- In the quick calculator, the window title, selector labels, row labels, and any visible derived integer formatting follow the active language/settings.

#### REG-I18N-03 Visual tooltip interaction and explicit values
**Goal:** the shared visual presenter follows its declared value and remains separate from accessible semantics.
1. In the Main window or Text Editor, use the pointer and keyboard to activate a control with a visual tooltip. Check its displayed text and dismiss it with Escape without moving focus; move focus away and back to show it again.
2. While a tooltip control has focus, use DevTools on that control to set `data-tot-tooltip` to an empty string and then whitespace. Confirm the normalized empty bubble follows the same focus and Escape behavior. Set a nonblank value and confirm it refreshes; remove the attribute and confirm the bubble disappears or yields to an independently hovered tooltip.
3. Restore the page, switch between Spanish and English while a tooltip is active, and check the value refreshes. Inspect the control with an accessibility inspector or supported screen reader: its name and description remain independently supplied, and the visual bubble is hidden from accessibility APIs.
4. Open PDF page options for a named file and check its filename tooltip on hover and focus.

**Expected:** supplied values use the normal presentation path; an absent attribute does not declare a tooltip. Focus takes priority over a different hovered target, Escape dismisses the visible bubble without moving focus, and visual tooltip changes do not alter the control's name or description.

---

### REG-UPDATER — Manual update check

#### REG-UPDATER-01 Up-to-date path (or failure-safe)
**Goal:** updater check shows a user-visible result and never silently updates.
1. Menu → “Actualizar versión”.
2. Observe dialog result.

**Expected:**
- If up to date: dialog indicates so.
- If network unavailable / API failure: dialog indicates failure (manual path).

---

## 6) Edge Cases / Known-Risk Scenarios (run as needed)

### EDGE-01 Large paste / truncation behavior
**Goal:** app handles oversized text safely.
1. Attempt to paste/drop very large text in editor (well above paste/drop threshold).
2. Attempt to exceed max text size by typing/concatenating until near hard limit.
3. Observe notices and resulting text size.

**Expected:**
- Oversized paste/drop is rejected or limited safely (no freeze/crash).
- Hard-cap overflow paths truncate safely when applicable.
- UI remains responsive and user receives notice on limit/truncation scenarios.

### EDGE-01A Current-text pending honesty on startup
**Goal:** a saved large current text uses the same explicit pending contract during startup.
1. Save or otherwise leave a very large current text in the app.
2. Fully close the app.
3. Relaunch the app and watch the current-text area before counts/time finish settling.

**Expected:**
- If startup settling is still in flight, the shared processing/status bar is visible for current text.
- Main-window controls and menu actions remain locked until the latest current-text settle finishes.
- The current-text pending bar does not show a live elapsed row during startup settle.
- Preview/results/time do not appear normally settled during pending; pending placeholders or the pending styling remain visible until final derived values land.

### EDGE-02 Offline updater
**Goal:** updater fails gracefully without hanging.
1. Disable network.
2. Run updater check.

**Expected:**
- Safe failure dialog; no crash.

### EDGE-03 Invalid startup JSON: distinguish required settings from current text
**Goal:** verify that malformed persisted files do not all share the same recovery policy.

Run each case **independently in an isolated, disposable user-data profile**, with toT fully closed before modifying files. Keep a copy of the deliberately malformed test bytes for comparison after launch; never corrupt the normal user profile.

1. **Global settings:** begin with a working profile and an existing `config/user_settings.json`. Replace its contents with invalid JSON (for example, `{`), then launch toT. After it exits, compare the file with the deliberately corrupted bytes.
2. **Snapshot-tag preferences:** restore a valid profile, then make an existing `config/snapshot_tags.json` malformed. Launch again and compare the file after termination.
3. **Current text:** restore valid settings and snapshot-tag preferences, then make `config/current_text.json` malformed. Launch toT, inspect the initial text and startup behavior, and quit normally.

**Expected:**
- **Global settings:** invalid existing JSON is rejected during startup admission. toT does not reach READY; it attempts a user-facing native startup-failure notice and terminates through managed shutdown. The rejected `user_settings.json` bytes are not replaced with defaults or automatically restored from backups.
- **Snapshot-tag preferences:** malformed existing preferences likewise prevent normal startup; the application discloses the startup failure and terminates without rewriting the rejected `snapshot_tags.json` file.
- **Current text:** malformed `current_text.json` is handled as recoverable working text. The application diagnoses the read failure, initializes with empty current text, and can reach normal startup. The ordinary quit-time best-effort save may replace the malformed file with `{ "text": "" }`; preservation of its original bytes is **not** guaranteed.
- These cases must not be judged by one common “fallback and remain usable” expectation. A failed native notice does not authorize continuing startup when a required settings file was rejected.

### EDGE-04 Snapshot load: invalid file + outside snapshots tree
**Goal:** invalid/outside selections do not crash and do not change current text.
1. Set a known current text `TE1`.
2. Create `config/saved_current_texts/invalid.json` with invalid JSON (e.g., `{`).
3. Click **Load text snapshot** (`text-snapshot-load` SVG icon) and select `invalid.json`.
4. Click **Load text snapshot** (`text-snapshot-load` SVG icon) again and select a JSON file outside `config/saved_current_texts/` (navigate via dialog).
5. (Advanced) Repeat step 4 via a symlink/junction escape if applicable.

**Expected:**
- Invalid snapshot shows failure notice; current text remains `TE1`.
- Outside-tree selection is rejected with “outside snapshots tree” notice; current text remains `TE1`.
- No crash/hang.

### EDGE-05 Append repeat overflow guards (IPC/text cap)
**Goal:** repeated append fails safely when projected payload/size exceeds limits.
1. Put a large text in clipboard (large enough that repeating with high `N` can exceed limits).
2. Set repeat input to a high value and click **Append clipboard** (`clipboard-append` SVG icon).
3. If current text is already near max size, click **Append clipboard** (`clipboard-append` SVG icon) again with any valid `N`.

**Expected:**
- If projected payload exceeds IPC cap, append is aborted with the same “append too large” behavior.
- If text limit is already reached, append is blocked with text-limit behavior.
- Current text is not corrupted and app remains responsive.

### EDGE-05A Current-text pending lock during large runtime updates
**Goal:** large runtime current-text mutations show one strong pending owner and ignore stale completions.
1. Start with a very large text source, for example a long clipboard payload, a large snapshot, or a large edit from Text Editor typing sync.
2. Trigger a current-text mutation such as **Overwrite clipboard** (`clipboard-overwrite` SVG icon), **Append clipboard** (`clipboard-append` SVG icon), snapshot load, or a debounced Text Editor sync.
3. While the current-text area is still settling, try main-window controls and at least one menu action.
4. If practical, trigger a second current-text mutation before the first settle finishes.

**Expected:**
- The shared processing/status bar shows current-text pending instead of leaving the area looking settled.
- Main-window controls and menu actions stay locked while current-text pending is active.
- The current-text pending bar does not show a live elapsed row during runtime settle or standalone recount.
- Preview reflects the authoritative latest text, while counts/time remain visibly pending until the latest settle finishes.
- If overlapping updates occur, only the latest text-derived completion becomes authoritative; older completions do not leave the UI looking finally settled afterward.

### EDGE-06 Text extraction unsupported format
**Goal:** unsupported files fail with a specific user-visible message and no broken UI state.
1. Try text extraction with an unsupported file extension.
2. Repeat via picker and, if possible, via drag/drop.

**Expected:**
- Unsupported format is rejected safely.
- Processing mode does not get stuck.
- Current text remains unchanged.

### EDGE-07 Text extraction prepared state invalidation
**Goal:** stale prepared runs do not execute against changed/expired source state.
1. Start a flow that reaches route choice or other post-prepare UI.
2. Before continuing, modify, replace, move, or delete the source file if feasible.
3. Continue the flow.

**Expected:**
- Execution is rejected safely if the prepared state is invalid/expired/reused or the source fingerprint changed.
- No stale text is applied.

### EDGE-08 OCR offline/setup failure paths
**Goal:** OCR-specific setup/runtime failures stay specific and recoverable.
1. Disable network and start an OCR-required text extraction run.
2. Re-enable network and try again.
3. If you have a build without bundled OCR credentials, attempt the same run there.

**Expected:**
- Offline OCR shows a connectivity-style failure, not a generic crash.
- Re-running after network restoration can succeed.
- Missing/invalid bundled-credentials builds report the specific setup problem.

---

## 7) Result Recording

Create a short log entry for each run (store wherever the release process stores evidence).

### 7.1 Run metadata (minimum)
- Date/time:
- Version (app):
- Build type: packaged ZIP / dev
- OS:
- Config state: clean first-run / existing
- Network: on/off (if updater tested)
- OCR state before run: disconnected / connected / not available in build

### 7.2 Checklist result
- Release smoke: Pass / Fail
- Full regression: Pass / Fail (if run)

### 7.3 Failure recording rules
For each failure:
- Test ID (e.g., SM-04)
- Observed behavior
- Expected behavior
- Repro steps (if different)
- Issue link created (label: `bug`, plus area label: `i18n` / `presets` / `editor` / `updater` / `crono` / `reading-test`)

---

## 8) Notes for triage (non-invasive)

- Prefer **observable UI outcomes** over timing assumptions.
- If needed, open DevTools only to *observe* console errors; do not mutate runtime state during verification.

---

## See also

* `test/README.md` - automated test layout, runner commands, and suite ownership under `test/**`
* `tools_local/coding_rules/automated_test_policy.md` - policy for automated test design and for production-code changes made in support of testing
