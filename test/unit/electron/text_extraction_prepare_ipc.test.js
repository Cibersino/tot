'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fileSelection = require('../../../electron/text_extraction_platform/text_extraction_file_selection');
const {
  installElectronModuleMock,
} = require('../../helpers/electron_module_mock');

function createIpcMainDouble() {
  const handlers = new Map();

  return {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
    async invoke(channel, event, ...args) {
      if (!handlers.has(channel)) {
        throw new Error(`Missing IPC handler: ${channel}`);
      }
      return handlers.get(channel)(event, ...args);
    },
  };
}

function registerSelection(ipcMain, senderWin) {
  senderWin.webContents.mainFrame = {};
  const event = { sender: senderWin.webContents, senderFrame: senderWin.webContents.mainFrame };
  const selection = fileSelection.createController({ getMainWindow: () => senderWin });
  selection.registerIpc(ipcMain);
  return {
    event,
    selection,
    async select(filePath) {
      const result = await ipcMain.invoke('text-extraction-claim-drop', event, [filePath]);
      assert.equal(result.ok, true);
      return { selectionId: result.selectionId, filePath: result.filePaths[0] };
    },
  };
}

function recordSourceOperations(t, ...paths) {
  const calls = [];
  for (const method of ['statSync', 'readFileSync', 'openSync']) {
    const original = fs[method];
    t.mock.method(fs, method, (filePath, ...args) => {
      if (paths.includes(filePath)) calls.push(method);
      return original(filePath, ...args);
    });
  }
  return calls;
}

function loadPrepareIpcWithElectronMock(senderWin, coreOverrides = null) {
  const coreModulePath = path.resolve(
    __dirname,
    '../../../electron/text_extraction_platform/text_extraction_prepare_execute_core.js'
  );
  const prepareIpcModulePath = path.resolve(
    __dirname,
    '../../../electron/text_extraction_platform/text_extraction_prepare_ipc.js'
  );
  const executeIpcModulePath = require.resolve('../../../electron/text_extraction_platform/text_extraction_execute_prepared_ipc');
  const originalCoreModule = require.cache[coreModulePath];
  const originalExecuteIpcModule = require.cache[executeIpcModulePath];
  const restoreElectronModule = installElectronModuleMock({
    BrowserWindow: {
      fromWebContents(webContents) {
        return webContents === senderWin.webContents ? senderWin : null;
      },
    },
  });

  delete require.cache[coreModulePath];
  const actualCoreModule = require(coreModulePath);
  require.cache[coreModulePath] = {
    id: coreModulePath,
    filename: coreModulePath,
    loaded: true,
    exports: coreOverrides
      ? {
        ...actualCoreModule,
        ...coreOverrides,
      }
      : actualCoreModule,
  };
  delete require.cache[prepareIpcModulePath];
  const prepareIpc = require(prepareIpcModulePath);
  delete require.cache[executeIpcModulePath];
  const executeIpc = require(executeIpcModulePath);

  function restore() {
    delete require.cache[prepareIpcModulePath];
    if (originalExecuteIpcModule) {
      require.cache[executeIpcModulePath] = originalExecuteIpcModule;
    } else {
      delete require.cache[executeIpcModulePath];
    }
    if (originalCoreModule) {
      require.cache[coreModulePath] = originalCoreModule;
    } else {
      delete require.cache[coreModulePath];
    }
    restoreElectronModule();
  }

  return {
    prepareIpc,
    executeIpc,
    restore,
  };
}

