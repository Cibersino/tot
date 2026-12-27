'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const applicationTermination = require('../../../electron/application_termination');
const snapshotTagCatalog = require('../../../public/js/lib/snapshot_tag_catalog');

function createHarness({
  preparationsByPath,
  ocrAvailabilityResult = { ok: true, available: true, state: 'ready', code: '' },
  launchOcrActivation = null,
  acceptOcrDisclosure = true,
  currentText = '',
  getCurrentTextImpl = null,
  confirmImpl = null,
  promptBatchPlanResult = null,
  onPromptBatchPlan = null,
  executionResultsByProcessingInputFileName = {},
  normalizeExecutionResultApplicability = true,
  promptBatchFinalReportImpl = null,
  useMissingFinalReportDom = false,
  applyTextViaCanonicalPathImpl = null,
  applyTextViaCanonicalPathDependency = undefined,
  getOcrLanguageImpl = undefined,
  guardUserActionImpl = undefined,
  hasBlockingModalOpenImpl = undefined,
  checkTextExtractionPreconditionsImpl = undefined,
  hasCurrentTextSubscriptionImpl = undefined,
  saveCurrentTextSnapshotImpl = undefined,
  snapshotTagsPromptResult = { tags: { language: ['en'] } },
  snapshotTagsPromptImpl = null,
  snapshotSaveResult = { ok: true, filename: 'snapshot.json' },
  processingSessionStateResult = { ok: true, state: { active: true } },
  processingSessionEnterResult = { ok: true },
  processingSessionUpdateResult = { ok: true },
  processingSessionExitResult = { ok: true },
  settingsCache = null,
  syncMainInteractionLockUiImpl = undefined,
  isTerminationAttempt = () => false,
  isTerminationAdmitted = () => false,
  unavailableOptionalElectronMethods = [],
}) {
  let capturedViewModel = null;
  let capturedController = null;
  let capturedFinalReport = null;
  let capturedFinalReportOptions = null;
  const notifications = [];
  const toasts = [];
  let snapshotTagsPromptOptions = null;
  let ocrAvailabilityCallCount = 0;
  let ocrDisclosureCallCount = 0;
  let savedSnapshotPayload = null;
  const savedSnapshotPayloads = [];
  let finalReportPromptAbortFinalizationActive = null;
  let syncMainInteractionLockUiCallCount = 0;
  let enterTextExtractionProcessingSessionCallCount = 0;
  let executePreparedTextExtractionCallCount = 0;
  let checkTextExtractionPreconditionsCallCount = 0;
  const executionEvents = [];
  const processingSessionEvents = [];
  const errorLogs = [];
  const errorOnceLogs = [];
  const warnLogs = [];
  const resolverWarnings = [];
  const snapshotResolverCalls = [];
  const warnOnceLogs = [];
  const preparationRequests = [];

  function buildAllPagesSelection(totalPages) {
    const safeTotalPages = Number(totalPages) || 1;
    return {
      mode: 'all',
      fromPage: 1,
      toPage: safeTotalPages,
      selectedPageCount: safeTotalPages,
      totalPages: safeTotalPages,
    };
  }

  function withMainResultApplicability(execution) {
    if (!normalizeExecutionResultApplicability
      || !execution
      || !execution.result
      || execution.result.state !== 'success') {
      return execution;
    }
    const result = { ...execution.result };
    if (typeof result.text === 'string' && !Object.hasOwn(result, 'textApplicability')) {
      result.textApplicability = result.text.trim() === '' ? 'no_text' : 'applicable';
    }
    if (result.heavySplitExecution && Array.isArray(result.heavySplitExecution.generatedInputs)) {
      result.heavySplitExecution = {
        ...result.heavySplitExecution,
        generatedInputs: result.heavySplitExecution.generatedInputs.map((generatedInput) => {
          if (!generatedInput
            || generatedInput.state !== 'success'
            || Object.hasOwn(generatedInput, 'textApplicability')) {
            return generatedInput;
          }
          return {
            ...generatedInput,
            textApplicability: 'applicable',
          };
        }),
      };
    }
    return {
      ...execution,
      result,
    };
  }

  const textExtractionStatusUi = {
    beginPrepare() {},
    beginAbortFinalization() {},
    endPrepare() {},
    endAbortFinalization() {},
    setPendingExecutionContext() {},
    clearPendingExecutionContext() {},
    getFinalElapsedValueText() {
      return '00:42';
    },
    isAbortFinalizationActive() {
      return false;
    },
  };

  const electronAPI = {
    async openCurrentTextSnapshotsFolder() {
      return { ok: true };
    },
  };
  if (saveCurrentTextSnapshotImpl !== null) {
    electronAPI.saveCurrentTextSnapshot = async (payload) => {
      executionEvents.push({ type: 'snapshot', payload });
      savedSnapshotPayload = payload;
      savedSnapshotPayloads.push(payload);
      if (typeof saveCurrentTextSnapshotImpl === 'function') {
        return saveCurrentTextSnapshotImpl(payload);
      }
      return snapshotSaveResult;
    };
  }

  const sandbox = {
    window: {
      Notify: {
        alert(key) {
          notifications.push(key);
        },
        toast(key, { duration } = {}) {
          toasts.push([key, duration]);
        },
        confirm() {
          return typeof confirmImpl === 'function' ? confirmImpl() : true;
        },
        async promptTextExtractionBatchPlan({ controller }) {
          capturedViewModel = controller.getViewModel();
          capturedController = controller;
          if (typeof onPromptBatchPlan === 'function') {
            const decision = await onPromptBatchPlan(controller);
            if (decision !== undefined) return decision;
          }
          return promptBatchPlanResult;
        },
        async promptTextExtractionOcrActivationDisclosure() {
          ocrDisclosureCallCount += 1;
          return acceptOcrDisclosure;
        },
        async promptSnapshotTags(options) {
          snapshotTagsPromptOptions = options;
          if (typeof snapshotTagsPromptImpl === 'function') {
            return snapshotTagsPromptImpl(options);
          }
          return snapshotTagsPromptResult;
        },
        promptTextExtractionBatchFinalReport(options) {
          const { report } = options;
          capturedFinalReportOptions = options;
          if (typeof promptBatchFinalReportImpl === 'function') {
            return promptBatchFinalReportImpl({ report, textExtractionStatusUi });
          }
          finalReportPromptAbortFinalizationActive = textExtractionStatusUi.isAbortFinalizationActive();
          capturedFinalReport = report;
        },
      },
      getLogger() {
        return {
          debug() {},
          info() {},
          warn(...args) {
            warnLogs.push(args);
          },
          warnOnce(...args) {
            warnOnceLogs.push(args);
          },
          error(...args) {
            errorLogs.push(args);
          },
          errorOnce(...args) {
            errorOnceLogs.push(args);
          },
        };
      },
      RendererI18n: {
        tRenderer(key) {
          const translations = {
            'renderer.text_extraction.batch_plan.pages_all': 'All pages',
            'renderer.text_extraction.batch_plan.tags_none': 'No tags',
            'renderer.snapshots.labels.language': 'Language',
            'renderer.snapshots.labels.type': 'Type',
            'renderer.snapshots.labels.difficulty': 'Difficulty',
            'renderer.snapshots.options.language.en': 'English',
            'renderer.snapshots.options.language.es': 'Spanish',
            'renderer.snapshots.options.type.fiction': 'Ficción',
            'renderer.snapshots.options.type.non_fiction': 'No ficción',
            'renderer.text_extraction.batch_plan.unit_label': 'Unit {index}',
            'renderer.text_extraction.batch_report.snapshot_created': 'Snapshot created: {filename}',
            'renderer.text_extraction.batch_report.snapshot_not_created': 'Snapshot not created',
          };
          return translations[key] || key;
        },
      },
      TextExtractionPdfPageSelection: {
        buildAllPagesSelection,
        canonicalizePageSelection(selection, { totalPages } = {}) {
          const safeTotalPages = Number(totalPages) || 1;
          if (!selection || selection.mode !== 'range') {
            return buildAllPagesSelection(safeTotalPages);
          }
          const fromPage = Number(selection.fromPage);
          const toPage = Number(selection.toPage);
          if (!Number.isInteger(fromPage)
            || !Number.isInteger(toPage)
            || fromPage < 1
            || toPage < fromPage
            || toPage > safeTotalPages) {
            return null;
          }
          return {
            mode: 'range',
            fromPage,
            toPage,
            selectedPageCount: (toPage - fromPage) + 1,
            totalPages: safeTotalPages,
          };
        },
      },
      SnapshotTagCatalog: snapshotTagCatalog,
      AppConstants: {
        BATCH_UNIT_NAME_MAX: 25,
      },
      electronAPI,
    },
    console,
  };

  vm.createContext(sandbox);
  if (launchOcrActivation) {
    for (const fileName of ['text_extraction_ocr_connection_flow.js', 'text_extraction_ocr_activation_recovery.js']) {
      const filePath = path.resolve(__dirname, '../../../public/js', fileName);
      vm.runInContext(fs.readFileSync(filePath, 'utf8'), sandbox, { filename: filePath });
    }
    const ocrConnectionFlow = sandbox.window.TextExtractionOcrConnectionFlow;
    ocrConnectionFlow.configure({
      isTerminationAttempt,
      getOptionalElectronMethod(methodName) {
        if (methodName === 'prepareTextExtractionOcrActivation') return async () => ({ ok: true, ready: true });
        if (methodName === 'launchTextExtractionOcrActivation') return launchOcrActivation;
        return null;
      },
    });
    sandbox.window.TextExtractionOcrActivationRecovery.configure({ ocrConnectionFlow, isTerminationAttempt });
  }
  if (useMissingFinalReportDom) {
    sandbox.document = { getElementById() { return null; } };
    sandbox.window.RendererIcons = { createIconButton() {} };
    sandbox.window.Notify.registerCustomPrompt = (name, handler) => {
      sandbox.window.Notify[name] = (options) => {
        capturedFinalReport = options.report;
        return handler(options);
      };
    };
    const modalSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/text_extraction_batch_final_modal.js'),
      'utf8'
    );
    vm.runInContext(modalSource, sandbox, { filename: 'public/js/text_extraction_batch_final_modal.js' });
  }
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_batch_flow.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_batch_flow.js' });

  const batchFlow = sandbox.window.TextExtractionBatchFlow;
  const operation = { selectionId: 'batch-selection' };
  batchFlow.configure({
    ocrActivationRecovery: sandbox.window.TextExtractionOcrActivationRecovery || null,
    guardUserAction: guardUserActionImpl === undefined ? () => true : guardUserActionImpl,
    hasBlockingModalOpen: hasBlockingModalOpenImpl === undefined ? () => false : hasBlockingModalOpenImpl,
    getOptionalElectronMethod(methodName, options = {}) {
      if (methodName === 'saveCurrentTextSnapshot' || methodName === 'openCurrentTextSnapshotsFolder') {
        snapshotResolverCalls.push({ methodName, options });
        const api = sandbox.window.electronAPI;
        if (!api || typeof api[methodName] !== 'function') {
          resolverWarnings.push(options.unavailableMessage);
          return null;
        }
        return api[methodName].bind(api);
      }
      if (unavailableOptionalElectronMethods.includes(methodName)) {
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
      if (methodName === 'prepareTextExtractionSelectedFile') {
        return async () => ({ ok: true });
      }
      if (methodName === 'checkTextExtractionOcrAvailability') {
        return async () => {
          ocrAvailabilityCallCount += 1;
          return typeof ocrAvailabilityResult === 'function' ? ocrAvailabilityResult() : ocrAvailabilityResult;
        };
      }
      if (methodName === 'executePreparedTextExtraction') {
        return async ({ processingContext }) => {
          executePreparedTextExtractionCallCount += 1;
          const processingInputFileName = processingContext && processingContext.processingInputFileName
            ? processingContext.processingInputFileName
            : '';
          return withMainResultApplicability(
            executionResultsByProcessingInputFileName[processingInputFileName] || null
          );
        };
      }
      if (methodName === 'getTextExtractionProcessingMode') {
        return async () => processingSessionStateResult;
      }
      if (methodName === 'getCurrentText') {
        return async () => typeof getCurrentTextImpl === 'function' ? getCurrentTextImpl() : currentText;
      }
      if (methodName === 'enterTextExtractionProcessingSession') {
        return async () => {
          enterTextExtractionProcessingSessionCallCount += 1;
          return processingSessionEnterResult;
        };
      }
      if (methodName === 'updateTextExtractionProcessingSession') {
        return async (payload) => {
          processingSessionEvents.push({ type: 'update', payload });
          return processingSessionUpdateResult;
        };
      }
      if (methodName === 'exitTextExtractionProcessingSession') {
        return async (payload) => {
          processingSessionEvents.push({ type: 'exit', payload });
          return processingSessionExitResult;
        };
      }
      return null;
    },
    requestPreparedImport: async ({ preparationRequest }) => {
      preparationRequests.push(JSON.parse(JSON.stringify(preparationRequest)));
      return {
        preparation: preparationsByPath[preparationRequest.filePath] || null,
      };
    },
    getOcrLanguage: getOcrLanguageImpl === undefined ? () => 'en' : getOcrLanguageImpl,
    getSettingsCache() {
      return settingsCache || {};
    },
    applyTextViaCanonicalPath: applyTextViaCanonicalPathDependency === undefined
      ? async (payload) => {
        executionEvents.push({ type: 'apply', payload });
        if (typeof applyTextViaCanonicalPathImpl === 'function') {
          return applyTextViaCanonicalPathImpl(payload);
        }
        return { ok: true };
      }
      : applyTextViaCanonicalPathDependency,
    hasCurrentTextSubscription: hasCurrentTextSubscriptionImpl === undefined
      ? () => true
      : hasCurrentTextSubscriptionImpl,
    isCurrentTextExtractionOperation(candidate) {
      return candidate === operation;
    },
    isTerminationAttempt,
    isTerminationAdmitted,
    syncMainInteractionLockUi: syncMainInteractionLockUiImpl === undefined
      ? () => {
        syncMainInteractionLockUiCallCount += 1;
      }
      : syncMainInteractionLockUiImpl,
    textExtractionStatusUi,
  });

  const admittedBatchFlow = {
    ...batchFlow,
    startFromSelectedFiles(options = {}) {
      return batchFlow.startFromSelectedFiles({ ...options, operation });
    },
    startSyntheticSingleFileHeavySplit(options = {}) {
      return batchFlow.startSyntheticSingleFileHeavySplit({ ...options, operation });
    },
  };

  return {
    batchFlow: admittedBatchFlow,
    rawBatchFlow: batchFlow,
    operation,
    toasts,
    getCapturedViewModel() {
      return capturedViewModel;
    },
    getCapturedController() {
      return capturedController;
    },
    getSnapshotTagsPromptOptions() {
      return snapshotTagsPromptOptions;
    },
    getOcrAvailabilityCallCount() {
      return ocrAvailabilityCallCount;
    },
    getOcrDisclosureCallCount() {
      return ocrDisclosureCallCount;
    },
    getCapturedFinalReport() {
      return capturedFinalReport;
    },
    getCapturedFinalReportOptions() {
      return capturedFinalReportOptions;
    },
    getSnapshotProvider() {
      return sandbox.window.electronAPI;
    },
    getSnapshotResolverCalls() {
      return snapshotResolverCalls;
    },
    getResolverWarnings() {
      return resolverWarnings;
    },
    getSavedSnapshotPayload() {
      return savedSnapshotPayload;
    },
    getSavedSnapshotPayloads() {
      return savedSnapshotPayloads.map((payload) => JSON.parse(JSON.stringify(payload)));
    },
    getFinalReportPromptAbortFinalizationActive() {
      return finalReportPromptAbortFinalizationActive;
    },
    getSyncMainInteractionLockUiCallCount() {
      return syncMainInteractionLockUiCallCount;
    },
    getEnterTextExtractionProcessingSessionCallCount() {
      return enterTextExtractionProcessingSessionCallCount;
    },
    getExecutePreparedTextExtractionCallCount() {
      return executePreparedTextExtractionCallCount;
    },
    getCheckTextExtractionPreconditionsCallCount() {
      return checkTextExtractionPreconditionsCallCount;
    },
    getExecutionEvents() {
      return executionEvents.map((event) => JSON.parse(JSON.stringify(event)));
    },
    getProcessingSessionEvents() {
      return processingSessionEvents.map((event) => JSON.parse(JSON.stringify(event)));
    },
    getPreparationRequests() {
      return preparationRequests.map((request) => JSON.parse(JSON.stringify(request)));
    },
    getErrorLogs() {
      return errorLogs.map((args) => JSON.parse(JSON.stringify(args)));
    },
    getErrorOnceLogs() {
      return errorOnceLogs.map((args) => JSON.parse(JSON.stringify(args)));
    },
    getWarnLogs() {
      return warnLogs.map((args) => JSON.parse(JSON.stringify(args)));
    },
    getWarnOnceLogs() {
      return warnOnceLogs.map((args) => JSON.parse(JSON.stringify(args)));
    },
    textExtractionStatusUi,
    notifications,
  };
}

