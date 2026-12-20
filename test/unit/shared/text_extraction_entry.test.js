'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createHarness({
  inspectResult = null,
  pdfOptionsImpl = null,
  pdfOptionsResponses = null,
  routeChoiceImpl = null,
  singleFileHeavyImpl = null,
  singleFileHeavyResponses = null,
  requestPreparedImportResult = null,
  requestPreparedImportImpl = null,
  executePreparedTextExtractionResult = null,
  executePreparedTextExtractionImpl = null,
  applyChoice = null,
  applyChoiceImpl = null,
  applyTextViaCanonicalPathResult = null,
  applyTextViaCanonicalPathImpl = null,
  checkTextExtractionPreconditionsImpl = null,
  openTextExtractionPickerImpl = null,
  resolveDroppedFilePathImpl = null,
  revealTextExtractionGeneratedPdfImpl = null,
  startFromSelectedFilesImpl = null,
  startSyntheticSingleFileHeavySplitImpl = null,
  maybeRecoverTextExtractionOcrSetupAndRetryImpl = null,
  alertImpl = null,
} = {}) {
  let capturedSingleFileHeavyOptions = null;
  let capturedApplyPromptOptions = null;
  const applyPayloads = [];
  const notifications = [];
  const toasts = [];
  const toastCalls = [];
  const warnings = [];
  const errors = [];
  let pdfOptionsPromptCount = 0;
  let singleFileHeavyPromptCount = 0;
  let executePreparedTextExtractionCallCount = 0;
  let inspectTextExtractionSelectedFileCallCount = 0;
  let checkTextExtractionPreconditionsCallCount = 0;
  let openTextExtractionPickerCallCount = 0;
  let revealTextExtractionGeneratedPdfLookupCount = 0;
  let syncMainInteractionLockUiCallCount = 0;
  let abortFinalizationActive = false;
  const nextPdfOptionsResponses = Array.isArray(pdfOptionsResponses)
    ? [...pdfOptionsResponses]
    : null;
  const nextSingleFileHeavyResponses = Array.isArray(singleFileHeavyResponses)
    ? [...singleFileHeavyResponses]
    : null;

  const sandbox = {
    window: {
      dispatchEvent() {},
      AppConstants: {
        MAX_CLIPBOARD_REPEAT: 100,
      },
      Notify: {
        alert(key) {
          notifications.push(key);
          alertImpl?.(key);
        },
        toast(key, options) {
          toasts.push(key);
          toastCalls.push({ key, options });
        },
        async promptTextExtractionPdfOptions(options) {
          pdfOptionsPromptCount += 1;
          if (typeof pdfOptionsImpl === 'function') {
            return pdfOptionsImpl({
              options,
              promptCount: pdfOptionsPromptCount,
            });
          }
          if (nextPdfOptionsResponses && nextPdfOptionsResponses.length) {
            return nextPdfOptionsResponses.shift();
          }
          return {
            pdfPageSelection: {
              mode: 'range',
              fromPage: 100,
              toPage: 220,
              selectedPageCount: 121,
              totalPages: 516,
            },
            generatedPdfArtifactPolicy: {
              mode: 'delete',
            },
          };
        },
        async promptTextExtractionRouteChoice(options) {
          if (typeof routeChoiceImpl === 'function') {
            return routeChoiceImpl(options);
          }
          return null;
        },
        async promptTextExtractionSingleFileHeavyPdf(options) {
          capturedSingleFileHeavyOptions = options;
          singleFileHeavyPromptCount += 1;
          if (typeof singleFileHeavyImpl === 'function') {
            return singleFileHeavyImpl(options);
          }
          if (nextSingleFileHeavyResponses && nextSingleFileHeavyResponses.length) {
            return nextSingleFileHeavyResponses.shift();
          }
          return 'cancel';
        },
        async promptTextExtractionApplyChoice(options) {
          capturedApplyPromptOptions = options;
          if (typeof applyChoiceImpl === 'function') {
            return applyChoiceImpl(options);
          }
          return applyChoice;
        },
      },
      getLogger() {
        return {
          debug() {},
          info() {},
          warn(...args) { warnings.push(args); },
          warnOnce() {},
          error(...args) { errors.push(args); },
        };
      },
      RendererI18n: {
        tRenderer(key) {
          return key;
        },
      },
    },
    Event: class Event { constructor(type) { this.type = type; } },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_entry.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_entry.js' });

  const entry = sandbox.window.TextExtractionEntry;
  const textExtractionStatusUi = {
    applyProcessingModeState() {},
    beginAbortFinalization() {
      abortFinalizationActive = true;
    },
    clearPendingExecutionContext() {},
    endAbortFinalization() {
      abortFinalizationActive = false;
    },
    getFinalElapsedValueText() {
      return '0:01';
    },
    isAbortFinalizationActive() {
      return abortFinalizationActive;
    },
    setPendingExecutionContext() {},
  };
  entry.configure({
    getClipboardRepeatCount() {
      return 1;
    },
    async applyTextViaCanonicalPath(payload) {
      applyPayloads.push(payload);
      if (applyTextViaCanonicalPathImpl) return applyTextViaCanonicalPathImpl(payload);
      return applyTextViaCanonicalPathResult || { ok: true };
    },
    getOcrLanguage() {
      return 'en';
    },
    getOptionalElectronMethod(methodName) {
      if (methodName === 'revealTextExtractionGeneratedPdf') {
        revealTextExtractionGeneratedPdfLookupCount += 1;
        if (typeof revealTextExtractionGeneratedPdfImpl === 'function') {
          return revealTextExtractionGeneratedPdfImpl();
        }
        return null;
      }
      if (methodName === 'checkTextExtractionPreconditions') {
        return async () => {
          checkTextExtractionPreconditionsCallCount += 1;
          if (typeof checkTextExtractionPreconditionsImpl === 'function') {
            return checkTextExtractionPreconditionsImpl();
          }
          return { ok: true, canStart: true };
        };
      }
      if (methodName === 'openTextExtractionPicker') {
        return async () => {
          openTextExtractionPickerCallCount += 1;
          if (typeof openTextExtractionPickerImpl === 'function') {
            return openTextExtractionPickerImpl();
          }
          return { ok: true, canceled: true };
        };
      }
      if (methodName === 'inspectTextExtractionSelectedFile') {
        return async () => {
          inspectTextExtractionSelectedFileCallCount += 1;
          return inspectResult || {
            ok: true,
            isPdf: true,
            totalPages: 516,
            fileInfo: {
              fileName: 'book.pdf',
            },
          };
        };
      }
      if (methodName === 'prepareTextExtractionSelectedFile') {
        return async () => ({ ok: true });
      }
      if (methodName === 'executePreparedTextExtraction') {
        return async () => {
          executePreparedTextExtractionCallCount += 1;
          if (executePreparedTextExtractionImpl) return executePreparedTextExtractionImpl();
          return executePreparedTextExtractionResult || {
            ok: true,
            result: {
              state: 'failure',
              processingInputFileName: 'book_pages_100_220.pdf',
              pdfPageSelection: {
                mode: 'range',
                fromPage: 100,
                toPage: 220,
              },
              error: {
                code: 'ocr_input_too_large',
                detailsSafeForLogs: {
                  effectiveInputSizeBytes: 72.4 * 1024 * 1024,
                  providerLimitBytes: 50 * 1024 * 1024,
                },
              },
            },
          };
        };
      }
      return null;
    },
    guardUserAction() {
      return true;
    },
    hasBlockingModalOpen() {
      return false;
    },
    hasCurrentTextSubscription() {
      return true;
    },
    syncMainInteractionLockUi() {
      syncMainInteractionLockUiCallCount += 1;
    },
    textExtractionStatusUi,
    textExtractionBatchFlow: {
      async startFromSelectedFiles(payload) {
        if (typeof startFromSelectedFilesImpl === 'function') {
          return startFromSelectedFilesImpl(payload);
        }
      },
      async startSyntheticSingleFileHeavySplit(payload) {
        if (typeof startSyntheticSingleFileHeavySplitImpl === 'function') {
          return startSyntheticSingleFileHeavySplitImpl(payload);
        }
      },
    },
    isLatestTextExtractionPrepareAttempt() {
      return true;
    },
    async maybeRecoverTextExtractionOcrSetupAndRetry(options) {
      if (typeof maybeRecoverTextExtractionOcrSetupAndRetryImpl === 'function') {
        return maybeRecoverTextExtractionOcrSetupAndRetryImpl(options);
      }
      const { preparation } = options;
      return { preparation };
    },
    async requestPreparedImport(options) {
      if (typeof requestPreparedImportImpl === 'function') {
        return requestPreparedImportImpl(options);
      }
      return requestPreparedImportResult || {
        attemptId: 1,
        preparation: {
          ok: true,
          prepareReady: true,
          prepareFailed: false,
          prepareId: 'prepare-1',
          fileInfo: {
            fileName: 'book.pdf',
            sourceFileSizeBytes: 458 * 1024 * 1024,
          },
          routeChoiceOptions: ['native', 'ocr'],
          routeMetadata: {
            chosenRoute: 'ocr',
            availableRoutes: ['native', 'ocr'],
            heavySplitEligible: false,
          },
        },
      };
    },
    resolveDroppedFilePath(file) {
      if (typeof resolveDroppedFilePathImpl === 'function') {
        return resolveDroppedFilePathImpl(file);
      }
      return '';
    },
  });

  return {
    entry,
    notifications,
    errors,
    toasts,
    toastCalls,
    getCapturedSingleFileHeavyOptions() {
      return capturedSingleFileHeavyOptions;
    },
    getCapturedApplyPromptOptions() {
      return capturedApplyPromptOptions;
    },
    getApplyPayloads() {
      return applyPayloads.map((payload) => ({ ...payload }));
    },
    getPdfOptionsPromptCount() {
      return pdfOptionsPromptCount;
    },
    getSingleFileHeavyPromptCount() {
      return singleFileHeavyPromptCount;
    },
    getExecutePreparedTextExtractionCallCount() {
      return executePreparedTextExtractionCallCount;
    },
    getInspectTextExtractionSelectedFileCallCount() {
      return inspectTextExtractionSelectedFileCallCount;
    },
    getCheckTextExtractionPreconditionsCallCount() {
      return checkTextExtractionPreconditionsCallCount;
    },
    getOpenTextExtractionPickerCallCount() {
      return openTextExtractionPickerCallCount;
    },
    getRevealTextExtractionGeneratedPdfLookupCount() {
      return revealTextExtractionGeneratedPdfLookupCount;
    },
    getWarnings() {
      return warnings.map((args) => [...args]);
    },
    getSyncMainInteractionLockUiCallCount() {
      return syncMainInteractionLockUiCallCount;
    },
    isAbortFinalizationActive() {
      return abortFinalizationActive;
    },
    textExtractionStatusUi,
  };
}

function createDeferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('termination joins a running extraction and does not apply its late result', async () => {
  const execution = createDeferred();
  const started = createDeferred();
  const harness = createHarness({
    executePreparedTextExtractionImpl() {
      started.resolve();
      return execution.promise;
    },
  });
  const operation = harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  await started.promise;
  harness.entry.beginTerminationAttempt();
  harness.entry.admitTermination();
  let settled = false;
  const settlement = harness.entry.waitForTerminationSettlement().then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false);
  execution.resolve({
    ok: true,
    warningAlertKeys: ['renderer.text_extraction.alerts.cleanup_warning'],
    result: { state: 'success', text: 'late text', textApplicability: 'applicable' },
  });
  await operation;
  await settlement;
  assert.equal(settled, true);
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.getApplyPayloads(), []);
  assert.equal(harness.getCapturedApplyPromptOptions(), null);
});

