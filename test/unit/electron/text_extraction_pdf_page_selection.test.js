'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createTestTempDir,
} = require('../../helpers/test_temp_paths');
const {
  installElectronModuleMock,
} = require('../../helpers/electron_module_mock');

const {
  canonicalizeGeneratedPdfArtifactPolicy,
  canonicalizePdfPageSelection,
  inspectPdfFile,
  materializePdfPageSelectionInput,
  resolveProcessingInputFileName,
} = require('../../../electron/text_extraction_platform/text_extraction_pdf_selection_pipeline');
const {
  isInsideRuntimeTempRoot,
} = require('../../../electron/app_temp_paths');
const {
  runNativeExtractionRoute,
} = require('../../../electron/text_extraction_platform/native_extraction_route');

const SELECTABLE_PDF_FIXTURE = path.resolve('test/fixtures/pdf/selectable_text_fixture_12_pages.pdf');
const CORE_MODULE_PATH = path.resolve(
  __dirname,
  '../../../electron/text_extraction_platform/text_extraction_prepare_execute_core.js'
);

function loadCoreExports() {
  const restoreElectronModule = installElectronModuleMock();
  delete require.cache[CORE_MODULE_PATH];
  try {
    return require(CORE_MODULE_PATH);
  } finally {
    delete require.cache[CORE_MODULE_PATH];
    restoreElectronModule();
  }
}

const {
  getFileInfo,
} = loadCoreExports();

function loadPdfPageSelectionModuleWithMocks({
  fsOverrides = {},
  appTempPathsOverrides = null,
  warn = () => {},
} = {}) {
  const modulePath = path.resolve(
    __dirname,
    '../../../electron/text_extraction_platform/text_extraction_pdf_selection_pipeline.js'
  );
  const fsModulePath = require.resolve('fs');
  const logModulePath = path.resolve(__dirname, '../../../electron/log.js');
  const appTempPathsModulePath = path.resolve(__dirname, '../../../electron/app_temp_paths.js');
  const originalTargetModule = require.cache[modulePath];
  const originalFsModule = require.cache[fsModulePath];
  const originalLogModule = require.cache[logModulePath];
  const originalAppTempPathsModule = require.cache[appTempPathsModulePath];
  const realFs = require('fs');
  const mockFs = { ...realFs, ...fsOverrides };
  const fakeLog = {
    warn,
    warnOnce() {},
    error() {},
    errorOnce() {},
    debug() {},
    info() {},
  };

  require.cache[fsModulePath] = {
    id: fsModulePath,
    filename: fsModulePath,
    loaded: true,
    exports: mockFs,
  };
  require.cache[logModulePath] = {
    id: logModulePath,
    filename: logModulePath,
    loaded: true,
    exports: {
      get() {
        return fakeLog;
      },
    },
  };

  delete require.cache[appTempPathsModulePath];
  if (appTempPathsOverrides && typeof appTempPathsOverrides === 'object') {
    const actualAppTempPathsModule = require(appTempPathsModulePath);
    require.cache[appTempPathsModulePath] = {
      id: appTempPathsModulePath,
      filename: appTempPathsModulePath,
      loaded: true,
      exports: {
        ...actualAppTempPathsModule,
        ...appTempPathsOverrides,
      },
    };
  }

  delete require.cache[modulePath];
  const loadedModule = require(modulePath);

  function restore() {
    delete require.cache[modulePath];
    if (originalTargetModule) {
      require.cache[modulePath] = originalTargetModule;
    } else {
      delete require.cache[modulePath];
    }
    if (originalFsModule) {
      require.cache[fsModulePath] = originalFsModule;
    } else {
      delete require.cache[fsModulePath];
    }
    if (originalLogModule) {
      require.cache[logModulePath] = originalLogModule;
    } else {
      delete require.cache[logModulePath];
    }
    if (originalAppTempPathsModule) {
      require.cache[appTempPathsModulePath] = originalAppTempPathsModule;
    } else {
      delete require.cache[appTempPathsModulePath];
    }
  }

  return {
    loadedModule,
    restore,
  };
}