function createPreparation({
  fileName,
  chosenRoute,
  pdfPageSelection,
  heavySplitEligible = false,
  routeChoiceOptions = null,
  fileKind = 'pdf',
}) {
  const options = Array.isArray(routeChoiceOptions)
    ? routeChoiceOptions
    : [chosenRoute];
  const isPdf = fileKind === 'pdf';
  return {
    ok: true,
    prepareReady: true,
    prepareFailed: false,
    fileInfo: {
      fileName,
      sourceFileKind: fileKind,
    },
    routeChoiceOptions: options,
    pdfPageSelection,
    generatedPdfArtifactPolicy: isPdf ? { mode: 'delete' } : null,
    routeMetadata: {
      fileKind,
      chosenRoute,
      availableRoutes: options,
      pdfTotalPages: 12,
      heavySplitEligible,
      heavySplitPreview: heavySplitEligible
        ? {
          generatedInputs: [
            { processingInputFileName: `${fileName}_pages_01_06.pdf` },
          ],
        }
        : null,
    },
  };
}

function createDeferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('planning and repeated preparation map failure context to the same localized description', async () => {
  const cases = [
    ['unsupported_format', 'unsupported_format'],
    ['unreadable_or_corrupt', 'unreadable_or_corrupt'],
    ['native_encrypted_or_password_protected', 'protected_pdf'],
    ['pdf_page_count_unavailable', 'page_count_unavailable'],
    ['pdf_page_selection_invalid', 'page_selection_invalid'],
    ['pdf_subset_creation_failed', 'pdf_generation_failed'],
    ['native_extraction_failed', 'preparation_error'],
    ['heavy_split_plan_invalid', 'preparation_error'],
    ['PREPARE_SHAPE_INVALID', 'preparation_error'],
    ['INSPECT_IPC_FAILED', 'preparation_error'],
    ['ocr_activation_required', 'ocr_activation_required', true],
    ['credentials_missing', 'credentials_missing', true],
    ['credentials_invalid', 'credentials_invalid', true],
    ['ocr_token_state_invalid', 'ocr_token_state_invalid', true],
    ['connectivity_failed', 'ocr_communication_failed', true],
    ['quota_or_rate_limited', 'ocr_usage_restricted', true],
    ['platform_runtime_failed', 'ocr_unavailable', true],
  ];
  for (const [code, category, ocrSetup] of cases) {
    const failure = {
      ok: true,
      prepareFailed: true,
      executionKind: ocrSetup ? 'google_drive' : 'native',
      fileInfo: { fileName: 'broken.pdf', sourceFileKind: 'pdf' },
      routeMetadata: ocrSetup ? { ocrSetupState: 'failure', ocrSetupCode: code } : {},
      error: { code },
    };
    const harness = createHarness({
      preparationsByPath: {
        'broken.pdf': failure,
        'valid.txt': createPreparation({ fileName: 'valid.txt', chosenRoute: 'native', fileKind: 'txt' }),
      },
      promptBatchPlanResult: { action: 'start' },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['broken.pdf', 'valid.txt'], source: 'test' });
    const planInput = harness.getCapturedViewModel().units.flatMap((unit) => unit.inputs)
      .find((input) => input.fileName === 'broken.pdf');
    const reportInput = harness.getCapturedFinalReport().units.flatMap((unit) => unit.inputs)
      .find((input) => input.fileName === 'broken.pdf');
    const expected = `renderer.text_extraction.failure_descriptions.${category}`;
    assert.equal(planInput.failureDescriptionKey, expected, `planning: ${code}`);
    assert.equal(reportInput.failureDescriptionKey, expected, `report: ${code}`);
    assert.equal(reportInput.code, code);
  }
});

test('batch report classifies preparation, execution, application and input-size failures by context', async () => {
  const cases = [
    ['native', { ok: false, code: 'PREPARED_ID_INVALID', invalidReason: 'fingerprint_mismatch' }, null, 'prepared_request_invalid'],
    ['native', { ok: false, code: 'PREPARED_ID_INVALID', invalidReason: 'new_reason' }, null, 'prepared_request_invalid'],
    ['native', { ok: false, code: 'EXECUTE_PREPARED_IPC_FAILED' }, null, 'execution_error'],
    ['native', { ok: false, code: 'ROUTE_RESOLUTION_FAILED' }, null, 'route_unresolved'],
    ['native', { ok: true, result: { state: 'failure', error: { code: 'native_extraction_failed' } } }, null, 'native_execution_error'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'platform_runtime_failed' } } }, null, 'ocr_execution_error'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'heavy_split_plan_invalid' } } }, null, 'execution_error'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'ocr_image_upload_too_large' } } }, null, 'ocr_image_too_large'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'ocr_input_too_large' } } }, null, 'ocr_pdf_too_large'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'provider_api_disabled' } } }, null, 'ocr_unavailable'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'AUTH_FAILED' } } }, null, 'ocr_unavailable'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'connectivity_failed' } } }, null, 'ocr_communication_failed'],
    ['native', { ok: true, result: { state: 'failure', error: { code: 'unreadable_or_corrupt' } } }, null, 'unreadable_or_corrupt'],
    ['ocr', { ok: true, result: { state: 'failure', error: { code: 'unknown_external_code' } } }, null, 'ocr_execution_error'],
    ['native', { ok: true, result: { state: 'success', executedRoute: 'native', text: 5 } }, null, 'native_execution_error'],
    ['native', { ok: true, result: { state: 'success', executedRoute: 'native', text: 'text' } }, 'SET_CURRENT_TEXT_FAILED', 'application_error'],
    ['native', { ok: true, result: { state: 'success', executedRoute: 'native', text: 'text' } }, 'PAYLOAD_TOO_LARGE', null],
    ['native', { ok: true, result: { state: 'success', executedRoute: 'native', text: 'text' } }, 'TEXT_LIMIT', null],
  ];
  for (const [route, execution, applyCode, category] of cases) {
    const harness = createHarness({
      preparationsByPath: { 'file.txt': createPreparation({ fileName: 'file.txt', chosenRoute: route, fileKind: 'txt' }) },
      promptBatchPlanResult: { action: 'start' },
      executionResultsByProcessingInputFileName: { 'file.txt': execution },
      applyTextViaCanonicalPathImpl: () => ({ ok: false, code: applyCode }),
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['file.txt'], source: 'test' });
    const record = harness.getCapturedFinalReport().units[0].inputs[0];
    assert.equal(record.state, 'failed');
    assert.equal(record.failureDescriptionKey, category ? `renderer.text_extraction.failure_descriptions.${category}` : undefined);
    if (applyCode) assert.equal(record.code, applyCode);
  }
});

test('batch planning and reporting preserve an IPC preparation code while classifying the failure', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'broken.pdf': { ok: false, code: 'PREPARE_IPC_FAILED' },
      'valid.txt': createPreparation({ fileName: 'valid.txt', chosenRoute: 'native', fileKind: 'txt' }),
    },
    promptBatchPlanResult: { action: 'start' },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['broken.pdf', 'valid.txt'], source: 'test' });
  const input = harness.getCapturedViewModel().units.flatMap((unit) => unit.inputs)
    .find((item) => item.fileName === 'broken.pdf');
  const record = harness.getCapturedFinalReport().units.flatMap((unit) => unit.inputs)
    .find((item) => item.fileName === 'broken.pdf');
  const expected = 'renderer.text_extraction.failure_descriptions.preparation_error';
  assert.equal(input.failureDescriptionKey, expected);
  assert.equal(record.failureDescriptionKey, expected);
  assert.equal(record.code, 'PREPARE_IPC_FAILED');
});

test('batch report retains child failure attribution without hiding original-level failures', async () => {
  for (const childCaused of [true, false]) {
    const harness = createHarness({
      preparationsByPath: { 'heavy.pdf': createPreparation({ fileName: 'heavy.pdf', chosenRoute: 'ocr', heavySplitEligible: true }) },
      promptBatchPlanResult: { action: 'start' },
      executionResultsByProcessingInputFileName: {
        'heavy.pdf': {
          ok: true,
          result: {
            state: 'failure',
            executedRoute: 'ocr',
            error: { code: childCaused ? 'ocr_conversion_failed' : 'heavy_split_plan_invalid' },
            heavySplitExecution: {
              ...(childCaused ? { failureOrigin: 'children' } : {}),
              generatedInputs: [
                { fileName: 'first.pdf', state: 'failed', errorCode: 'ocr_input_too_large' },
                { fileName: 'second.pdf', state: 'failed', errorCode: 'invalid_execution_result' },
                { fileName: 'third.pdf', state: 'cancelled', errorCode: 'aborted_by_user' },
                { fileName: 'fourth.pdf', state: 'omitted' },
              ],
            },
          },
        },
      },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['heavy.pdf'], source: 'test' });
    const parent = harness.getCapturedFinalReport().units[0].inputs[0];
    assert.equal(parent.failureDescriptionKey, childCaused ? undefined : 'renderer.text_extraction.failure_descriptions.execution_error');
    assert.equal(parent.generatedInputs[0].failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.ocr_pdf_too_large');
    assert.equal(parent.generatedInputs[1].failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.ocr_execution_error');
    assert.equal(Object.hasOwn(parent.generatedInputs[2], 'failureDescriptionKey'), false);
    assert.equal(Object.hasOwn(parent.generatedInputs[3], 'failureDescriptionKey'), false);
    assert.equal(parent.generatedInputs[0].code, 'ocr_input_too_large');
  }
});

test('batch report retains an earlier failed split child after later cancellation', async () => {
  const harness = createHarness({
    preparationsByPath: { 'heavy.pdf': createPreparation({ fileName: 'heavy.pdf', chosenRoute: 'ocr', heavySplitEligible: true }) },
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'heavy.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          error: { code: 'aborted_by_user' },
          heavySplitExecution: { generatedInputs: [
            { fileName: 'failed.pdf', state: 'failed', errorCode: 'ocr_conversion_failed' },
            { fileName: 'cancelled.pdf', state: 'cancelled_before_route_dispatch', errorCode: 'aborted_by_user' },
            { fileName: 'omitted.pdf', state: 'omitted' },
          ] },
        },
      },
    },
  });
  await harness.batchFlow.startSyntheticSingleFileHeavySplit({ filePath: 'heavy.pdf' });
  const parent = harness.getCapturedFinalReport().units[0].inputs[0];
  assert.equal(parent.state, 'cancelled');
  assert.deepEqual(Array.from(parent.generatedInputs, (input) => input.state), ['failed', 'cancelled', 'omitted']);
  assert.equal(parent.generatedInputs[0].failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.ocr_execution_error');
  assert.equal(Object.hasOwn(parent.generatedInputs[1], 'failureDescriptionKey'), false);
});

test('batch rejects a missing operation context before starting its preflight', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
    },
  });

  await harness.rawBatchFlow.startFromSelectedFiles({
    filePaths: ['C:\\docs\\document.pdf'],
    source: 'test',
    actionId: 'test-missing-operation-context',
  });
  await harness.rawBatchFlow.startFromSelectedFiles({
    filePaths: ['C:\\docs\\document.pdf'],
    source: 'test',
    actionId: 'test-null-operation-context',
    operation: null,
  });

  assert.equal(harness.getCapturedViewModel(), null);
  assert.deepEqual(harness.getPreparationRequests(), []);
  assert.deepEqual(
    harness.getWarnLogs().map(([message, details]) => [message, details.actionId]),
    [
      ['Batch continuation ignored because its text extraction operation is not active:', 'test-missing-operation-context'],
      ['Batch continuation ignored because its text extraction operation is not active:', 'test-null-operation-context'],
    ]
  );
});

test('batch stops before preparing selected files when preconditions reject', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
    },
    checkTextExtractionPreconditionsImpl() {
      return {
        ok: true,
        canStart: false,
        guidanceKey: 'renderer.text_extraction.alerts.precondition_blocked',
      };
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: ['C:\\docs\\document.pdf'],
    source: 'picker',
    actionId: 'test-batch-precondition-blocked',
  });

  assert.equal(harness.getCheckTextExtractionPreconditionsCallCount(), 1);
  assert.deepEqual(harness.getPreparationRequests(), []);
  assert.equal(harness.getCapturedViewModel(), null);
  assert.deepEqual(harness.toasts, [['renderer.text_extraction.alerts.precondition_blocked', 'long']]);
  assert.deepEqual(harness.notifications, []);
});

test('planning prompt failure is reported for batch and single-file split', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({
      fileName: 'document.pdf',
      chosenRoute: 'native',
    }),
  };
  for (const split of [false, true]) {
    const harness = createHarness({
      preparationsByPath,
      onPromptBatchPlan() { throw new Error('Batch planning modal DOM elements missing.'); },
    });
    if (split) {
      await harness.batchFlow.startSyntheticSingleFileHeavySplit({ filePath: Object.keys(preparationsByPath)[0] });
    } else {
      await harness.batchFlow.startFromSelectedFiles({ filePaths: Object.keys(preparationsByPath), source: 'picker' });
    }
    assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.planning_modal_error']);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
    assert.match(harness.getErrorLogs()[0][0], /Batch planning prompt failed/);
  }
});

test('closing planning without starting is not a presentation failure in either flow', async () => {
  const filePath = 'C:\\docs\\document.pdf';
  const preparationsByPath = { [filePath]: createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }) };
  for (const split of [false, true]) {
    const harness = createHarness({ preparationsByPath, promptBatchPlanResult: null });
    if (split) {
      await harness.batchFlow.startSyntheticSingleFileHeavySplit({ filePath });
    } else {
      await harness.batchFlow.startFromSelectedFiles({ filePaths: [filePath], source: 'picker' });
    }
    assert.deepEqual(harness.notifications, []);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
    assert.deepEqual(harness.getErrorLogs(), []);
  }
});

test('batch start remains pending until its real final-report prompt is dismissed', async () => {
  const finalReportOpened = createDeferred();
  const finalReportDismissal = createDeferred();
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({
      fileName: 'document.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    promptBatchFinalReportImpl({ report }) {
      finalReportOpened.resolve(report);
      return finalReportDismissal.promise;
    },
    executionResultsByProcessingInputFileName: {
      'document.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Document text',
          generatedPdfArtifact: null,
        },
      },
    },
  });

  let settled = false;
  const start = harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-final-report-admission-lifecycle',
  }).then(() => {
    settled = true;
  });

  const report = await finalReportOpened.promise;
  assert.equal(report.flowKind, 'batch');
  assert.equal(settled, false);

  finalReportDismissal.resolve();
  await start;
  assert.equal(settled, true);
});