test('an unexpected delegated extraction failure is not acknowledged as successful settlement', async () => {
  const batch = createDeferred();
  const started = createDeferred();
  const failure = new Error('batch failed unexpectedly');
  const harness = createHarness({
    startFromSelectedFilesImpl() { started.resolve(); return batch.promise; },
  });
  const operation = harness.entry.startFromFilePaths({ filePaths: ['first.txt', 'second.txt'], source: 'test' });
  const operationFailure = assert.rejects(operation, /batch failed unexpectedly/);
  await started.promise;
  harness.entry.beginTerminationAttempt();
  harness.entry.admitTermination();
  const settlementFailure = assert.rejects(harness.entry.waitForTerminationSettlement(), /batch failed unexpectedly/);
  batch.resolve(Promise.reject(failure));
  await operationFailure;
  await settlementFailure;
});

test('entry admits one independent file operation until preflight and terminal handling settle', async () => {
  const preconditions = createDeferred();
  const harness = createHarness({
    checkTextExtractionPreconditionsImpl() {
      return preconditions.promise;
    },
  });
  assert.equal(harness.entry.isCurrentOperation(null), false);

  const first = harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\first.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 1);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 1);
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  preconditions.resolve({ ok: true, canStart: true });
  await first;

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('picker cancellation releases admission after its native-picker promise settles', async () => {
  const picker = createDeferred();
  const pickerOpened = createDeferred();
  const harness = createHarness({
    openTextExtractionPickerImpl() {
      pickerOpened.resolve();
      return picker.promise;
    },
  });

  const first = harness.entry.startFromPicker();
  await pickerOpened.promise;
  assert.equal(harness.getOpenTextExtractionPickerCallCount(), 1);

  await harness.entry.startFromPicker();
  assert.equal(harness.getOpenTextExtractionPickerCallCount(), 1);
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  picker.resolve({ ok: true, canceled: true });
  await first;
  await harness.entry.startFromPicker();
  assert.equal(harness.getOpenTextExtractionPickerCallCount(), 2);
});

