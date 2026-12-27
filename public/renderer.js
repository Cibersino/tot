// public/renderer.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main renderer entry point for the primary window UI.
// Responsibilities:
// - Validate and compose required renderer feature surfaces before interaction is admitted.
// - Bootstrap UI state from main-owned config and settings, then coordinate the READY handshake.
// - Route main-to-renderer updates and synchronize interaction locks across feature owners.
// - Wire main-window actions to current-text, preset, extraction, editor, and reading-test owners.
// - Host cross-feature renderer orchestration, including menu actions and stopwatch state.

// =============================================================================
// Logger and startup constants
// =============================================================================
function closeAfterUnreportableMainStartupFailure() {
  try {
    if (typeof window.close === 'function') window.close();
  } catch (error) {
    console.error('BOOTSTRAP: Main renderer local close failed:', error);
  }
}

// This boundary covers synchronous required composition before the normal startup coordinator exists.
function initializeRequiredMainSurface(work) {
  try {
    return work();
  } catch (error) {
    console.error('BOOTSTRAP: Main renderer required initialization failed:', error);
    reportRequiredRendererStartupFailure('required-initialization', error, console);
    throw error;
  }
}

const log = initializeRequiredMainSurface(() => {
  if (typeof window.getLogger !== 'function') {
    throw new Error('[renderer] getLogger unavailable; cannot initialize renderer');
  }
  return window.getLogger('renderer');
});

const {
  AppConstants, DEFAULT_LANG, MAX_CLIPBOARD_REPEAT, btnHelp, textExtractionEntry,
  textExtractionDragDrop, textExtractionBatchFlow, textExtractionStatusUi,
  textExtractionOcrConnectionFlow, textExtractionOcrActivation, textExtractionOcrActivationRecovery,
  textExtractionOcrDisconnect, browserExtensionModal, mainLogoLinks, activeCustomPromptTranslationOwners,
  currentTextSelectorSection, resultsTimeMultiplier, currentTextRuntime, currentTextRefreshPolicyModule,
  textTimeCalculatorLauncher, infoModal, readingSpeedTestUi, configureCurrentTextSnapshots, saveSnapshot, loadSnapshot,
} = initializeRequiredMainSurface(() => {
  const { AppConstants } = window;
  if (!AppConstants) {
    throw new Error('[renderer] AppConstants unavailable; verify constants.js load order');
  }

  const {
    DEFAULT_LANG,
    MAX_CLIPBOARD_REPEAT,
  } = AppConstants;
  if (typeof DEFAULT_LANG !== 'string' || !DEFAULT_LANG.trim()) {
    throw new Error('[renderer] AppConstants.DEFAULT_LANG unavailable; cannot continue');
  }
  if (!Number.isFinite(MAX_CLIPBOARD_REPEAT) || MAX_CLIPBOARD_REPEAT < 1) {
    throw new Error('[renderer] AppConstants.MAX_CLIPBOARD_REPEAT unavailable; cannot continue');
  }
  if (!Number.isFinite(AppConstants.MAX_TEXT_CHARS) || AppConstants.MAX_TEXT_CHARS < 1) {
    throw new Error('[renderer] AppConstants.MAX_TEXT_CHARS unavailable; cannot continue');
  }
  if (!window.Notify || ['alert', 'confirm', 'toast', 'registerCustomPrompt', 'activateModalFocus',
    'deactivateModalFocus', 'claimModalEscape', 'isTopModal', 'focusWithoutScroll']
    .some((name) => typeof window.Notify[name] !== 'function')) {
    throw new Error('[renderer] required Notify methods unavailable; cannot continue');
  }

  // =============================================================================
  // Required renderer surfaces and primary DOM references
  // =============================================================================
  const btnHelp = document.getElementById('btnHelp');

  const textExtractionEntry = window.TextExtractionEntry;
  if (!textExtractionEntry
    || typeof textExtractionEntry.configure !== 'function'
    || typeof textExtractionEntry.startFromFilePath !== 'function'
    || typeof textExtractionEntry.startFromFilePaths !== 'function'
    || typeof textExtractionEntry.startFromDroppedFiles !== 'function'
    || typeof textExtractionEntry.startFromPicker !== 'function'
    || typeof textExtractionEntry.isCurrentOperation !== 'function'
    || typeof textExtractionEntry.isOperationActive !== 'function') {
    throw new Error('[renderer] TextExtractionEntry unavailable; cannot continue');
  }

  const textExtractionDragDrop = window.TextExtractionDragDrop;
  if (!textExtractionDragDrop
    || typeof textExtractionDragDrop.applyTranslations !== 'function'
    || typeof textExtractionDragDrop.configure !== 'function') {
    throw new Error('[renderer] TextExtractionDragDrop unavailable; cannot continue');
  }
  const textExtractionBatchFlow = window.TextExtractionBatchFlow || null;
  if (!textExtractionBatchFlow
    || typeof textExtractionBatchFlow.configure !== 'function'
    || typeof textExtractionBatchFlow.startFromSelectedFiles !== 'function'
    || typeof textExtractionBatchFlow.startSyntheticSingleFileHeavySplit !== 'function') {
    throw new Error('[renderer] TextExtractionBatchFlow unavailable; cannot continue');
  }

  const textExtractionStatusUi = window.TextExtractionStatusUi;
  if (!textExtractionStatusUi
    || typeof textExtractionStatusUi.applyCurrentTextProcessingState !== 'function'
    || typeof textExtractionStatusUi.applyProcessingModeState !== 'function'
    || typeof textExtractionStatusUi.applyStandaloneFullRefreshPendingState !== 'function'
    || typeof textExtractionStatusUi.applyTranslations !== 'function'
    || typeof textExtractionStatusUi.beginAbortFinalization !== 'function'
    || typeof textExtractionStatusUi.beginPrepare !== 'function'
    || typeof textExtractionStatusUi.clearPendingExecutionContext !== 'function'
    || typeof textExtractionStatusUi.endAbortFinalization !== 'function'
    || typeof textExtractionStatusUi.endPrepare !== 'function'
    || typeof textExtractionStatusUi.getAbortButton !== 'function'
    || typeof textExtractionStatusUi.getFinalElapsedValueText !== 'function'
    || typeof textExtractionStatusUi.isAbortFinalizationActive !== 'function'
    || typeof textExtractionStatusUi.isCurrentTextAreaPendingActive !== 'function'
    || typeof textExtractionStatusUi.isCurrentTextProcessingActive !== 'function'
    || typeof textExtractionStatusUi.isProcessingModeActive !== 'function'
    || typeof textExtractionStatusUi.isStandaloneFullRefreshPendingActive !== 'function'
    || typeof textExtractionStatusUi.setTerminalUnavailable !== 'function'
    || typeof textExtractionStatusUi.setPendingExecutionContext !== 'function') {
    throw new Error('[renderer] TextExtractionStatusUi unavailable; cannot continue');
  }
  const textExtractionOcrConnectionFlow = window.TextExtractionOcrConnectionFlow || null;
  const textExtractionOcrActivation = window.TextExtractionOcrActivation || null;
  const textExtractionOcrActivationRecovery = window.TextExtractionOcrActivationRecovery || null;
  const textExtractionOcrDisconnect = window.TextExtractionOcrDisconnect || null;
  const browserExtensionModal = window.BrowserExtensionModal || null;
  const mainLogoLinks = window.MainLogoLinks || null;
  const activeCustomPromptTranslationOwners = [
    window.SnapshotSaveTagsModal,
    window.TextExtractionPdfOptionsModal,
    window.TextExtractionRouteChoiceModal,
    window.TextExtractionApplyModal,
    window.TextExtractionBatchPlanningModal,
    window.TextExtractionBatchFinalModal,
    window.TextExtractionSingleFileHeavyPdfModal,
    window.TextExtractionOcrActivationDisclosureModal,
  ];
  const currentTextSelectorSection = window.CurrentTextSelectorSection || null;
  if (!currentTextSelectorSection
    || typeof currentTextSelectorSection.applyTranslations !== 'function'
    || typeof currentTextSelectorSection.bindActions !== 'function'
    || typeof currentTextSelectorSection.getClipboardRepeatCount !== 'function'
    || typeof currentTextSelectorSection.renderPreview !== 'function'
    || typeof currentTextSelectorSection.setEditorLaunchPending !== 'function'
    || typeof currentTextSelectorSection.setInteractionLocked !== 'function'
    || typeof currentTextSelectorSection.setPreviewSpoilerEnabled !== 'function') {
    throw new Error('[renderer] CurrentTextSelectorSection unavailable; cannot continue');
  }
  const resultsTimeMultiplier = window.ResultsTimeMultiplier;
  if (!resultsTimeMultiplier
    || typeof resultsTimeMultiplier.clearBaseReadingDuration !== 'function'
    || typeof resultsTimeMultiplier.setBaseReadingDuration !== 'function') {
    throw new Error('[renderer] ResultsTimeMultiplier unavailable; cannot continue');
  }
  const currentTextRuntime = window.CurrentTextRuntime || null;
  if (!currentTextRuntime
    || typeof currentTextRuntime.applyCurrentTextProcessingState !== 'function'
    || typeof currentTextRuntime.copyCurrentTextProcessingState !== 'function'
    || typeof currentTextRuntime.configure !== 'function'
    || typeof currentTextRuntime.getCurrentCount !== 'function'
    || typeof currentTextRuntime.handleCurrentTextUpdated !== 'function'
    || typeof currentTextRuntime.requestDerivedRefresh !== 'function'
    || typeof currentTextRuntime.requestStatsDisplayRefresh !== 'function'
    || typeof currentTextRuntime.requestTimeOnlyRefresh !== 'function'
    || typeof currentTextRuntime.setTerminalPresentationUnavailable !== 'function'
    || typeof currentTextRuntime.startDeferredBootstrapSettle !== 'function'
    || typeof currentTextRuntime.syncBootstrapState !== 'function'
    || typeof currentTextRuntime.syncCountContext !== 'function') {
    throw new Error('[renderer] CurrentTextRuntime unavailable; cannot continue');
  }
  const currentTextRefreshPolicyModule = window.CurrentTextRefreshPolicy || null;
  if (!currentTextRefreshPolicyModule
    || typeof currentTextRefreshPolicyModule.createController !== 'function'
    || typeof currentTextRefreshPolicyModule.isNumberFormattingChanged !== 'function') {
    throw new Error('[renderer] CurrentTextRefreshPolicy unavailable; cannot continue');
  }
  const textTimeCalculatorLauncher = window.TextTimeCalculatorLauncher || null;
  if (!textTimeCalculatorLauncher
    || typeof textTimeCalculatorLauncher.applyTranslations !== 'function'
    || typeof textTimeCalculatorLauncher.bindActions !== 'function'
    || typeof textTimeCalculatorLauncher.setInteractionLocked !== 'function') {
    throw new Error('[renderer] TextTimeCalculatorLauncher unavailable; cannot continue');
  }
  const infoModal = window.InfoModal || null;
  if (!infoModal
    || typeof infoModal.applyTranslations !== 'function'
    || typeof infoModal.init !== 'function'
    || typeof infoModal.isOpen !== 'function'
    || typeof infoModal.open !== 'function') {
    throw new Error('[renderer] InfoModal unavailable; cannot continue');
  }
  const readingSpeedTestUi = window.ReadingSpeedTestUi || null;
  if (!readingSpeedTestUi
    || typeof readingSpeedTestUi.applyTranslations !== 'function'
    || typeof readingSpeedTestUi.configure !== 'function'
    || typeof readingSpeedTestUi.hasBlockingModalOpen !== 'function'
    || typeof readingSpeedTestUi.isInteractionLocked !== 'function'
    || typeof readingSpeedTestUi.isSessionActive !== 'function'
    || typeof readingSpeedTestUi.openEntryFlow !== 'function') {
    throw new Error('[renderer] ReadingSpeedTestUi unavailable; cannot continue');
  }
  const {
    configure: configureCurrentTextSnapshots,
    saveSnapshot,
    loadSnapshot,
  } = window.CurrentTextSnapshots || {};
  if (typeof configureCurrentTextSnapshots !== 'function'
    || typeof saveSnapshot !== 'function'
    || typeof loadSnapshot !== 'function') {
    log.warn('CurrentTextSnapshots bridge unavailable; snapshot actions disabled.');
  }
  return {
    AppConstants, DEFAULT_LANG, MAX_CLIPBOARD_REPEAT, btnHelp, textExtractionEntry,
    textExtractionDragDrop, textExtractionBatchFlow, textExtractionStatusUi,
    textExtractionOcrConnectionFlow, textExtractionOcrActivation, textExtractionOcrActivationRecovery,
    textExtractionOcrDisconnect, browserExtensionModal, mainLogoLinks, activeCustomPromptTranslationOwners,
    currentTextSelectorSection, resultsTimeMultiplier, currentTextRuntime, currentTextRefreshPolicyModule,
    textTimeCalculatorLauncher, infoModal, readingSpeedTestUi, configureCurrentTextSnapshots, saveSnapshot, loadSnapshot,
  };
});