test('batch flow shows generated-PDF keep toggle only for range-selected ordinary PDFs and heavy split PDFs', async () => {
  const preparationsByPath = {
    'C:\\docs\\ordinary-all.pdf': createPreparation({
      fileName: 'ordinary-all.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\ordinary-range.pdf': createPreparation({
      fileName: 'ordinary-range.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 3,
        toPage: 5,
        selectedPageCount: 3,
        totalPages: 12,
      },
    }),
    'C:\\docs\\heavy.pdf': createPreparation({
      fileName: 'heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({ preparationsByPath });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow',
  });

  assert.deepEqual(harness.notifications, []);
  const viewModel = harness.getCapturedViewModel();
  assert.ok(viewModel);

  const inputs = viewModel.units.flatMap((unit) => unit.inputs);
  const byFileName = Object.fromEntries(inputs.map((input) => [input.fileName, input]));

  assert.equal(byFileName['ordinary-all.pdf'].canToggleKeep, false);
  assert.equal(byFileName['ordinary-range.pdf'].canToggleKeep, true);
  assert.equal(byFileName['heavy.pdf'].canToggleKeep, true);
  assert.equal(byFileName['heavy.pdf'].heavySplitActive, true);
  assert.equal(byFileName['heavy.pdf'].canEditPages, false);
  assert.deepEqual(
    JSON.parse(JSON.stringify(byFileName['heavy.pdf'].generatedInputsPreview)),
    [{ processingInputFileName: 'heavy.pdf_pages_01_06.pdf' }]
  );
  assert.equal(Object.prototype.hasOwnProperty.call(viewModel.units[2], 'generatedInputsPreview'), false);
  assert.equal(viewModel.units[0].displayLabel, 'Unit 1');
  assert.equal(viewModel.units[0].customName, '');
  assert.equal(viewModel.units[0].inputs[0].groupOptions[0].label, 'Unit 1');
});

test('batch planner keeps heavy inputs in the normal group model across presets, reassignment, and route changes', async () => {
  const preparationsByPath = {
    'C:\\docs\\heavy-a.pdf': createPreparation({
      fileName: 'heavy-a.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\heavy-b.pdf': createPreparation({
      fileName: 'heavy-b.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\notes.txt': createPreparation({
      fileName: 'notes.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
  };

  const harness = createHarness({ preparationsByPath });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-heavy-group-model',
  });

  const controller = harness.getCapturedController();
  assert.ok(controller);
  const flattenInputs = (model) => model.units.flatMap((unit) => unit.inputs);
  const findInput = (model, fileName) => flattenInputs(model).find((input) => input.fileName === fileName);
  const toPlain = (value) => JSON.parse(JSON.stringify(value));

  const initialModel = controller.getViewModel();
  assert.equal(initialModel.units.length, 3);
  assert.deepEqual(toPlain(initialModel.units.map((unit) => unit.displayLabel)), ['Unit 1', 'Unit 2', 'Unit 3']);
  assert.equal(new Set(flattenInputs(initialModel).map((input) => input.groupKey)).size, 3);
  assert.ok(flattenInputs(initialModel).every((input) => typeof input.groupKey === 'string' && input.groupKey));

  controller.applyAction({ type: 'apply_preset_all' });
  let model = controller.getViewModel();
  assert.equal(model.units.length, 1);
  assert.deepEqual(toPlain(model.units[0].inputs.map((input) => input.fileName)), [
    'heavy-a.pdf',
    'heavy-b.pdf',
    'notes.txt',
  ]);
  const sharedGroupKey = model.units[0].unitKey;
  assert.ok(model.units[0].inputs.every((input) => input.groupKey === sharedGroupKey));

  const heavyA = findInput(model, 'heavy-a.pdf');
  controller.applyAction({
    type: 'set_pdf_page_selection',
    inputId: heavyA.inputId,
    pdfPageSelection: { mode: 'range', fromPage: 2, toPage: 4 },
  });
  model = controller.getViewModel();
  assert.equal(findInput(model, 'heavy-a.pdf').pdfPageSelection.mode, 'all');

  controller.applyAction({
    type: 'set_input_route',
    inputId: heavyA.inputId,
    route: 'native',
  });
  model = controller.getViewModel();
  assert.equal(findInput(model, 'heavy-a.pdf').groupKey, sharedGroupKey);
  assert.equal(findInput(model, 'heavy-a.pdf').canEditPages, true);
  assert.equal(findInput(model, 'heavy-a.pdf').generatedInputsPreview.length, 0);

  controller.applyAction({
    type: 'set_input_route',
    inputId: heavyA.inputId,
    route: 'ocr',
  });
  model = controller.getViewModel();
  assert.equal(findInput(model, 'heavy-a.pdf').groupKey, sharedGroupKey);
  assert.equal(findInput(model, 'heavy-a.pdf').canEditPages, false);
  assert.equal(findInput(model, 'heavy-a.pdf').generatedInputsPreview.length, 1);

  controller.applyAction({ type: 'apply_preset_separate' });
  model = controller.getViewModel();
  assert.equal(model.units.length, 3);
  assert.equal(new Set(flattenInputs(model).map((input) => input.groupKey)).size, 3);

  const heavyB = findInput(model, 'heavy-b.pdf');
  const heavyAUnitKey = findInput(model, 'heavy-a.pdf').groupKey;
  const heavyBUnitKey = heavyB.groupKey;
  controller.applyAction({ type: 'move_unit', unitKey: heavyBUnitKey, direction: 'up' });
  model = controller.getViewModel();
  assert.equal(model.units[0].unitKey, heavyBUnitKey);

  controller.applyAction({
    type: 'assign_input_group',
    inputId: heavyB.inputId,
    groupKey: heavyAUnitKey,
  });
  model = controller.getViewModel();
  assert.equal(model.units.length, 2);
  assert.deepEqual(
    toPlain(model.units.find((unit) => unit.unitKey === heavyAUnitKey).inputs.map((input) => input.fileName)),
    ['heavy-a.pdf', 'heavy-b.pdf']
  );
  controller.applyAction({ type: 'move_input', inputId: heavyB.inputId, direction: 'up' });
  model = controller.getViewModel();
  assert.deepEqual(
    toPlain(model.units.find((unit) => unit.unitKey === heavyAUnitKey).inputs.map((input) => input.fileName)),
    ['heavy-b.pdf', 'heavy-a.pdf']
  );

  controller.applyAction({
    type: 'assign_input_group',
    inputId: heavyB.inputId,
    groupKey: '__new__',
  });
  model = controller.getViewModel();
  assert.equal(model.units.length, 3);
  assert.notEqual(findInput(model, 'heavy-b.pdf').groupKey, heavyAUnitKey);
});

test('batch flow opens shared tags modal with batch-planning copy overrides', async () => {
  const preparationsByPath = {
    'C:\\docs\\ordinary-a.pdf': createPreparation({
      fileName: 'ordinary-a.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\ordinary-b.pdf': createPreparation({
      fileName: 'ordinary-b.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 9,
        selectedPageCount: 9,
        totalPages: 9,
      },
    }),
  };

  const harness = createHarness({ preparationsByPath });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-tags',
  });

  const controller = harness.getCapturedController();
  assert.ok(controller);
  await controller.editUnitTags('batch-unit-1');

  assert.deepEqual(
    JSON.parse(JSON.stringify(harness.getSnapshotTagsPromptOptions())),
    {
      cancelOnExtractionTermination: true,
      initialTags: {},
      copy: {
        titleKey: 'renderer.text_extraction.batch_plan.tags_modal.title',
        messageKey: 'renderer.text_extraction.batch_plan.tags_modal.message',
        confirmKey: 'renderer.text_extraction.batch_plan.tags_modal.confirm_button',
        cancelKey: 'renderer.snapshots.buttons.cancel',
        closeAriaKey: 'renderer.text_extraction.batch_plan.tags_modal.close_aria',
      },
    }
  );
});

test('batch flow reports a failed optional batch-tags prompt without treating it as cancellation', async () => {
  const preparationsByPath = {
    'C:\\docs\\ordinary-a.pdf': createPreparation({
      fileName: 'ordinary-a.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    snapshotTagsPromptImpl() {
      throw new Error('Snapshot prompt DOM elements missing.');
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-tags-error',
  });
  await harness.getCapturedController().editUnitTags('batch-unit-1');

  assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.batch_tags_error']);
  assert.equal(harness.getErrorLogs().length, 1);
});

test('batch flow formats planner tag summaries with custom labels from snapshot-tag preferences', async () => {
  const customLanguage = snapshotTagCatalog.buildCustomTagValue('language', 'Plain text');
  const preparationsByPath = {
    'C:\\docs\\ordinary-a.pdf': createPreparation({
      fileName: 'ordinary-a.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    snapshotTagsPromptResult: { tags: { language: [customLanguage, 'es'] } },
    settingsCache: {
      snapshotTags: {
        language: {
          custom: [{ value: customLanguage, label: 'Plain text' }],
          hiddenDefaults: [],
          order: [customLanguage],
        },
      },
    },
  });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-custom-tag-summary',
  });

  const controller = harness.getCapturedController();
  assert.ok(controller);
  await controller.editUnitTags('batch-unit-1');

  assert.equal(
    controller.getViewModel().units[0].tagsSummary,
    'Language: Plain text, Spanish'
  );
});

test('batch unit tag drafts retain all values when reopened and remain independent by unit', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({ fileName: 'first.pdf', chosenRoute: 'native' }),
    'C:\\docs\\second.pdf': createPreparation({ fileName: 'second.pdf', chosenRoute: 'native' }),
  };
  const selectedTags = {
    language: ['en', 'es'],
    type: ['fiction', 'non_fiction'],
  };
  const harness = createHarness({
    preparationsByPath,
    snapshotTagsPromptResult: { tags: selectedTags },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-multi-tag-reopen',
  });

  const controller = harness.getCapturedController();
  controller.applyAction({ type: 'apply_preset_separate' });
  const [firstUnit] = controller.getViewModel().units;
  await controller.editUnitTags(firstUnit.unitKey);

  assert.equal(
    controller.getViewModel().units[0].tagsSummary,
    'Language: English, Spanish · Type: Ficción, No ficción'
  );
  assert.equal(controller.getViewModel().units[1].tagsSummary, 'No tags');

  await controller.editUnitTags(firstUnit.unitKey);
  assert.deepEqual(
    JSON.parse(JSON.stringify(harness.getSnapshotTagsPromptOptions().initialTags)),
    selectedTags
  );
  assert.equal(controller.getViewModel().units[1].tagsSummary, 'No tags');
});

test('batch flow keeps page summary for heavy PDFs and omits it for non-PDF inputs', async () => {
  const preparationsByPath = {
    'C:\\docs\\heavy.pdf': createPreparation({
      fileName: 'heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\notes.txt': createPreparation({
      fileName: 'notes.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
  };

  const harness = createHarness({ preparationsByPath });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-pages-summary',
  });

  const viewModel = harness.getCapturedViewModel();
  assert.ok(viewModel);

  const inputs = viewModel.units.flatMap((unit) => unit.inputs);
  const byFileName = Object.fromEntries(inputs.map((input) => [input.fileName, input]));

  assert.equal(byFileName['heavy.pdf'].canEditPages, false);
  assert.equal(byFileName['heavy.pdf'].pagesSummary, 'All pages');
  assert.equal(byFileName['notes.txt'].canEditPages, false);
  assert.equal(byFileName['notes.txt'].pagesSummary, '');
});

test('batch start validation skips OCR availability checks when the final planned routes contain no OCR inputs', async () => {
  const preparationsByPath = {
    'C:\\docs\\mixed.pdf': createPreparation({
      fileName: 'mixed.pdf',
      chosenRoute: null,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({ preparationsByPath });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-native-only-start-validation',
  });

  const controller = harness.getCapturedController();
  assert.ok(controller);

  const viewModel = controller.getViewModel();
  const mixedInput = viewModel.units[0].inputs[0];
  controller.applyAction({
    type: 'set_input_route',
    inputId: mixedInput.inputId,
    route: 'native',
  });

  const canStart = await controller.validateStart();
  assert.equal(canStart, true);
  assert.equal(harness.getOcrAvailabilityCallCount(), 0);
  assert.deepEqual(harness.notifications, []);
});

test('cancelled validation diagnoses a late read failure without an obsolete alert or overwrite decision', async () => {
  for (const fails of [false, true]) {
    const pending = createDeferred();
    let current = true;
    let confirmations = 0;
    const preparationsByPath = { 'one.pdf': createPreparation({ fileName: 'one.pdf', chosenRoute: 'native' }) };
    const harness = createHarness({
      preparationsByPath,
      getCurrentTextImpl: async () => {
        await pending.promise;
        if (fails) throw new Error('read failed');
        return 'existing text';
      },
      confirmImpl: () => { confirmations += 1; return true; },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['one.pdf'], source: 'test', actionId: 'validation-cancel' });
    const validation = harness.getCapturedController().validateStart(() => current);
    current = false;
    pending.resolve();
    assert.equal(await validation, false);
    assert.equal(confirmations, 0);
    assert.deepEqual(harness.notifications, []);
    if (fails) assert.ok(harness.getErrorLogs().some((entry) => String(entry[0]).includes('current-text check failed')));
  }
});

test('cancelled OCR preflight stops before the current-text check and diagnoses an unavailable result', async () => {
  for (const available of [true, false]) {
    const pending = createDeferred();
    let admitted = true;
    let currentTextReads = 0;
    const harness = createHarness({
      preparationsByPath: { 'scan.pdf': createPreparation({ fileName: 'scan.pdf', chosenRoute: 'ocr' }) },
      ocrAvailabilityResult: pending.promise,
      getCurrentTextImpl: () => { currentTextReads += 1; return ''; },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['scan.pdf'], source: 'test', actionId: 'ocr-cancel' });
    const validation = harness.getCapturedController().validateStart(() => admitted);
    admitted = false;
    pending.resolve({ ok: true, available, code: available ? '' : 'ocr_activation_required' });
    assert.equal(await validation, false);
    assert.equal(currentTextReads, 0);
    assert.deepEqual(harness.notifications, []);
    if (!available) assert.ok(harness.getWarnLogs().some(([message]) => message.includes('OCR is unavailable')));
  }
});

test('tag edit applies only a still-admitted result to the execution state', async () => {
  const pending = createDeferred();
  let admitted = true;
  const preparationsByPath = {
    'one.pdf': createPreparation({ fileName: 'one.pdf', chosenRoute: 'native' }),
    'two.pdf': createPreparation({ fileName: 'two.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({ preparationsByPath, snapshotTagsPromptImpl: () => pending.promise });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: Object.keys(preparationsByPath), source: 'test', actionId: 'tags-admission' });
  const controller = harness.getCapturedController();
  const unitKey = controller.getViewModel().units[0].unitKey;
  const edit = controller.editUnitTags(unitKey, () => admitted);
  assert.equal(harness.getSnapshotTagsPromptOptions().canPresent(), true);
  admitted = false;
  pending.resolve({ tags: { language: ['en'] } });
  await edit;
  assert.deepEqual(JSON.parse(JSON.stringify(controller.getFinalState().unitMetaByKey[unitKey].tags)), {});
});

test('batch execution snapshots contain confirmed tags and omit cancelled tag edits', async () => {
  for (const selection of [{ tags: { language: ['en'] } }, null]) {
    const preparationsByPath = {
      'one.pdf': createPreparation({ fileName: 'one.pdf', chosenRoute: 'native' }),
      'two.pdf': createPreparation({ fileName: 'two.pdf', chosenRoute: 'native' }),
    };
    const harness = createHarness({
      preparationsByPath,
      snapshotTagsPromptResult: selection,
      promptBatchPlanResult: { action: 'start' },
      onPromptBatchPlan: async (controller) => {
        controller.applyAction({ type: 'apply_preset_separate' });
        await controller.editUnitTags(controller.getViewModel().units[0].unitKey, () => true);
        assert.equal(await controller.validateStart(() => true), true);
      },
      executionResultsByProcessingInputFileName: {
        'one.pdf': { ok: true, result: { state: 'success', text: 'Extracted text' } },
        'two.pdf': { ok: true, result: { state: 'success', text: 'More text' } },
      },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['one.pdf', 'two.pdf'], source: 'test', actionId: 'tags-execution' });
    assert.deepEqual(harness.getSavedSnapshotPayloads()[0].tags, selection ? selection.tags : {});
  }
});

test('batch start validation blocks OCR routes before execution when Google OCR is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\mixed.pdf': createPreparation({
      fileName: 'mixed.pdf',
      chosenRoute: null,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    ocrAvailabilityResult: {
      ok: true,
      available: false,
      state: 'failure',
      code: 'ocr_activation_required',
    },
  });
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-ocr-start-validation',
  });

  const controller = harness.getCapturedController();
  assert.ok(controller);

  const canStart = await controller.validateStart();
  assert.equal(canStart, false);
  assert.equal(harness.getOcrAvailabilityCallCount(), 1);
  assert.deepEqual(
    harness.toasts,
    [['renderer.text_extraction.alerts.ocr.batch_ocr.activation_required', 'long']]
  );
});

test('batch OCR preflight blocks unavailable OCR when recovery is absent and selects localized guidance', async () => {
  const cases = [
    ['ocr_activation_required', 'activation_required'],
    ['credentials_missing', 'credentials_missing'],
    ['credentials_invalid', 'credentials_invalid'],
    ['ocr_token_state_invalid', 'token_state_invalid'],
    ['connectivity_failed', 'connectivity_failed'],
    ['quota_or_rate_limited', 'quota_or_rate_limited'],
    ['platform_runtime_failed', 'unavailable'],
  ];
  for (const [code, suffix] of cases) {
    const preparationsByPath = { 'scan.pdf': createPreparation({ fileName: 'scan.pdf', chosenRoute: 'ocr' }) };
    const harness = createHarness({ preparationsByPath, ocrAvailabilityResult: { ok: true, available: false, code } });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['scan.pdf'], source: 'test', actionId: 'ocr-preflight' });
    assert.equal(await harness.getCapturedController().validateStart(), false, code);
    const key = `renderer.text_extraction.alerts.ocr.batch_ocr.${suffix}`;
    assert.deepEqual(harness.notifications, suffix === 'unavailable' ? [key] : []);
    assert.deepEqual(harness.toasts, suffix === 'unavailable' ? [] : [[key, 'long']]);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  }
});

function setupBlockedOcrPreparation(fileName, code) {
  const preparation = createPreparation({ fileName, chosenRoute: 'ocr' });
  return {
    ...preparation,
    prepareReady: false,
    prepareFailed: true,
    error: { code },
    routeMetadata: { ...preparation.routeMetadata, ocrSetupCode: code, ocrSetupState: 'failure' },
  };
}

const ocrRecoveryOptions = {
  runOcrRecovery: (work) => work(() => true),
  onPlanRefreshed() {},
};

test('a non-recoverable live OCR failure blocks a batch with a stale activation warning without offering activation', async () => {
  const cases = [
    ['credentials_missing', 'credentials_missing'],
    ['credentials_invalid', 'credentials_invalid'],
    ['connectivity_failed', 'connectivity_failed'],
    ['quota_or_rate_limited', 'quota_or_rate_limited'],
    ['provider_api_disabled', 'unavailable'],
    ['platform_runtime_failed', 'unavailable'],
  ];
  for (const [code, suffix] of cases) {
    let launches = 0;
    const harness = createHarness({
      preparationsByPath: { 'scan.pdf': setupBlockedOcrPreparation('scan.pdf', 'ocr_activation_required') },
      ocrAvailabilityResult: { ok: true, available: false, code },
      async launchOcrActivation() { launches += 1; return { ok: true }; },
      async onPromptBatchPlan(controller) {
        assert.equal(controller.getViewModel().startDisabled, false, code);
        const initialPlan = JSON.stringify(controller.getFinalState());
        assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), false, code);
        assert.equal(JSON.stringify(controller.getFinalState()), initialPlan, code);
      },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['scan.pdf'] });
    const key = `renderer.text_extraction.alerts.ocr.batch_ocr.${suffix}`;
    assert.deepEqual(harness.notifications, suffix === 'unavailable' ? [key] : []);
    assert.deepEqual(harness.toasts, suffix === 'unavailable' ? [] : [[key, 'long']]);
    assert.equal(harness.getOcrDisclosureCallCount(), 0, code);
    assert.equal(launches, 0, code);
    assert.equal(harness.getPreparationRequests().length, 1, code);
    assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0, code);
  }
});

test('an available OCR connection refreshes only setup-blocked preparations without offering activation', async () => {
  const preparationsByPath = {
    'stale.pdf': setupBlockedOcrPreparation('stale.pdf', 'ocr_token_state_invalid'),
    'ready.pdf': createPreparation({ fileName: 'ready.pdf', chosenRoute: 'ocr' }),
  };
  let launches = 0;
  let overwriteConfirmations = 0;
  const harness = createHarness({
    preparationsByPath,
    ocrAvailabilityResult() {
      preparationsByPath['stale.pdf'] = createPreparation({ fileName: 'stale.pdf', chosenRoute: 'ocr' });
      return { ok: true, available: true, state: 'ready' };
    },
    async launchOcrActivation() { launches += 1; return { ok: true }; },
    currentText: 'Existing text',
    confirmImpl() { overwriteConfirmations += 1; return false; },
    async onPromptBatchPlan(controller) {
      const initial = controller.getViewModel().units[0].inputs[0];
      assert.ok(initial.failureDescriptionKey.endsWith('.ocr_token_state_invalid'));
      assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), false);
      const refreshed = controller.getViewModel().units[0].inputs[0];
      assert.equal(refreshed.inputId, initial.inputId);
      assert.equal(refreshed.activeRoute, 'ocr');
      assert.equal(refreshed.failureDescriptionKey, '');
    },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: Object.keys(preparationsByPath) });
  assert.deepEqual(harness.getPreparationRequests().map(({ filePath }) => filePath), ['stale.pdf', 'ready.pdf', 'stale.pdf']);
  assert.equal(harness.getOcrAvailabilityCallCount(), 2);
  assert.equal(harness.getOcrDisclosureCallCount(), 0);
  assert.equal(launches, 0);
  assert.equal(overwriteConfirmations, 1);
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.toasts, []);
  assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0);
});