test('canonicalizePdfPageSelection normalizes all-pages and contiguous ranges', () => {
  assert.deepEqual(
    canonicalizePdfPageSelection(null, { totalPages: 12 }),
    {
      ok: true,
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }
  );

  assert.deepEqual(
    canonicalizePdfPageSelection(
      {
        mode: 'range',
        fromPage: 3,
        toPage: 5,
      },
      { totalPages: 12 }
    ),
    {
      ok: true,
      pdfPageSelection: {
        mode: 'range',
        fromPage: 3,
        toPage: 5,
        selectedPageCount: 3,
        totalPages: 12,
      },
    }
  );

  assert.equal(
    canonicalizePdfPageSelection(
      {
        mode: 'range',
        fromPage: 5,
        toPage: 3,
      },
      { totalPages: 12 }
    ).ok,
    false
  );
});

test('canonicalizeGeneratedPdfArtifactPolicy defaults to delete and accepts keep', () => {
  assert.deepEqual(canonicalizeGeneratedPdfArtifactPolicy(null), { mode: 'delete' });
  assert.deepEqual(canonicalizeGeneratedPdfArtifactPolicy({ mode: 'keep' }), { mode: 'keep' });
});

test('inspectPdfFile returns page count for selectable fixture', async () => {
  const fileInfo = getFileInfo(SELECTABLE_PDF_FIXTURE);
  const inspection = await inspectPdfFile({ fileInfo });

  assert.equal(inspection.ok, true);
  assert.equal(inspection.isPdf, true);
  assert.equal(inspection.totalPages, 12);
  assert.equal(inspection.error, null);
});

test('materializePdfPageSelectionInput supplies selected pages to the native extraction route and cleans up', async (t) => {
  const fileInfo = getFileInfo(SELECTABLE_PDF_FIXTURE);
  const selection = canonicalizePdfPageSelection(
    {
      mode: 'range',
      fromPage: 2,
      toPage: 3,
    },
    { totalPages: 12 }
  ).pdfPageSelection;

  const materialized = await materializePdfPageSelectionInput({
    fileInfo,
    pdfPageSelection: selection,
    generatedPdfArtifactPolicy: { mode: 'delete' },
  });
  assert.equal(materialized.ok, true);

  t.after(() => {
    const runDir = path.dirname(materialized.effectiveFilePath);
    if (fs.existsSync(runDir)) {
      fs.rmSync(runDir, { recursive: true, force: true });
    }
  });

  assert.equal(materialized.materialized, true);
  assert.equal(materialized.processingInputSource, 'generated_pdf_subset');
  assert.equal(materialized.processingInputFileName, 'selectable_text_fixture_12_pages_pages_02_03.pdf');
  assert.equal(fs.existsSync(materialized.effectiveFilePath), true);
  assert.equal(isInsideRuntimeTempRoot(materialized.effectiveFilePath), true);

  const subsetInspection = await inspectPdfFile({
    fileInfo: getFileInfo(materialized.effectiveFilePath),
  });
  assert.equal(subsetInspection.totalPages, 2);
  assert.equal(resolveProcessingInputFileName({ fileInfo, pdfPageSelection: selection }), materialized.processingInputFileName);

  const nativeResult = await runNativeExtractionRoute({
    filePath: materialized.effectiveFilePath,
  });
  assert.equal(nativeResult.state, 'success');
  assert.equal(nativeResult.executedRoute, 'native');
  assert.equal(nativeResult.provenance.sourceFileExt, 'pdf');
  assert.equal(nativeResult.provenance.metadataSafeForLogs.parserType, 'pdf_text_layer');
  assert.deepEqual(nativeResult.warnings, ['pdf_pages:2']);
  assert.match(nativeResult.text, /Page 2 of 12/);
  assert.match(nativeResult.text, /Page 3 of 12/);
  assert.doesNotMatch(nativeResult.text, /Page 1 of 12/);
  assert.doesNotMatch(nativeResult.text, /Page 4 of 12/);

  const cleanupWarning = materialized.cleanupGeneratedArtifact();
  assert.equal(cleanupWarning, null);
  assert.equal(fs.existsSync(materialized.effectiveFilePath), false);
});