test('prepare IPC forwards PDF selection and generated artifact policy into prepared state', async (t) => {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {},
  };
  const { prepareIpc, executeIpc, restore } = loadPrepareIpcWithElectronMock(senderWin);
  t.after(restore);

  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  const selected = await select(path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf'));
  prepareIpc.registerIpc(ipcMain, {
    selection,
    paths: {
      credentialsPath: path.resolve(__dirname, '../../fixtures/missing-ocr-credentials.json'),
      tokenPath: path.resolve(__dirname, '../../fixtures/missing-ocr-token.json'),
      retainedGeneratedPdfArtifactsDir: path.resolve(__dirname, '../../../tmp-generated-pdfs-test'),
    },
  });

  const result = await ipcMain.invoke(
    'text-extraction-prepare-selected-file',
    event,
    {
      ...selected,
      ocrLanguage: 'es',
      planningMode: 'batch',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 2,
        toPage: 3,
      },
      generatedPdfArtifactPolicy: {
        mode: 'keep',
      },
    }
  );

  assert.equal(result.ok, true);
  assert.equal(result.prepareReady, true);
  assert.equal(result.prepareFailed, false);
  assert.match(result.prepareId, /^[0-9a-f-]{36}$/i);
  assert.equal(result.planningMode, 'batch');
  assert.equal(result.fileInfo.fileName, 'selectable_text_fixture_12_pages.pdf');
  assert.equal(result.fileInfo.sourceFileKind, 'pdf');
  assert.deepEqual(result.pdfPageSelection, {
    mode: 'range',
    fromPage: 2,
    toPage: 3,
    selectedPageCount: 2,
    totalPages: 12,
  });
  assert.deepEqual(result.generatedPdfArtifactPolicy, {
    mode: 'keep',
  });
  assert.equal(result.processingInputFileName, 'selectable_text_fixture_12_pages_pages_02_03.pdf');

  const { createController } = require('../../../electron/text_extraction_platform/text_extraction_processing_mode_ipc');
  executeIpc.registerIpc(ipcMain, { selection, paths: {}, controller: createController() });
  await ipcMain.invoke('text-extraction-release-selection', event, selected.selectionId);
  const execution = await ipcMain.invoke('text-extraction-execute-prepared', event, { prepareId: result.prepareId });
  assert.equal(execution.code, 'PREPARED_ID_INVALID');
  assert.equal(execution.invalidReason, 'selection_ended');
});