test('picker preflight stops before native file selection when preconditions reject', async () => {
  const harness = createHarness({
    checkTextExtractionPreconditionsImpl() {
      return {
        ok: true,
        canStart: false,
        guidanceKey: 'renderer.text_extraction.alerts.precondition_blocked',
      };
    },
  });

  await harness.entry.startFromPicker();

  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 1);
  assert.equal(harness.getOpenTextExtractionPickerCallCount(), 0);
  assert.equal(harness.entry.isOperationActive(), false);
  assert.deepEqual(harness.toastCalls.map(({ key, options }) => [key, options.duration]), [
    ['renderer.text_extraction.alerts.precondition_blocked', 'long'],
  ]);
  assert.deepEqual(harness.notifications, []);
});

test('picker rechecks preconditions after selection before inspecting the file', async () => {
  const preconditions = [
    { ok: true, canStart: true },
    {
      ok: true,
      canStart: false,
      guidanceKey: 'renderer.text_extraction.alerts.precondition_blocked',
    },
  ];
  const harness = createHarness({
    checkTextExtractionPreconditionsImpl() {
      return preconditions.shift();
    },
    openTextExtractionPickerImpl() {
      return {
        ok: true,
        canceled: false,
        filePaths: ['C:\\docs\\book.pdf'],
      };
    },
  });

  await harness.entry.startFromPicker();

  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
  assert.equal(harness.getOpenTextExtractionPickerCallCount(), 1);
  assert.equal(harness.getInspectTextExtractionSelectedFileCallCount(), 0);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.precondition_blocked']);
});

test('picker failure uses a long notice and cancellation stays silent', async () => {
  for (const failure of [false, true]) {
    const harness = createHarness({
      openTextExtractionPickerImpl() {
        if (failure) throw new Error('picker failed');
        return { ok: true, canceled: true };
      },
    });
    await harness.entry.startFromPicker();
    assert.deepEqual(harness.notifications, []);
    assert.deepEqual(harness.toastCalls.map(({ key, options }) => [key, options.duration]),
      failure ? [['renderer.text_extraction.alerts.picker_error', 'long']] : []);
    assert.equal(harness.getInspectTextExtractionSelectedFileCallCount(), 0);
    assert.equal(harness.entry.isOperationActive(), false);
  }
});

test('dropped-file admission begins before asynchronous path resolution', async () => {
  const droppedPath = createDeferred();
  let resolverCallCount = 0;
  const harness = createHarness({
    resolveDroppedFilePathImpl() {
      resolverCallCount += 1;
      return droppedPath.promise;
    },
  });

  const first = harness.entry.startFromDroppedFiles({
    files: [{ name: 'first.pdf' }],
    source: 'drop',
  });
  assert.equal(resolverCallCount, 1);

  await harness.entry.startFromDroppedFiles({
    files: [{ name: 'second.pdf' }],
    source: 'drop',
  });
  assert.equal(resolverCallCount, 1);
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  droppedPath.resolve('C:\\docs\\first.pdf');
  await first;
});

test('batch handoff retains the admitted operation until Batch settles', async () => {
  const batchCompletion = createDeferred();
  let batchOperation = null;
  const harness = createHarness({
    startFromSelectedFilesImpl({ operation }) {
      batchOperation = operation;
      return batchCompletion.promise;
    },
  });

  const first = harness.entry.startFromFilePaths({
    filePaths: ['C:\\docs\\first.pdf', 'C:\\docs\\second.pdf'],
    source: 'test',
  });
  assert.ok(batchOperation);
  assert.equal(harness.entry.isCurrentOperation(batchOperation), true);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  batchCompletion.resolve();
  await first;
  assert.equal(harness.entry.isCurrentOperation(batchOperation), false);
});