test('materializePdfPageSelectionInput retains subset PDFs under the caller-owned keep directory', async (t) => {
  const retainedDir = createTestTempDir('generated-pdf-keep');
  t.after(() => fs.rmSync(retainedDir, { recursive: true, force: true }));

  const fileInfo = getFileInfo(SELECTABLE_PDF_FIXTURE);
  const selection = canonicalizePdfPageSelection(
    {
      mode: 'range',
      fromPage: 4,
      toPage: 4,
    },
    { totalPages: 12 }
  ).pdfPageSelection;

  const materialized = await materializePdfPageSelectionInput({
    fileInfo,
    pdfPageSelection: selection,
    generatedPdfArtifactPolicy: { mode: 'keep' },
    retainedArtifactsDir: retainedDir,
  });

  assert.equal(materialized.ok, true);
  assert.equal(materialized.materialized, true);
  assert.equal(materialized.generatedPdfArtifact.retained, true);
  assert.equal(materialized.generatedPdfArtifact.policyMode, 'keep');
  assert.equal(materialized.generatedPdfArtifact.retainedArtifactPath, materialized.retainedArtifactPath);
  assert.equal(materialized.retainedArtifactPath.endsWith(path.join('', 'selectable_text_fixture_12_pages_pages_04_04.pdf')), true);
  assert.equal(fs.existsSync(materialized.retainedArtifactPath), true);
  assert.equal(materialized.cleanupGeneratedArtifact(), null);
  assert.equal(fs.existsSync(materialized.retainedArtifactPath), true);
});

test('materializePdfPageSelectionInput preserves subordinate cleanup lineage inside route-owned cleanup warnings', async (t) => {
  const fileInfo = getFileInfo(SELECTABLE_PDF_FIXTURE);
  const selection = canonicalizePdfPageSelection(
    {
      mode: 'range',
      fromPage: 2,
      toPage: 3,
    },
    { totalPages: 12 }
  ).pdfPageSelection;
  const { loadedModule, restore } = loadPdfPageSelectionModuleWithMocks({
    appTempPathsOverrides: {
      cleanupRuntimeTempRunDir(runDir) {
        return {
          warningCode: 'cleanup:runtime_temp_run_dir_cleanup_failed',
          detailsSafeForLogs: {
            stage: 'cleanup_runtime_temp_run_dir',
            runDir,
            resolvedRunDir: runDir,
            runtimeTempRoot: path.join(os.tmpdir(), 'tot-temp'),
            errorName: 'Error',
            errorCode: 'EPERM',
            errorMessage: 'cleanup denied',
          },
        };
      },
    },
  });
  t.after(restore);

  const materialized = await loadedModule.materializePdfPageSelectionInput({
    fileInfo,
    pdfPageSelection: selection,
    generatedPdfArtifactPolicy: { mode: 'delete' },
  });

  assert.equal(materialized.ok, true);
  const cleanupWarning = materialized.cleanupGeneratedArtifact();
  assert.deepEqual(cleanupWarning, {
    warningCode: 'cleanup:pdf_subset_cleanup_failed',
    origin: 'local',
    detailsSafeForLogs: {
      stage: 'cleanup_generated_subset',
      runDir: path.dirname(materialized.effectiveFilePath),
      fileName: 'selectable_text_fixture_12_pages_pages_02_03.pdf',
      cleanupWarningCode: 'cleanup:runtime_temp_run_dir_cleanup_failed',
      cleanupWarningDetails: {
        stage: 'cleanup_runtime_temp_run_dir',
        runDir: path.dirname(materialized.effectiveFilePath),
        resolvedRunDir: path.dirname(materialized.effectiveFilePath),
        runtimeTempRoot: path.join(os.tmpdir(), 'tot-temp'),
        errorName: 'Error',
        errorCode: 'EPERM',
        errorMessage: 'cleanup denied',
      },
    },
  });
});