// =============================================================================
// UI controls and panels
// =============================================================================
const resultsTimeMultiplierInput = document.getElementById('resultsTimeMultiplierInput');

const toggleModoPreciso = document.getElementById('toggleModoPreciso');

const wpmSlider = document.getElementById('wpmSlider');
const wpmInput = document.getElementById('wpmInput');

const realWpmDisplay = document.getElementById('realWpmDisplay');
const velTitle = document.getElementById('vel-title');
const resultsTitle = document.getElementById('results-title');
const cronTitle = document.getElementById('cron-title');

const toggleVF = document.getElementById('toggleVF');
const editorLoader = document.getElementById('editorLoader');
const editorLoaderStatus = document.getElementById('editorLoaderStatus');
const startupSplash = document.getElementById('startupSplash');
const cronoDisplay = document.getElementById('cronoDisplay');
const cronoToggleButton = document.getElementById('cronoToggle');
const cronoResetButton = document.getElementById('cronoReset');

const presetsHost = document.getElementById('presets');
const btnNewPreset = document.getElementById('btnNewPreset');
const btnEditPreset = document.getElementById('btnEditPreset');
const btnDeletePreset = document.getElementById('btnDeletePreset');
const btnResetDefaultPresets = document.getElementById('btnResetDefaultPresets');

// The custom combobox must not be exposed before its localized accessible name
// is applied during the initial translation pass.
if (presetsHost) presetsHost.hidden = true;
const presetDescription = document.getElementById('presetDescription');

// =============================================================================
// Shared state and core controllers
// =============================================================================
// Start with renderer-safe defaults until startup loads authoritative config/settings from main.
let maxTextChars = AppConstants.MAX_TEXT_CHARS;
let maxIpcChars = AppConstants.MAX_TEXT_CHARS * 4;
let modoConteo = 'preciso';
let persistModeConteo = null;
let isModeConteoPersistencePending = false;
let idiomaActual = DEFAULT_LANG;
let settingsCache = null;
let settingsApplicationQueue = Promise.resolve();
let mainRendererI18nStartupFailed = false;
let mainRendererI18nRuntimeFailed = false;
let cronoController = null;

function getCurrentTextCountContext() {
  const countContext = { modoConteo };
  if (modoConteo === 'preciso') {
    countContext.idioma = getLocaleTag(idiomaActual);
  }
  return countContext;
}
// READY stays blocked until both main signals and renderer listeners are fully armed.
let rendererReadyState = 'PRE_READY';
let rendererInvariantsReady = false;
let startupReadyReceived = false;
let rendererCoreReadySent = false;
let splashRemovedSent = false;
let ipcSubscriptionsArmed = false;
let uiListenersArmed = false;
let pendingSpellcheckAvailabilityFailureNotice = false;
let pendingStartupDefaultPresetCatalogFailure;
let lastDefaultPresetCatalogFailureKey = null;
let syncToggleFromSettings = null;
let hasCurrentTextSubscription = false;
let textExtractionPrepareAttemptId = 0;
let lastHelpTipIdx = -1;
let lastProcessingLockNoticeAt = 0;

const { presetsCombobox, wpmControls, currentTextRefreshPolicy } = initializeRequiredMainSurface(() => {
  const { RendererCombobox, WpmControls } = window;
  if (!RendererCombobox || typeof RendererCombobox.create !== 'function') {
    throw new Error('[renderer] RendererCombobox unavailable; cannot continue');
  }
  const presetsCombobox = RendererCombobox.create({
    host: presetsHost,
    mode: 'select',
    options: [],
    value: '',
  });
  if (!WpmControls || typeof WpmControls.createController !== 'function') {
    throw new Error('[renderer] WpmControls unavailable; cannot continue');
  }
  const wpmControls = WpmControls.createController({
    wpmInput,
    wpmSlider,
    presetsCombobox,
    presetDescription,
    onPresetSelectionChanged: () => {
      syncPresetActionButtons();
    },
  });
  if (!wpmControls
    || typeof wpmControls.bind !== 'function'
    || typeof wpmControls.getAllPresets !== 'function'
    || typeof wpmControls.getWpm !== 'function'
    || typeof wpmControls.handlePresetCreated !== 'function'
    || typeof wpmControls.handlePresetSelectionChange !== 'function'
    || typeof wpmControls.loadPresets !== 'function') {
    throw new Error('[renderer] WpmControls controller unavailable; cannot continue');
  }
  if (typeof configureCurrentTextSnapshots === 'function') {
    configureCurrentTextSnapshots({ getCurrentWpm: () => wpmControls.getWpm() });
  }

  if (!window.electronAPI || typeof window.electronAPI.resolveCurrentTextProcessing !== 'function') {
    throw new Error('[renderer] electronAPI.resolveCurrentTextProcessing unavailable; cannot continue');
  }
  currentTextRuntime.configure({
    currentTextSelectorSection,
    resultsTimeMultiplier,
    countText: contarTexto,
    getCountContext: getCurrentTextCountContext,
    getDefaultCountLocaleTag: () => getLocaleTag(DEFAULT_LANG),
    getLanguageId: () => idiomaActual,
    getSettingsCache: () => settingsCache,
    getWpm: () => wpmControls.getWpm(),
    applyStandaloneFullRefreshPendingState: (state, context) => {
      try {
        textExtractionStatusUi.applyStandaloneFullRefreshPendingState(state, context);
      } finally {
        syncMainInteractionLockUi();
      }
    },
    resolveCurrentTextProcessing: window.electronAPI.resolveCurrentTextProcessing.bind(window.electronAPI),
    onCountChanged: updateStopwatchCount,
    reportTerminalPresentationFailure: () => reportRendererTerminalFailure('current-text-presentation'),
  });
  const currentTextRefreshPolicy = currentTextRefreshPolicyModule.createController({
    getDefaultCountLocaleTag: () => getLocaleTag(DEFAULT_LANG),
    requestFullRefresh: (reason) => {
      currentTextRuntime.requestDerivedRefresh(reason);
    },
    requestStatsDisplayRefresh: (reason) => {
      currentTextRuntime.requestStatsDisplayRefresh(reason);
    },
    requestTimeOnlyRefresh: (reason) => {
      currentTextRuntime.requestTimeOnlyRefresh(reason);
    },
  });
  if (!currentTextRefreshPolicy
    || typeof currentTextRefreshPolicy.dispatchPresetOutcome !== 'function'
    || typeof currentTextRefreshPolicy.dispatchSettingsChange !== 'function') {
    throw new Error('[renderer] CurrentTextRefreshPolicy controller unavailable; cannot continue');
  }
  return { presetsCombobox, wpmControls, currentTextRefreshPolicy };
});

// =============================================================================
// Startup gating + handshake
// =============================================================================
const PROCESSING_LOCK_NOTICE_THROTTLE_MS = 1000;

function isRendererReady() {
  return !mainRendererI18nStartupFailed && rendererReadyState === 'READY';
}

function isProcessingModeActive() {
  return textExtractionStatusUi.isProcessingModeActive();
}

function isAbortFinalizationActive() {
  return textExtractionStatusUi.isAbortFinalizationActive();
}

function isCurrentTextAreaPendingActive() {
  return textExtractionStatusUi.isCurrentTextAreaPendingActive();
}

function isStandaloneFullRefreshPendingActive() {
  return textExtractionStatusUi.isStandaloneFullRefreshPendingActive();
}

function isMainInteractionLocked() {
  return !isRendererReady()
    || textExtractionEntry.isTerminationAdmitted()
    || isProcessingModeActive()
    || isCurrentTextAreaPendingActive()
    || isAbortFinalizationActive()
    || isReadingTestInteractionLocked();
}

function setControlInteractionLocked(element, locked) {
  if (!element) return;
  element.disabled = locked;
}

function syncToggleModoPrecisoInteractionState() {
  setControlInteractionLocked(
    toggleModoPreciso,
    !persistModeConteo || isModeConteoPersistencePending || isMainInteractionLocked()
  );
}

function hasSelectedPreset() {
  return !!presetsCombobox.getValue().trim();
}

function syncPresetActionButtons({ interactionLocked } = {}) {
  const locked = typeof interactionLocked === 'boolean'
    ? interactionLocked
    : !isRendererReady()
      || isProcessingModeActive()
      || isCurrentTextAreaPendingActive()
      || isAbortFinalizationActive()
      || isReadingTestInteractionLocked();
  const disabled = locked || !hasSelectedPreset();
  setControlInteractionLocked(btnEditPreset, disabled);
  setControlInteractionLocked(btnDeletePreset, disabled);
}

function isReadingTestInteractionLocked() {
  return !!(readingSpeedTestUi && readingSpeedTestUi.isInteractionLocked());
}

function isReadingTestSessionActive() {
  return !!(readingSpeedTestUi && readingSpeedTestUi.isSessionActive());
}

function syncMainInteractionLockUi() {
  const locked = isMainInteractionLocked();

  currentTextSelectorSection.setInteractionLocked(locked);
  textTimeCalculatorLauncher.setInteractionLocked(locked);
  setControlInteractionLocked(btnHelp, locked);
  setControlInteractionLocked(wpmInput, locked);
  setControlInteractionLocked(wpmSlider, locked);
  presetsCombobox.update({ disabled: locked });
  setControlInteractionLocked(btnNewPreset, locked);
  syncPresetActionButtons({ interactionLocked: locked });
  setControlInteractionLocked(btnResetDefaultPresets, locked);
  setControlInteractionLocked(resultsTimeMultiplierInput, locked);
  syncToggleModoPrecisoInteractionState();
  setControlInteractionLocked(toggleVF, locked);
  setControlInteractionLocked(cronoDisplay, locked);
  setControlInteractionLocked(cronoToggleButton, locked);
  setControlInteractionLocked(cronoResetButton, locked);
  browserExtensionModal.setInteractionLocked(locked, {
    closeOpenModal: mainRendererI18nStartupFailed,
  });
}

function startTextExtractionPrepareAttempt() {
  textExtractionPrepareAttemptId += 1;
  return textExtractionPrepareAttemptId;
}

function isLatestTextExtractionPrepareAttempt(attemptId) {
  return attemptId === textExtractionPrepareAttemptId;
}

function isAriaHiddenElementVisible(elementId) {
  const element = document.getElementById(elementId);
  return !!(element && element.getAttribute('aria-hidden') === 'false');
}

function hasBlockingMainWindowModalOpen({ excludeInfo = false } = {}) {
  return (!excludeInfo && infoModal.isOpen())
    || browserExtensionModal.hasBlockingModalOpen()
    || isAriaHiddenElementVisible('textExtractionPdfOptionsModal')
    || isAriaHiddenElementVisible('textExtractionRouteModal')
    || isAriaHiddenElementVisible('textExtractionApplyModal')
    || isAriaHiddenElementVisible('textExtractionBatchPlanModal')
    || isAriaHiddenElementVisible('textExtractionBatchFinalModal')
    || isAriaHiddenElementVisible('textExtractionSingleFileHeavyPdfModal')
    || isAriaHiddenElementVisible('snapshotSaveTagsModal')
    || isAriaHiddenElementVisible('readingTestEntryModal')
    || isAriaHiddenElementVisible('textExtractionOcrActivationDisclosureModal');
}

function isIndependentModalAdmissionBlocked({ excludeInfo = false } = {}) {
  return textExtractionEntry.isOperationActive()
    || hasBlockingMainWindowModalOpen({ excludeInfo });
}