test('single-file apply-choice dismissal retains admission until the terminal prompt closes', async () => {
  const applyChoiceOpened = createDeferred();
  const applyChoiceDismissal = createDeferred();
  const harness = createHarness({
    applyChoiceImpl(options) {
      applyChoiceOpened.resolve(options);
      return applyChoiceDismissal.promise;
    },
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: 'Extracted text',
        textApplicability: 'applicable',
        error: null,
      },
    },
  });

  const first = harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\first.pdf',
    source: 'test',
  });
  await applyChoiceOpened.promise;
  assert.equal(harness.entry.isOperationActive(), true);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  applyChoiceDismissal.resolve(null);
  await first;
  assert.equal(harness.entry.isOperationActive(), false);
  assert.deepEqual(harness.getApplyPayloads(), []);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('retained generated-PDF disclosure reaches the Apply prompt before its optional reveal bridge is resolved', async () => {
  const revealBridgeLookupError = new Error('reveal bridge lookup failed');
  const harness = createHarness({
    revealTextExtractionGeneratedPdfImpl() {
      throw revealBridgeLookupError;
    },
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: 'Extracted text',
        textApplicability: 'applicable',
        generatedPdfArtifact: {
          retained: true,
          fileName: 'book_pages_100_220.pdf',
          retainedArtifactPath: 'C:\\retained\\book_pages_100_220.pdf',
        },
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  const modalOptions = harness.getCapturedApplyPromptOptions();
  assert.deepEqual(
    JSON.parse(JSON.stringify(modalOptions.retainedGeneratedPdf)),
    { fileName: 'book_pages_100_220.pdf' }
  );
  assert.equal(typeof modalOptions.onRevealGeneratedPdf, 'function');
  assert.equal(harness.getRevealTextExtractionGeneratedPdfLookupCount(), 0);
  assert.deepEqual(harness.notifications, []);

  await assert.rejects(modalOptions.onRevealGeneratedPdf(), revealBridgeLookupError);
  assert.equal(harness.getRevealTextExtractionGeneratedPdfLookupCount(), 1);
});

test('single-file retained generated-PDF contract violations are logged without exposing reveal', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: 'Extracted text',
        textApplicability: 'applicable',
        generatedPdfArtifact: {
          retained: true,
          fileName: 'book_pages_100_220.pdf',
        },
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.equal(harness.getCapturedApplyPromptOptions().retainedGeneratedPdf, null);
  const warning = harness.getWarnings().find(([message]) => (
    message === 'Retained generated PDF reveal action omitted because its result contract is invalid:'
  ));
  assert.ok(warning);
  assert.equal(warning[1].artifactType, 'object');
  assert.equal(warning[1].retained, true);
  assert.equal(warning[1].hasFileName, true);
  assert.equal(warning[1].hasRetainedArtifactPath, false);
});

test('stale preparation discard releases admission for the next independent request', async () => {
  const harness = createHarness({
    requestPreparedImportResult: {
      attemptId: 1,
      stale: true,
      preparation: null,
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\first.pdf',
    source: 'test',
  });
  assert.equal(harness.entry.isOperationActive(), false);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('route-choice prompt failure is reported instead of treated as cancellation', async () => {
  const routeChoiceError = new Error('Route-choice modal DOM elements missing.');
  const harness = createHarness({
    routeChoiceImpl() {
      throw routeChoiceError;
    },
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true,
        prepareReady: true,
        prepareFailed: false,
        prepareId: 'prepare-1',
        requiresRouteChoice: true,
        fileInfo: {
          fileName: 'book.pdf',
          sourceFileSizeBytes: 0,
        },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: {
          chosenRoute: null,
          availableRoutes: ['native', 'ocr'],
          heavySplitEligible: false,
        },
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.route_choice_error']);
  assert.equal(harness.errors[0][1], routeChoiceError);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
});

test('PDF-options and apply prompt failures are reported instead of treated as cancellation', async () => {
  const pdfOptionsHarness = createHarness({
    pdfOptionsImpl() {
      throw new Error('PDF options modal DOM elements missing.');
    },
  });
  await pdfOptionsHarness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });
  assert.deepEqual(pdfOptionsHarness.notifications, ['renderer.text_extraction.alerts.pdf_options_error']);
  assert.match(pdfOptionsHarness.errors[0][0], /PDF options modal failed/);
  assert.equal(pdfOptionsHarness.getExecutePreparedTextExtractionCallCount(), 0);

  const applyHarness = createHarness({
    applyChoiceImpl() {
      throw new Error('Apply modal DOM elements missing.');
    },
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: 'Extracted text',
        textApplicability: 'applicable',
        error: null,
      },
    },
  });
  await applyHarness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });
  assert.deepEqual(applyHarness.notifications, ['renderer.text_extraction.alerts.result_modal_error']);
  assert.match(applyHarness.errors[0][0], /apply modal failed/);
  assert.deepEqual(applyHarness.getApplyPayloads(), []);
});