test('prepared execution stays exclusive until settlement across processing lock replacement', async (t) => {
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const nativeRoute = require('../../../electron/text_extraction_platform/native_extraction_route');
  const firstRouteStarted = Promise.withResolvers();
  const finishFirstRoute = Promise.withResolvers();
  const nativeSuccess = { state: 'success', text: 'Fixture text' };
  const runNative = t.mock.method(nativeRoute, 'runNativeExtractionRoute', async () => {
    if (runNative.mock.callCount() === 0) {
      firstRouteStarted.resolve();
      return finishFirstRoute.promise;
    }
    return nativeSuccess;
  });
  const { executeIpc, restore } = loadPrepareIpcWithElectronMock(senderWin);
  t.after(restore);

  const { createController } = require('../../../electron/text_extraction_platform/text_extraction_processing_mode_ipc');
  const { createPreparedRecord, readSourceFileFingerprint } = require('../../../electron/text_extraction_platform/text_extraction_prepared_store');
  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  const selected = await select(path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf'));
  const controller = createController({ onStateChanged() {} });
  executeIpc.registerIpc(ipcMain, { selection, paths: {}, controller });

  function prepare() {
    return createPreparedRecord({
      selectionId: selected.selectionId,
      fileInfo: {
        filePath: selected.filePath,
        fileName: path.basename(selected.filePath),
        sourceFileExt: 'pdf',
        sourceFileKind: 'pdf',
      },
      routeMetadata: { availableRoutes: ['native'], chosenRoute: 'native' },
      sourceFileFingerprint: readSourceFileFingerprint(selected.filePath),
    }).prepareId;
  }

  const execute = (prepareId, reuseActiveProcessingLock = false) => ipcMain.invoke(
    'text-extraction-execute-prepared', event, { prepareId, reuseActiveProcessingLock }
  );
  const firstExecution = execute(prepare());
  t.after(async () => {
    finishFirstRoute.resolve(nativeSuccess);
    await firstExecution;
  });
  await Promise.race([
    firstRouteStarted.promise,
    firstExecution.then(() => assert.fail('Execution returned before the native route started')),
  ]);
  const retryId = prepare();
  const originalLock = controller.getState().lockId;
  const busy = await execute(retryId, true);
  assert.equal(busy.code, 'ALREADY_ACTIVE');
  assert.equal(busy.state.active, true);
  assert.equal(busy.state.lockId, originalLock);

  assert.equal(controller.requestAbort().ok, true);
  const busyDuringAbort = await execute(retryId);
  assert.equal(busyDuringAbort.code, 'ALREADY_ACTIVE');
  assert.equal(busyDuringAbort.state.active, false);

  const replacement = controller.enter();
  assert.equal(replacement.changed, true);
  const busyWithReplacement = await execute(retryId, true);
  assert.equal(busyWithReplacement.code, 'ALREADY_ACTIVE');
  assert.equal(busyWithReplacement.state.lockId, replacement.state.lockId);
  assert.equal(runNative.mock.callCount(), 1);

  finishFirstRoute.resolve(nativeSuccess);
  const cancelled = await firstExecution;
  assert.equal(cancelled.result.state, 'cancelled');
  assert.equal((await execute(retryId, true)).result.state, 'success');

  runNative.mock.mockImplementationOnce(async () => {
    throw new Error('Fixture native route failure');
  });
  assert.equal((await execute(prepare(), true)).result.state, 'failure');
  assert.equal((await execute(prepare(), true)).result.state, 'success');
  assert.equal(controller.getState().lockId, replacement.state.lockId);
  assert.equal(controller.isActive(), true);

  controller.exit();
  assert.equal((await execute(prepare(), true)).code, 'ACTIVE_SESSION_REQUIRED');
  assert.equal((await execute(prepare())).result.state, 'success');
  assert.equal(controller.isActive(), false);
});

test('prepare IPC reports an unreadable file when fingerprint acquisition fails', async (t) => {
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const { prepareIpc, restore } = loadPrepareIpcWithElectronMock(senderWin);
  t.after(restore);
  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  prepareIpc.registerIpc(ipcMain, { selection, paths: {} });
  const selected = await select(path.resolve(__dirname, '../../fixtures/nonexistent-fingerprint-source.txt'));
  const result = await ipcMain.invoke('text-extraction-prepare-selected-file', event, selected);
  assert.equal(result.prepareFailed, true);
  assert.equal(result.error.code, 'unreadable_or_corrupt');
  assert.equal(result.error.detailsSafeForLogs.stage, 'prepare_fingerprint');
  assert.equal(result.primaryAlertKey, 'renderer.text_extraction.alerts.unreadable_or_corrupt');
});

test('prepare performs no source lookup for rejected callers or selections', async (t) => {
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const filePath = path.resolve('approved-fixture.txt');
  const sourceWork = recordSourceOperations(t, filePath);
  const { prepareIpc, restore } = loadPrepareIpcWithElectronMock(senderWin, {
    prepareSelectedFile() { sourceWork.push('prepare'); },
  });
  t.after(restore);
  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  prepareIpc.registerIpc(ipcMain, { selection, paths: {} });

  const selected = await select(filePath);
  const prepare = (caller, request) => ipcMain.invoke('text-extraction-prepare-selected-file', caller, request);
  assert.equal((await prepare({ ...event, senderFrame: {} }, selected)).code, 'UNAUTHORIZED');
  assert.equal((await prepare(event, {})).code, 'INVALID_FILE_PATH');
  assert.equal((await prepare(event, { filePath: selected.filePath })).code, 'INVALID_SELECTION');
  await ipcMain.invoke('text-extraction-release-selection', event, selected.selectionId);
  assert.equal((await prepare(event, selected)).code, 'INVALID_SELECTION');
  assert.deepEqual(sourceWork, []);
});

test('prepare rejects unsupported extensions and invalid PDF page requests without accessing the source', async (t) => {
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const { prepareIpc, restore } = loadPrepareIpcWithElectronMock(senderWin);
  t.after(restore);
  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  prepareIpc.registerIpc(ipcMain, { selection, paths: {} });

  const pdf = path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf');
  const unsupported = path.resolve('unsupported-fixture.bin');
  const calls = recordSourceOperations(t, pdf, unsupported);
  const selectedUnsupported = await select(unsupported);
  const unsupportedResult = await ipcMain.invoke('text-extraction-prepare-selected-file', event, selectedUnsupported);
  assert.equal(unsupportedResult.error.code, 'unsupported_format');

  const selectedPdf = await select(pdf);
  for (const [pdfPageSelection, reason] of [
    [{ mode: 'invalid' }, 'invalid_mode'],
    [{ mode: 'range', fromPage: 0, toPage: 3 }, 'non_integer_bounds'],
    [{ mode: 'range', fromPage: 3, toPage: 2 }, 'from_page_after_to_page'],
  ]) {
    const result = await ipcMain.invoke('text-extraction-prepare-selected-file', event, {
      ...selectedPdf,
      pdfPageSelection,
    });
    assert.equal(result.error.code, 'pdf_page_selection_invalid');
    assert.equal(result.error.detailsSafeForLogs.reason, reason);
  }
  assert.deepEqual(calls, []);
});

test('PDF inspection consults only the current authorized selection', async (t) => {
  const inspectIpc = require('../../../electron/text_extraction_platform/text_extraction_pdf_inspect_ipc');
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  inspectIpc.registerIpc(ipcMain, { selection });
  const inspect = (caller, request) => ipcMain.invoke('text-extraction-inspect-selected-file', caller, request);
  const filePath = path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf');
  const otherPath = path.resolve('other-fixture.pdf');
  const calls = recordSourceOperations(t, filePath, otherPath);
  const selected = await select(filePath);

  assert.equal((await inspect({ ...event, senderFrame: {} }, selected)).code, 'UNAUTHORIZED');
  assert.equal((await inspect(event, { filePath })).code, 'INVALID_SELECTION');
  assert.equal((await inspect(event, { ...selected, filePath: otherPath })).code, 'INVALID_SELECTION');
  assert.deepEqual(calls, []);

  const result = await inspect(event, selected);
  assert.equal(result.ok, true);
  assert.equal(result.totalPages, 12);
  assert.ok(calls.includes('readFileSync'));
  const workCount = calls.length;

  await select(otherPath);
  assert.equal((await inspect(event, selected)).code, 'INVALID_SELECTION');
  assert.equal(calls.length, workCount);
});

test('prepare IPC forwards forceHeavySplitFullSource into prepareSelectedFile and preserves it in the prepare result', async (t) => {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {},
  };
  let capturedPrepareArgs = null;
  const { prepareIpc, restore } = loadPrepareIpcWithElectronMock(senderWin, {
    async prepareSelectedFile(args) {
      capturedPrepareArgs = args;
      return {
        ok: true,
        prepareReady: true,
        fileInfo: {
          filePath: args.filePath,
          fileName: 'heavy.pdf',
          sourceFileExt: 'pdf',
          sourceFileKind: 'pdf',
          sourceFileSizeBytes: 458 * 1024 * 1024,
        },
        planningMode: 'batch',
        forceHeavySplitFullSource: true,
        executionKind: 'google_drive',
        pdfPageSelection: {
          mode: 'all',
          fromPage: 1,
          toPage: 516,
          selectedPageCount: 516,
          totalPages: 516,
        },
        generatedPdfArtifactPolicy: {
          mode: 'keep',
        },
        processingInputFileName: 'heavy.pdf',
        routeMetadata: {
          fileKind: 'pdf',
          availableRoutes: ['native', 'ocr'],
          chosenRoute: null,
          executionKind: null,
          pdfTriage: 'both',
          triageReason: 'native_text_detected_and_ocr_ready_choice_required',
          ocrSetupState: 'ready',
          pdfPageSelection: {
            mode: 'all',
            fromPage: 1,
            toPage: 516,
            selectedPageCount: 516,
            totalPages: 516,
          },
          generatedPdfArtifactPolicyMode: 'keep',
          heavySplitEligible: true,
          heavySplitPreview: {
            ok: true,
            generatedInputs: [
              {
                inputIndex: 1,
                fromPage: 1,
                toPage: 42,
                pdfPageSelection: {
                  mode: 'range',
                  fromPage: 1,
                  toPage: 42,
                  selectedPageCount: 42,
                  totalPages: 516,
                },
                processingInputFileName: 'heavy_pages_001_042.pdf',
              },
            ],
          },
        },
        requiresRouteChoice: true,
        routeChoiceOptions: ['native', 'ocr'],
        preparedPayload: {
          fileInfo: {
            filePath: args.filePath,
            fileName: 'heavy.pdf',
            sourceFileExt: 'pdf',
            sourceFileKind: 'pdf',
            sourceFileSizeBytes: 458 * 1024 * 1024,
          },
          ocrLanguage: args.ocrLanguage,
          planningMode: 'batch',
          forceHeavySplitFullSource: true,
          pdfPageSelection: {
            mode: 'all',
            fromPage: 1,
            toPage: 516,
            selectedPageCount: 516,
            totalPages: 516,
          },
          generatedPdfArtifactPolicy: {
            mode: 'keep',
          },
          processingInputFileName: 'heavy.pdf',
          routeMetadata: {
            fileKind: 'pdf',
            availableRoutes: ['native', 'ocr'],
            chosenRoute: null,
            executionKind: null,
            pdfTriage: 'both',
            triageReason: 'native_text_detected_and_ocr_ready_choice_required',
            ocrSetupState: 'ready',
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 516,
              selectedPageCount: 516,
              totalPages: 516,
            },
            generatedPdfArtifactPolicyMode: 'keep',
            heavySplitEligible: true,
            heavySplitPreview: {
              ok: true,
              generatedInputs: [
                {
                  inputIndex: 1,
                  fromPage: 1,
                  toPage: 42,
                  pdfPageSelection: {
                    mode: 'range',
                    fromPage: 1,
                    toPage: 42,
                    selectedPageCount: 42,
                    totalPages: 516,
                  },
                  processingInputFileName: 'heavy_pages_001_042.pdf',
                },
              ],
            },
          },
          requiresRouteChoice: true,
          routeChoiceOptions: ['native', 'ocr'],
        },
      };
    },
  });
  t.after(restore);

  const ipcMain = createIpcMainDouble();
  const { event, selection, select } = registerSelection(ipcMain, senderWin);
  prepareIpc.registerIpc(ipcMain, {
    selection,
    paths: {
      credentialsPath: path.resolve(__dirname, '../../fixtures/missing-ocr-credentials.json'),
      tokenPath: path.resolve(__dirname, '../../fixtures/missing-ocr-token.json'),
      retainedGeneratedPdfArtifactsDir: path.resolve(__dirname, '../../../tmp-generated-pdfs-test'),
    },
  });

  const result = await ipcMain.invoke(
    'text-extraction-prepare-selected-file',
    event,
    {
      ...await select(path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf')),
      ocrLanguage: 'es',
      planningMode: 'batch',
      forceHeavySplitFullSource: true,
      pdfPageSelection: {
        mode: 'range',
        fromPage: 100,
        toPage: 220,
      },
      generatedPdfArtifactPolicy: {
        mode: 'keep',
      },
    }
  );

  assert.equal(capturedPrepareArgs.forceHeavySplitFullSource, true);
  assert.equal(result.ok, true);
  assert.equal(result.prepareReady, true);
  assert.equal(result.forceHeavySplitFullSource, true);
  assert.deepEqual(result.pdfPageSelection, {
    mode: 'all',
    fromPage: 1,
    toPage: 516,
    selectedPageCount: 516,
    totalPages: 516,
  });
});