function canAcceptTextExtractionDrop() {
  return isRendererReady()
    && !textExtractionEntry.isTerminationAdmitted()
    && !isProcessingModeActive()
    && !isCurrentTextAreaPendingActive()
    && !isAbortFinalizationActive()
    && !isReadingTestSessionActive()
    // An active Entry operation suppresses the drop affordance without a busy toast. Entry remains the authoritative admission gate for drops that pass this early UI check.
    && !textExtractionEntry.isOperationActive()
    && !hasBlockingMainWindowModalOpen();
}

async function requestPreparedImport({
  prepareTextExtractionSelectedFile,
  preparationRequest,
}) {
  const attemptId = startTextExtractionPrepareAttempt();
  textExtractionStatusUi.beginPrepare({
    filePath: preparationRequest && preparationRequest.filePath,
  });
  try {
    const preparation = await prepareTextExtractionSelectedFile(preparationRequest);
    return {
      attemptId,
      preparation,
      stale: !isLatestTextExtractionPrepareAttempt(attemptId),
    };
  } finally {
    textExtractionStatusUi.endPrepare();
  }
}

function maybeNotifyProcessingLock(actionId, reason) {
  const now = Date.now();
  if ((now - lastProcessingLockNoticeAt) < PROCESSING_LOCK_NOTICE_THROTTLE_MS) return;
  lastProcessingLockNoticeAt = now;
  const processing = reason ? reason === 'processing_mode' : isProcessingModeActive();
  const noticeKey = isAbortFinalizationActive()
    ? 'renderer.text_extraction.alerts.cancellation_pending_locked'
    : (processing
      ? 'renderer.text_extraction.alerts.processing_locked'
      : (isStandaloneFullRefreshPendingActive()
        ? 'renderer.main.alerts.current_text_recount_locked'
        : 'renderer.main.alerts.current_text_processing_locked'));
  if (!textExtractionEntry.isTerminationAttempt()
    || (!isAbortFinalizationActive() && !processing)) {
    window.Notify.toast(noticeKey, { duration: 'long' });
  }
  log.warnOnce(
    `renderer.processing_lock.${actionId}`,
    'Renderer action ignored (main-window processing lock active):',
    actionId
  );
}

function guardUserAction(actionId, { allowDuringProcessing = false } = {}) {
  const normalizedActionId = typeof actionId === 'string' ? actionId : 'unknown_action';
  if (!isRendererReady()) {
    log.warnOnce(
      `BOOTSTRAP:renderer.preReady.${normalizedActionId}`,
      'Renderer action ignored (pre-READY):',
      normalizedActionId
    );
    return false;
  }

  if (textExtractionEntry.isTerminationAdmitted()) return false;

  const isAbortAction = normalizedActionId === 'text-extraction-abort';
  if (!allowDuringProcessing
    && !isAbortAction
    && (isProcessingModeActive() || isCurrentTextAreaPendingActive() || isAbortFinalizationActive())) {
    maybeNotifyProcessingLock(normalizedActionId);
    return false;
  }

  if (isReadingTestSessionActive()) {
    log.warnOnce(
      `renderer.readingTestLock.${normalizedActionId}`,
      'Renderer action ignored (reading-test session lock active):',
      normalizedActionId
    );
    return false;
  }

  return true;
}

function sendRendererCoreReady() {
  if (rendererCoreReadySent) return;
  if (!window.electronAPI || typeof window.electronAPI.sendStartupRendererCoreReady !== 'function') {
    throw new Error('[renderer] electronAPI.sendStartupRendererCoreReady unavailable; cannot complete renderer READY handshake');
  }
  try {
    window.electronAPI.sendStartupRendererCoreReady();
  } catch (error) {
    throw new Error(`[renderer] sendStartupRendererCoreReady failed; cannot complete renderer READY handshake: ${error}`);
  }
  rendererCoreReadySent = true;
}

function reportRequiredRendererStartupFailure(failureKind, error, diagnosticLogger) {
  const api = window.electronAPI;
  if (!api || typeof api.reportRendererStartupFailure !== 'function') {
    diagnosticLogger.error('Required renderer startup failure could not be reported: reporter unavailable.', {
      failureKind,
      error,
    });
    closeAfterUnreportableMainStartupFailure();
    return;
  }

  try {
    api.reportRendererStartupFailure({ kind: failureKind });
  } catch (reportError) {
    diagnosticLogger.error('Required renderer startup failure could not be reported:', {
      failureKind,
      error,
    }, reportError);
    closeAfterUnreportableMainStartupFailure();
  }
}

function sendSplashRemoved() {
  if (splashRemovedSent) return;
  if (!window.electronAPI || typeof window.electronAPI.sendStartupSplashRemoved !== 'function') {
    throw new Error('[renderer] electronAPI.sendStartupSplashRemoved unavailable; cannot complete renderer READY handshake');
  }
  try {
    window.electronAPI.sendStartupSplashRemoved();
  } catch (error) {
    throw new Error(`[renderer] sendStartupSplashRemoved failed; cannot complete renderer READY handshake: ${error}`);
  }
  splashRemovedSent = true;
}

function scheduleDeferredBootstrapSettleAfterUnlock() {
  const kickOffBootstrapSettle = () => {
    setTimeout(() => {
      currentTextRuntime.startDeferredBootstrapSettle();
    }, 0);
  };

  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(kickOffBootstrapSettle);
    return;
  }

  log.warn('requestAnimationFrame unavailable after READY; scheduling post-unlock deferred settle with setTimeout.');
  setTimeout(() => {
    currentTextRuntime.startDeferredBootstrapSettle();
  }, 0);
}

function maybeUnblockReady() {
  if (mainRendererI18nStartupFailed) return;
  if (!rendererInvariantsReady || !startupReadyReceived) return;
  if (rendererReadyState === 'READY') return;
  rendererReadyState = 'READY';

  try {
    syncMainInteractionLockUi();
  } catch (error) {
    log.error('Error synchronizing interaction state during renderer READY:', error);
    reportRequiredRendererStartupFailure('renderer-core-ready', error, log);
    return;
  }

  if (startupSplash && typeof startupSplash.remove === 'function') {
    try {
      startupSplash.remove();
    } catch (error) {
      log.error('Error removing startup splash:', error);
      reportRequiredRendererStartupFailure('splash-removal', error, log);
      return;
    }
  } else {
    log.warn('BOOTSTRAP: Startup splash element missing; proceeding to READY.');
  }

  try {
    sendSplashRemoved();
  } catch (error) {
    log.error('Error confirming startup splash removal:', error);
    reportRequiredRendererStartupFailure('splash-removed-send', error, log);
    return;
  }
  log.info('Main Window renderer startup: READY received; splash-removal acknowledgment sent to Main.');
  // Derived results may remain pending at READY; schedule their settle after the unlock.
  scheduleDeferredBootstrapSettleAfterUnlock();
  if (pendingSpellcheckAvailabilityFailureNotice) {
    pendingSpellcheckAvailabilityFailureNotice = false;
    try {
      window.Notify.toast('renderer.main.alerts.spellcheck_availability_failed', { duration: 'long' });
    } catch (error) {
      log.error('Spellcheck availability notice failed:', error);
    }
  }
  if (pendingStartupDefaultPresetCatalogFailure !== undefined) {
    const catalogFailure = pendingStartupDefaultPresetCatalogFailure;
    pendingStartupDefaultPresetCatalogFailure = undefined;
    reportDefaultPresetCatalogFailure(catalogFailure);
  }
}

function markRendererInvariantsReady() {
  if (rendererInvariantsReady) return;
  if (!ipcSubscriptionsArmed || !uiListenersArmed || !hasCurrentTextSubscription) {
    log.warn(
      'BOOTSTRAP: Renderer invariants marked ready before all listeners/subscriptions were armed.',
      { ipcSubscriptionsArmed, uiListenersArmed, hasCurrentTextSubscription }
    );
  }
  rendererInvariantsReady = true;
  sendRendererCoreReady();
  log.info('Main Window renderer startup: core-ready signal sent to Main.');
  maybeUnblockReady();
}

function getOptionalElectronMethod(methodName, { unavailableMessage, unavailableWarningKey } = {}) {
  const api = window.electronAPI;
  if (!api || typeof api[methodName] !== 'function') {
    const message = unavailableMessage || `${methodName} unavailable; optional action skipped.`;
    if (unavailableWarningKey) {
      log.warnOnce(unavailableWarningKey, message);
    } else {
      log.warn(message);
    }
    return null;
  }
  return api[methodName].bind(api);
}

function getRequiredElectronMethod(methodName) {
  const api = window.electronAPI;
  if (!api || typeof api[methodName] !== 'function') {
    throw new Error(`[renderer] electronAPI.${methodName} unavailable; cannot continue bootstrap`);
  }
  return api[methodName].bind(api);
}

function reportDefaultPresetCatalogFailure(catalogFailure) {
  if (catalogFailure === undefined) return;
  if (!isRendererReady()) {
    pendingStartupDefaultPresetCatalogFailure = catalogFailure;
    return;
  }
  if (catalogFailure === null) {
    lastDefaultPresetCatalogFailureKey = null;
    return;
  }
  const { kind, scope, failedResources } = catalogFailure;
  const failureKey = JSON.stringify([kind, scope, failedResources]);
  if (failureKey === lastDefaultPresetCatalogFailureKey) return;
  try {
    window.Notify.alert(
      kind === 'partial'
        ? 'renderer.presets.alerts.catalog_load_partial'
        : 'renderer.presets.alerts.catalog_load_complete'
    );
    lastDefaultPresetCatalogFailureKey = failureKey;
  } catch (error) {
    log.error('Default preset catalog failure notice failed:', error);
  }
}

// =============================================================================
// i18n wiring
// =============================================================================
const {
  transitionRendererTranslations,
  getLocaleTag,
  getOcrLocaleTag,
  getPreferenceScope,
  tRenderer,
  msgRenderer,
  getRendererValue,
} = window.RendererI18n || {};
if (!transitionRendererTranslations
  || typeof getLocaleTag !== 'function'
  || typeof getOcrLocaleTag !== 'function'
  || typeof getPreferenceScope !== 'function'
  || !tRenderer
  || !msgRenderer
  || !getRendererValue) {
  const error = new Error('[renderer] RendererI18n unavailable; cannot continue');
  failMainRendererI18nStartup('i18n-api', error);
  throw error;
}