test('Case B heavy-PDF recovery prompt failures use recovery-specific reporting', async () => {
  const harness = createHarness({
    singleFileHeavyImpl() {
      throw new Error('Single-file heavy PDF modal DOM elements missing.');
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.heavy_pdf_recovery_error']);
  assert.equal(harness.getSingleFileHeavyPromptCount(), 1);
  assert.match(harness.errors[0][0], /heavy-PDF recovery modal failed/);
});

test('Case A heavy-PDF recovery prompt failure is reported without starting execution', async () => {
  const modalError = new Error('Case A modal failed');
  const harness = createHarness({
    pdfOptionsResponses: [{ pdfPageSelection: { mode: 'all', fromPage: 1, toPage: 516, selectedPageCount: 516, totalPages: 516 } }],
    singleFileHeavyImpl() { throw modalError; },
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true, prepareReady: true, prepareFailed: false, prepareId: 'prepare-1',
        fileInfo: { fileName: 'book.pdf' },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: { chosenRoute: 'ocr', availableRoutes: ['native', 'ocr'], heavySplitEligible: true },
      },
    },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.equal(harness.getCapturedSingleFileHeavyOptions().caseKind, 'case_a');
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.heavy_pdf_recovery_error']);
  assert.equal(harness.errors[0][1], modalError);
  assert.equal(harness.entry.isOperationActive(), false);
});

test('closing Case A heavy-PDF recovery does not report an error or execute', async () => {
  const harness = createHarness({
    pdfOptionsResponses: [{ pdfPageSelection: { mode: 'all', fromPage: 1, toPage: 516, selectedPageCount: 516, totalPages: 516 } }],
    singleFileHeavyResponses: ['cancel'],
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true, prepareReady: true, prepareFailed: false, prepareId: 'prepare-1',
        fileInfo: { fileName: 'book.pdf' },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: { chosenRoute: 'ocr', availableRoutes: ['native', 'ocr'], heavySplitEligible: true },
      },
    },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.equal(harness.getCapturedSingleFileHeavyOptions().caseKind, 'case_a');
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.errors, []);
});

test('no-text result presentation failure is distinct from a successful dismissal', async () => {
  const result = { ok: true, result: { state: 'success', text: '', textApplicability: 'no_text' } };
  for (const fails of [true, false]) {
    const harness = createHarness({
      executePreparedTextExtractionResult: result,
      applyChoiceImpl() { if (fails) throw new Error('result modal failed'); return null; },
    });
    await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
    assert.deepEqual(harness.notifications, fails ? ['renderer.text_extraction.alerts.result_modal_error'] : []);
    assert.deepEqual(harness.getApplyPayloads(), []);
    if (fails) assert.match(harness.errors[0][0], /apply modal failed/);
  }
});

test('individual modal cancellations and route determination failure remain distinct', async () => {
  const pdfCancellation = createHarness({ pdfOptionsResponses: [null] });
  await pdfCancellation.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(pdfCancellation.notifications, []);
  assert.equal(pdfCancellation.getExecutePreparedTextExtractionCallCount(), 0);

  const routeCancellation = createHarness({
    routeChoiceImpl() { return null; },
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true, prepareReady: true, prepareFailed: false, prepareId: 'prepare-1', requiresRouteChoice: true,
        fileInfo: { fileName: 'book.pdf' },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: { chosenRoute: null, availableRoutes: ['native', 'ocr'], heavySplitEligible: false },
      },
    },
  });
  await routeCancellation.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(routeCancellation.notifications, []);
  assert.equal(routeCancellation.getExecutePreparedTextExtractionCallCount(), 0);

  const routeFailure = createHarness({
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: { ok: true, prepareFailed: true, primaryAlertKey: 'renderer.text_extraction.alerts.route_resolution_failed' },
    },
  });
  await routeFailure.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(routeFailure.notifications, ['renderer.text_extraction.alerts.route_resolution_failed']);
  assert.equal(routeFailure.getExecutePreparedTextExtractionCallCount(), 0);

  const heavyCancellation = createHarness();
  await heavyCancellation.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.equal(heavyCancellation.getCapturedSingleFileHeavyOptions().caseKind, 'case_b');
  assert.deepEqual(heavyCancellation.notifications, []);
});

test('entry releases admission when an unexpected Batch continuation rejection escapes', async () => {
  const harness = createHarness({
    startFromSelectedFilesImpl() {
      return Promise.reject(new Error('Batch continuation failed unexpectedly'));
    },
  });

  await assert.rejects(
    harness.entry.startFromFilePaths({
      filePaths: ['C:\\docs\\first.pdf', 'C:\\docs\\second.pdf'],
      source: 'test',
    }),
    /Batch continuation failed unexpectedly/
  );
  assert.equal(harness.entry.isOperationActive(), false);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 1);
});

test('single-file entry passes source file size into the Case B heavy-PDF modal payload', async () => {
  const harness = createHarness();

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.deepEqual(harness.notifications, []);
  const modalOptions = harness.getCapturedSingleFileHeavyOptions();
  assert.ok(modalOptions);
  assert.equal(modalOptions.caseKind, 'case_b');
  assert.equal(modalOptions.sourceFileName, 'book.pdf');
  assert.equal(modalOptions.sourceFileSizeBytes, 458 * 1024 * 1024);
  assert.equal(modalOptions.selectedRangeFromPage, 100);
  assert.equal(modalOptions.selectedRangeToPage, 220);
  assert.equal(modalOptions.generatedPdfFileName, 'book_pages_100_220.pdf');
  assert.equal(modalOptions.generatedPdfSizeBytes, 72.4 * 1024 * 1024);
  assert.equal(modalOptions.providerLimitBytes, 50 * 1024 * 1024);
  assert.equal(modalOptions.canUseNative, true);
  assert.equal(modalOptions.retainedGeneratedPdf, null);
  assert.equal(modalOptions.onRevealGeneratedPdf, null);
});