test('Continue recovers all three single-file OCR setup cases and rechecks availability before overwrite', async () => {
  for (const code of ['ocr_activation_required', 'ocr_token_state_invalid', 'auth_failed']) {
    let activated = false;
    const events = [];
    const preparationsByPath = { 'scan.pdf': setupBlockedOcrPreparation('scan.pdf', code) };
    const harness = createHarness({
      preparationsByPath,
      ocrAvailabilityResult() {
        events.push('availability');
        return { ok: true, available: activated, code: activated ? '' : code };
      },
      launchOcrActivation: async ({ source }) => {
        assert.equal(source, 'text_extraction_recovery');
        events.push('activate');
        activated = true;
        preparationsByPath['scan.pdf'] = createPreparation({
          fileName: 'scan.pdf', chosenRoute: 'ocr', routeChoiceOptions: [],
        });
        return { ok: true };
      },
      currentText: 'Existing text',
      confirmImpl() { events.push('overwrite'); return false; },
      async onPromptBatchPlan(controller) {
        assert.equal(controller.getViewModel().startDisabled, false, code);
        assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), false);
        assert.equal(controller.getViewModel().units[0].inputs[0].failureDescriptionKey, '');
      },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: Object.keys(preparationsByPath) });
    assert.deepEqual(events, ['availability', 'activate', 'availability', 'overwrite']);
    assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0);
  }
});

test('mixed batch activation keeps unit decisions, the range and generated PDF retention', async () => {
  const code = 'ocr_activation_required';
  const preparationsByPath = {
    'notes.txt': createPreparation({ fileName: 'notes.txt', fileKind: 'txt', chosenRoute: 'native' }),
    'scan.pdf': setupBlockedOcrPreparation('scan.pdf', code),
    'removed.pdf': setupBlockedOcrPreparation('removed.pdf', code),
  };
  let activationCount = 0;
  const pageSelection = { mode: 'range', fromPage: 2, toPage: 4, selectedPageCount: 3, totalPages: 12 };
  const harness = createHarness({
    preparationsByPath,
    ocrAvailabilityResult: () => ({ ok: true, available: activationCount > 0, code: activationCount ? '' : code }),
    async launchOcrActivation() {
      activationCount += 1;
      preparationsByPath['scan.pdf'] = createPreparation({ fileName: 'scan.pdf', chosenRoute: 'ocr', routeChoiceOptions: [] });
      return { ok: true };
    },
    async onPromptBatchPlan(controller) {
      const [notes, scan, removed] = controller.getViewModel().units;
      const scanId = scan.inputs[0].inputId;
      controller.applyAction({ type: 'remove_input', inputId: removed.inputs[0].inputId });
      controller.applyAction({ type: 'move_unit', unitKey: scan.unitKey, direction: 'up' });
      controller.applyAction({ type: 'rename_unit', unitKey: scan.unitKey, name: 'Selected pages' });
      await controller.editUnitTags(scan.unitKey);
      controller.applyAction({ type: 'set_pdf_page_selection', inputId: scanId, pdfPageSelection: pageSelection });
      controller.applyAction({ type: 'set_generated_pdf_policy', inputId: scanId, keepGeneratedPdf: true });
      controller.applyAction({ type: 'set_failure_policy', failurePolicy: 'omit_failed_and_continue' });
      const initialState = JSON.parse(JSON.stringify(controller.getFinalState()));
      assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), true);
      const state = JSON.parse(JSON.stringify(controller.getFinalState()));
      assert.deepEqual(state.unitMetaByKey, initialState.unitMetaByKey);
      assert.deepEqual(state.unitOrder, [scan.unitKey, notes.unitKey]);
      assert.equal(state.failurePolicy, 'omit_failed_and_continue');
      assert.deepEqual(state.inputs.filter((input) => input.inputId !== scanId),
        initialState.inputs.filter((input) => input.inputId !== scanId));
      const refreshed = state.inputs.find((input) => input.inputId === scanId);
      assert.equal(refreshed.groupKey, scan.unitKey);
      assert.equal(refreshed.activeRoute, 'ocr');
      assert.deepEqual(refreshed.pdfPageSelection, pageSelection);
      assert.deepEqual(refreshed.generatedPdfArtifactPolicy, { mode: 'keep' });
      return { action: 'start' };
    },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: Object.keys(preparationsByPath) });
  assert.equal(activationCount, 1);
  assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 1);
  const requests = harness.getPreparationRequests();
  assert.deepEqual(requests.map((request) => request.filePath),
    ['notes.txt', 'scan.pdf', 'removed.pdf', 'scan.pdf', 'scan.pdf', 'notes.txt']);
  assert.deepEqual(requests[4].pdfPageSelection, pageSelection);
  assert.deepEqual(requests[4].generatedPdfArtifactPolicy, { mode: 'keep' });
});

test('new heavy-split scope returns to review and runs the reviewed plan on the next Continue', async () => {
  const code = 'ocr_activation_required';
  let activated = false;
  let refreshedIds;
  const preparationsByPath = { 'heavy.pdf': setupBlockedOcrPreparation('heavy.pdf', code) };
  const harness = createHarness({
    preparationsByPath,
    ocrAvailabilityResult: () => ({ ok: true, available: activated, code: activated ? '' : code }),
    async launchOcrActivation() {
      activated = true;
      preparationsByPath['heavy.pdf'] = createPreparation({
        fileName: 'heavy.pdf', chosenRoute: 'ocr', heavySplitEligible: true,
      });
      return { ok: true };
    },
    async onPromptBatchPlan(controller) {
      const { inputId } = controller.getViewModel().units[0].inputs[0];
      controller.applyAction({
        type: 'set_pdf_page_selection', inputId,
        pdfPageSelection: { mode: 'range', fromPage: 1, toPage: 3 },
      });
      assert.equal(await controller.validateStart(() => true, {
        ...ocrRecoveryOptions,
        onPlanRefreshed(ids) { refreshedIds = [...ids]; },
      }), false);
      assert.deepEqual(refreshedIds, [inputId]);
      const refreshed = controller.getViewModel().units[0].inputs[0];
      assert.equal(refreshed.heavySplitActive, true);
      assert.equal(refreshed.canEditPages, false);
      assert.equal(refreshed.pdfPageSelection.mode, 'all');
      assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0);
      assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), true);
      return { action: 'start' };
    },
  });
  await harness.batchFlow.startSyntheticSingleFileHeavySplit({ filePath: 'heavy.pdf' });
  assert.equal(harness.getPreparationRequests().at(-1).forceHeavySplitFullSource, true);
  assert.ok(harness.toasts.some(([key]) => key === 'renderer.text_extraction.alerts.ocr.batch_ocr.review_plan'));
});

test('declined disclosure, cancelled sign-in and activation failure leave the plan intact', async () => {
  const code = 'ocr_activation_required';
  for (const result of [null, { ok: false, state: 'cancelled', code: 'ocr_activation_cancelled' },
    { ok: false, state: 'failure', code: 'connectivity_failed' }]) {
    let launches = 0;
    const harness = createHarness({
      preparationsByPath: { 'scan.pdf': setupBlockedOcrPreparation('scan.pdf', code) },
      ocrAvailabilityResult: { ok: true, available: false, code },
      acceptOcrDisclosure: result !== null,
      async launchOcrActivation() { launches += 1; return result; },
      async onPromptBatchPlan(controller) {
        const before = JSON.stringify(controller.getFinalState());
        assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), false);
        assert.equal(JSON.stringify(controller.getFinalState()), before);
        assert.equal(controller.getViewModel().startDisabled, false);
      },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['scan.pdf'] });
    assert.equal(launches, result ? 1 : 0);
    assert.equal(harness.getPreparationRequests().length, 1);
    assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0);
  }
});

test('live preflight can recover a ready OCR route and can still block after activation', async () => {
  let activated = false;
  let reads = 0;
  const harness = createHarness({
    preparationsByPath: {
      'mixed.pdf': createPreparation({ fileName: 'mixed.pdf', routeChoiceOptions: ['native', 'ocr'] }),
    },
    ocrAvailabilityResult: () => ({ ok: true, available: false, code: activated ? 'quota_or_rate_limited' : 'auth_failed' }),
    async launchOcrActivation() { activated = true; return { ok: true }; },
    getCurrentTextImpl() { reads += 1; return ''; },
    async onPromptBatchPlan(controller) {
      const row = controller.getViewModel().units[0].inputs[0];
      assert.equal(row.activeRoute, 'ocr');
      assert.equal(row.failureDescriptionKey, '');
      assert.equal(await controller.validateStart(() => true, ocrRecoveryOptions), false);
    },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['mixed.pdf'] });
  assert.equal(activated, true);
  assert.equal(harness.getOcrAvailabilityCallCount(), 2);
  assert.equal(reads, 0);
  assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 0);
  assert.ok(harness.toasts.some(([key]) => key === 'renderer.text_extraction.alerts.ocr.batch_ocr.quota_or_rate_limited'));
});

test('batch session acquisition failures notify once and do not execute', async () => {
  const preparationsByPath = { 'first.pdf': createPreparation({ fileName: 'first.pdf', chosenRoute: 'native' }) };
  for (const [code, alert] of [['ALREADY_ACTIVE', 'operation_in_progress'], ['SESSION_FAILED', 'execution_error']]) {
    const harness = createHarness({ preparationsByPath, promptBatchPlanResult: { action: 'start' }, processingSessionEnterResult: { ok: false, code } });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.pdf'], source: 'test', actionId: 'session' });
    const key = `renderer.text_extraction.alerts.${alert}`;
    assert.deepEqual(harness.notifications, code === 'ALREADY_ACTIVE' ? [] : [key]);
    assert.deepEqual(harness.toasts, code === 'ALREADY_ACTIVE' ? [[key, 'long']] : []);
    assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 1);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  }
});

test('batch execution autosaves unnamed ordinary single-input units from source basenames and strips only the final extension', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\notes.v2.txt': createPreparation({
      fileName: 'notes.v2.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
    'C:\\docs\\README': createPreparation({
      fileName: 'README',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
    'C:\\docs\\.env': createPreparation({
      fileName: '.env',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
  };

  const executionResultsByProcessingInputFileName = {
    'book.pdf': { ok: true, result: { state: 'success', text: 'Book text', generatedPdfArtifact: null } },
    'notes.v2.txt': { ok: true, result: { state: 'success', text: 'Notes text', generatedPdfArtifact: null } },
    README: { ok: true, result: { state: 'success', text: 'Readme text', generatedPdfArtifact: null } },
    '.env': { ok: true, result: { state: 'success', text: 'Env text', generatedPdfArtifact: null } },
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName,
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-source-basename-autosave',
  });

  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => payload.autoFileBaseName),
    ['book', 'notes.v2', 'README', '.env']
  );
  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => ({
      name: payload.name,
      sourceComment: payload.sourceComment,
    })),
    [
      { name: 'unit_1', sourceComment: 'book.pdf' },
      { name: 'unit_2', sourceComment: 'notes.v2.txt' },
      { name: 'unit_3', sourceComment: 'README' },
      { name: 'unit_4', sourceComment: '.env' },
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.deepEqual(
    report.units.map((unit) => unit.unitTitle),
    ['unit_1', 'unit_2', 'unit_3', 'unit_4']
  );
  assert.ok(report.units.every((unit) => unit.snapshotResult.state === 'saved'));
  assert.ok(report.units.every((unit) => /snapshot\.json/.test(unit.snapshotResult.text)));
});