function getHelpTipKeyList() {
  const tips = getRendererValue('renderer.tips');
  if (!tips || typeof tips !== 'object' || Array.isArray(tips)) return [];
  return Object.keys(tips)
    .map((key) => {
      const match = /^tip(\d+)$/.exec(key);
      if (!match) return null;
      return { key, order: Number(match[1]) };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
    .map(({ key }) => `renderer.tips.${key}`);
}

const getCronoIcons = () => ({
  playIconName: 'play',
  pauseIconName: 'pause'
});

function applyTranslations() {
  const applyAriaLabel = (el, key) => {
    if (!el) return;
    const aria = tRenderer(key);
    el.setAttribute('aria-label', aria);
  };
  textExtractionStatusUi.applyTranslations({ tRenderer, msgRenderer });
  textExtractionDragDrop.applyTranslations({ tRenderer });
  readingSpeedTestUi.applyTranslations();
  currentTextSelectorSection.applyTranslations({ tRenderer });
  textTimeCalculatorLauncher.applyTranslations({ tRenderer });
  mainLogoLinks.applyTranslations({ tRenderer });
  browserExtensionModal.applyTranslations();
  infoModal.applyTranslations();
  activeCustomPromptTranslationOwners.forEach((owner) => {
    if (owner && typeof owner.applyTranslations === 'function') {
      owner.applyTranslations();
    }
  });
  if (editorLoaderStatus && editorLoader?.classList.contains('visible')) {
    editorLoaderStatus.textContent = tRenderer('renderer.main.processing.editor_loading');
  }
  // Presets
  [
    [btnNewPreset, 'renderer.main.names.new_preset'],
    [btnEditPreset, 'renderer.main.names.edit_preset'],
    [btnDeletePreset, 'renderer.main.names.delete_preset'],
    [btnResetDefaultPresets, 'renderer.main.names.reset_presets'],
  ].forEach(([element, key]) => {
    if (!element) return;
    const name = tRenderer(key);
    element.setAttribute('aria-label', name);
    element.setAttribute('data-tot-tooltip', name);
  });
  // Section titles
  if (velTitle) velTitle.textContent = tRenderer('renderer.main.speed.title');
  if (resultsTitle) resultsTitle.textContent = tRenderer('renderer.main.results.title');
  if (cronTitle) cronTitle.textContent = tRenderer('renderer.main.crono.title');
  // Speed selector labels
  const wpmLabel = document.querySelector('.wpm-row span');
  if (wpmLabel) wpmLabel.textContent = tRenderer('renderer.main.speed.wpm_label');
  applyAriaLabel(wpmInput, 'renderer.main.aria.wpm_input');
  applyAriaLabel(wpmSlider, 'renderer.main.aria.wpm_slider');
  presetsCombobox.update({
    ariaLabel: tRenderer('renderer.main.aria.speed_presets'),
    noResultsLabel: tRenderer('renderer.main.speed.no_presets'),
  });
  if (presetsHost) presetsHost.hidden = false;
  // Results: precise mode label
  const togglePrecisoLabel = document.querySelector('.toggle-wrapper .toggle-label');
  if (togglePrecisoLabel) {
    togglePrecisoLabel.textContent = tRenderer('renderer.main.results.precise_mode');
    const toggleWrapper = togglePrecisoLabel.closest('.toggle-wrapper');
    if (toggleWrapper) {
      toggleWrapper.setAttribute('data-tot-tooltip', tRenderer('renderer.main.help.precise_mode'));
    }
  }
  const preciseModeDescription = document.getElementById('preciseModeDescription');
  if (preciseModeDescription) {
    preciseModeDescription.textContent = tRenderer('renderer.main.help.precise_mode');
  }
  // Stopwatch labels and controls
  const realWpmLabel = document.getElementById('realWpmLabel');
  if (realWpmLabel) realWpmLabel.textContent = tRenderer('renderer.main.crono.speed');
  const realWpmUnavailable = document.getElementById('realWpmUnavailable');
  if (realWpmUnavailable) realWpmUnavailable.textContent = tRenderer('renderer.main.crono.speed_unavailable');
  const cronoDisplayEl = document.getElementById('cronoDisplay');
  const cronoResetBtn = document.getElementById('cronoReset');
  const vfSwitchWrapper = document.querySelector('.vf-switch-wrapper');
  applyAriaLabel(cronoDisplayEl, 'renderer.main.aria.crono_display');
  applyAriaLabel(cronoResetBtn, 'renderer.main.names.crono_reset');
  applyAriaLabel(toggleVF, 'renderer.main.names.floating_window');
  if (vfSwitchWrapper) {
    vfSwitchWrapper.setAttribute('data-tot-tooltip', tRenderer('renderer.main.names.floating_window'));
  }
  const iconsCrono = getCronoIcons();
  if (cronoController && typeof cronoController.updateIcons === 'function') {
    cronoController.updateIcons(iconsCrono);
  }
  if (cronoController && typeof cronoController.updateToggleNames === 'function') {
    cronoController.updateToggleNames({
      start: tRenderer('renderer.main.names.crono_start'),
      pause: tRenderer('renderer.main.names.crono_pause'),
    });
  }
  // Help button name and visual identification
  if (btnHelp) {
    const helpName = tRenderer('renderer.main.names.help_button');
    btnHelp.setAttribute('aria-label', helpName);
    btnHelp.setAttribute('data-tot-tooltip', helpName);
  }
}

async function transitionMainRendererLanguage(
  language,
  { candidateSettings = settingsCache, previousSettings = settingsCache } = {}
) {
  await transitionRendererTranslations(language, {
    applyTranslations: ({ language: appliedLanguage, restoring }) => {
      idiomaActual = appliedLanguage;
      settingsCache = restoring ? previousSettings : candidateSettings;
      applyTranslations();
    },
  });
}

function handleMainRendererLanguageTransitionFailure(error) {
  const transition = error && error.rendererI18nTransition;
  if (!transition) {
    return;
  }
  if (!transition.restorationFailed && transition.hadEstablishedState) {
    log.error('Renderer language transition failed; previous translation state remains authoritative:', error);
    return;
  }

  log.error('Renderer i18n failure requires window closure:', error);
  mainRendererI18nRuntimeFailed = true;
  reportRendererTerminalFailure('transition-restoration');
}

function failMainRendererI18nStartup(kind, error) {
  mainRendererI18nStartupFailed = true;
  log.error('Required renderer startup translations failed:', { kind }, error);
  try {
    currentTextRuntime.setTerminalPresentationUnavailable();
    textExtractionStatusUi.setTerminalUnavailable();
    syncMainInteractionLockUi();
  } catch (error) {
    log.error('Could not update Main renderer presentation after terminal startup failure:', error);
  }
  reportRequiredRendererStartupFailure(kind, error, log);
}

function reportRendererTerminalFailure(kind) {
  const api = window.electronAPI;
  if (!api || typeof api.reportRendererTerminalFailure !== 'function') {
    log.error('Terminal renderer failure could not be reported: reporter unavailable.', { kind });
    return;
  }
  try {
    api.reportRendererTerminalFailure({ kind });
  } catch (error) {
    log.error('Terminal renderer failure could not be reported:', { kind }, error);
  }
}

// =============================================================================
// Text counting
// =============================================================================
const { contarTextoModulo, isPreciseCountFailure, obtenerSeparadoresDeNumeros, formatearNumero } = initializeRequiredMainSurface(() => {
  const {
    contarTexto: contarTextoModulo,
    isPreciseCountFailure,
  } = window.CountUtils || {};
  if (typeof contarTextoModulo !== 'function' || typeof isPreciseCountFailure !== 'function') {
    throw new Error('[renderer] CountUtils unavailable; cannot continue');
  }
  const { obtenerSeparadoresDeNumeros, formatearNumero } = window.FormatUtils || {};
  if (!obtenerSeparadoresDeNumeros || !formatearNumero) {
    throw new Error('[renderer] FormatUtils unavailable; cannot continue');
  }
  return { contarTextoModulo, isPreciseCountFailure, obtenerSeparadoresDeNumeros, formatearNumero };
});

function reportPreciseCountingFailure(error) {
  const api = window.electronAPI;
  if (!api || typeof api.reportPreciseCountingFailure !== 'function') {
    log.error('Precise-counting failure could not be reported to main:', error);
    return;
  }
  void api.reportPreciseCountingFailure({
    code: error.code,
    stage: error.stage,
  }).then((result) => {
    if (!result || result.ok !== true) {
      log.error('Precise-counting failure report was not committed:', result);
    }
  }).catch((reportError) => {
    log.error('Precise-counting failure report failed:', reportError);
  });
}

function contarTexto(texto, countContext = null) {
  const options = countContext || getCurrentTextCountContext();
  try {
    return contarTextoModulo(texto, options);
  } catch (error) {
    if (isPreciseCountFailure(error)) {
      reportPreciseCountingFailure(error);
    }
    throw error;
  }
}

// =============================================================================
// Preview and results
// =============================================================================
function updateTimeOnlyFromStats() {
  currentTextRuntime.requestTimeOnlyRefresh('wpm change');
}

function updateStopwatchCount() {
  if (mainRendererI18nStartupFailed || !cronoController) return;
  try {
    cronoController.handleCountChange();
  } catch (error) {
    log.error('Stopwatch update after current-text count change failed:', error);
  }
}

// Listen for stopwatch status from main (authoritative state)
if (window.electronAPI && typeof window.electronAPI.onCronoState === 'function') {
  window.electronAPI.onCronoState((state) => {
    if (mainRendererI18nStartupFailed) return;
    try {
      if (cronoController && typeof cronoController.handleState === 'function') {
        cronoController.handleState(state);
      }
    } catch (error) {
      log.error('Error handling crono-state in renderer:', error);
    }
  });
} else if (window.electronAPI) {
  log.warn('onCronoState unavailable; crono state will not sync.');
}

// =============================================================================
// Preset loading
// =============================================================================
function resolveSettingsSnapshot(settingsSnapshot) {
  return (settingsSnapshot && typeof settingsSnapshot === 'object')
    ? settingsSnapshot
    : (settingsCache || {});
}

const loadPresets = async ({ settingsSnapshot } = {}) => {
  const snapshot = resolveSettingsSnapshot(settingsSnapshot);
  const result = await wpmControls.loadPresets({
    settingsSnapshot: snapshot,
    language: idiomaActual,
    electronAPI: window.electronAPI,
  });
  syncPresetActionButtons();
  return result;
};

// =============================================================================
// Bootstrapping and subscriptions
// =============================================================================
async function applySettingsChange(newSettings) {
  try {
    const previousSettings = settingsCache || {};
    const previousLanguage = idiomaActual;
    const previousCountContext = {
      modoConteo,
      idioma: getLocaleTag(idiomaActual),
    };
    const nextSettings = newSettings && typeof newSettings === 'object' ? newSettings : {};
    const nuevoIdioma = nextSettings.language || DEFAULT_LANG;
    const idiomaCambio = (nuevoIdioma !== idiomaActual);
    let presetOutcome = null;
    let catalogFailure;
    let recoveredLanguageFailure = false;
    // The shared transition queue remains rejected after terminal restoration failure.
    if (idiomaCambio && !mainRendererI18nRuntimeFailed) {
      try {
        await transitionMainRendererLanguage(nuevoIdioma, {
          candidateSettings: nextSettings,
          previousSettings,
        });
      } catch (error) {
        handleMainRendererLanguageTransitionFailure(error);
        const transition = error && error.rendererI18nTransition;
        if (!transition || !transition.hadEstablishedState || transition.restorationFailed) {
          return;
        }
        // The failed language is not part of this renderer's established state, but independent settings from the same full payload still apply.
        settingsCache = { ...nextSettings, language: idiomaActual };
        recoveredLanguageFailure = true;
      }
      if (!recoveredLanguageFailure) {
        currentTextRuntime.syncCountContext();
        try {
          const presetLoadResult = await loadPresets({ settingsSnapshot: settingsCache });
          catalogFailure = presetLoadResult && presetLoadResult.catalogFailure;
          presetOutcome = presetLoadResult && presetLoadResult.selectionOutcome
            ? presetLoadResult.selectionOutcome
            : null;
        } catch (error) {
          log.error('Error loading presets after language change:', error);
        }
      }
    } else {
      settingsCache = mainRendererI18nRuntimeFailed
        ? { ...nextSettings, language: idiomaActual }
        : nextSettings;
    }
    const modeChanged = !!(settingsCache.modeConteo && settingsCache.modeConteo !== modoConteo);
    if (modeChanged) {
      modoConteo = settingsCache.modeConteo;
      currentTextRuntime.syncCountContext();
      if (typeof syncToggleFromSettings === 'function') {
        syncToggleFromSettings(settingsCache || {});
      } else if (toggleModoPreciso) {
        toggleModoPreciso.checked = (modoConteo === 'preciso');
      }
    }
    if (isRendererReady()) {
      currentTextRefreshPolicy.dispatchSettingsChange({
        previousSettings,
        nextSettings: settingsCache,
        previousCountContext,
        nextCountContext: {
          modoConteo,
          idioma: getLocaleTag(idiomaActual),
        },
        presetOutcome,
        reason: 'settings change',
      });
      if (cronoController && (previousLanguage !== idiomaActual
        || currentTextRefreshPolicyModule.isNumberFormattingChanged(previousSettings, settingsCache, idiomaActual))) {
        try {
          cronoController.refreshNumberFormatting();
        } catch (error) {
          log.error('Stopwatch number formatting refresh failed:', error);
        }
      }
    }
    reportDefaultPresetCatalogFailure(catalogFailure);
  } catch (error) {
    log.error('Error handling settings change:', error);
  }
}

function enqueueMainSemanticWork(work) {
  const run = async () => {
    // A failed startup must not admit queued semantic work before closure.
    if (mainRendererI18nStartupFailed) return;
    return work();
  };
  settingsApplicationQueue = settingsApplicationQueue.then(run, run);
  return settingsApplicationQueue;
}

function settingsChangeHandler(newSettings) {
  const run = () => applySettingsChange(newSettings);
  // Preload listeners do not await async callbacks. Admit live settings after the preceding bootstrap or settings semantic operation has settled.
  return enqueueMainSemanticWork(run);
}

function enqueuePresetReconciliation({ preset, settingsSnapshot, preferenceScopeId }, reason) {
  return enqueueMainSemanticWork(async () => {
    if (preferenceScopeId !== getPreferenceScope(idiomaActual)) return;

    const result = preset
      ? await wpmControls.handlePresetCreated({
        preset,
        settingsSnapshot,
        language: idiomaActual,
        electronAPI: window.electronAPI,
      })
      : await loadPresets({ settingsSnapshot });
    currentTextRefreshPolicy.dispatchPresetOutcome(
      result && result.selectionOutcome ? result.selectionOutcome : null,
      reason
    );
    reportDefaultPresetCatalogFailure(result && result.catalogFailure);
  });
}

function armCurrentTextSubscription() {
  if (hasCurrentTextSubscription) return;
  if (!window.electronAPI || typeof window.electronAPI.onCurrentTextUpdated !== 'function') {
    throw new Error('[renderer] electronAPI.onCurrentTextUpdated unavailable; cannot maintain current text synchronization');
  }

  window.electronAPI.onCurrentTextUpdated((payload) => {
    try {
      currentTextRuntime.handleCurrentTextUpdated(payload);
    } catch (error) {
      log.error('Error handling current-text-updated:', error);
    }
  });
  hasCurrentTextSubscription = true;
}

function armIpcSubscriptions() {

  if (!window.electronAPI || typeof window.electronAPI.onApplicationTerminationCommand !== 'function'
    || typeof window.electronAPI.respondToApplicationTermination !== 'function') {
    throw new Error('[renderer] application termination bridge unavailable');
  }
  window.electronAPI.onApplicationTerminationCommand(async ({ id, command }) => {
    try {
      if (command === 'begin') textExtractionEntry.beginTerminationAttempt();
      else if (command === 'admit') {
        textExtractionEntry.admitTermination();
        syncMainInteractionLockUi();
      }
      else if (command === 'settle') await textExtractionEntry.waitForTerminationSettlement();
      else if (command === 'release') {
        textExtractionEntry.releaseTerminationAttempt();
        syncMainInteractionLockUi();
      }
      else throw new Error('Unknown application termination command');
      window.electronAPI.respondToApplicationTermination({ id, ok: true });
    } catch (error) {
      log.error('Application termination command failed:', error);
      window.electronAPI.respondToApplicationTermination({ id, ok: false });
    }
  });

  // preset-created is accepted only after READY, when its dependent controls and settings are established.
  if (window.electronAPI && typeof window.electronAPI.onPresetCreated === 'function') {
    window.electronAPI.onPresetCreated(async (payload) => {
      if (!isRendererReady()) {
        log.warn('BOOTSTRAP: preset-created received pre-READY; ignored.');
        return;
      }
      try {
        await enqueuePresetReconciliation(payload, 'preset-created sync');
      } catch (error) {
        log.error('Error handling preset-created event:', error);
      }
    });
  } else if (window.electronAPI) {
    log.warn('onPresetCreated unavailable; preset updates will not sync.');
  }

  if (window.electronAPI) {
    if (typeof window.electronAPI.onStartupReady === 'function') {
      window.electronAPI.onStartupReady(() => {
        if (mainRendererI18nStartupFailed) return;
        if (startupReadyReceived) {
          log.warn('startup:ready received more than once (ignored).');
          return;
        }
        startupReadyReceived = true;
        maybeUnblockReady();
      });
    } else {
      throw new Error('[renderer] electronAPI.onStartupReady unavailable; cannot bootstrap renderer readiness');
    }

    if (typeof window.electronAPI.onSettingsChanged !== 'function') {
      throw new Error('[renderer] electronAPI.onSettingsChanged unavailable; cannot maintain settings synchronization');
    }
    window.electronAPI.onSettingsChanged(settingsChangeHandler);

    if (typeof window.electronAPI.onPreciseCountingFallback === 'function') {
      window.electronAPI.onPreciseCountingFallback((outcome) => {
        const persistenceFailed = !!(outcome && outcome.persistenceFailed === true);
        window.Notify.toast(
          persistenceFailed
            ? 'renderer.main.alerts.precise_counting_fallback_persistence_failed'
            : 'renderer.main.alerts.precise_counting_fallback',
          { duration: 'long' }
        );
      });
    } else {
      throw new Error('[renderer] electronAPI.onPreciseCountingFallback unavailable; cannot present Precise fallback notice');
    }

    if (typeof window.electronAPI.onSpellcheckAvailabilityFailed === 'function') {
      window.electronAPI.onSpellcheckAvailabilityFailed(() => {
        if (!isRendererReady()) {
          pendingSpellcheckAvailabilityFailureNotice = true;
          return;
        }
        window.Notify.toast('renderer.main.alerts.spellcheck_availability_failed', { duration: 'long' });
      });
    } else {
      log.warn('onSpellcheckAvailabilityFailed unavailable; spellcheck availability failures will not be disclosed to the user.');
    }

    if (typeof window.electronAPI.onTextExtractionProcessingModeChanged === 'function') {
      window.electronAPI.onTextExtractionProcessingModeChanged((state) => {
        try {
          textExtractionStatusUi.applyProcessingModeState(state, { source: 'ipc_event' });
          syncMainInteractionLockUi();
        } catch (error) {
          log.error('Error handling text-extraction-processing-mode-changed:', error);
        }
      });
    } else {
      log.warn('onTextExtractionProcessingModeChanged unavailable; processing lock updates will not sync.');
    }

    if (typeof window.electronAPI.onCurrentTextProcessingStateChanged === 'function') {
      window.electronAPI.onCurrentTextProcessingStateChanged((state) => {
        try {
          if (currentTextRuntime.applyCurrentTextProcessingState(state, { source: 'ipc_event' }) === false) return;
          try {
            textExtractionStatusUi.applyCurrentTextProcessingState(state, { source: 'ipc_event' });
          } finally {
            syncMainInteractionLockUi();
          }
        } catch (error) {
          log.error('Error handling current-text-processing-state-changed:', error);
        }
      });
    } else {
      throw new Error('[renderer] electronAPI.onCurrentTextProcessingStateChanged unavailable; cannot maintain current text pending synchronization');
    }

    if (typeof window.electronAPI.onEditorFirstShowState === 'function') {
      window.electronAPI.onEditorFirstShowState((payload) => {
        handleEditorFirstShowState(payload);
      });
    } else {
      log.warn('onEditorFirstShowState unavailable; Text Editor loader may not clear.');
    }
  } else {
    throw new Error('[renderer] electronAPI unavailable; cannot bootstrap renderer readiness');
  }

  ipcSubscriptionsArmed = true;
}

function setupToggleModoPreciso() {
  try {
    if (!toggleModoPreciso) return;

    // Renderer lifecycle has no bridge-update path, so resolve this optional capability during setup.
    const api = window.electronAPI;
    persistModeConteo = api && typeof api.setModeConteo === 'function'
      ? api.setModeConteo.bind(api)
      : null;
    if (!persistModeConteo) {
      log.warn('setModeConteo unavailable; Precise mode persistence disabled.');
    }

    toggleModoPreciso.checked = (modoConteo === 'preciso');

    toggleModoPreciso.addEventListener('change', async () => {
      if (!persistModeConteo) {
        syncToggleFromSettings(settingsCache || {});
        syncToggleModoPrecisoInteractionState();
        window.Notify.toast('renderer.main.alerts.counting_mode_persistence_failed');
        return;
      }
      if (!guardUserAction('toggle-modo-preciso')) {
        toggleModoPreciso.checked = (modoConteo === 'preciso');
        return;
      }
      try {
        const nuevoModo = toggleModoPreciso.checked ? 'preciso' : 'simple';
        toggleModoPreciso.checked = (modoConteo === 'preciso');
        isModeConteoPersistencePending = true;
        syncToggleModoPrecisoInteractionState();
        try {
          const persistResult = await persistModeConteo(nuevoModo);
          if (!persistResult || persistResult.ok !== true) {
            throw new Error(
              persistResult && persistResult.error
                ? String(persistResult.error)
                : 'setModeConteo returned non-ok result.'
            );
          }
        } catch (error) {
          log.error('Error persisting modeConteo using setModeConteo:', error);
          syncToggleFromSettings(settingsCache || {});
          window.Notify.toast('renderer.main.alerts.counting_mode_persistence_failed');
        } finally {
          isModeConteoPersistencePending = false;
          syncToggleModoPrecisoInteractionState();
        }
      } catch (error) {
        log.error('Error handling change of toggleModoPreciso:', error);
      }
    });

    // If settings change from main, keep the toggle in sync. This complements settingsChangeHandler for local safety.
    syncToggleFromSettings = (s) => {
      try {
        if (!toggleModoPreciso) return;
        const modo = (s && s.modeConteo) ? s.modeConteo : modoConteo;
        toggleModoPreciso.checked = (modo === 'preciso');
      } catch (error) {
        log.error('Error syncing toggle from settings:', error);
      }
    };

    // Use the current in-memory mode now; runMainStartup resynchronizes from the startup settings snapshot before READY.
    try {
      syncToggleFromSettings(settingsCache || {});
    } catch (error) {
      log.warn('BOOTSTRAP: syncToggleFromSettings failed (ignored):', error);
    }
  } catch (error) {
    log.error('Error initializing toggleModoPreciso:', error);
  }
}

async function runMainStartup() {
  try {
    const getAppConfig = getOptionalElectronMethod('getAppConfig', {
      unavailableMessage: 'BOOTSTRAP: getAppConfig unavailable; bootstrap will use default limits.'
    });
    if (getAppConfig) {
      try {
        const cfg = await getAppConfig();
        if (AppConstants && typeof AppConstants.applyConfig === 'function') {
          maxTextChars = AppConstants.applyConfig(cfg);
        } else if (cfg && cfg.maxTextChars) {
          maxTextChars = Number(cfg.maxTextChars) || maxTextChars;
        }
        if (cfg && typeof cfg.maxIpcChars === 'number' && cfg.maxIpcChars > 0) {
          maxIpcChars = Number(cfg.maxIpcChars) || maxIpcChars;
        } else {
          maxIpcChars = maxTextChars * 4;
        }
      } catch (error) {
        log.warn('BOOTSTRAP: getAppConfig failed; using defaults:', error);
      }
    }

    let settingsSnapshot;
    try {
      const getSettings = getRequiredElectronMethod('getSettings');
      const settings = await getSettings();
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
        throw new Error('getSettings returned an invalid required settings aggregate');
      }
      settingsCache = settings;
      settingsSnapshot = settingsCache;
      idiomaActual = settingsCache.language;
      if (settingsCache.modeConteo) modoConteo = settingsCache.modeConteo;
    } catch (error) {
      log.error('BOOTSTRAP: required settings aggregate unavailable:', error);
      reportRequiredRendererStartupFailure('required-initialization', error, log);
      return;
    }
    currentTextSelectorSection.setPreviewSpoilerEnabled(settingsCache.previewSpoilerEnabled);

    // Translation state and required semantic application establish the renderer UI.
    try {
      await transitionMainRendererLanguage(idiomaActual);
    } catch (error) {
      if (!error || !error.rendererI18nTransition) throw error;
      failMainRendererI18nStartup('i18n-initialization', error);
      return;
    }

    const getCurrentText = getRequiredElectronMethod('getCurrentText');
    let initialText = await getCurrentText();
    if (typeof initialText !== 'string') {
      throw new Error('getCurrentText returned a non-string value');
    }

    const getCurrentTextProcessingState = getRequiredElectronMethod('getCurrentTextProcessingState');
    const currentTextProcessingResult = await getCurrentTextProcessingState();
    if (!currentTextProcessingResult
      || typeof currentTextProcessingResult !== 'object'
      || Array.isArray(currentTextProcessingResult)
      || typeof currentTextProcessingResult.ok !== 'boolean') {
      throw new Error('getCurrentTextProcessingState returned an invalid result envelope');
    }
    if (currentTextProcessingResult.ok === false) {
      if (typeof currentTextProcessingResult.code !== 'string' || !currentTextProcessingResult.code) {
        throw new Error('getCurrentTextProcessingState returned an invalid failed result');
      }
      throw new Error(`getCurrentTextProcessingState failed: ${currentTextProcessingResult.code}`);
    }
    if (!Object.prototype.hasOwnProperty.call(currentTextProcessingResult, 'state')) {
      throw new Error('getCurrentTextProcessingState returned an invalid successful result');
    }
    const startupCurrentTextProcessingState = currentTextRuntime.copyCurrentTextProcessingState(
      currentTextProcessingResult.state
    );

    currentTextRuntime.syncBootstrapState({
      initialText,
      processingState: startupCurrentTextProcessingState,
    });
    armCurrentTextSubscription();
    textExtractionStatusUi.applyCurrentTextProcessingState(startupCurrentTextProcessingState, {
      source: 'startup_query',
    });

    syncMainInteractionLockUi();

    // Resolve presets before marking renderer invariants ready so startup controls use the effective selection.
    const presetLoadResult = await loadPresets({ settingsSnapshot });
    currentTextRefreshPolicy.dispatchPresetOutcome(
      presetLoadResult && presetLoadResult.selectionOutcome
        ? presetLoadResult.selectionOutcome
        : null,
      'startup preset resolution'
    );
    reportDefaultPresetCatalogFailure(presetLoadResult && presetLoadResult.catalogFailure);

    if (typeof syncToggleFromSettings === 'function') {
      try {
        syncToggleFromSettings(settingsSnapshot || {});
      } catch (error) {
        log.warn('BOOTSTRAP: syncToggleFromSettings failed (ignored):', error);
      }
    }

    try {
      markRendererInvariantsReady();
    } catch (error) {
      log.error('Error completing renderer READY handshake:', error);
      reportRequiredRendererStartupFailure('renderer-core-ready', error, log);
    }
  } catch (error) {
    log.error('Error initializing renderer:', error);
    reportRequiredRendererStartupFailure('required-initialization', error, log);
  }
}

async function runStartupOrchestrator() {
  return enqueueMainSemanticWork(runMainStartup);
}

// =============================================================================
// Top bar menu actions
// =============================================================================
// menu_actions.js must load before renderer.js so top-bar registrations have a stable surface.
function registerMenuActions() {
  if (window.menuActions && typeof window.menuActions.registerMenuAction === 'function') {
    const registerMenuActionGuarded = (actionId, handler) => {
      window.menuActions.registerMenuAction(actionId, () => {
        if (!guardUserAction(`menu.${actionId}`)) return;
        handler();
      });
    };

    registerMenuActionGuarded('__menu_processing_lock_notice__', () => { });

    const openInfoFromMenu = (key) => {
      if (isIndependentModalAdmissionBlocked({ excludeInfo: true })) {
        window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
        return;
      }
      infoModal.open(key);
    };
    registerMenuActionGuarded('guia_basica', () => { openInfoFromMenu('guia_basica') });
    registerMenuActionGuarded('instrucciones_completas', () => { openInfoFromMenu('instrucciones') });
    registerMenuActionGuarded('faq', () => { openInfoFromMenu('faq') });
    registerMenuActionGuarded('diseno_skins', () => {
      window.Notify.toast('renderer.main.alerts.wip.design_skins');
    });
    registerMenuActionGuarded('diseno_crono_flotante', () => {
      window.Notify.toast('renderer.main.alerts.wip.floating_stopwatch');
    });
    registerMenuActionGuarded('diseno_fuentes', () => {
      window.Notify.toast('renderer.main.alerts.wip.fonts');
    });
    registerMenuActionGuarded('diseno_colores', () => {
      window.Notify.toast('renderer.main.alerts.wip.colors');
    });
    registerMenuActionGuarded('shortcuts', () => {
      window.Notify.toast('renderer.main.alerts.wip.shortcuts');
    });
    registerMenuActionGuarded('presets_por_defecto', async () => {
      const openFolder = getOptionalElectronMethod('openDefaultPresetsFolder', {
        unavailableMessage: 'openDefaultPresetsFolder unavailable; action skipped.',
      });
      let noticeKey = 'renderer.presets.alerts.open_folder_unsupported';
      if (openFolder) {
        try {
          const result = await openFolder();
          if (result && result.ok === true) {
            log.debug('Default presets folder open request accepted.');
            return;
          }
          log.error('Default presets folder open request returned a failure or invalid result:', result);
          noticeKey = result && result.ok === false
            ? 'renderer.presets.alerts.open_default_folder_failed'
            : 'renderer.presets.alerts.open_folder_error';
        } catch (error) {
          log.error('Default presets folder open request could not be confirmed:', error);
          noticeKey = 'renderer.presets.alerts.open_folder_error';
        }
      }

      try {
        window.Notify.toast(noticeKey, { duration: 'long' });
      } catch (error) {
        log.error('Default presets folder notice failed:', error);
      }
    });
    registerMenuActionGuarded('enable_google_ocr', async () => {
      if (isIndependentModalAdmissionBlocked()) {
        window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
        return;
      }
      if (!textExtractionOcrActivation
        || typeof textExtractionOcrActivation.startFromPreferencesMenu !== 'function') {
        log.warn('TextExtractionOcrActivation.startFromPreferencesMenu unavailable; menu action skipped.');
        if (!textExtractionEntry.isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.ocr.activation_failed');
        return;
      }

      await textExtractionOcrActivation.startFromPreferencesMenu();
    });
    registerMenuActionGuarded('disconnect_google_ocr', async () => {
      if (!textExtractionOcrDisconnect
        || typeof textExtractionOcrDisconnect.startFromPreferencesMenu !== 'function') {
        log.warn('TextExtractionOcrDisconnect.startFromPreferencesMenu unavailable; menu action skipped.');
        if (!textExtractionEntry.isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.ocr.disconnect_failed');
        return;
      }

      await textExtractionOcrDisconnect.startFromPreferencesMenu();
    });

    registerMenuActionGuarded('links_interes', () => { openInfoFromMenu('links_interes') });

    registerMenuActionGuarded('actualizar_version', async () => {
      const checkForUpdates = getOptionalElectronMethod('checkForUpdates', {
        unavailableMessage: 'checkForUpdates unavailable; update check action skipped.'
      });
      if (!checkForUpdates) {
        window.Notify.toast('renderer.main.alerts.update_check_unavailable', { duration: 'long' });
        return;
      }
      let result;
      try {
        result = await checkForUpdates(true);
      } catch (error) {
        log.error('Error requesting checkForUpdates:', error);
      }
      if (result?.disposition === 'native-owner' || result?.disposition === 'suppressed') return;
      if (textExtractionEntry.isTerminationAdmitted()) return;
      if (result?.disposition === 'request-failed') {
        window.Notify.alert('renderer.main.alerts.update_check_request_failed');
      } else {
        log.warn('Update check result could not be confirmed:', result);
        window.Notify.alert('renderer.main.alerts.update_check_unconfirmed');
      }
    });

    registerMenuActionGuarded('acerca_de', () => { openInfoFromMenu('acerca_de') });
    return;
  }

  log.warn('menuActions unavailable - the top bar will not be handled by the renderer.');
}
// =============================================================================
// Preset selection wiring
// =============================================================================
function bindPresetSelection() {
  presetsCombobox.update({ onChange: async () => {
    if (!guardUserAction('preset-change')) return;
    let result;
    try {
      result = await wpmControls.handlePresetSelectionChange({
        settingsSnapshot: settingsCache,
        language: idiomaActual,
        electronAPI: window.electronAPI,
        onWpmChanged: updateTimeOnlyFromStats,
      });
    } finally {
      syncPresetActionButtons();
    }
    if (!result?.persistenceFailure) return;
    const restored = result.persistenceFailure === 'restored';
    try {
      window.Notify.toast(restored
        ? 'renderer.main.alerts.preset_selection_restored'
        : 'renderer.main.alerts.preset_selection_persistence_failed', { duration: restored ? 'short' : 'long' });
    } catch (error) {
      log.error('Preset selection persistence notice failed:', error);
    }
  } });
}

// =============================================================================
// Speed controls
// =============================================================================
function bindSpeedControls() {
  readingSpeedTestUi.configure({
    onLockChange: syncMainInteractionLockUi,
    getSettingsCache: () => settingsCache,
    canOpenEntry: () => !isIndependentModalAdmissionBlocked(),
  });
  wpmControls.bind({
    guardUserAction,
    onWpmChanged: updateTimeOnlyFromStats,
  });
}

// =============================================================================
// Clipboard and text-apply helpers
// =============================================================================
async function readClipboardText() {
  const readClipboard = getOptionalElectronMethod('readClipboard', {
    unavailableMessage: 'readClipboard unavailable; clipboard action skipped.'
  });
  if (!readClipboard) {
    return { ok: false };
  }

  const res = await readClipboard();
  if (!res || typeof res !== 'object' || Array.isArray(res) || typeof res.ok !== 'boolean') {
    throw new Error('clipboard read returned an invalid result envelope');
  }
  if (res.ok === false) {
    if (res.tooLarge === true) {
      return { ok: false, tooLarge: true };
    }
    if (typeof res.error !== 'string') {
      throw new Error('clipboard read returned an invalid failed result');
    }
    throw new Error(res.error);
  }
  if (typeof res.text !== 'string') {
    throw new Error('clipboard read returned an invalid successful result');
  }
  return { ok: true, text: res.text };
}

function getTextApplyCanonicalApi() {
  const api = window.TextApplyCanonical;
  if (!api || typeof api.applyTextWithMode !== 'function') {
    log.warn('TextApplyCanonical.applyTextWithMode unavailable; canonical apply flow cannot continue.');
    return null;
  }
  return api;
}

async function applyTextViaCanonicalPath({ mode, textToApply, repeatCount }) {
  const textApplyApi = getTextApplyCanonicalApi();
  if (!textApplyApi) return { ok: false, code: 'APPLY_API_UNAVAILABLE' };

  const setCurrentText = getOptionalElectronMethod('setCurrentText', {
    unavailableMessage: 'setCurrentText unavailable; text apply skipped.'
  });
  if (!setCurrentText) return { ok: false, code: 'SET_CURRENT_TEXT_UNAVAILABLE' };

  let getCurrentText = null;
  if (mode === 'append') {
    getCurrentText = getOptionalElectronMethod('getCurrentText', {
      unavailableMessage: 'getCurrentText unavailable; append apply skipped.'
    });
    if (!getCurrentText) return { ok: false, code: 'GET_CURRENT_TEXT_UNAVAILABLE' };
  }

  return await textApplyApi.applyTextWithMode({
    mode,
    textToApply,
    repeatCount,
    maxRepeat: MAX_CLIPBOARD_REPEAT,
    maxTextChars,
    maxIpcChars,
    getCurrentText,
    setCurrentText,
    source: 'main-window',
  });
}

function assertCurrentTextSubscription() {
  if (!hasCurrentTextSubscription) {
    throw new Error('current-text-updated subscription unavailable');
  }
}

// =============================================================================
// Text extraction integration helpers
// =============================================================================
async function maybeRecoverTextExtractionOcrSetupAndRetry({
  preparation,
  preparationRequest,
  prepareTextExtractionSelectedFile,
  routePreference = '',
}) {
  const recoveryApi = textExtractionOcrActivationRecovery;
  if (!recoveryApi || typeof recoveryApi.recoverAfterSetupFailure !== 'function') {
    log.warn('TextExtractionOcrActivationRecovery.recoverAfterSetupFailure unavailable; OCR setup auto-recovery disabled.');
    return { preparation, handled: false };
  }

  try {
    return await recoveryApi.recoverAfterSetupFailure({
      preparation,
      retryPrepare: async () => {
        return await requestPreparedImport({
          prepareTextExtractionSelectedFile,
          preparationRequest,
        });
      },
      routePreference,
    });
  } catch (error) {
    log.error('text extraction OCR setup recovery module failed unexpectedly:', error);
    return { preparation, handled: false };
  }
}

async function resolveDroppedFilePath(file) {
  const getPathForFile = getOptionalElectronMethod('getPathForFile', {
    unavailableWarningKey: 'renderer.ipc.getPathForFile.unavailable',
    unavailableMessage: 'getPathForFile unavailable; dropped file path cannot be resolved.'
  });
  if (getPathForFile) {
    try {
      const resolvedPath = getPathForFile(file);
      if (typeof resolvedPath === 'string' && resolvedPath.trim()) {
        return resolvedPath.trim();
      }
      log.warn('getPathForFile returned empty/invalid; dropped file path unresolved.');
    } catch (error) {
      log.warn('getPathForFile failed; dropped file path unresolved:', error);
    }
  }
  return '';
}

// renderer.js keeps only app-level wiring here.
// Shared text extraction behavior stays in delegated window modules.
function configureTextExtractionModules() {
  if (textExtractionOcrConnectionFlow
    && typeof textExtractionOcrConnectionFlow.configure === 'function') {
    textExtractionOcrConnectionFlow.configure({
      getOptionalElectronMethod,
      isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
    });
  } else {
    log.warn('TextExtractionOcrConnectionFlow.configure unavailable; OCR connection flows will be disabled.');
  }

  if (textExtractionOcrActivation
    && typeof textExtractionOcrActivation.configure === 'function') {
    textExtractionOcrActivation.configure({
      ocrConnectionFlow: textExtractionOcrConnectionFlow,
      isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
      canPresentDisclosure: () => !isIndependentModalAdmissionBlocked(),
    });
  } else {
    log.warn('TextExtractionOcrActivation.configure unavailable; Preferences > Enable Google OCR will be disabled.');
  }

  if (textExtractionOcrActivationRecovery
    && typeof textExtractionOcrActivationRecovery.configure === 'function') {
    textExtractionOcrActivationRecovery.configure({
      ocrConnectionFlow: textExtractionOcrConnectionFlow,
      isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
    });
  } else {
    log.warn('TextExtractionOcrActivationRecovery.configure unavailable; OCR setup recovery will be disabled.');
  }

  textExtractionEntry.configure({
    applyTextViaCanonicalPath,
    getClipboardRepeatCount: () => currentTextSelectorSection.getClipboardRepeatCount(),
    getOcrLanguage: () => getOcrLocaleTag(idiomaActual || DEFAULT_LANG),
    getOptionalElectronMethod,
    guardUserAction,
    hasBlockingModalOpen: hasBlockingMainWindowModalOpen,
    hasCurrentTextSubscription: () => hasCurrentTextSubscription,
    syncMainInteractionLockUi,
    textExtractionBatchFlow,
    textExtractionStatusUi,
    isLatestTextExtractionPrepareAttempt,
    maybeRecoverTextExtractionOcrSetupAndRetry,
    requestPreparedImport,
    resolveDroppedFilePath,
  });

  textExtractionBatchFlow.configure({
    applyTextViaCanonicalPath,
    getOptionalElectronMethod,
    getOcrLanguage: () => getOcrLocaleTag(idiomaActual || DEFAULT_LANG),
    getSettingsCache: () => settingsCache,
    guardUserAction,
    hasBlockingModalOpen: hasBlockingMainWindowModalOpen,
    hasCurrentTextSubscription: () => hasCurrentTextSubscription,
    isCurrentTextExtractionOperation: textExtractionEntry.isCurrentOperation,
    isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
    isTerminationAdmitted: textExtractionEntry.isTerminationAdmitted,
    ocrActivationRecovery: textExtractionOcrActivationRecovery,
    requestPreparedImport,
    syncMainInteractionLockUi,
    textExtractionStatusUi,
  });

  textExtractionDragDrop.configure({
    canAcceptDrop: canAcceptTextExtractionDrop,
    isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
    startFromDroppedFiles: textExtractionEntry.startFromDroppedFiles,
  });

  if (textExtractionOcrDisconnect
    && typeof textExtractionOcrDisconnect.configure === 'function') {
    textExtractionOcrDisconnect.configure({
      getOptionalElectronMethod,
      ocrConnectionFlow: textExtractionOcrConnectionFlow,
      isTerminationAttempt: textExtractionEntry.isTerminationAttempt,
    });
  } else {
    log.warn('TextExtractionOcrDisconnect.configure unavailable; Preferences > Disconnect Google OCR will be disabled.');
  }
}

function validateBrowserExtensionModal() {
  if (!browserExtensionModal
    || typeof browserExtensionModal.configure !== 'function'
    || typeof browserExtensionModal.applyTranslations !== 'function'
    || typeof browserExtensionModal.hasBlockingModalOpen !== 'function'
    || typeof browserExtensionModal.setInteractionLocked !== 'function') {
    throw new Error('[renderer] BrowserExtensionModal unavailable; cannot continue');
  }
}

function initializeDelegatedIntegrations() {
  configureTextExtractionModules();
  if (!mainLogoLinks
    || typeof mainLogoLinks.bindBrandLinks !== 'function'
    || typeof mainLogoLinks.applyTranslations !== 'function') {
    throw new Error('[renderer] MainLogoLinks unavailable; cannot continue');
  }
  browserExtensionModal.configure({ hasBlockingModalOpen: isIndependentModalAdmissionBlocked });
  mainLogoLinks.bindBrandLinks({ canAcceptBrandLinkAction: isRendererReady });
}

// Text Editor launch state mirrors the pending UI while the Text Editor window opens.
function showEditorLoader() {
  if (editorLoader) {
    if (editorLoaderStatus) {
      editorLoaderStatus.textContent = tRenderer('renderer.main.processing.editor_loading');
    }
    editorLoader.classList.add('visible');
  }
  currentTextSelectorSection.setEditorLaunchPending(true);
}

function hideEditorLoader() {
  if (editorLoader) {
    editorLoader.classList.remove('visible');
    if (editorLoaderStatus) editorLoaderStatus.textContent = '';
  }
  currentTextSelectorSection.setEditorLaunchPending(false);
}

function handleEditorFirstShowState(payload) {
  if (!isRendererReady()) {
    log.warn('BOOTSTRAP: editor-first-show-state received pre-READY; ignored.');
    return;
  }

  hideEditorLoader();

  if (!payload || typeof payload !== 'object') {
    log.error('editor-first-show-state payload invalid:', payload);
    return;
  }

  if (payload.state === 'ready' || payload.state === 'closed') {
    return;
  }

  if (payload.state !== 'failed') {
    log.error('editor-first-show-state payload has unsupported state:', payload);
    return;
  }

  // This handler only clears renderer launch state; it does not emit failure UI.
}

// =============================================================================
// Text extraction actions
// =============================================================================
async function handleTextExtractionPicker() {
  await textExtractionEntry.startFromPicker();
}

async function handleTextExtractionAbort() {
  if (!guardUserAction('text-extraction-abort', { allowDuringProcessing: true })) return;
  let accepted = false;
  try {
    const requestTextExtractionAbort = getOptionalElectronMethod('requestTextExtractionAbort', {
      unavailableMessage: 'requestTextExtractionAbort unavailable; abort action skipped.'
    });
    if (requestTextExtractionAbort) {
      const result = await requestTextExtractionAbort({
        source: 'main_window',
        reason: 'user_abort_button',
      });
      if (result?.ok === true) {
        textExtractionStatusUi.beginAbortFinalization();
        if (result.state) {
          textExtractionStatusUi.applyProcessingModeState(result.state, { source: 'abort_response' });
        }
        syncMainInteractionLockUi();
        accepted = true;
      } else if (result?.code === 'NOT_ACTIVE' && result.state) {
        textExtractionStatusUi.applyProcessingModeState(result.state, { source: 'abort_not_active' });
        return;
      } else {
        log.error('text extraction abort failed:', result);
      }
    }
  } catch (error) {
    log.error('Error handling text extraction abort:', error);
  }
  if (textExtractionEntry.isTerminationAttempt()) return;
  if (accepted) {
    window.Notify.toast('renderer.text_extraction.alerts.cancellation_requested');
  } else {
    window.Notify.alert('renderer.text_extraction.alerts.abort_error');
  }
}

// =============================================================================
// Current text actions
// =============================================================================
async function handleClipboardApply(mode) {
  const actionId = `clipboard-${mode}`;
  if (!guardUserAction(actionId)) return;
  const failureKey = mode === 'overwrite'
    ? 'renderer.main.alerts.overwrite_clipboard_error'
    : 'renderer.main.alerts.append_clipboard_error';
  let noticeKey = failureKey;
  let duration;
  try {
    const read = await readClipboardText();
    if (read.tooLarge) {
      noticeKey = 'renderer.main.alerts.clipboard_too_large';
      duration = 'long';
    } else if (read.ok) {
      if (!guardUserAction(actionId)) return;
      const applyResult = await applyTextViaCanonicalPath({
        mode,
        textToApply: read.text,
        repeatCount: currentTextSelectorSection.getClipboardRepeatCount(),
      });
      if (applyResult && applyResult.ok === true) {
        assertCurrentTextSubscription();
        if (!applyResult.truncated) return;
        noticeKey = 'renderer.main.alerts.apply_truncated';
        duration = 'long';
      } else if (applyResult && applyResult.code === 'PAYLOAD_TOO_LARGE') {
        noticeKey = 'renderer.main.alerts.apply_too_large';
        duration = 'long';
      } else if (mode === 'append' && applyResult && applyResult.code === 'TEXT_LIMIT') {
        noticeKey = 'renderer.main.alerts.append_text_limit';
        duration = 'short';
      }
    }
  } catch (error) {
    log.error('Clipboard text application failed:', mode, error);
  }

  try {
    if (duration) window.Notify.toast(noticeKey, { duration });
    else window.Notify.alert(noticeKey);
  } catch (error) {
    log.error('Clipboard text application notice failed:', mode, noticeKey, error);
  }
}

async function requestSecondaryWindow(open, actionId) {
  try {
    return await open();
  } catch (error) {
    log.error('Secondary window request could not be confirmed:', actionId, error);
    return null;
  }
}

function reportWindowRequestBlock(actionId, reason) {
  if (textExtractionEntry.isTerminationAdmitted()) return true;
  if (reason === 'processing_mode' || reason === 'current_text_pending') {
    maybeNotifyProcessingLock(actionId, reason);
    return true;
  }
  return reason === 'pre_ready' || reason === 'termination' || reason === 'reading_test_session';
}

function reportWindowOpenFailure(result, actionId, failureKey, unconfirmedKey) {
  if (textExtractionEntry.isTerminationAdmitted()) return;
  if (result?.ok === false) {
    if (result.code === 'BLOCKED' && reportWindowRequestBlock(actionId, result.reason)) return;
    if (result.code === 'TERMINAL_OWNER' || result.code === 'SUPERSEDED') return;
    if (result.code === 'OPEN_FAILED') {
      window.Notify.alert(failureKey);
      return;
    }
  }
  log.warn('Could not confirm secondary window opening:', actionId, result);
  window.Notify.alert(unconfirmedKey);
}

async function handleOpenEditor() {
  if (!guardUserAction('open-editor')) return;
  const openEditor = getOptionalElectronMethod('openEditor', {
    unavailableMessage: 'openEditor unavailable; Text Editor launch skipped.'
  });
  if (!openEditor) {
    window.Notify.toast('renderer.main.alerts.editor_open_unavailable', { duration: 'long' });
    return;
  }

  showEditorLoader();
  const result = await requestSecondaryWindow(openEditor, 'open-editor');
  if (result?.ok === true && result.launchDisposition === 'first-show-pending') return;
  hideEditorLoader();
  if (result?.ok === true && result.launchDisposition === 'reused-visible') return;
  reportWindowOpenFailure(result, 'open-editor',
    'renderer.main.alerts.editor_open_failed', 'renderer.main.alerts.editor_open_unconfirmed');
}

async function handleOpenTextTimeCalculator() {
  if (!guardUserAction('text-time-calculator')) return;
  const openCalculator = getOptionalElectronMethod('openTextTimeCalculator', {
    unavailableMessage: 'openTextTimeCalculator unavailable; calculator launch skipped.',
  });
  if (!openCalculator) {
    window.Notify.toast('renderer.main.alerts.calculator_open_unavailable', { duration: 'long' });
    return;
  }
  const result = await requestSecondaryWindow(openCalculator, 'text-time-calculator');
  if (result?.ok === true) return;
  reportWindowOpenFailure(result, 'text-time-calculator',
    'renderer.main.alerts.calculator_open_failed', 'renderer.main.alerts.calculator_open_unconfirmed');
}

async function handleClearText() {
  if (!guardUserAction('clear-text')) return;
  try {
    const setCurrentText = getOptionalElectronMethod('setCurrentText', {
      unavailableMessage: 'setCurrentText unavailable; clear-text action skipped.'
    });
    if (!setCurrentText) {
      window.Notify.alert('renderer.main.alerts.clear_error');
      return;
    }
    const resp = await setCurrentText({
      text: '',
      meta: { source: 'main-window', action: 'overwrite' }
    });
    if (resp && resp.ok === false) {
      throw new Error(resp.error || 'set-current-text failed');
    }
    assertCurrentTextSubscription();
  } catch (error) {
    log.error('Error clearing text from main window:', error);
    window.Notify.alert('renderer.main.alerts.clear_error');
  }
}

// =============================================================================
// Snapshot actions
// =============================================================================
async function handleLoadSnapshot() {
  if (!guardUserAction('snapshot-load')) return;
  if (typeof loadSnapshot !== 'function') {
    log.warn('loadSnapshot unavailable; snapshot-load action skipped.');
    return;
  }
  try {
    await loadSnapshot();
  } catch (error) {
    log.error('Snapshot load action failed:', error);
  }
}

async function handleSaveSnapshot() {
  if (!guardUserAction('snapshot-save')) return;
  if (isIndependentModalAdmissionBlocked()) {
    window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
    return;
  }
  if (typeof saveSnapshot !== 'function') {
    log.warn('saveSnapshot unavailable; snapshot-save action skipped.');
    return;
  }
  try {
    await saveSnapshot({ canPresent: () => !isIndependentModalAdmissionBlocked() });
  } catch (error) {
    log.error('Snapshot save action failed:', error);
  }
}

// =============================================================================
// Task Editor entrypoints
// =============================================================================
function handleTaskOpenResult(res, { mode } = {}) {
  if (res?.ok !== true) {
    const code = res?.ok === false && typeof res.code === 'string' ? res.code : 'READ_FAILED';
    if (code === 'CANCELLED' || code === 'CONFIRM_DENIED') return;
    if (code === 'PATH_OUTSIDE_TASKS') {
      window.Notify.toast('renderer.tasks.alerts.task_path_outside', { duration: 'long' });
      return;
    }
    if (code === 'INVALID_JSON' || code === 'INVALID_SCHEMA') {
      window.Notify.toast('renderer.tasks.alerts.task_invalid_file', { duration: 'long' });
      return;
    }
    if (code === 'ROWS_TOO_MANY') {
      window.Notify.toast('renderer.tasks.alerts.task_file_row_limit', {
        duration: 'long',
        params: { limit: AppConstants.TASK_LIST_MAX_ROWS },
      });
      return;
    }
    window.Notify.alert(mode === 'load'
      ? 'renderer.tasks.alerts.task_load_error'
      : 'renderer.tasks.alerts.task_open_error');
    return;
  }
}

async function openTaskEditorForMode(mode, { unavailableMessage } = {}) {
  const openTaskEditor = getOptionalElectronMethod('openTaskEditor', {
    unavailableMessage,
  });
  if (!openTaskEditor) {
    window.Notify.toast('renderer.tasks.alerts.task_unavailable', { duration: 'long' });
    return;
  }
  let res;
  try {
    res = await openTaskEditor(mode);
  } catch (error) {
    log.error('Task Editor open request could not be confirmed:', mode, error);
  }
  handleTaskOpenResult(res, { mode });
}

async function handleNewTask() {
  if (!guardUserAction('task-new')) return;
  await openTaskEditorForMode('new', {
    unavailableMessage: 'openTaskEditor unavailable; new-task action skipped.'
  });
}

async function handleLoadTask() {
  if (!guardUserAction('task-load')) return;
  await openTaskEditorForMode('load', {
    unavailableMessage: 'openTaskEditor unavailable; load-task action skipped.'
  });
}

// =============================================================================
// Help tips and reading test
// =============================================================================
// Avoid repeating the same tip twice in a row when multiple tips exist.
function bindHelpAction() {
  if (btnHelp) {
    btnHelp.addEventListener('click', () => {
      if (!guardUserAction('help-tip')) return;
      const helpTipKeys = getHelpTipKeyList();
      const tipCount = helpTipKeys.length;
      if (!tipCount) {
        log.warn('Help tip list has no selectable entries.');
        return;
      }

      let idx = Math.floor(Math.random() * tipCount);
      if (tipCount > 1 && idx === lastHelpTipIdx) {
        idx = Math.floor(Math.random() * (tipCount - 1));
        if (idx >= lastHelpTipIdx) idx += 1;
      }
      lastHelpTipIdx = idx;

      const tipKey = helpTipKeys[idx];

      try {
        window.Notify.toast(tipKey, { duration: 'long' });
      } catch (error) {
        log.error('Help tip notification failed:', error);
      }
    });
  }
}

async function handleOpenReadingSpeedTest() {
  if (!guardUserAction('reading-speed-test')) return;
  if (isIndependentModalAdmissionBlocked()) {
    window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
    return;
  }
  try {
    await readingSpeedTestUi.openEntryFlow();
  } catch (error) {
    log.error('Error opening reading speed test flow:', error);
    window.Notify.alert('renderer.reading_test.alerts.start_failed');
  }
}

// =============================================================================
// Preset actions
// =============================================================================
// Renderer actions request modal or dialog work through electronAPI; this file handles returned outcomes.
async function openPresetModalFromMain(payload) {
  const openPresetModal = getOptionalElectronMethod('openPresetModal', {
    unavailableMessage: 'openPresetModal unavailable; preset-modal action skipped.'
  });
  if (!openPresetModal) {
    window.Notify.toast('renderer.presets.alerts.unavailable', { duration: 'long' });
    return;
  }

  let result;
  try {
    result = await openPresetModal(payload);
  } catch (error) {
    log.error('Error opening preset modal:', error);
  }
  if (result?.ok !== true) {
    if (result !== undefined) log.error('Preset modal open failed:', result);
    window.Notify.alert('renderer.presets.alerts.open_error');
  }
}

async function requestPresetMutation(method, reason, ...args) {
  const request = getOptionalElectronMethod(method, {
    unavailableMessage: `${method} unavailable; ${reason} skipped.`
  });
  let result;
  if (request) {
    try {
      result = await request(...args);
    } catch (error) {
      log.error('Preset mutation request failed:', reason, error);
    }
  }
  return result;
}

async function reconcilePresetMutation(result, reason) {
  try {
    await enqueuePresetReconciliation(result, reason);
  } catch (error) {
    log.error('Confirmed preset mutation reconciliation failed:', reason, error);
  }
}

function bindPresetActions() {
  btnNewPreset.addEventListener('click', async () => {
    if (!guardUserAction('preset-new')) return;
    await openPresetModalFromMain(wpmControls.getWpm());
  });

  btnEditPreset.addEventListener('click', async () => {
    if (!guardUserAction('preset-edit')) return;
    const selectedName = presetsCombobox.getValue();
    if (!selectedName) {
      log.warn('Preset edit requested without a selected preset; action skipped.');
      syncPresetActionButtons();
      return;
    }
    const preset = wpmControls.getAllPresets().find(p => p.name === selectedName);
    if (!preset) {
      window.Notify.toast('renderer.presets.alerts.not_found', { duration: 'long' });
      return;
    }
    await openPresetModalFromMain({ wpm: wpmControls.getWpm(), mode: 'edit', preset });
  });

  btnDeletePreset.addEventListener('click', async () => {
    if (!guardUserAction('preset-delete')) return;
    const name = presetsCombobox.getValue();
    if (!name) {
      log.warn('Preset delete requested without a selected preset; action skipped.');
      syncPresetActionButtons();
      return;
    }
    const result = await requestPresetMutation('requestDeletePreset', 'preset delete', name);
    if (result?.ok === true) {
      await reconcilePresetMutation(result, 'preset delete');
      return;
    }
    if (result?.code === 'CANCELLED') return;
    if (result !== undefined) log.error('Preset delete failed:', result);
    window.Notify.toast(result?.code === 'DEFAULT_CATALOG_UNAVAILABLE'
      ? 'renderer.presets.alerts.catalog_operation_unavailable'
      : 'renderer.presets.alerts.delete_error', { duration: 'long' });
  });

  btnResetDefaultPresets.addEventListener('click', async () => {
    if (!guardUserAction('preset-reset-defaults')) return;
    const result = await requestPresetMutation('requestRestoreDefaults', 'preset restore');
    if (result?.ok === true) {
      await reconcilePresetMutation(result, 'preset restore');
      window.Notify.toast('renderer.presets.alerts.restore_success');
      return;
    }
    if (result?.code === 'CANCELLED') return;
    if (result !== undefined) log.error('Preset restore failed:', result);
    if (result?.code === 'DEFAULT_CATALOG_UNAVAILABLE') {
      window.Notify.toast('renderer.presets.alerts.catalog_operation_unavailable', { duration: 'long' });
    } else {
      window.Notify.alert('renderer.presets.alerts.restore_error');
    }
  });
}

// =============================================================================
// Stopwatch
// =============================================================================
const cronoModule = (typeof window !== 'undefined') ? window.RendererCrono : null;

const initCronoController = () => {
  if (!cronoModule || typeof cronoModule.createController !== 'function') {
    log.warn('RendererCrono.createController unavailable.');
    return;
  }
  const icons = getCronoIcons();
  cronoController = cronoModule.createController({
    elements: {
      cronoDisplay,
      tToggle: cronoToggleButton,
      tReset: cronoResetButton,
      realWpmDisplay,
      realWpmUnavailable: document.getElementById('realWpmUnavailable'),
      toggleVF,
    },
    electronAPI: window.electronAPI,
    onWindowRequestBlocked: reportWindowRequestBlock,
    obtenerSeparadoresDeNumeros,
    formatearNumero,
    getLanguageId: () => idiomaActual,
    getCurrentCount: currentTextRuntime.getCurrentCount,
    getSettingsCache: () => settingsCache,
    playIconName: icons.playIconName,
    pauseIconName: icons.pauseIconName
  });
  if (cronoController && typeof cronoController.bind === 'function') {
    cronoController.bind();
  }
  if (cronoController && typeof cronoController.updateIcons === 'function') {
    cronoController.updateIcons(icons);
  }
};

// =============================================================================
// Renderer bootstrap entrypoint
// =============================================================================
// Core listener and UI wiring must happen before runStartupOrchestrator().
// The current-text stream is armed by runMainStartup() after its authoritative bootstrap snapshot is synchronized and before READY can unblock.
function startRendererBootstrap() {
  try {
    if (!window.ResourceOpeners
      || typeof window.ResourceOpeners.openExternalUrl !== 'function'
      || typeof window.ResourceOpeners.openAppDoc !== 'function') {
      throw new Error('[renderer] ResourceOpeners unavailable; cannot continue');
    }
    if (!window.menuActions || typeof window.menuActions.initialize !== 'function') {
      throw new Error('[renderer] menuActions.initialize unavailable');
    }
    window.menuActions.initialize();
    infoModal.init({
      getCurrentLanguage: () => (settingsCache && settingsCache.language) || idiomaActual || DEFAULT_LANG,
    });
    armIpcSubscriptions();
    setupToggleModoPreciso();
    const api = window.electronAPI;
    const persistPreviewSpoilerEnabled = api && typeof api.setPreviewSpoilerEnabled === 'function'
      ? async (enabled) => {
        const result = await api.setPreviewSpoilerEnabled(enabled);
        if (!result || result.ok !== true) {
          throw new Error('setPreviewSpoilerEnabled failed.');
        }
      }
      : null;
    if (!persistPreviewSpoilerEnabled) {
      log.warn('setPreviewSpoilerEnabled unavailable; preview Spoiler persistence disabled.');
    }
    currentTextSelectorSection.bindActions({
      onTextExtraction: handleTextExtractionPicker,
      onTextExtractionAbort: handleTextExtractionAbort,
      onOverwriteClipboard: () => handleClipboardApply('overwrite'),
      onAppendClipboard: () => handleClipboardApply('append'),
      onOpenEditor: handleOpenEditor,
      onClearText: handleClearText,
      onLoadSnapshot: handleLoadSnapshot,
      onSaveSnapshot: handleSaveSnapshot,
      onNewTask: handleNewTask,
      onLoadTask: handleLoadTask,
      onReadingSpeedTest: handleOpenReadingSpeedTest,
      onPreviewSpoilerEnabledChange: persistPreviewSpoilerEnabled,
    });
    textTimeCalculatorLauncher.bindActions({
      onOpenCalculator: handleOpenTextTimeCalculator,
    });
    registerMenuActions();
    bindPresetSelection();
    validateBrowserExtensionModal();
    bindSpeedControls();
    initializeDelegatedIntegrations();
    bindHelpAction();
    bindPresetActions();
    initCronoController();
    uiListenersArmed = true;
    syncMainInteractionLockUi();
    log.info('Main Window renderer startup: initial IPC subscriptions and UI listeners registered.');
  } catch (error) {
    log.error('Required renderer preparation failed:', error);
    reportRequiredRendererStartupFailure('required-initialization', error, log);
    return;
  }
  runStartupOrchestrator();
}

startRendererBootstrap();

// =============================================================================
// End of public/renderer.js
// =============================================================================