test('single-file entry returns to PDF options from the Case A heavy-PDF modal', async () => {
  const harness = createHarness({
    pdfOptionsResponses: [
      {
        pdfPageSelection: {
          mode: 'all',
          fromPage: 1,
          toPage: 516,
          selectedPageCount: 516,
          totalPages: 516,
        },
        generatedPdfArtifactPolicy: {
          mode: 'delete',
        },
      },
      null,
    ],
    singleFileHeavyResponses: ['return_to_pages'],
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true,
        prepareReady: true,
        prepareFailed: false,
        prepareId: 'prepare-1',
        fileInfo: {
          fileName: 'book.pdf',
          sourceFileSizeBytes: 458 * 1024 * 1024,
        },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: {
          chosenRoute: 'ocr',
          availableRoutes: ['native', 'ocr'],
          pdfTotalPages: 516,
          ocrProviderLimitBytes: 50 * 1024 * 1024,
          heavySplitEligible: true,
        },
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.getPdfOptionsPromptCount(), 2);
  assert.equal(harness.getSingleFileHeavyPromptCount(), 1);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  const modalOptions = harness.getCapturedSingleFileHeavyOptions();
  assert.ok(modalOptions);
  assert.equal(modalOptions.caseKind, 'case_a');
  assert.equal(modalOptions.sourceFileName, 'book.pdf');
  assert.equal(modalOptions.sourceFileSizeBytes, 458 * 1024 * 1024);
  assert.equal(modalOptions.totalPages, 516);
  assert.equal(modalOptions.providerLimitBytes, 50 * 1024 * 1024);
});

test('recursive PDF page re-entry retains admission until the returned-to prompt is dismissed', async () => {
  const returnedToPdfOptions = createDeferred();
  const returnedToPdfOptionsOpened = createDeferred();
  const allPagesPdfOptions = {
    pdfPageSelection: {
      mode: 'all',
      fromPage: 1,
      toPage: 516,
      selectedPageCount: 516,
      totalPages: 516,
    },
    generatedPdfArtifactPolicy: {
      mode: 'delete',
    },
  };
  const harness = createHarness({
    pdfOptionsImpl({ promptCount }) {
      if (promptCount === 1) {
        return allPagesPdfOptions;
      }
      returnedToPdfOptionsOpened.resolve();
      return returnedToPdfOptions.promise;
    },
    singleFileHeavyResponses: ['return_to_pages'],
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true,
        prepareReady: true,
        prepareFailed: false,
        prepareId: 'prepare-1',
        fileInfo: {
          fileName: 'book.pdf',
          sourceFileSizeBytes: 458 * 1024 * 1024,
        },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: {
          chosenRoute: 'ocr',
          availableRoutes: ['native', 'ocr'],
          pdfTotalPages: 516,
          ocrProviderLimitBytes: 50 * 1024 * 1024,
          heavySplitEligible: true,
        },
      },
    },
  });

  const first = harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });
  await returnedToPdfOptionsOpened.promise;
  assert.equal(harness.entry.isOperationActive(), true);
  assert.equal(harness.getPdfOptionsPromptCount(), 2);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  returnedToPdfOptions.resolve(null);
  await first;
  assert.equal(harness.entry.isOperationActive(), false);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 3);
});

test('OCR recovery retry retains the original admission through route recovery', async () => {
  const recoveryStarted = createDeferred();
  const recoveryCompletion = createDeferred();
  const recoveryCalls = [];
  const initialPreparation = {
    ok: true,
    prepareReady: true,
    prepareFailed: false,
    prepareId: 'prepare-1',
    requiresRouteChoice: true,
    fileInfo: {
      fileName: 'book.pdf',
      sourceFileSizeBytes: 458 * 1024 * 1024,
    },
    routeChoiceOptions: ['native', 'ocr'],
    routeMetadata: {
      chosenRoute: '',
      availableRoutes: ['native', 'ocr'],
      heavySplitEligible: false,
    },
  };
  const recoveredPreparation = {
    ...initialPreparation,
    prepareId: 'prepare-2',
    requiresRouteChoice: false,
    routeMetadata: {
      ...initialPreparation.routeMetadata,
      chosenRoute: 'ocr',
    },
  };
  const harness = createHarness({
    routeChoiceImpl() {
      return 'ocr';
    },
    maybeRecoverTextExtractionOcrSetupAndRetryImpl(options) {
      recoveryCalls.push(options);
      if (options.routePreference === 'ocr') {
        recoveryStarted.resolve();
        return recoveryCompletion.promise;
      }
      return { preparation: options.preparation };
    },
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: initialPreparation,
    },
  });

  const first = harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });
  await recoveryStarted.promise;
  assert.equal(harness.entry.isOperationActive(), true);
  assert.equal(recoveryCalls.length, 2);
  assert.equal(recoveryCalls[1].routePreference, 'ocr');

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  recoveryCompletion.resolve({
    preparationRun: {
      attemptId: 2,
      preparation: recoveredPreparation,
    },
  });
  await first;
  assert.equal(harness.entry.isOperationActive(), false);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('single-file heavy-split handoff retains the admitted operation until Batch returns', async () => {
  const batchCompletion = createDeferred();
  const batchStarted = createDeferred();
  let batchOperation = null;
  const harness = createHarness({
    pdfOptionsResponses: [
      {
        pdfPageSelection: {
          mode: 'all',
          fromPage: 1,
          toPage: 516,
          selectedPageCount: 516,
          totalPages: 516,
        },
        generatedPdfArtifactPolicy: {
          mode: 'delete',
        },
      },
    ],
    singleFileHeavyResponses: ['split'],
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true,
        prepareReady: true,
        prepareFailed: false,
        prepareId: 'prepare-1',
        fileInfo: {
          fileName: 'book.pdf',
          sourceFileSizeBytes: 458 * 1024 * 1024,
        },
        routeChoiceOptions: ['native', 'ocr'],
        routeMetadata: {
          chosenRoute: 'ocr',
          availableRoutes: ['native', 'ocr'],
          pdfTotalPages: 516,
          ocrProviderLimitBytes: 50 * 1024 * 1024,
          heavySplitEligible: true,
        },
      },
    },
    startSyntheticSingleFileHeavySplitImpl({ operation }) {
      batchOperation = operation;
      batchStarted.resolve();
      return batchCompletion.promise;
    },
  });

  const first = harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });
  await batchStarted.promise;
  assert.ok(batchOperation);
  assert.equal(harness.entry.isCurrentOperation(batchOperation), true);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.deepEqual(harness.toasts, ['renderer.text_extraction.alerts.operation_in_progress']);

  batchCompletion.resolve();
  await first;
  assert.equal(harness.entry.isCurrentOperation(batchOperation), false);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\third.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('individual cleanup warning is immediate before continuing to heavy-PDF splitting', async () => {
  const events = [];
  const harness = createHarness({
    singleFileHeavyResponses: ['split'],
    executePreparedTextExtractionResult: {
      ok: true,
      warningAlertKeys: ['renderer.text_extraction.alerts.cleanup_local_warning'],
      result: { state: 'failure', error: { code: 'ocr_input_too_large' } },
    },
    startSyntheticSingleFileHeavySplitImpl() {
      events.push([...harness.notifications]);
    },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(events, [['renderer.text_extraction.alerts.cleanup_local_warning']]);
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.cleanup_local_warning']);
});

test('single-file cancellation finishes abort finalization only after execution settles', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: {
      ok: true,
      primaryAlertKey: 'renderer.text_extraction.alerts.ocr.cancelled',
      result: {
        state: 'cancelled',
        text: '',
        error: {
          code: 'aborted_by_user',
        },
      },
    },
  });

  harness.textExtractionStatusUi.beginAbortFinalization();
  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.equal(harness.isAbortFinalizationActive(), false);
  assert.equal(harness.getSyncMainInteractionLockUiCallCount(), 1);
  assert.deepEqual(
    harness.toastCalls.map(({ key, options }) => [key, options.duration]),
    [['renderer.text_extraction.alerts.cancellation_complete', 'long']]
  );
  assert.equal(harness.entry.isOperationActive(), false);

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\second.pdf',
    source: 'test',
  });
  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 2);
});