test('batch aggregates cleanup origins across units before failure and application branches', async () => {
  const names = ['success', 'failed', 'invalid', 'apply', 'ipc'];
  const cases = names.flatMap((name) => ['local', 'remote'].map((origin) => ({ warningsByName: { [name]: [origin] }, expected: [origin] })));
  cases.push({ warningsByName: { success: ['remote'], failed: ['local'], invalid: ['remote'], apply: ['local'], ipc: ['remote'] }, expected: ['local', 'remote'] });

  for (const { warningsByName, expected } of cases) {
    const executionResultsByProcessingInputFileName = {
      'success.txt': { ok: true, result: { state: 'success', text: 'success', textApplicability: 'applicable' } },
      'failed.txt': { ok: true, result: { state: 'failure', error: { code: 'native_extraction_failed' } } },
      'invalid.txt': { ok: true, result: { state: 'success', text: null } },
      'apply.txt': { ok: true, result: { state: 'success', text: 'apply', textApplicability: 'applicable' } },
      'ipc.txt': { ok: false, code: 'EXECUTE_PREPARED_IPC_FAILED', result: {} },
    };
    for (const [name, origins] of Object.entries(warningsByName)) {
      executionResultsByProcessingInputFileName[`${name}.txt`].result.cleanupWarnings = origins.map((origin) => ({ origin, warningCode: `cleanup:${origin}-${name}` }));
    }
    const harness = createHarness({
      preparationsByPath: Object.fromEntries(names.map((name) => [
        `${name}.txt`, createPreparation({ fileName: `${name}.txt`, chosenRoute: 'native', fileKind: 'txt' }),
      ])),
      promptBatchPlanResult: { action: 'start' },
      normalizeExecutionResultApplicability: false,
      executionResultsByProcessingInputFileName,
      applyTextViaCanonicalPathImpl: ({ textToApply }) => textToApply === 'apply' ? { ok: false, code: 'apply_failed' } : { ok: true },
    });
    await harness.batchFlow.startFromSelectedFiles({ filePaths: names.map((name) => `${name}.txt`), source: 'test' });
    const report = harness.getCapturedFinalReport();
    assert.deepEqual(Array.from(report.cleanupWarnings).sort(), expected, JSON.stringify(warningsByName));
    assert.deepEqual(Array.from(report.units, (unit) => unit.inputs[0].state), ['success', 'failed', 'failed', 'failed', 'failed']);
    assert.equal(report.units[2].inputs[0].code, 'invalid_execution_result');
    assert.equal(report.units[3].inputs[0].code, 'apply_failed');
    assert.equal(report.units[4].inputs[0].code, 'execute_prepared_ipc_failed');
  }
});

for (const snapshotSucceeds of [true, false]) {
  test(`termination waits for a partial batch snapshot that ${snapshotSucceeds ? 'succeeds' : 'fails'} and does not run the next unit`, async () => {
    const applyStarted = createDeferred();
    const apply = createDeferred();
    const snapshotStarted = createDeferred();
    const snapshot = createDeferred();
    let terminating = false;
    let snapshotRequested = false;
    const harness = createHarness({
      preparationsByPath: {
        'first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
        'second.txt': createPreparation({ fileName: 'second.txt', chosenRoute: 'native', fileKind: 'txt' }),
      },
      promptBatchPlanResult: { action: 'start' },
      executionResultsByProcessingInputFileName: {
        'first.txt': { ok: true, result: { state: 'success', text: 'First' } },
        'second.txt': { ok: true, result: { state: 'success', text: 'Second' } },
      },
      isTerminationAttempt: () => terminating,
      isTerminationAdmitted: () => terminating,
      applyTextViaCanonicalPathImpl({ textToApply }) {
        assert.equal(textToApply, 'First');
        applyStarted.resolve();
        return apply.promise;
      },
      saveCurrentTextSnapshotImpl() { snapshotRequested = true; snapshotStarted.resolve(); return snapshot.promise; },
    });
    let completed = false;
    const operation = harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.txt', 'second.txt'], source: 'test' })
      .then(() => { completed = true; });
    await applyStarted.promise;
    terminating = true;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(completed, false);
    assert.equal(snapshotRequested, false);
    apply.resolve({ ok: true });
    await snapshotStarted.promise;
    assert.equal(completed, false);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
    assert.equal(harness.getCapturedFinalReport(), null);
    snapshot.resolve(snapshotSucceeds ? { ok: true, path: 'first.json' } : { ok: false, code: 'WRITE_FAILED' });
    await operation;
    assert.equal(completed, true);
    assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
    assert.deepEqual(harness.notifications, []);
    assert.equal(harness.getWarnLogs().some(([message]) => message === 'Batch snapshot save failed:'), !snapshotSucceeds);
  });
}

test('suppressed batch report releases ordinary abort finalization when termination later fails', async () => {
  const applyStarted = createDeferred();
  const apply = createDeferred();
  const snapshotStarted = createDeferred();
  const snapshot = createDeferred();
  const released = createDeferred();
  let terminationAttempt = false;
  let terminationAdmitted = false;
  let abortFinalizationActive = false;
  let interactionLocked = false;
  let syncCount = 0;
  let failure = null;
  let stateAtFailure = null;
  const harness = createHarness({
    preparationsByPath: {
      'first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
      'second.txt': createPreparation({ fileName: 'second.txt', chosenRoute: 'native', fileKind: 'txt' }),
    },
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'first.txt': { ok: true, result: { state: 'success', text: 'First' } },
    },
    isTerminationAttempt: () => terminationAttempt,
    isTerminationAdmitted: () => terminationAdmitted,
    applyTextViaCanonicalPathImpl() { applyStarted.resolve(); return apply.promise; },
    saveCurrentTextSnapshotImpl() { snapshotStarted.resolve(); return snapshot.promise; },
    syncMainInteractionLockUiImpl() {
      syncCount += 1;
      interactionLocked = terminationAdmitted || abortFinalizationActive;
    },
  });
  harness.textExtractionStatusUi.beginAbortFinalization = () => { abortFinalizationActive = true; };
  harness.textExtractionStatusUi.endAbortFinalization = () => { abortFinalizationActive = false; };
  harness.textExtractionStatusUi.isAbortFinalizationActive = () => abortFinalizationActive;

  const batch = harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.txt', 'second.txt'], source: 'test' });
  await applyStarted.promise;
  // The user has already requested ordinary cancellation while the apply is settling.
  harness.textExtractionStatusUi.beginAbortFinalization();
  interactionLocked = true;

  const main = { isDestroyed: () => false };
  const dependent = new EventEmitter();
  dependent.isDestroyed = () => false;
  dependent.close = () => { throw new Error('dependent close failed'); };
  const sequencer = applicationTermination.createController({
    isReady: () => true,
    getMainWindow: () => main,
    getTaskWindow: () => null,
    requestTaskClose: async () => true,
    async extractionCommand(command) {
      if (command === 'begin') terminationAttempt = true;
      if (command === 'admit') terminationAdmitted = true;
      if (command === 'settle') await batch;
      if (command === 'release') {
        terminationAttempt = false;
        terminationAdmitted = false;
        interactionLocked = abortFinalizationActive;
        released.resolve();
      }
    },
    abortExtraction: () => null,
    terminateReadingTest() {},
    getDependentWindows: () => [dependent],
    setInteractionHeld() {},
    quit() { assert.fail('a failed dependent close must not quit'); },
    reportFailure(error) {
      failure = error;
      stateAtFailure = { abortFinalizationActive, interactionLocked, syncCount };
    },
    log: { error() {} },
  });
  const closeEvent = { prevented: false, preventDefault() { this.prevented = true; } };
  sequencer.handleEvent(closeEvent);
  apply.resolve({ ok: true });
  await snapshotStarted.promise;
  assert.equal(closeEvent.prevented, true);
  assert.equal(abortFinalizationActive, true);
  assert.equal(interactionLocked, true);
  snapshot.resolve({ ok: true, filename: 'snapshot.json' });
  await released.promise;

  assert.match(failure.message, /dependent close failed/);
  assert.deepEqual(stateAtFailure, { abortFinalizationActive: false, interactionLocked: true, syncCount: 1 });
  assert.equal(harness.getCapturedFinalReport(), null);
  assert.deepEqual(harness.notifications, []);
  assert.equal(abortFinalizationActive, false);
  assert.equal(interactionLocked, false);
});

test('batch execution reports malformed autosave results as failed without trusting their code', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({
      fileName: 'first.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\second.pdf': createPreparation({
      fileName: 'second.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'first.pdf': { ok: true, result: { state: 'success', text: 'First text', generatedPdfArtifact: null } },
      'second.pdf': { ok: true, result: { state: 'success', text: 'Second text', generatedPdfArtifact: null } },
    },
    snapshotSaveResult: { code: 'CANCELLED' },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-malformed-snapshot-result',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    report.units.map((unit) => unit.snapshotResult),
    [
      { state: 'failed' },
      { state: 'failed' },
    ]
  );
  assert.deepEqual(
    harness.getErrorLogs().filter(([message]) => message === 'Batch snapshot save returned an invalid result:'),
    [
      ['Batch snapshot save returned an invalid result:', { code: 'CANCELLED' }],
      ['Batch snapshot save returned an invalid result:', { code: 'CANCELLED' }],
    ]
  );
});

test('snapshot failure keeps its diagnostic code in logs and continues with later units', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
      'second.txt': createPreparation({ fileName: 'second.txt', chosenRoute: 'native', fileKind: 'txt' }),
    },
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'first.txt': { ok: true, result: { state: 'success', text: 'First' } },
      'second.txt': { ok: true, result: { state: 'success', text: 'Second' } },
    },
    snapshotSaveResult: { ok: false, code: 'WRITE_FAILED' },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.txt', 'second.txt'], source: 'test' });
  const report = harness.getCapturedFinalReport();
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 2);
  assert.deepEqual(Array.from(report.units, (unit) => unit.snapshotResult.state), ['failed', 'failed']);
  assert.deepEqual(harness.getWarnLogs().filter(([message]) => message === 'Batch snapshot save failed:'), [
    ['Batch snapshot save failed:', { code: 'WRITE_FAILED' }],
    ['Batch snapshot save failed:', { code: 'WRITE_FAILED' }],
  ]);
});

test('batch resolves each snapshot save at the unit boundary and continues after an invocation failure', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
      'second.txt': createPreparation({ fileName: 'second.txt', chosenRoute: 'native', fileKind: 'txt' }),
    },
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'first.txt': { ok: true, result: { state: 'success', text: 'First' } },
      'second.txt': { ok: true, result: { state: 'success', text: 'Second' } },
    },
  });
  const provider = harness.getSnapshotProvider();
  const savedPayloads = [];
  provider.saveCurrentTextSnapshot = function () {
    assert.equal(this, provider);
    provider.saveCurrentTextSnapshot = function (payload) {
      assert.equal(this, provider);
      savedPayloads.push(payload);
      return { ok: true, filename: 'second.json' };
    };
    throw new Error('snapshot write failed');
  };

  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.txt', 'second.txt'], source: 'test' });

  assert.deepEqual(harness.getSnapshotResolverCalls().map((call) => call.methodName), [
    'saveCurrentTextSnapshot', 'saveCurrentTextSnapshot',
  ]);
  assert.equal(savedPayloads.length, 1);
  assert.equal(savedPayloads[0].nonInteractive, true);
  assert.equal(savedPayloads[0].includeCount, true);
  assert.equal(savedPayloads[0].includeReading, false);
  assert.equal(savedPayloads[0].sourceComment, 'second.txt');
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 2);
  assert.deepEqual(Array.from(harness.getCapturedFinalReport().units, (unit) => unit.snapshotResult.state), ['failed', 'saved']);
  assert.equal(harness.getCapturedFinalReport().units[1].snapshotResult.text, 'Snapshot created: second.json');
  assert.equal(harness.getWarnLogs().filter(([message]) => message === 'saveCurrentTextSnapshot failed (ignored):').length, 1);
  assert.deepEqual(harness.getWarnLogs().filter(([message]) => message === 'Batch snapshot save failed:'), [
    ['Batch snapshot save failed:', { code: 'WRITE_FAILED' }],
  ]);
  assert.deepEqual(harness.getResolverWarnings(), []);
});

test('batch final report receives the folder operation outcome from a fresh bridge lookup', async () => {
  const harness = createHarness({
    preparationsByPath: {
      'first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
    },
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'first.txt': { ok: true, result: { state: 'success', text: 'First' } },
    },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['first.txt'], source: 'test' });
  assert.deepEqual(harness.getSnapshotResolverCalls(), []);

  const openFolder = harness.getCapturedFinalReportOptions().onOpenSnapshotsFolder;
  const provider = harness.getSnapshotProvider();
  let opened = 0;
  provider.openCurrentTextSnapshotsFolder = function () {
    assert.equal(this, provider);
    opened += 1;
    return { ok: true };
  };
  assert.equal((await openFolder()).ok, true);
  provider.openCurrentTextSnapshotsFolder = () => ({ ok: false, code: 'OPEN_FAILED' });
  assert.equal((await openFolder()).code, 'OPEN_FAILED');
  provider.openCurrentTextSnapshotsFolder = () => Promise.reject(new Error('folder open failed'));
  await assert.rejects(openFolder, /folder open failed/);
  delete provider.openCurrentTextSnapshotsFolder;
  assert.equal((await openFolder()).code, 'METHOD_UNAVAILABLE');
  assert.equal((await openFolder()).code, 'METHOD_UNAVAILABLE');

  assert.equal(opened, 1);
  assert.equal(harness.getSnapshotResolverCalls().length, 5);
  assert.ok(harness.getSnapshotResolverCalls().every((call) => call.methodName === 'openCurrentTextSnapshotsFolder' && !call.options.unavailableWarningKey));
  assert.deepEqual(harness.getResolverWarnings(), [
    'openCurrentTextSnapshotsFolder unavailable; folder request skipped.',
    'openCurrentTextSnapshotsFolder unavailable; folder request skipped.',
  ]);
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.toasts, []);
  assert.ok(harness.getCapturedFinalReport());
});

test('batch reports a technical processing-session update failure as failed and closes the session as failed', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({
      fileName: 'first.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\second.pdf': createPreparation({
      fileName: 'second.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    processingSessionUpdateResult: { ok: false, code: 'SESSION_UPDATE_FAILED' },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-processing-session-update-failure',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(report.units[0].inputs[0].failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.execution_error');
  assert.equal(Object.hasOwn(report.units[1].inputs[0], 'failureDescriptionKey'), false);
  assert.deepEqual(
    report.units.map((unit) => unit.inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    }))),
    [
      [{ fileName: 'first.pdf', state: 'failed', code: 'session_update_failed' }],
      [{ fileName: 'second.pdf', state: 'omitted', code: 'omitted' }],
    ]
  );
  assert.deepEqual(
    harness.getProcessingSessionEvents().map((event) => ({
      type: event.type,
      reason: event.payload.reason,
    })),
    [
      { type: 'update', reason: undefined },
      { type: 'exit', reason: 'batch_execution_failed' },
    ]
  );
  assert.deepEqual(harness.getExecutionEvents(), []);
});

test('batch reports a technical processing-session state failure as failed', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({
      fileName: 'first.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\second.pdf': createPreparation({
      fileName: 'second.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    processingSessionStateResult: { ok: false, code: 'STATE_READ_FAILED' },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-processing-session-state-failure',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(report.units[0].inputs[0].failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.execution_error');
  assert.equal(Object.hasOwn(report.units[1].inputs[0], 'failureDescriptionKey'), false);
  assert.deepEqual(
    report.units.map((unit) => unit.inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    }))),
    [
      [{ fileName: 'first.pdf', state: 'failed', code: 'state_read_failed' }],
      [{ fileName: 'second.pdf', state: 'omitted', code: 'omitted' }],
    ]
  );
  assert.deepEqual(
    harness.getProcessingSessionEvents().map((event) => ({
      type: event.type,
      reason: event.payload.reason,
    })),
    [
      { type: 'update', reason: undefined },
      { type: 'exit', reason: 'batch_execution_failed' },
    ]
  );
  assert.deepEqual(harness.getExecutionEvents(), []);
});

test('batch preserves user-cancelled reporting when the processing session is inactive', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({
      fileName: 'first.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\second.pdf': createPreparation({
      fileName: 'second.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    processingSessionUpdateResult: {
      ok: false,
      code: 'NOT_ACTIVE',
      state: { active: false, reason: 'user_abort_button' },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-processing-session-user-cancel',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    report.units.map((unit) => unit.inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    }))),
    [
      [{ fileName: 'first.pdf', state: 'cancelled', code: 'aborted_by_user' }],
      [{ fileName: 'second.pdf', state: 'omitted', code: 'omitted' }],
    ]
  );
  assert.deepEqual(
    harness.getProcessingSessionEvents().map((event) => ({
      type: event.type,
      reason: event.payload.reason,
    })),
    [
      { type: 'update', reason: undefined },
      { type: 'exit', reason: 'batch_execution_cancelled' },
    ]
  );
});

test('batch preserves user cancellation when the session becomes inactive after preparation', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({
      fileName: 'first.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\second.pdf': createPreparation({
      fileName: 'second.pdf',
      chosenRoute: 'native',
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    processingSessionStateResult: {
      ok: true,
      state: { active: false, reason: 'user_abort_button' },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-processing-session-post-prepare-user-cancel',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(harness.getEnterTextExtractionProcessingSessionCallCount(), 1);
  assert.deepEqual(
    report.units.map((unit) => unit.inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    }))),
    [
      [{ fileName: 'first.pdf', state: 'cancelled', code: 'aborted_by_user' }],
      [{ fileName: 'second.pdf', state: 'omitted', code: 'omitted' }],
    ]
  );
  assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 0);
  assert.deepEqual(
    harness.getProcessingSessionEvents().map((event) => ({
      type: event.type,
      reason: event.payload.reason,
    })),
    [
      { type: 'update', reason: undefined },
      { type: 'exit', reason: 'batch_execution_cancelled' },
    ]
  );
});

test('single-unit full-PDF split execution does not create an automatic snapshot', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Book text',
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [{
              fileName: 'book_pages_001_020.pdf',
              state: 'success',
              errorCode: '',
              generatedPdfArtifact: null,
            }],
          },
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-single-unit-no-snapshot',
  });

  assert.deepEqual(harness.getSavedSnapshotPayloads(), []);
  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(report.units[0].snapshotResult.state, 'not_created');
});