test('a failed temporary PDF write preserves the write error and cleanup warning', async (t) => {
  const tempDir = createTestTempDir('pdf-materialization-cleanup-failure');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const warn = t.mock.fn();
  const { loadedModule, restore } = loadPdfPageSelectionModuleWithMocks({
    warn,
    fsOverrides: {
      writeFileSync() {
        throw Object.assign(new Error('write failed'), { code: 'ENOSPC' });
      },
    },
    appTempPathsOverrides: {
      createRuntimeTempRunDir() { return tempDir; },
      cleanupRuntimeTempRunDir(runDir) {
        assert.equal(runDir, tempDir);
        return { warningCode: 'cleanup:runtime_temp_run_dir_cleanup_failed', detailsSafeForLogs: { errorCode: 'EPERM' } };
      },
    },
  });
  t.after(restore);
  const result = await loadedModule.materializePdfPageSelectionInput({
    fileInfo: getFileInfo(SELECTABLE_PDF_FIXTURE),
    pdfPageSelection: { mode: 'range', fromPage: 1, toPage: 2, totalPages: 12, selectedPageCount: 2 },
    generatedPdfArtifactPolicy: { mode: 'delete' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'pdf_subset_creation_failed');
  assert.equal(result.error.detailsSafeForLogs.errorCode, 'ENOSPC');
  assert.deepEqual(result.cleanupWarning, { origin: 'local', warningCode: 'cleanup:pdf_subset_cleanup_failed' });
  const { cleanupFailure } = result.error.detailsSafeForLogs;
  assert.equal(cleanupFailure.errorCode, 'EPERM');
  assert.equal(cleanupFailure.stage, 'cleanup_materialization_failure');
  assert.equal(cleanupFailure.runDir, tempDir);
  assert.equal(warn.mock.callCount(), 1);
  assert.deepEqual(warn.mock.calls[0].arguments, ['Generated PDF materialization cleanup failed (ignored):', cleanupFailure]);
});

test('resolveProcessingInputFileName pads range bounds to the source PDF page-count width', () => {
  assert.equal(
    resolveProcessingInputFileName({
      fileInfo: {
        fileName: 'libro_pesado.pdf',
      },
      pdfPageSelection: {
        mode: 'range',
        fromPage: 1,
        toPage: 42,
        totalPages: 516,
      },
    }),
    'libro_pesado_pages_001_042.pdf'
  );

  assert.equal(
    resolveProcessingInputFileName({
      fileInfo: {
        fileName: 'libro_pesado.pdf',
      },
      pdfPageSelection: {
        mode: 'range',
        fromPage: 43,
        toPage: 84,
        totalPages: 2400,
      },
    }),
    'libro_pesado_pages_0043_0084.pdf'
  );
});

test('an out-of-range selection leaves the Keep destination unallocated', async (t) => {
  const tempDir = createTestTempDir('pdf-unallocated-keep');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const retainedDir = path.join(tempDir, 'retained');
  const result = await materializePdfPageSelectionInput({
    fileInfo: getFileInfo(SELECTABLE_PDF_FIXTURE),
    pdfPageSelection: {
      mode: 'range',
      fromPage: 1,
      toPage: 20,
      selectedPageCount: 20,
      totalPages: 20,
    },
    generatedPdfArtifactPolicy: { mode: 'keep' },
    retainedArtifactsDir: retainedDir,
  });

  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'pdf_page_selection_invalid');
  assert.equal(result.error.detailsSafeForLogs.reason, 'bounds_out_of_range');
  assert.equal(result.cleanupWarning, undefined);
  assert.equal(fs.existsSync(retainedDir), false);
});

test('source, range, and serialization failures precede temporary run allocation', async (t) => {
  const tempDir = createTestTempDir('pdf-unallocated-delete');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const createRunDir = t.mock.fn();
  const { loadedModule, restore } = loadPdfPageSelectionModuleWithMocks({
    appTempPathsOverrides: { createRuntimeTempRunDir: createRunDir },
  });
  t.after(restore);

  const materialize = (fileInfo, toPage = 2) => loadedModule.materializePdfPageSelectionInput({
    fileInfo,
    pdfPageSelection: { mode: 'range', fromPage: 1, toPage, totalPages: Math.max(12, toPage), selectedPageCount: toPage },
    generatedPdfArtifactPolicy: { mode: 'delete' },
  });
  const missing = await materialize({ filePath: path.join(tempDir, 'missing.pdf'), fileName: 'missing.pdf', sourceFileKind: 'pdf' });
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'unreadable_or_corrupt');
  assert.equal(missing.error.detailsSafeForLogs.errorCode, 'ENOENT');
  assert.equal(missing.cleanupWarning, undefined);

  const fileInfo = getFileInfo(SELECTABLE_PDF_FIXTURE);
  const invalid = await materialize(fileInfo, 20);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'pdf_page_selection_invalid');
  assert.equal(invalid.error.detailsSafeForLogs.reason, 'bounds_out_of_range');
  assert.equal(invalid.cleanupWarning, undefined);

  const { PDFDocument } = require('pdf-lib');
  t.mock.method(PDFDocument.prototype, 'save', async () => {
    throw new Error('serialization failed');
  });
  const result = await materialize(fileInfo);
  assert.equal(result.ok, false);
  assert.equal(result.error.detailsSafeForLogs.errorMessage, 'serialization failed');
  assert.equal(result.cleanupWarning, undefined);
  assert.equal(createRunDir.mock.callCount(), 0);
});