test('single-file no-text success opens the informational prompt but never applies text', async () => {
  const harness = createHarness({
    applyChoice: { mode: 'overwrite', repetitions: 1 },
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: ' \n\t ',
        textApplicability: 'no_text',
        error: null,
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.equal(harness.getCapturedApplyPromptOptions().textApplicability, 'no_text');
  assert.deepEqual(harness.getApplyPayloads(), []);
  assert.deepEqual(harness.notifications, []);
});

test('single-file malformed nominal success fails closed instead of opening no-text prompt', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: '',
        error: null,
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.equal(harness.getCapturedApplyPromptOptions(), null);
  assert.deepEqual(harness.getApplyPayloads(), []);
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.ocr.runtime_error']);
});

test('individual execution distinguishes an active lock, prepared invalidation and generic IPC failure', async () => {
  const cases = [
    [{ ok: false, code: 'ALREADY_ACTIVE', state: { active: true } }, 'operation_in_progress'],
    [{ ok: false, code: 'PREPARED_ID_INVALID', invalidReason: 'fingerprint_mismatch', primaryAlertKey: 'renderer.text_extraction.alerts.prepare_invalid' }, 'prepare_invalid'],
    [{ ok: false, code: 'PREPARED_ID_INVALID', invalidReason: 'prepared_id_invalid', primaryAlertKey: 'renderer.text_extraction.alerts.prepare_invalid' }, 'prepare_invalid'],
    [{ ok: false, code: 'EXECUTE_PREPARED_IPC_FAILED' }, 'execution_error'],
  ];
  for (const [result, alert] of cases) {
    const harness = createHarness({ executePreparedTextExtractionResult: result });
    await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
    const key = `renderer.text_extraction.alerts.${alert}`;
    const toast = alert !== 'execution_error';
    assert.deepEqual(harness.notifications, toast ? [] : [key]);
    assert.deepEqual(harness.toastCalls.map(({ key, options }) => [key, options.duration]),
      toast ? [[key, 'long']] : []);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
  }
});

test('individual execution reports an invalid heavy-split plan as an execution failure', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: {
      ok: true,
      primaryAlertKey: 'renderer.text_extraction.alerts.execution_error',
      result: { state: 'failure', error: { code: 'heavy_split_plan_invalid' } },
    },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.execution_error']);
  assert.deepEqual(harness.toasts, []);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
});

test('individual preparation distinguishes a fingerprint read failure from an IPC failure', async () => {
  const cases = [
    [{ ok: true, prepareFailed: true, error: { code: 'unreadable_or_corrupt' }, primaryAlertKey: 'renderer.text_extraction.alerts.unreadable_or_corrupt' }, 'unreadable_or_corrupt'],
    [{ ok: false, code: 'PREPARE_IPC_FAILED' }, 'prepare_error'],
  ];
  for (const [preparation, alert] of cases) {
    const harness = createHarness({ requestPreparedImportResult: { preparation } });
    await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
    const key = `renderer.text_extraction.alerts.${alert}`;
    assert.deepEqual(harness.notifications, alert === 'prepare_error' ? [key] : []);
    assert.deepEqual(harness.toastCalls.map(({ key, options }) => [key, options.duration]),
      alert === 'prepare_error' ? [] : [[key, 'long']]);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  }
});

test('single-file rejects a success whose applicability contradicts its text', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: {
      ok: true,
      result: {
        state: 'success',
        text: ' \n\t ',
        textApplicability: 'applicable',
        error: null,
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\book.pdf',
    source: 'test',
  });

  assert.equal(harness.getCapturedApplyPromptOptions(), null);
  assert.deepEqual(harness.getApplyPayloads(), []);
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.ocr.runtime_error']);
});