test('batch execution autosaves custom-named single-input units from the raw custom name while preserving the visible title', async () => {
  const preparationsByPath = {
    'C:\\docs\\chapter.pdf': createPreparation({
      fileName: 'chapter.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\appendix.pdf': createPreparation({
      fileName: 'appendix.pdf',
      chosenRoute: 'native',
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'rename_unit',
        unitKey: viewModel.units[0].unitKey,
        name: 'Chapter 3.pdf',
      });
    },
    executionResultsByProcessingInputFileName: {
      'chapter.pdf': { ok: true, result: { state: 'success', text: 'Chapter text', generatedPdfArtifact: null } },
      'appendix.pdf': { ok: true, result: { state: 'success', text: 'Appendix text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-custom-single-autosave',
  });

  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => payload.autoFileBaseName),
    ['Chapter 3.pdf', 'appendix']
  );
  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => ({
      name: payload.name,
      sourceComment: payload.sourceComment,
    })),
    [
      { name: 'Chapter 3.pdf', sourceComment: 'chapter.pdf' },
      { name: 'unit_2', sourceComment: 'appendix.pdf' },
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].unitTitle, 'Chapter 3.pdf');
  assert.equal(report.units[1].unitTitle, 'unit_2');
});

test('batch execution clamps custom unit names before snapshot handoff', async () => {
  const preparationsByPath = {
    'C:\\docs\\chapter.pdf': createPreparation({
      fileName: 'chapter.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\appendix.pdf': createPreparation({
      fileName: 'appendix.pdf',
      chosenRoute: 'native',
    }),
  };
  const oversizedName = 'x'.repeat(26);
  const expectedName = 'x'.repeat(25);
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'rename_unit',
        unitKey: viewModel.units[0].unitKey,
        name: oversizedName,
      });
    },
    executionResultsByProcessingInputFileName: {
      'chapter.pdf': { ok: true, result: { state: 'success', text: 'Chapter text', generatedPdfArtifact: null } },
      'appendix.pdf': { ok: true, result: { state: 'success', text: 'Appendix text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-clamp-custom-unit-name',
  });

  assert.deepEqual(harness.getSavedSnapshotPayloads()[0], {
    nonInteractive: true,
    autoFileBaseName: expectedName,
    name: expectedName,
    sourceComment: 'chapter.pdf',
    tags: {},
    includeCount: true,
    includeReading: false,
  });
});

test('batch execution autosaves unnamed heavy single-input units with normal unit identity', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
    'C:\\docs\\notes.txt': createPreparation({
      fileName: 'notes.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Book OCR text',
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [{
              fileName: 'book_pages_001_020.pdf',
              state: 'success',
              errorCode: '',
              generatedPdfArtifact: null,
            }],
          },
        },
      },
      'notes.txt': { ok: true, result: { state: 'success', text: 'Notes text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-heavy-single-autosave',
  });

  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => payload.autoFileBaseName),
    ['book', 'notes']
  );
  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => ({
      name: payload.name,
      sourceComment: payload.sourceComment,
    })),
    [
      { name: 'unit_1', sourceComment: 'book.pdf' },
      { name: 'unit_2', sourceComment: 'notes.txt' },
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].unitTitle, 'unit_1');
  assert.equal(report.units[1].unitTitle, 'unit_2');
});

test('batch execution autosaves unnamed multi-input units with the synthetic unit fallback', async () => {
  const preparationsByPath = {
    'C:\\docs\\part-1.pdf': createPreparation({
      fileName: 'part-1.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\part-2.pdf': createPreparation({
      fileName: 'part-2.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\part-3.pdf': createPreparation({
      fileName: 'part-3.pdf',
      chosenRoute: 'native',
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      controller.applyAction({ type: 'apply_preset_all' });
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'assign_input_group',
        inputId: viewModel.units[0].inputs[2].inputId,
        groupKey: '__new__',
      });
    },
    executionResultsByProcessingInputFileName: {
      'part-1.pdf': { ok: true, result: { state: 'success', text: 'Part 1', generatedPdfArtifact: null } },
      'part-2.pdf': { ok: true, result: { state: 'success', text: 'Part 2', generatedPdfArtifact: null } },
      'part-3.pdf': { ok: true, result: { state: 'success', text: 'Part 3', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-multi-input-fallback',
  });

  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => payload.autoFileBaseName),
    ['unit_1', 'part-3']
  );
  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => ({
      name: payload.name,
      sourceComment: payload.sourceComment,
    })),
    [
      { name: 'unit_1', sourceComment: 'part-1.pdf, part-2.pdf' },
      { name: 'unit_2', sourceComment: 'part-3.pdf' },
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].unitTitle, 'unit_1');
  assert.equal(report.units[1].unitTitle, 'unit_2');
});

test('batch execution autosaves custom-named multi-input units from the raw custom name', async () => {
  const preparationsByPath = {
    'C:\\docs\\part-1.pdf': createPreparation({
      fileName: 'part-1.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\part-2.pdf': createPreparation({
      fileName: 'part-2.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\part-3.pdf': createPreparation({
      fileName: 'part-3.pdf',
      chosenRoute: 'native',
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      controller.applyAction({ type: 'apply_preset_all' });
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'assign_input_group',
        inputId: viewModel.units[0].inputs[2].inputId,
        groupKey: '__new__',
      });
      const nextViewModel = controller.getViewModel();
      controller.applyAction({
        type: 'rename_unit',
        unitKey: nextViewModel.units[0].unitKey,
        name: 'Batch.v1',
      });
    },
    executionResultsByProcessingInputFileName: {
      'part-1.pdf': { ok: true, result: { state: 'success', text: 'Part 1', generatedPdfArtifact: null } },
      'part-2.pdf': { ok: true, result: { state: 'success', text: 'Part 2', generatedPdfArtifact: null } },
      'part-3.pdf': { ok: true, result: { state: 'success', text: 'Part 3', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-custom-multi-autosave',
  });

  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => payload.autoFileBaseName),
    ['Batch.v1', 'part-3']
  );
  assert.deepEqual(
    harness.getSavedSnapshotPayloads().map((payload) => ({
      name: payload.name,
      sourceComment: payload.sourceComment,
    })),
    [
      { name: 'Batch.v1', sourceComment: 'part-1.pdf, part-2.pdf' },
      { name: 'unit_2', sourceComment: 'part-3.pdf' },
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].unitTitle, 'Batch.v1');
  assert.equal(report.units[1].unitTitle, 'unit_2');
});

test('batch execution processes ordinary and heavy inputs in one unit and snapshots the complete ordered output', async () => {
  const preparationsByPath = {
    'C:\\docs\\ordinary.pdf': createPreparation({
      fileName: 'ordinary.pdf',
      chosenRoute: 'native',
    }),
    'C:\\docs\\heavy.pdf': createPreparation({
      fileName: 'heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
    }),
    'C:\\docs\\notes.txt': createPreparation({
      fileName: 'notes.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
    'C:\\docs\\tail.txt': createPreparation({
      fileName: 'tail.txt',
      chosenRoute: 'native',
      fileKind: 'txt',
      pdfPageSelection: null,
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      controller.applyAction({ type: 'apply_preset_all' });
      const model = controller.getViewModel();
      const tailInput = model.units[0].inputs.find((input) => input.fileName === 'tail.txt');
      controller.applyAction({
        type: 'assign_input_group',
        inputId: tailInput.inputId,
        groupKey: '__new__',
      });
    },
    executionResultsByProcessingInputFileName: {
      'ordinary.pdf': {
        ok: true,
        result: { state: 'success', text: 'Ordinary text', error: null, generatedPdfArtifact: null },
      },
      'heavy.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Heavy combined text',
          error: null,
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'heavy_pages_001_020.pdf',
                state: 'success',
                errorCode: '',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\heavy_pages_001_020.pdf',
                },
              },
              {
                fileName: 'heavy_pages_021_040.pdf',
                state: 'success',
                textApplicability: 'no_text',
                errorCode: '',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\heavy_pages_021_040.pdf',
                },
              },
            ],
          },
        },
      },
      'notes.txt': {
        ok: true,
        result: { state: 'success', text: 'Notes text', error: null, generatedPdfArtifact: null },
      },
      'tail.txt': {
        ok: true,
        result: { state: 'success', text: 'Tail text', error: null, generatedPdfArtifact: null },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-mixed-heavy-unit-execution',
  });

  const events = harness.getExecutionEvents();
  assert.deepEqual(
    events.map((event) => event.type === 'apply'
      ? `${event.payload.mode}:${event.payload.textToApply}`
      : `snapshot:${event.payload.autoFileBaseName}`),
    [
      'overwrite:Ordinary text',
      'append:Heavy combined text',
      'append:Notes text',
      'snapshot:unit_1',
      'overwrite:Tail text',
      'snapshot:tail',
    ]
  );

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    report.units[0].inputs.map((input) => input.fileName),
    ['ordinary.pdf', 'heavy.pdf', 'notes.txt']
  );
  assert.equal(report.units[0].inputs[1].state, 'success');
  assert.deepEqual(
    report.units[0].inputs[1].generatedInputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
      retainedArtifactPath: input.generatedPdfArtifact.retainedArtifactPath,
    })),
    [
      {
        fileName: 'heavy_pages_001_020.pdf',
        state: 'success',
        code: '',
        retainedArtifactPath: 'C:\\tmp\\heavy_pages_001_020.pdf',
      },
      {
        fileName: 'heavy_pages_021_040.pdf',
        state: 'success',
        code: '',
        retainedArtifactPath: 'C:\\tmp\\heavy_pages_021_040.pdf',
      },
    ]
  );
  assert.equal(report.units[0].snapshotResult.state, 'saved');
});

test('batch execution final report keeps the heavy source parent with nested generated children', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'rename_unit',
        unitKey: viewModel.units[0].unitKey,
        name: 'Chapter 3 OCR',
      });
    },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: '',
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'success',
                errorCode: '',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf',
                },
              },
              {
                fileName: 'book_pages_021_040.pdf',
                state: 'success',
                errorCode: '',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\book_pages_021_040.pdf',
                },
              },
            ],
          },
        },
      },
    },
  });

  await harness.batchFlow.startSyntheticSingleFileHeavySplit({
    filePath: 'C:\\docs\\book.pdf',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units.length, 1);
  assert.equal(report.units[0].unitTitle, 'Chapter 3 OCR');
  assert.equal(report.units[0].inputs.length, 1);
  assert.deepEqual(
    {
      fileName: report.units[0].inputs[0].fileName,
      displayName: report.units[0].inputs[0].displayName,
      state: report.units[0].inputs[0].state,
      code: report.units[0].inputs[0].code,
    },
    {
      fileName: 'book.pdf',
      displayName: 'book.pdf',
      state: 'success',
      code: '',
    }
  );
  assert.deepEqual(
    report.units[0].inputs[0].generatedInputs.map((input) => ({
      fileName: input.fileName,
      retainedArtifactPath: input.generatedPdfArtifact.retainedArtifactPath,
    })),
    [
      {
        fileName: 'book_pages_001_020.pdf',
        retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf',
      },
      {
        fileName: 'book_pages_021_040.pdf',
        retainedArtifactPath: 'C:\\tmp\\book_pages_021_040.pdf',
      },
    ]
  );
  assert.equal(report.units[0].inputs.some((input) => input.fileName.startsWith('book_pages_')), false);
  assert.equal(harness.getSavedSnapshotPayload(), null);
});

test('batch execution final report keeps cancellation on the heavy parent and nested child outcomes', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          text: '',
          error: {
            code: 'aborted_by_user',
          },
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'success',
                textApplicability: 'applicable',
                errorCode: '',
                generatedPdfArtifact: null,
              },
              {
                fileName: 'book_pages_021_040.pdf',
                state: 'omitted',
                errorCode: '',
                generatedPdfArtifact: null,
              },
            ],
          },
        },
      },
    },
  });

  await harness.batchFlow.startSyntheticSingleFileHeavySplit({
    filePath: 'C:\\docs\\book.pdf',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].unitTitle, 'unit_1');
  assert.equal(report.units[0].inputs.length, 1);
  assert.equal(report.units[0].inputs[0].fileName, 'book.pdf');
  assert.equal(report.units[0].inputs[0].state, 'cancelled');
  assert.equal(report.units[0].inputs[0].code, 'aborted_by_user');
  assert.deepEqual(
    report.units[0].inputs[0].generatedInputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    })),
    [
      { fileName: 'book_pages_001_020.pdf', state: 'success', code: '' },
      { fileName: 'book_pages_021_040.pdf', state: 'omitted', code: '' },
    ]
  );
});

test('batch execution final report keeps ordinary cancelled rows distinct from omitted rows across units', async () => {
  const preparationsByPath = {
    'C:\\docs\\part-1.pdf': createPreparation({
      fileName: 'part-1.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\part-2.pdf': createPreparation({
      fileName: 'part-2.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\part-3.pdf': createPreparation({
      fileName: 'part-3.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
    'C:\\docs\\part-4.pdf': createPreparation({
      fileName: 'part-4.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      controller.applyAction({ type: 'apply_preset_all' });
      const viewModel = controller.getViewModel();
      controller.applyAction({
        type: 'assign_input_group',
        inputId: viewModel.units[0].inputs[3].inputId,
        groupKey: '__new__',
      });
    },
    executionResultsByProcessingInputFileName: {
      'part-1.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Extracted text',
          error: null,
          generatedPdfArtifact: null,
        },
      },
      'part-2.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          text: '',
          error: {
            code: 'aborted_by_user',
          },
          generatedPdfArtifact: null,
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-cancelled-report-taxonomy',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.hadOutput, true);
  assert.equal(report.units.length, 2);
  assert.deepEqual(
    report.units[0].inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    })),
    [
      { fileName: 'part-1.pdf', state: 'success', code: '' },
      { fileName: 'part-2.pdf', state: 'cancelled', code: 'aborted_by_user' },
      { fileName: 'part-3.pdf', state: 'omitted', code: 'omitted' },
    ]
  );
  assert.deepEqual(
    report.units[1].inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    })),
    [
      { fileName: 'part-4.pdf', state: 'omitted', code: 'omitted' },
    ]
  );
});

test('batch abort finalization stays active until the final report prompt opens', async () => {
  const preparationsByPath = {
    'C:\\docs\\part-1.pdf': createPreparation({
      fileName: 'part-1.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'part-1.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          text: '',
          error: {
            code: 'aborted_by_user',
          },
          generatedPdfArtifact: null,
        },
      },
    },
  });

  let abortFinalizationActive = false;
  harness.textExtractionStatusUi.beginAbortFinalization = () => {
    abortFinalizationActive = true;
  };
  harness.textExtractionStatusUi.endAbortFinalization = () => {
    abortFinalizationActive = false;
  };
  harness.textExtractionStatusUi.isAbortFinalizationActive = () => abortFinalizationActive;

  harness.textExtractionStatusUi.beginAbortFinalization();
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-abort-finalization',
  });

  assert.equal(harness.getFinalReportPromptAbortFinalizationActive(), true);
  assert.equal(harness.textExtractionStatusUi.isAbortFinalizationActive(), false);
  assert.equal(harness.getSyncMainInteractionLockUiCallCount(), 1);
});

test('batch final report prompt synchronous failure clears abort finalization and unlocks the UI', async () => {
  const preparationsByPath = {
    'C:\\docs\\part-1.pdf': createPreparation({
      fileName: 'part-1.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    promptBatchFinalReportImpl() {
      throw new Error('sync modal setup failed');
    },
    executionResultsByProcessingInputFileName: {
      'part-1.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          text: '',
          error: {
            code: 'aborted_by_user',
          },
          generatedPdfArtifact: null,
        },
      },
    },
  });

  let abortFinalizationActive = false;
  harness.textExtractionStatusUi.beginAbortFinalization = () => {
    abortFinalizationActive = true;
  };
  harness.textExtractionStatusUi.endAbortFinalization = () => {
    abortFinalizationActive = false;
  };
  harness.textExtractionStatusUi.isAbortFinalizationActive = () => abortFinalizationActive;

  harness.textExtractionStatusUi.beginAbortFinalization();
  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-abort-finalization-sync-throw',
  });

  assert.equal(harness.textExtractionStatusUi.isAbortFinalizationActive(), false);
  assert.equal(harness.getSyncMainInteractionLockUiCallCount(), 1);
  assert.deepEqual(
    harness.notifications,
    ['renderer.text_extraction.alerts.final_report_error']
  );
});