test('destination allocation failures report subset creation errors for Keep and Delete', async (t) => {
  for (const mode of ['keep', 'delete']) {
    await t.test(mode, async (t) => {
      const retainedDir = createTestTempDir('pdf-subset-allocation-failure');
      t.after(() => fs.rmSync(retainedDir, { recursive: true, force: true }));
      const allocate = t.mock.fn(() => {
        throw Object.assign(new Error('destination access denied'), { code: 'EACCES' });
      });
      const cleanup = t.mock.fn();
      const { loadedModule, restore } = loadPdfPageSelectionModuleWithMocks({
        fsOverrides: { mkdtempSync: allocate, rmSync: cleanup },
        appTempPathsOverrides: { createRuntimeTempRunDir: allocate, cleanupRuntimeTempRunDir: cleanup },
      });
      t.after(restore);

      const result = await loadedModule.materializePdfPageSelectionInput({
        fileInfo: getFileInfo(SELECTABLE_PDF_FIXTURE),
        pdfPageSelection: { mode: 'range', fromPage: 1, toPage: 2, totalPages: 12, selectedPageCount: 2 },
        generatedPdfArtifactPolicy: { mode },
        retainedArtifactsDir: retainedDir,
      });

      assert.equal(result.ok, false);
      assert.equal(result.error.code, 'pdf_subset_creation_failed');
      assert.equal(result.error.detailsSafeForLogs.stage, 'write_subset');
      assert.equal(result.error.detailsSafeForLogs.errorCode, 'EACCES');
      assert.equal(result.cleanupWarning, undefined);
      assert.equal(allocate.mock.callCount(), 1);
      assert.equal(cleanup.mock.callCount(), 0);
    });
  }
});

test('a failed Keep write attempts to remove only its own partial artifact', async (t) => {
  for (const cleanupFails of [false, true]) {
    await t.test(cleanupFails ? 'cleanup is denied' : 'cleanup succeeds', async (t) => {
      const retainedDir = createTestTempDir('pdf-keep-write-failure');
      t.after(() => fs.rmSync(retainedDir, { recursive: true, force: true }));
      const previousRun = fs.mkdtempSync(path.join(retainedDir, 'run-'));
      const previousFile = path.join(previousRun, 'kept.pdf');
      fs.writeFileSync(previousFile, 'previous artifact');
      let partialFile;
      const warn = t.mock.fn();

      const { loadedModule, restore } = loadPdfPageSelectionModuleWithMocks({
        warn,
        fsOverrides: {
          writeFileSync(filePath, bytes) {
            partialFile = filePath;
            fs.writeFileSync(filePath, bytes.subarray(0, 64));
            throw Object.assign(new Error('write failed'), { code: 'EACCES' });
          },
          rmSync(runDir, options) {
            assert.equal(runDir, path.dirname(partialFile));
            if (cleanupFails) throw Object.assign(new Error('cleanup denied'), { code: 'EPERM' });
            fs.rmSync(runDir, options);
          },
        },
      });
      t.after(restore);

      const result = await loadedModule.materializePdfPageSelectionInput({
        fileInfo: getFileInfo(SELECTABLE_PDF_FIXTURE),
        pdfPageSelection: { mode: 'range', fromPage: 1, toPage: 2, totalPages: 12, selectedPageCount: 2 },
        generatedPdfArtifactPolicy: { mode: 'keep' },
        retainedArtifactsDir: retainedDir,
      });

      assert.equal(result.ok, false);
      assert.equal(result.error.code, 'pdf_subset_creation_failed');
      assert.equal(result.error.detailsSafeForLogs.errorCode, 'EACCES');
      assert.equal(fs.existsSync(path.dirname(partialFile)), cleanupFails);
      assert.equal(fs.readFileSync(previousFile, 'utf8'), 'previous artifact');
      assert.equal(warn.mock.callCount(), cleanupFails ? 1 : 0);
      if (cleanupFails) {
        assert.deepEqual(result.cleanupWarning, { origin: 'local', warningCode: 'cleanup:pdf_subset_cleanup_failed' });
        const { cleanupFailure } = result.error.detailsSafeForLogs;
        assert.equal(cleanupFailure.errorCode, 'EPERM');
        assert.equal(cleanupFailure.runDir, path.dirname(partialFile));
        assert.deepEqual(warn.mock.calls[0].arguments, ['Generated PDF materialization cleanup failed (ignored):', cleanupFailure]);
      } else {
        assert.equal(result.cleanupWarning, undefined);
      }
    });
  }
});