test('an invalid successful native result reports native execution failure without applying text', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: { ok: true, result: { state: 'success', executedRoute: 'native', text: '', textApplicability: 'applicable' } },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.native.runtime_error']);
  assert.deepEqual(harness.getApplyPayloads(), []);
});

test('single-file successful truncation uses a long toast unless termination is in progress', async () => {
  for (const { truncated, termination } of [
    { truncated: true, termination: false },
    { truncated: false, termination: false },
    { truncated: true, termination: true },
  ]) {
    let harness;
    harness = createHarness({
      executePreparedTextExtractionResult: { ok: true, result: { state: 'success', text: 'Text', textApplicability: 'applicable' } },
      applyChoice: { mode: 'overwrite', repetitions: 1 },
      applyTextViaCanonicalPathImpl() {
        if (termination) harness.entry.beginTerminationAttempt();
        return { ok: true, truncated };
      },
    });
    await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
    assert.equal(harness.getApplyPayloads().length, 1);
    assert.deepEqual(harness.notifications, []);
    assert.deepEqual(JSON.parse(JSON.stringify(harness.toastCalls)), truncated && !termination ? [{
      key: 'renderer.main.alerts.apply_truncated', options: { duration: 'long' },
    }] : []);
  }
});

test('actual text application failures keep their distinct notifications', async () => {
  const cases = [
    ['SET_CURRENT_TEXT_FAILED', 'renderer.text_extraction.alerts.apply_error'],
    ['PAYLOAD_TOO_LARGE', 'renderer.text_extraction.alerts.apply_result_too_large'],
    ['TEXT_LIMIT', 'renderer.text_extraction.alerts.apply_result_append_limit'],
  ];
  for (const [code, key] of cases) {
    const harness = createHarness({
      executePreparedTextExtractionResult: { ok: true, result: { state: 'success', text: 'Text', textApplicability: 'applicable' } },
      applyChoice: { mode: 'overwrite', repetitions: 1 },
      applyTextViaCanonicalPathResult: { ok: false, code },
    });
    await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
    assert.equal(harness.getApplyPayloads().length, 1);
    assert.deepEqual(harness.notifications, [key]);
  }
});

test('thrown preparation, execution and application calls retain stage-specific notifications', async () => {
  const preparationHarness = createHarness({ requestPreparedImportImpl() { throw new Error('prepare failed'); } });
  await preparationHarness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(preparationHarness.notifications, ['renderer.text_extraction.alerts.prepare_error']);
  assert.equal(preparationHarness.getExecutePreparedTextExtractionCallCount(), 0);

  const executionHarness = createHarness({ executePreparedTextExtractionImpl() { throw new Error('execute failed'); } });
  await executionHarness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.deepEqual(executionHarness.notifications, ['renderer.text_extraction.alerts.execution_error']);
  assert.deepEqual(executionHarness.getApplyPayloads(), []);

  const applicationHarness = createHarness({
    executePreparedTextExtractionResult: { ok: true, result: { state: 'success', text: 'Text', textApplicability: 'applicable' } },
    applyChoice: { mode: 'overwrite', repetitions: 1 },
    applyTextViaCanonicalPathImpl() { throw new Error('apply failed'); },
  });
  await applicationHarness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.equal(applicationHarness.getApplyPayloads().length, 1);
  assert.deepEqual(applicationHarness.notifications, ['renderer.text_extraction.alerts.apply_error']);
});

test('a failed extraction application alert does not report a start failure', async () => {
  const harness = createHarness({
    executePreparedTextExtractionResult: { ok: true, result: { state: 'success', text: 'Text', textApplicability: 'applicable' } },
    applyChoice: { mode: 'overwrite', repetitions: 1 },
    applyTextViaCanonicalPathImpl() { throw new Error('apply failed'); },
    alertImpl() { throw new Error('notification failed'); },
  });
  await harness.entry.startFromFilePath({ filePath: 'C:\\docs\\book.pdf', source: 'test' });
  assert.equal(harness.getApplyPayloads().length, 1);
  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.apply_error']);
  assert.match(harness.errors[0][0], /text application failed unexpectedly/);
  assert.match(harness.errors[1][0], /text application notice failed/);
});

test('single-file entry shows the OCR image-upload alert without opening the heavy-PDF modal', async () => {
  const harness = createHarness({
    inspectResult: {
      ok: true,
      isPdf: false,
      fileInfo: {
        fileName: 'scan.png',
      },
    },
    requestPreparedImportResult: {
      attemptId: 1,
      preparation: {
        ok: true,
        prepareReady: true,
        prepareFailed: false,
        prepareId: 'prepare-1',
        fileInfo: {
          fileName: 'scan.png',
          sourceFileSizeBytes: 8 * 1024 * 1024,
        },
        routeChoiceOptions: ['ocr'],
        routeMetadata: {
          chosenRoute: 'ocr',
          availableRoutes: ['ocr'],
          heavySplitEligible: false,
        },
      },
    },
    executePreparedTextExtractionResult: {
      ok: true,
      primaryAlertKey: 'renderer.text_extraction.alerts.ocr.image_upload_too_large',
      result: {
        state: 'failure',
        processingInputFileName: 'scan.png',
        error: {
          code: 'ocr_image_upload_too_large',
          detailsSafeForLogs: {
            effectiveInputSizeBytes: 10 * 1024 * 1024,
            providerLimitBytes: 10 * 1024 * 1024,
          },
        },
      },
    },
  });

  await harness.entry.startFromFilePath({
    filePath: 'C:\\docs\\scan.png',
    source: 'test',
  });

  assert.deepEqual(
    harness.notifications,
    ['renderer.text_extraction.alerts.ocr.image_upload_too_large']
  );
  assert.equal(harness.getCapturedSingleFileHeavyOptions(), null);
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
});