test('final-report failures notify once after processing for batch and single-file split, including missing DOM', async () => {
  const filePath = 'C:\\docs\\document.pdf';
  const preparationsByPath = { [filePath]: createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }) };
  for (const split of [false, true]) {
    for (const failure of ['throw', 'reject', 'missing-dom']) {
      let submittedReport;
      const harness = createHarness({
        preparationsByPath,
        promptBatchPlanResult: { action: 'start' },
        useMissingFinalReportDom: failure === 'missing-dom',
        promptBatchFinalReportImpl({ report }) {
          submittedReport = report;
          if (failure === 'throw') throw new Error('final report setup failed');
          return Promise.reject(new Error('final report presentation failed'));
        },
        executionResultsByProcessingInputFileName: {
          'document.pdf': { ok: true, result: { state: 'success', text: 'Text', textApplicability: 'applicable', cleanupWarnings: [{ origin: 'local', warningCode: 'cleanup:local' }, { origin: 'remote', warningCode: 'cleanup:remote' }] } },
        },
      });
      if (split) {
        await harness.batchFlow.startSyntheticSingleFileHeavySplit({ filePath });
      } else {
        await harness.batchFlow.startFromSelectedFiles({ filePaths: [filePath], source: 'picker' });
      }
      assert.deepEqual(harness.notifications, ['renderer.text_extraction.alerts.final_report_error'], `${split} ${failure}`);
      assert.equal(harness.getExecutePreparedTextExtractionCallCount(), 1);
      assert.ok(harness.getProcessingSessionEvents().some((event) => event.type === 'exit'));
      assert.ok(harness.getSyncMainInteractionLockUiCallCount() >= 1);
      assert.ok(harness.getErrorLogs().some(([message]) => message === 'Batch final report prompt failed:'));
      if (failure === 'missing-dom') {
        assert.ok(harness.getErrorLogs().some(([message]) => message === 'Batch final modal DOM elements missing.'));
        submittedReport = harness.getCapturedFinalReport();
      }
      assert.equal(submittedReport.flowKind, split ? 'single_file_split' : 'batch');
      assert.deepEqual(Array.from(submittedReport.cleanupWarnings), ['local', 'remote']);
    }
  }
});

test('batch execution final report preserves cancelled heavy child rows when split aborts', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'cancelled',
          text: '',
          error: {
            code: 'aborted_by_user',
          },
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'cancelled_before_route_dispatch',
                errorCode: 'aborted_by_user',
                generatedPdfArtifact: null,
              },
              {
                fileName: 'book_pages_021_040.pdf',
                state: 'omitted',
                errorCode: '',
                generatedPdfArtifact: null,
              },
            ],
          },
        },
      },
    },
  });

  await harness.batchFlow.startSyntheticSingleFileHeavySplit({
    filePath: 'C:\\docs\\book.pdf',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].inputs[0].fileName, 'book.pdf');
  assert.equal(report.units[0].inputs[0].state, 'cancelled');
  assert.equal(report.units[0].inputs[0].code, 'aborted_by_user');
  assert.deepEqual(
    report.units[0].inputs[0].generatedInputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
    })),
    [
      { fileName: 'book_pages_001_020.pdf', state: 'cancelled', code: 'aborted_by_user' },
      { fileName: 'book_pages_021_040.pdf', state: 'omitted', code: '' },
    ]
  );
});

test('batch execution final report keeps the source row when heavy split produces no child rows', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'failure',
          text: '',
          error: {
            code: 'heavy_split_plan_invalid',
          },
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [],
          },
        },
      },
    },
  });

  await harness.batchFlow.startSyntheticSingleFileHeavySplit({
    filePath: 'C:\\docs\\book.pdf',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.deepEqual(
    report.units[0].inputs.map((input) => ({
      fileName: input.fileName,
      displayName: input.displayName,
      state: input.state,
      code: input.code,
    })),
    [
      {
        fileName: 'book.pdf',
        displayName: 'book.pdf',
        state: 'failed',
        code: 'heavy_split_plan_invalid',
      },
    ]
  );
});

test('batch execution applies the configured unit failure policy after a zero-child heavy failure', async () => {
  const createPolicyHarness = (failurePolicy) => {
    const preparationsByPath = {
      'C:\\docs\\book.pdf': createPreparation({
        fileName: 'book.pdf',
        chosenRoute: 'ocr',
        heavySplitEligible: true,
        routeChoiceOptions: ['native', 'ocr'],
      }),
      'C:\\docs\\notes.txt': createPreparation({
        fileName: 'notes.txt',
        chosenRoute: 'native',
        fileKind: 'txt',
        pdfPageSelection: null,
      }),
    };
    return {
      preparationsByPath,
      harness: createHarness({
        preparationsByPath,
        promptBatchPlanResult: { action: 'start' },
        async onPromptBatchPlan(controller) {
          controller.applyAction({ type: 'apply_preset_all' });
          if (failurePolicy) {
            controller.applyAction({ type: 'set_failure_policy', failurePolicy });
          }
        },
        executionResultsByProcessingInputFileName: {
          'book.pdf': {
            ok: true,
            result: {
              state: 'failure',
              text: '',
              error: { code: 'heavy_split_plan_invalid' },
              generatedPdfArtifact: null,
              heavySplitExecution: { generatedInputs: [] },
            },
          },
          'notes.txt': {
            ok: true,
            result: { state: 'success', text: 'Notes text', error: null, generatedPdfArtifact: null },
          },
        },
      }),
    };
  };

  const defaultRun = createPolicyHarness('');
  await defaultRun.harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(defaultRun.preparationsByPath),
    actionId: 'test-heavy-failure-default-policy',
  });
  const defaultReport = JSON.parse(JSON.stringify(defaultRun.harness.getCapturedFinalReport()));
  assert.deepEqual(
    defaultReport.units[0].inputs.map((input) => ({
      fileName: input.fileName,
      state: input.state,
      code: input.code,
      generatedInputCount: input.generatedInputs.length,
    })),
    [
      {
        fileName: 'book.pdf',
        state: 'failed',
        code: 'heavy_split_plan_invalid',
        generatedInputCount: 0,
      },
      {
        fileName: 'notes.txt',
        state: 'omitted',
        code: 'omitted',
        generatedInputCount: 0,
      },
    ]
  );
  assert.equal(defaultRun.harness.getExecutionEvents().some((event) => event.type === 'apply'), false);

  const continueRun = createPolicyHarness('omit_failed_and_continue');
  await continueRun.harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(continueRun.preparationsByPath),
    actionId: 'test-heavy-failure-continue-policy',
  });
  const continueReport = JSON.parse(JSON.stringify(continueRun.harness.getCapturedFinalReport()));
  assert.deepEqual(
    continueReport.units[0].inputs.map((input) => ({ fileName: input.fileName, state: input.state })),
    [
      { fileName: 'book.pdf', state: 'failed' },
      { fileName: 'notes.txt', state: 'success' },
    ]
  );
  assert.deepEqual(
    continueRun.harness.getExecutionEvents()
      .filter((event) => event.type === 'apply')
      .map((event) => `${event.payload.mode}:${event.payload.textToApply}`),
    ['overwrite:Notes text']
  );
});

test('batch failure policy follows the failed heavy parent while retaining child execution outcomes', async () => {
  const createPolicyHarness = (failurePolicy, childStates) => {
    const preparationsByPath = {
      'C:\\docs\\book.pdf': createPreparation({
        fileName: 'book.pdf',
        chosenRoute: 'ocr',
        heavySplitEligible: true,
        routeChoiceOptions: ['ocr'],
      }),
      'C:\\docs\\notes.txt': createPreparation({
        fileName: 'notes.txt',
        chosenRoute: 'native',
        fileKind: 'txt',
        pdfPageSelection: null,
      }),
    };
    return {
      preparationsByPath,
      harness: createHarness({
        preparationsByPath,
        promptBatchPlanResult: { action: 'start' },
        async onPromptBatchPlan(controller) {
          controller.applyAction({ type: 'apply_preset_all' });
          controller.applyAction({ type: 'set_failure_policy', failurePolicy });
        },
        executionResultsByProcessingInputFileName: {
          'book.pdf': {
            ok: true,
            result: {
              state: 'failure',
              text: '',
              error: { code: 'ocr_conversion_failed' },
              generatedPdfArtifact: null,
              heavySplitExecution: {
                generatedInputs: childStates,
              },
            },
          },
          'notes.txt': {
            ok: true,
            result: {
              state: 'success',
              text: 'Notes text',
              error: null,
              generatedPdfArtifact: null,
            },
          },
        },
      }),
    };
  };
  const retainedArtifact = { retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf' };
  const continuedRun = createPolicyHarness('omit_failed_and_continue', [
    {
      fileName: 'book_pages_001_020.pdf',
      state: 'success',
      textApplicability: 'applicable',
      errorCode: '',
      generatedPdfArtifact: retainedArtifact,
    },
    {
      fileName: 'book_pages_021_040.pdf',
      state: 'failed',
      errorCode: 'ocr_conversion_failed',
      generatedPdfArtifact: null,
    },
    {
      fileName: 'book_pages_041_060.pdf',
      state: 'success',
      textApplicability: 'no_text',
      errorCode: '',
      generatedPdfArtifact: null,
    },
  ]);

  await continuedRun.harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(continuedRun.preparationsByPath),
    actionId: 'test-heavy-parent-failure-continue-policy',
  });

  const continuedReport = JSON.parse(JSON.stringify(continuedRun.harness.getCapturedFinalReport()));
  const continuedParent = continuedReport.units[0].inputs[0];
  assert.equal(continuedParent.state, 'failed');
  assert.equal(continuedParent.code, 'ocr_conversion_failed');
  assert.deepEqual(
    continuedParent.generatedInputs.map((input) => ({
      state: input.state,
      textApplicability: input.textApplicability || '',
      retainedArtifactPath: input.generatedPdfArtifact && input.generatedPdfArtifact.retainedArtifactPath,
    })),
    [
      { state: 'success', textApplicability: 'applicable', retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf' },
      { state: 'failed', textApplicability: '', retainedArtifactPath: null },
      { state: 'success', textApplicability: 'no_text', retainedArtifactPath: null },
    ]
  );
  assert.equal(continuedReport.units[0].inputs[1].state, 'success');
  assert.deepEqual(
    continuedRun.harness.getExecutionEvents()
      .filter((event) => event.type === 'apply')
      .map((event) => `${event.payload.mode}:${event.payload.textToApply}`),
    ['overwrite:Notes text']
  );

  const stoppingRun = createPolicyHarness('finish_unit_after_last_success', [
    {
      fileName: 'book_pages_001_020.pdf',
      state: 'success',
      textApplicability: 'applicable',
      errorCode: '',
      generatedPdfArtifact: retainedArtifact,
    },
    {
      fileName: 'book_pages_021_040.pdf',
      state: 'failed',
      errorCode: 'ocr_conversion_failed',
      generatedPdfArtifact: null,
    },
    {
      fileName: 'book_pages_041_060.pdf',
      state: 'omitted',
      errorCode: '',
      generatedPdfArtifact: null,
    },
  ]);

  await stoppingRun.harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(stoppingRun.preparationsByPath),
    actionId: 'test-heavy-parent-failure-stopping-policy',
  });

  const stoppingReport = JSON.parse(JSON.stringify(stoppingRun.harness.getCapturedFinalReport()));
  const stoppingParent = stoppingReport.units[0].inputs[0];
  assert.equal(stoppingParent.state, 'failed');
  assert.deepEqual(
    stoppingParent.generatedInputs.map((input) => input.state),
    ['success', 'failed', 'omitted']
  );
  assert.equal(stoppingParent.generatedInputs[0].generatedPdfArtifact.retainedArtifactPath, 'C:\\tmp\\book_pages_001_020.pdf');
  assert.deepEqual(
    stoppingReport.units[0].inputs.slice(1).map((input) => ({ fileName: input.fileName, state: input.state })),
    [{ fileName: 'notes.txt', state: 'omitted' }]
  );
  assert.deepEqual(stoppingRun.harness.getExecutionEvents().filter((event) => event.type === 'apply'), []);
});

test('batch execution final report annotates ordinary selected-page PDF rows with the chosen range', async () => {
  const preparationsByPath = {
    'C:\\docs\\source.pdf': createPreparation({
      fileName: 'source.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 12,
        toPage: 18,
        selectedPageCount: 7,
        totalPages: 48,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'source.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Extracted text',
          error: null,
          generatedPdfArtifact: {
            retainedArtifactPath: 'C:\\tmp\\source_pages_12_18.pdf',
          },
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: ['C:\\docs\\source.pdf'],
    source: 'picker',
    actionId: 'test-batch-flow-range-report',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units.length, 1);
  assert.deepEqual(
    report.units[0].inputs,
    [
      {
        fileName: 'source.pdf',
        displayName: 'source.pdf (\u206612-18\u2069)',
        state: 'success',
        code: '',
        executionState: 'success',
        textApplicability: 'applicable',
        textApplication: 'applied',
        generatedInputs: [],
        generatedPdfArtifact: {
          retainedArtifactPath: 'C:\\tmp\\source_pages_12_18.pdf',
        },
      },
    ]
  );
});

test('batch execution final report preserves apply truncation on ordinary success rows', async () => {
  const preparationsByPath = {
    'C:\\docs\\chapter.pdf': createPreparation({
      fileName: 'chapter.pdf',
      chosenRoute: 'native',
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 12,
        selectedPageCount: 12,
        totalPages: 12,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'chapter.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Extracted chapter text',
          error: null,
          generatedPdfArtifact: null,
        },
      },
    },
    applyTextViaCanonicalPathImpl: async () => ({ ok: true, truncated: true }),
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-flow-ordinary-truncation-report',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.deepEqual(
    report.units[0].inputs,
    [
      {
        fileName: 'chapter.pdf',
        displayName: 'chapter.pdf',
        state: 'success',
        code: '',
        applyTruncated: true,
        executionState: 'success',
        textApplicability: 'applicable',
        textApplication: 'applied',
        generatedInputs: [],
        generatedPdfArtifact: null,
      },
    ]
  );
});

test('batch execution final report preserves apply truncation on the heavy source input', async () => {
  const preparationsByPath = {
    'C:\\docs\\book.pdf': createPreparation({
      fileName: 'book.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['native', 'ocr'],
      pdfPageSelection: {
        mode: 'all',
        fromPage: 1,
        toPage: 120,
        selectedPageCount: 120,
        totalPages: 120,
      },
    }),
  };

  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'book.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Heavy OCR text',
          error: null,
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'success',
                errorCode: '',
                generatedPdfArtifact: null,
              },
            ],
          },
        },
      },
    },
    applyTextViaCanonicalPathImpl: async () => ({ ok: true, truncated: true }),
  });

  await harness.batchFlow.startSyntheticSingleFileHeavySplit({
    filePath: 'C:\\docs\\book.pdf',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.ok(report);
  assert.equal(report.units[0].inputs[0].state, 'success');
  assert.equal(report.units[0].inputs[0].applyTruncated, true);
  assert.equal(report.units[0].inputs[0].generatedInputs.length, 1);
});

test('batch applies only applicable results without changing overwrite/append sequencing for no-text results', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.txt': createPreparation({ fileName: 'first.txt', chosenRoute: 'native', fileKind: 'txt' }),
    'C:\\docs\\empty.txt': createPreparation({ fileName: 'empty.txt', chosenRoute: 'native', fileKind: 'txt' }),
    'C:\\docs\\third.txt': createPreparation({ fileName: 'third.txt', chosenRoute: 'native', fileKind: 'txt' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    async onPromptBatchPlan(controller) {
      controller.applyAction({ type: 'apply_preset_all' });
    },
    executionResultsByProcessingInputFileName: {
      'first.txt': {
        ok: true,
        result: {
          state: 'success',
          text: 'First text',
          textApplicability: 'applicable',
          error: null,
          generatedPdfArtifact: null,
        },
      },
      'empty.txt': {
        ok: true,
        result: {
          state: 'success',
          text: ' \n\t ',
          textApplicability: 'no_text',
          error: null,
          generatedPdfArtifact: null,
        },
      },
      'third.txt': {
        ok: true,
        result: {
          state: 'success',
          text: 'Third text',
          textApplicability: 'applicable',
          error: null,
          generatedPdfArtifact: null,
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-no-text-application-sequencing',
  });

  assert.deepEqual(
    harness.getExecutionEvents()
      .filter((event) => event.type === 'apply')
      .map((event) => `${event.payload.mode}:${event.payload.textToApply}`),
    ['overwrite:First text', 'append:Third text']
  );
  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(report.hadOutput, true);
  assert.deepEqual(report.units[0].inputs[1], {
    fileName: 'empty.txt',
    displayName: 'empty.txt',
    state: 'success',
    code: '',
    generatedInputs: [],
    generatedPdfArtifact: null,
    executionState: 'success',
    textApplicability: 'no_text',
    textApplication: 'not_applied_no_text',
  });
});

test('batch no-text successes receive no output or snapshot credit while retaining heavy child applicability', async () => {
  const preparationsByPath = {
    'C:\\docs\\empty.txt': createPreparation({ fileName: 'empty.txt', chosenRoute: 'native', fileKind: 'txt' }),
    'C:\\docs\\heavy.pdf': createPreparation({
      fileName: 'heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['ocr'],
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'empty.txt': {
        ok: true,
        result: {
          state: 'success',
          text: ' \n',
          textApplicability: 'no_text',
          error: null,
          generatedPdfArtifact: null,
        },
      },
      'heavy.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: '',
          textApplicability: 'no_text',
          error: null,
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'heavy_pages_001_020.pdf',
                state: 'success',
                textApplicability: 'no_text',
                errorCode: '',
                generatedPdfArtifact: null,
              },
            ],
          },
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-no-text-output-and-snapshot-credit',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.equal(report.hadOutput, false);
  assert.deepEqual(harness.getExecutionEvents().filter((event) => event.type === 'apply'), []);
  assert.deepEqual(harness.getSavedSnapshotPayloads(), []);
  assert.deepEqual(
    report.units.map((unit) => unit.snapshotResult.state),
    ['not_created', 'not_created']
  );
  assert.equal(report.units[0].inputs[0].textApplication, 'not_applied_no_text');
  assert.equal(report.units[1].inputs[0].textApplication, 'not_applied_no_text');
  assert.equal(report.units[1].inputs[0].generatedInputs[0].textApplicability, 'no_text');
});

test('batch preserves heavy child records and retained artifacts when aggregate application fails', async () => {
  const preparationsByPath = {
    'C:\\docs\\heavy.pdf': createPreparation({
      fileName: 'heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['ocr'],
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'heavy.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Heavy aggregate',
          textApplicability: 'applicable',
          error: null,
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'heavy_pages_001_020.pdf',
                state: 'success',
                textApplicability: 'applicable',
                errorCode: '',
                generatedPdfArtifact: { retainedArtifactPath: 'C:\\tmp\\heavy_pages_001_020.pdf' },
              },
              {
                fileName: 'heavy_pages_021_040.pdf',
                state: 'success',
                textApplicability: 'no_text',
                errorCode: '',
                generatedPdfArtifact: { retainedArtifactPath: 'C:\\tmp\\heavy_pages_021_040.pdf' },
              },
            ],
          },
        },
      },
    },
    applyTextViaCanonicalPathImpl: async () => ({ ok: false, code: 'SET_CURRENT_TEXT_FAILED' }),
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-heavy-aggregate-apply-failure-report',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  const parent = report.units[0].inputs[0];
  assert.equal(report.hadOutput, false);
  assert.equal(parent.state, 'failed');
  assert.equal(parent.code, 'SET_CURRENT_TEXT_FAILED');
  assert.equal(parent.executionState, 'success');
  assert.equal(parent.textApplicability, 'applicable');
  assert.equal(parent.textApplication, 'failed');
  assert.deepEqual(parent.generatedInputs.map((child) => ({
    fileName: child.fileName,
    state: child.state,
    textApplicability: child.textApplicability,
    retainedArtifactPath: child.generatedPdfArtifact.retainedArtifactPath,
  })), [
    {
      fileName: 'heavy_pages_001_020.pdf',
      state: 'success',
      textApplicability: 'applicable',
      retainedArtifactPath: 'C:\\tmp\\heavy_pages_001_020.pdf',
    },
    {
      fileName: 'heavy_pages_021_040.pdf',
      state: 'success',
      textApplicability: 'no_text',
      retainedArtifactPath: 'C:\\tmp\\heavy_pages_021_040.pdf',
    },
  ]);
});

test('batch rejects malformed nominal success results instead of reporting them as no-text', async () => {
  const preparationsByPath = {
    'C:\\docs\\broken.txt': createPreparation({ fileName: 'broken.txt', chosenRoute: 'native', fileKind: 'txt' }),
  };
  const harness = createHarness({
    preparationsByPath,
    normalizeExecutionResultApplicability: false,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'broken.txt': {
        ok: true,
        result: {
          state: 'success',
          text: '',
          error: null,
          generatedPdfArtifact: null,
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-malformed-success-report',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(harness.getExecutionEvents().filter((event) => event.type === 'apply'), []);
  assert.equal(report.units[0].inputs[0].state, 'failed');
  assert.equal(report.units[0].inputs[0].code, 'invalid_execution_result');
  assert.equal(report.units[0].inputs[0].executionState, 'success');
  assert.equal(Object.hasOwn(report.units[0].inputs[0], 'textApplication'), false);
  assert.equal(Object.hasOwn(report.units[0].inputs[0], 'textApplicability'), false);
});

test('batch rejects a nominally successful heavy parent with a failed child', async () => {
  const preparationsByPath = {
    'C:\\docs\\broken-heavy.pdf': createPreparation({
      fileName: 'broken-heavy.pdf',
      chosenRoute: 'ocr',
      heavySplitEligible: true,
      routeChoiceOptions: ['ocr'],
    }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'broken-heavy.pdf': {
        ok: true,
        result: {
          state: 'success',
          text: 'Invalid partial aggregate',
          textApplicability: 'applicable',
          error: null,
          generatedPdfArtifact: null,
          heavySplitExecution: {
            generatedInputs: [
              {
                fileName: 'broken-heavy_pages_001_020.pdf',
                state: 'success',
                textApplicability: 'applicable',
                errorCode: '',
                generatedPdfArtifact: null,
              },
              {
                fileName: 'broken-heavy_pages_021_040.pdf',
                state: 'failed',
                errorCode: 'ocr_conversion_failed',
                generatedPdfArtifact: null,
              },
            ],
          },
        },
      },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-malformed-heavy-parent-success-report',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  const parent = report.units[0].inputs[0];
  assert.deepEqual(harness.getExecutionEvents().filter((event) => event.type === 'apply'), []);
  assert.equal(parent.state, 'failed');
  assert.equal(parent.code, 'invalid_execution_result');
  assert.equal(parent.executionState, 'success');
  assert.deepEqual(parent.generatedInputs.map((input) => input.state), ['success', 'failed']);
});

test('batch reports a malformed successful split child as an OCR execution failure', async () => {
  const harness = createHarness({
    preparationsByPath: { 'heavy.pdf': createPreparation({ fileName: 'heavy.pdf', chosenRoute: 'ocr', heavySplitEligible: true }) },
    normalizeExecutionResultApplicability: false,
    promptBatchPlanResult: { action: 'start' },
    executionResultsByProcessingInputFileName: {
      'heavy.pdf': {
        ok: true,
        result: {
          state: 'success', text: 'aggregate', textApplicability: 'applicable', executedRoute: 'ocr',
          heavySplitExecution: { generatedInputs: [{ fileName: 'part.pdf', state: 'success' }] },
        },
      },
    },
  });
  await harness.batchFlow.startFromSelectedFiles({ filePaths: ['heavy.pdf'], source: 'test' });
  const parent = harness.getCapturedFinalReport().units[0].inputs[0];
  const child = parent.generatedInputs[0];
  assert.equal(parent.code, 'invalid_execution_result');
  assert.equal(parent.failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.ocr_execution_error');
  assert.equal(child.state, 'failed');
  assert.equal(child.code, 'invalid_execution_result');
  assert.equal(child.failureDescriptionKey, 'renderer.text_extraction.failure_descriptions.ocr_execution_error');
  assert.deepEqual(harness.getExecutionEvents().filter((event) => event.type === 'apply'), []);
});

test('batch logs every blocked applicable apply when applyTextViaCanonicalPath is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({ fileName: 'first.pdf', chosenRoute: 'native' }),
    'C:\\docs\\second.pdf': createPreparation({ fileName: 'second.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    applyTextViaCanonicalPathDependency: null,
    executionResultsByProcessingInputFileName: {
      'first.pdf': { ok: true, result: { state: 'success', text: 'First text', generatedPdfArtifact: null } },
      'second.pdf': { ok: true, result: { state: 'success', text: 'Second text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-apply-dependency-unavailable',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    harness.getErrorLogs().filter(([message]) => message === 'Batch text apply blocked: applyTextViaCanonicalPath dependency unavailable.'),
    [
      ['Batch text apply blocked: applyTextViaCanonicalPath dependency unavailable.'],
      ['Batch text apply blocked: applyTextViaCanonicalPath dependency unavailable.'],
    ]
  );
  assert.deepEqual(harness.getErrorOnceLogs(), []);
  assert.deepEqual(report.units.map((unit) => unit.inputs[0].code), ['apply_unavailable', 'apply_unavailable']);
});

test('batch logs every blocked applicable apply when the current-text subscription is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({ fileName: 'first.pdf', chosenRoute: 'native' }),
    'C:\\docs\\second.pdf': createPreparation({ fileName: 'second.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    hasCurrentTextSubscriptionImpl: null,
    executionResultsByProcessingInputFileName: {
      'first.pdf': { ok: true, result: { state: 'success', text: 'First text', generatedPdfArtifact: null } },
      'second.pdf': { ok: true, result: { state: 'success', text: 'Second text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-current-text-subscription-unavailable',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    harness.getErrorLogs().filter(([message]) => message === 'Batch text apply blocked: current-text-updated subscription unavailable.'),
    [
      ['Batch text apply blocked: current-text-updated subscription unavailable.'],
      ['Batch text apply blocked: current-text-updated subscription unavailable.'],
    ]
  );
  assert.deepEqual(harness.getErrorOnceLogs(), []);
  assert.deepEqual(report.units.map((unit) => unit.inputs[0].code), ['apply_unavailable', 'apply_unavailable']);
});

test('batch logs missing OCR-language getters without logging valid empty OCR-language values', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
  };
  const executionResultsByProcessingInputFileName = {
    'document.pdf': { ok: true, result: { state: 'success', text: 'Document text', generatedPdfArtifact: null } },
  };
  const missingGetterHarness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    getOcrLanguageImpl: null,
    executionResultsByProcessingInputFileName,
  });

  await missingGetterHarness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-ocr-language-getter-unavailable',
  });

  assert.deepEqual(
    missingGetterHarness.getWarnLogs().filter(([message]) => message === 'getOcrLanguage dependency unavailable; using empty OCR language fallback.'),
    [
      ['getOcrLanguage dependency unavailable; using empty OCR language fallback.'],
      ['getOcrLanguage dependency unavailable; using empty OCR language fallback.'],
    ]
  );
  assert.deepEqual(
    missingGetterHarness.getPreparationRequests().map((request) => request.ocrLanguage),
    ['', '']
  );

  const emptyLanguageHarness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    getOcrLanguageImpl: () => '',
    executionResultsByProcessingInputFileName,
  });

  await emptyLanguageHarness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-empty-ocr-language',
  });

  assert.deepEqual(
    emptyLanguageHarness.getWarnLogs().filter(([message]) => message === 'getOcrLanguage dependency unavailable; using empty OCR language fallback.'),
    []
  );
  assert.deepEqual(
    emptyLanguageHarness.getPreparationRequests().map((request) => request.ocrLanguage),
    ['', '']
  );
});

test('batch distinguishes a missing action guard from a normal rejection and intentional guard bypass', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
  };
  const missingGuardHarness = createHarness({
    preparationsByPath,
    guardUserActionImpl: null,
  });

  await missingGuardHarness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-missing-guard',
  });

  assert.deepEqual(
    missingGuardHarness.getErrorLogs(),
    [['guardUserAction dependency missing; batch entrypoint blocked:', 'test-batch-missing-guard']]
  );
  assert.equal(missingGuardHarness.getCapturedViewModel(), null);

  const rejectedGuardHarness = createHarness({
    preparationsByPath,
    guardUserActionImpl: () => false,
  });

  await rejectedGuardHarness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-rejected-guard',
  });

  assert.deepEqual(rejectedGuardHarness.getErrorLogs(), []);
  assert.equal(rejectedGuardHarness.getCapturedViewModel(), null);

  const bypassedGuardHarness = createHarness({
    preparationsByPath,
    guardUserActionImpl: null,
  });

  await bypassedGuardHarness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-bypassed-guard',
    skipGuard: true,
  });

  assert.deepEqual(bypassedGuardHarness.getErrorLogs(), []);
  assert.ok(bypassedGuardHarness.getCapturedViewModel());
});

test('batch logs an ignored interaction-lock sync when its dependency is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    syncMainInteractionLockUiImpl: null,
    executionResultsByProcessingInputFileName: {
      'document.pdf': { ok: true, result: { state: 'success', text: 'Document text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-interaction-lock-sync-unavailable',
  });

  assert.deepEqual(
    harness.getWarnLogs().filter(([message]) => message === 'syncMainInteractionLockUi failed (ignored): dependency unavailable; main interaction lock UI sync skipped.'),
    [['syncMainInteractionLockUi failed (ignored): dependency unavailable; main interaction lock UI sync skipped.']]
  );
  assert.equal(harness.getSyncMainInteractionLockUiCallCount(), 0);
});

test('batch logs every ignored snapshot auto-save when the API is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\first.pdf': createPreparation({ fileName: 'first.pdf', chosenRoute: 'native' }),
    'C:\\docs\\second.pdf': createPreparation({ fileName: 'second.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    saveCurrentTextSnapshotImpl: null,
    executionResultsByProcessingInputFileName: {
      'first.pdf': { ok: true, result: { state: 'success', text: 'First text', generatedPdfArtifact: null } },
      'second.pdf': { ok: true, result: { state: 'success', text: 'Second text', generatedPdfArtifact: null } },
    },
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-snapshot-api-unavailable',
  });

  const report = JSON.parse(JSON.stringify(harness.getCapturedFinalReport()));
  assert.deepEqual(
    harness.getResolverWarnings(),
    [
      'saveCurrentTextSnapshot failed (ignored): method unavailable; batch snapshot auto-save skipped.',
      'saveCurrentTextSnapshot failed (ignored): method unavailable; batch snapshot auto-save skipped.',
    ]
  );
  assert.equal(harness.getWarnLogs().filter(([message]) => message === 'saveCurrentTextSnapshot failed (ignored): method unavailable; batch snapshot auto-save skipped.').length, 0);
  assert.ok(harness.getSnapshotResolverCalls().every((call) => call.methodName === 'saveCurrentTextSnapshot' && !call.options.unavailableWarningKey));
  assert.deepEqual(
    report.units.map((unit) => unit.snapshotResult),
    [
      { state: 'failed' },
      { state: 'failed' },
    ]
  );
});

test('batch logs a missing modal-open guard while preserving the existing permissive entry path', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    hasBlockingModalOpenImpl: null,
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-modal-guard-unavailable',
  });

  assert.deepEqual(
    harness.getWarnLogs().filter(([message]) => message === 'hasBlockingModalOpen dependency unavailable; proceeding without modal-open guard.'),
    [['hasBlockingModalOpen dependency unavailable; proceeding without modal-open guard.']]
  );
  assert.ok(harness.getCapturedViewModel());
});

test('batch does not claim an execution OCR-language fallback when execution preparation is unavailable', async () => {
  const preparationsByPath = {
    'C:\\docs\\document.pdf': createPreparation({ fileName: 'document.pdf', chosenRoute: 'native' }),
  };
  const harness = createHarness({
    preparationsByPath,
    promptBatchPlanResult: { action: 'start' },
    getOcrLanguageImpl: null,
    unavailableOptionalElectronMethods: ['executePreparedTextExtraction'],
  });

  await harness.batchFlow.startFromSelectedFiles({
    filePaths: Object.keys(preparationsByPath),
    source: 'picker',
    actionId: 'test-batch-execution-ocr-language-fallback-unreached',
  });

  assert.deepEqual(
    harness.getWarnLogs().filter(([message]) => message === 'getOcrLanguage dependency unavailable; using empty OCR language fallback.'),
    [['getOcrLanguage dependency unavailable; using empty OCR language fallback.']]
  );
  assert.deepEqual(harness.getPreparationRequests().map((request) => request.ocrLanguage), ['']);
});
