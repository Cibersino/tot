// electron/reading_test_session.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-owned reading-test session controller.
// Responsibilities:
// - Gate entry based on current app state and pool availability.
// - Own guided reading-test session state across running/questions/preset stages.
// - Reinterpret floating-window controls while a session is active.
// - Compute authoritative WPM in main and coordinate preset handoff.

// =============================================================================
// Imports / logger
// =============================================================================

const path = require('path');
const { BrowserWindow } = require('electron');
const Log = require('./log');
const languageResources = require('./language_resources');
const settingsState = require('./settings');
const { DEFAULT_LANG, PRESET_WPM_MIN, PRESET_WPM_MAX } = require('./constants_main');
const countCore = require('../public/js/lib/count_core');
const readingTestFiltersCore = require('../public/js/lib/reading_test_filters_core');
const readingTestPool = require('./reading_test_pool');
const readingTestSessionWindows = require('./reading_test_session_windows');
const readingTestSessionFlow = require('./reading_test_session_flow');

const log = Log.get('reading-test-session');

// =============================================================================
// Constants / config
// =============================================================================

const QUESTIONS_WINDOW_PRELOAD = path.join(__dirname, 'reading_test_questions_preload.js');
const QUESTIONS_WINDOW_HTML = path.join(__dirname, '../public/reading_test_questions.html');
const RESULT_WINDOW_PRELOAD = path.join(__dirname, 'reading_test_result_preload.js');
const RESULT_WINDOW_HTML = path.join(__dirname, '../public/reading_test_result.html');
const WINDOW_VISIBLE_TIMEOUT_MS = 5000;

// =============================================================================
// Controller factory
// =============================================================================

function createController(options = {}) {
  // Injected main-process bridges keep session logic local while main.js owns concrete window/runtime wiring.
  const {
    resolveMainWindow,
    getPreconditionContext,
    isProcessingModeActive,
    ensureEditorWindow,
    showEditorWindow,
    ensureFlotanteWindow,
    closeEditorWindow,
    closeFlotanteWindow,
    startCrono,
    resetCrono,
    stopCrono,
    getCronoState,
    getCurrentText,
    applyCurrentText,
    openPresetWindow,
    isTerminationAdmitted = () => false,
  } = options;

  const requiredOptionFns = [
    ['resolveMainWindow', resolveMainWindow],
    ['getPreconditionContext', getPreconditionContext],
    ['isProcessingModeActive', isProcessingModeActive],
    ['ensureEditorWindow', ensureEditorWindow],
    ['showEditorWindow', showEditorWindow],
    ['ensureFlotanteWindow', ensureFlotanteWindow],
    ['closeEditorWindow', closeEditorWindow],
    ['closeFlotanteWindow', closeFlotanteWindow],
    ['startCrono', startCrono],
    ['resetCrono', resetCrono],
    ['stopCrono', stopCrono],
    ['getCronoState', getCronoState],
    ['getCurrentText', getCurrentText],
    ['applyCurrentText', applyCurrentText],
    ['openPresetWindow', openPresetWindow],
  ];

  for (const [name, fn] of requiredOptionFns) {
    if (typeof fn !== 'function') {
      throw new Error(`[reading-test-session] createController requires ${name}()`);
    }
  }

  function getLocaleTag(languageId) {
    const descriptor = languageResources.getDescriptor(languageId);
    if (!descriptor) {
      throw new Error(`[reading-test-session] unsupported application language: ${String(languageId)}`);
    }
    return descriptor.localeTag;
  }

  const countUtils = countCore.createCountUtils({
    getDefaultLocaleTag: () => getLocaleTag(DEFAULT_LANG),
    log,
    intlObject: typeof Intl !== 'undefined' ? Intl : null,
  });

  // =============================================================================
  // Shared state
  // =============================================================================
  // All mutable session coordination stays inside the controller; callers see only derived state/methods.
  const state = {
    active: false,
    stage: 'idle',
    selectedEntry: null,
    armingReady: false,
  };

  const runtimeFlags = {
    suppressUnexpectedEditorClose: false,
    suppressUnexpectedFlotanteClose: false,
  };
  const activeSessionWindows = {
    editorWin: null,
    flotanteWin: null,
  };
  const readingTestModalWindows = {
    questionsWin: null,
    resultWin: null,
  };

  // =============================================================================
  // Helpers
  // =============================================================================

  // Session state / main-window signaling
  function getState() {
    return {
      active: !!state.active,
      stage: String(state.stage || 'idle'),
      blocked: !!state.active,
    };
  }

  function isInteractionLocked() {
    return !!state.active;
  }

  function getInteractionBlockReason() {
    return state.active ? 'reading_test_session' : '';
  }

  function safeSendToMain(channel, payload) {
    const mainWin = resolveMainWindow();
    if (!mainWin || mainWin.isDestroyed()) {
      log.warn(`Reading-test main notify failed (ignored): ${channel} main window unavailable.`);
      return;
    }
    try {
      mainWin.webContents.send(channel, payload);
    } catch (error) {
      log.warn(`Reading-test main notify failed (ignored): ${channel}`, error);
    }
  }

  function broadcastState() {
    safeSendToMain('reading-test-state-changed', getState());
  }

  function emitNotice(key, { params = {}, type = 'info', duration } = {}) {
    safeSendToMain('reading-test-notice', { key, params, type, ...(duration ? { duration } : {}) });
  }

  function setStage(stage, { selectedEntry = state.selectedEntry } = {}) {
    state.active = stage !== 'idle';
    state.stage = stage;
    state.selectedEntry = selectedEntry || null;
    state.armingReady = false;
    broadcastState();
  }

  function clearSession() {
    state.active = false;
    state.stage = 'idle';
    state.selectedEntry = null;
    state.armingReady = false;
    activeSessionWindows.editorWin = null;
    activeSessionWindows.flotanteWin = null;
    runtimeFlags.suppressUnexpectedEditorClose = false;
    runtimeFlags.suppressUnexpectedFlotanteClose = false;
    broadcastState();
  }

  // General utilities
  function isAliveWindow(win) {
    return !!(win && !win.isDestroyed());
  }

  function setArmingReady(ready) {
    state.armingReady = ready === true;
  }

  function setActiveSessionWindows({ editorWin = null, flotanteWin = null } = {}) {
    activeSessionWindows.editorWin = editorWin;
    activeSessionWindows.flotanteWin = flotanteWin;
  }

  function getActiveSessionWindows() {
    return {
      editorWin: activeSessionWindows.editorWin,
      flotanteWin: activeSessionWindows.flotanteWin,
    };
  }

  function setReadingTestModalWindow(kind, win) {
    if (kind === 'questions') {
      readingTestModalWindows.questionsWin = win;
      return;
    }
    if (kind === 'result') {
      readingTestModalWindows.resultWin = win;
    }
  }

  function clearReadingTestModalWindow(kind, win) {
    if (kind === 'questions' && readingTestModalWindows.questionsWin === win) {
      readingTestModalWindows.questionsWin = null;
      return;
    }
    if (kind === 'result' && readingTestModalWindows.resultWin === win) {
      readingTestModalWindows.resultWin = null;
    }
  }

  function getSettingsWindows() {
    return {
      readingTestQuestionsWin: readingTestModalWindows.questionsWin,
      readingTestResultWin: readingTestModalWindows.resultWin,
    };
  }

  function tryResetCrono(warningMessage) {
    try {
      resetCrono();
    } catch (error) {
      log.warn(warningMessage, error);
    }
  }

  function tryClearCurrentText(warningMessage) {
    try {
      applyCurrentText('', { source: 'main-window', action: 'clear' });
    } catch (error) {
      log.warn(warningMessage, error);
    }
  }

  function hasCurrentText() {
    return String(getCurrentText() || '').trim().length > 0;
  }

  function buildSessionEntry(sourceMode, entry = {}) {
    return {
      ...entry,
      sourceMode,
      hasValidQuestions: sourceMode === 'pool' && entry.hasValidQuestions === true,
      questions: Array.isArray(entry.questions) ? entry.questions : [],
    };
  }

  function getSettingsSnapshot() {
    return settingsState.getSettings();
  }

  function buildBlockedResult(guidanceKey, code) {
    return {
      ok: true,
      canOpen: false,
      guidanceKey,
      code,
    };
  }

  function chooseRandomEntry(entries) {
    const list = Array.isArray(entries) ? entries : [];
    if (!list.length) return null;
    const index = Math.floor(Math.random() * list.length);
    return list[index] || null;
  }

  function classifyEntryEmptyState(fullEntries, visibleEntries, showBundledEntries) {
    const allUnusedExhausted = !fullEntries.some((entry) => entry.used === false);
    if (allUnusedExhausted) {
      return 'pool_exhausted';
    }

    const visibleHasUnusedEntries = visibleEntries.some((entry) => entry.used === false);
    if (visibleHasUnusedEntries) {
      return 'none';
    }

    return readingTestPool.hasHiddenBundledUnusedEntries(fullEntries, showBundledEntries)
      ? 'visible_empty_bundled_hidden'
      : 'none';
  }

  // Availability / selection helpers
  function checkEntryPreconditions() {
    const blockedKey = 'renderer.reading_test.alerts.precondition_blocked';
    if (isTerminationAdmitted()) return buildBlockedResult(blockedKey, 'TERMINATION_ACTIVE');
    if (state.active) return buildBlockedResult(blockedKey, 'SESSION_ACTIVE');
    if (isProcessingModeActive()) return buildBlockedResult(blockedKey, 'PROCESSING_ACTIVE');

    const context = getPreconditionContext();
    const hasOpenWindow = Array.isArray(context?.openSecondaryWindows)
      && context.openSecondaryWindows.some((item) => item?.isOpen);
    if (hasOpenWindow) {
      return buildBlockedResult('renderer.reading_test.alerts.secondary_windows_open', 'PRECONDITION_BLOCKED');
    }
    const cronoState = getCronoState();
    const elapsed = typeof cronoState?.elapsed === 'number' ? cronoState.elapsed : 0;
    if (context?.stopwatchRunning || elapsed !== 0) {
      return buildBlockedResult('renderer.reading_test.alerts.stopwatch_not_reset', 'STOPWATCH_NOT_READY');
    }
    return null;
  }

  function checkEntryAvailability() {
    try {
      const blocked = checkEntryPreconditions();
      if (blocked) return blocked;

      const poolInfo = readingTestPool.listPoolEntries();
      const currentTextAvailable = hasCurrentText();
      if (!poolInfo.ok) {
        return {
          ok: false,
          code: poolInfo.code || 'POOL_SCAN_FAILED',
          guidanceKey: 'renderer.reading_test.alerts.pool_error',
          currentTextAvailable,
        };
      }

      const { entries, showBundledEntries } = poolInfo;
      const visibleEntries = readingTestPool.getVisiblePoolEntries(entries, showBundledEntries);
      const hasUnusedEntries = entries.some((entry) => entry.used === false);

      return {
        ok: true,
        canOpen: true,
        currentTextAvailable,
        showBundledEntries,
        poolExhausted: !hasUnusedEntries,
        entryEmptyState: classifyEntryEmptyState(entries, visibleEntries, showBundledEntries),
        entries: visibleEntries.map(readingTestPool.serializePoolEntryMeta),
        poolDirName: readingTestPool.POOL_DIR_NAME,
      };
    } catch (error) {
      log.error('Reading-test entry availability check failed:', error);
      throw error;
    }
  }

  function ensureEligibleSelection(selection) {
    const poolInfo = readingTestPool.listPoolEntries();
    if (!poolInfo.ok) {
      return {
        ok: false,
        guidanceKey: 'renderer.reading_test.alerts.pool_error',
        code: poolInfo.code,
        poolUnavailable: true,
      };
    }

    const { showBundledEntries } = poolInfo;
    const visibleEntries = readingTestPool.getVisiblePoolEntries(poolInfo.entries, showBundledEntries);
    const visibleHasUnusedEntries = visibleEntries.some((entry) => entry.used === false);
    if (!visibleHasUnusedEntries
      && readingTestPool.hasHiddenBundledUnusedEntries(poolInfo.entries, showBundledEntries)) {
      return {
        ok: false,
        guidanceKey: 'renderer.reading_test.alerts.visible_empty_bundled_hidden',
        code: 'VISIBLE_EMPTY_BUNDLED_HIDDEN',
      };
    }

    const eligibleEntries = readingTestFiltersCore.getEligibleEntries(
      visibleEntries,
      readingTestFiltersCore.normalizeSelection(selection)
    );
    if (!eligibleEntries.length) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.no_matching_files', code: 'NO_MATCHING_FILES' };
    }

    return { ok: true, eligibleEntries };
  }

  // Window helpers
  function waitForWindowVisible(win, label) {
    return readingTestSessionWindows.waitForWindowVisible(win, label, log, WINDOW_VISIBLE_TIMEOUT_MS);
  }

  function openReadingSessionWindows() {
    return readingTestSessionWindows.openReadingSessionWindows({
      resetCrono,
      ensureEditorWindow,
      ensureFlotanteWindow,
      log,
      timeoutMs: WINDOW_VISIBLE_TIMEOUT_MS,
    });
  }

  function closeReadingWindows() {
    runtimeFlags.suppressUnexpectedEditorClose = true;
    runtimeFlags.suppressUnexpectedFlotanteClose = true;
    setArmingReady(false);
    setActiveSessionWindows();
    try {
      closeEditorWindow();
    } catch (error) {
      log.warn('Reading-test editor close failed (ignored):', error);
    }
    try {
      closeFlotanteWindow();
    } catch (error) {
      log.warn('Reading-test Floating Stopwatch close failed (ignored):', error);
    }
  }

  function showEditorPrestart(editorWin, visible) {
    return readingTestSessionWindows.setEditorPrestartVisible(editorWin, visible);
  }

  function openQuestionsWindow(questions) {
    return readingTestSessionWindows.openQuestionsWindow(questions, {
      resolveMainWindow,
      log,
      questionsWindowPreload: QUESTIONS_WINDOW_PRELOAD,
      questionsWindowHtml: QUESTIONS_WINDOW_HTML,
      onWindowCreated: (win) => setReadingTestModalWindow('questions', win),
      onWindowClosed: (win) => clearReadingTestModalWindow('questions', win),
    });
  }

  function openResultWindow(resultInfo) {
    return readingTestSessionWindows.openResultWindow(resultInfo, {
      resolveMainWindow,
      log,
      resultWindowPreload: RESULT_WINDOW_PRELOAD,
      resultWindowHtml: RESULT_WINDOW_HTML,
      onWindowCreated: (win) => setReadingTestModalWindow('result', win),
      onWindowClosed: (win) => clearReadingTestModalWindow('result', win),
    });
  }

  // Flow helpers
  function clearSessionTextIfNeeded(selectedEntry) {
    return readingTestSessionFlow.clearSessionTextIfNeeded(selectedEntry, tryClearCurrentText);
  }

  function computeCurrentWpm() {
    return readingTestSessionFlow.computeCurrentWpm({
      getCronoState,
      getCurrentText,
      getSettingsSnapshot,
      getLocaleTag,
      countUtils,
      fallbackPreciseCountingToSimple: settingsState.fallbackPreciseCountingToSimple,
      PRESET_WPM_MIN,
      PRESET_WPM_MAX,
      log,
    });
  }

  function buildPrefilledPresetPayload(wpm) {
    return readingTestSessionFlow.buildPrefilledPresetPayload(wpm, {
      getSettingsSnapshot,
      settingsState,
    });
  }

  function beginPresetStep(wpm, measuredWpm) {
    return readingTestSessionFlow.beginPresetStep(wpm, {
      state,
      setStage,
      openPresetWindow,
      buildPrefilledPresetPayload,
      measuredWpm,
      emitNotice,
      clearSession,
      log,
    });
  }

  function resetAndCloseActiveSession(selectedEntry, resetWarningMessage) {
    return readingTestSessionFlow.resetAndCloseActiveSession(selectedEntry, resetWarningMessage, {
      tryResetCrono,
      closeReadingWindows,
      clearSessionTextIfNeeded,
      clearSession,
    });
  }

  function failArmingSession(selectedEntry, noticeKey) {
    return readingTestSessionFlow.failArmingSession(selectedEntry, noticeKey, {
      state,
      resetAndCloseActiveSession,
      emitNotice,
    });
  }

  function continueArmingSession(selectedEntry) {
    return readingTestSessionFlow.continueArmingSession(selectedEntry, {
      state,
      openReadingSessionWindows,
      setActiveSessionWindows,
      showEditorPrestart,
      setArmingReady,
      showEditorWindow,
      waitForWindowVisible,
      failArmingSession,
      log,
    });
  }

  function startArmedSession() {
    return readingTestSessionFlow.startArmedSession({
      state,
      getActiveSessionWindows,
      isAliveWindow,
      readingTestPool,
      showEditorPrestart,
      startCrono,
      setStage,
      setArmingReady,
      failArmingSession,
      log,
    });
  }

  function finishRunningSession() {
    return readingTestSessionFlow.finishRunningSession({
      state,
      stopCrono,
      closeReadingWindows,
      computeCurrentWpm,
      emitNotice,
      clearSession,
      setStage,
      openResultWindow,
      openQuestionsWindow,
      beginPresetStep,
      resetAndCloseActiveSession,
      log,
    });
  }

  function cancelActiveSession(noticeKey, noticeOptions = { type: 'warn' }) {
    return readingTestSessionFlow.cancelActiveSession(noticeKey, noticeOptions, {
      state,
      resetAndCloseActiveSession,
      emitNotice,
    });
  }

  // Invalidate the session before closing windows: their close callbacks and
  // pending result/question continuations must not advance the old session.
  function terminateForApplication() {
    if (!state.active) return;
    const { stage, selectedEntry } = state;
    const modalWindows = Object.values(readingTestModalWindows);
    clearSession();

    if (stage === 'arming' || stage === 'running') {
      tryResetCrono('Reading-test termination crono reset failed (ignored):');
      closeReadingWindows();
      clearSessionTextIfNeeded(selectedEntry);
      runtimeFlags.suppressUnexpectedEditorClose = false;
      runtimeFlags.suppressUnexpectedFlotanteClose = false;
    }
    for (const win of modalWindows) {
      if (!isAliveWindow(win)) continue;
      try {
        win.close();
      } catch (error) {
        log.warn('Reading-test termination window close failed:', error);
      }
    }
  }

  function startPoolSession(selection) {
    return readingTestSessionFlow.startPoolSession(selection, {
      state,
      ensureEligibleSelection,
      chooseRandomEntry,
      applyCurrentText,
      buildSessionEntry,
      setStage,
      continueArmingSession,
      log,
    });
  }

  function startCurrentTextSession() {
    return readingTestSessionFlow.startCurrentTextSession({
      state,
      hasCurrentText,
      buildSessionEntry,
      setStage,
      continueArmingSession,
      log,
    });
  }

  function handleFlotanteCommand(cmd) {
    return readingTestSessionFlow.handleFlotanteCommand(cmd, {
      state,
      startArmedSession,
      cancelActiveSession,
      finishRunningSession,
      log,
    });
  }

  function handleEditorClosed() {
    return readingTestSessionFlow.handleEditorClosed({
      state,
      runtimeFlags,
      cancelActiveSession,
    });
  }

  function handleFlotanteClosed() {
    return readingTestSessionFlow.handleFlotanteClosed({
      state,
      runtimeFlags,
      cancelActiveSession,
    });
  }

  // =============================================================================
  // IPC registration
  // =============================================================================

  function registerIpc(ipcMain) {
    if (!ipcMain || typeof ipcMain.handle !== 'function') {
      throw new Error('[reading-test-session] registerIpc requires ipcMain.handle()');
    }

    function isAuthorizedMainSender(event) {
      try {
        const senderWin = event && event.sender
          ? BrowserWindow.fromWebContents(event.sender)
          : null;
        const mainWin = resolveMainWindow();
        const authorized = !!(mainWin && senderWin && senderWin === mainWin);
        if (!authorized) {
          log.warn('Reading-test IPC request rejected: sender is not authorized as the active main window.');
        }
        return authorized;
      } catch (error) {
        log.warn('Reading-test sender validation failed:', error);
        return false;
      }
    }

    ipcMain.handle('reading-test-get-entry-data', async (event) => {
      if (!isAuthorizedMainSender(event)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }
      return checkEntryAvailability();
    });

    ipcMain.handle('reading-test-reset-pool', async (event) => {
      if (!isAuthorizedMainSender(event)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }
      if (state.active) {
        return { ok: false, code: 'SESSION_ACTIVE', guidanceKey: 'renderer.reading_test.alerts.precondition_blocked' };
      }

      const resetInfo = readingTestPool.resetPoolUsageState();
      if (!resetInfo.ok) {
        log.error('Reading-test pool reset failed:', resetInfo);
        return { ok: false, code: resetInfo.code || 'POOL_RESET_FAILED', guidanceKey: 'renderer.reading_test.alerts.pool_error' };
      }

      return resetInfo;
    });

    ipcMain.handle('reading-test-set-show-bundled-entries', async (event, nextValue) => {
      if (!isAuthorizedMainSender(event)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }
      if (state.active) {
        return { ok: false, code: 'SESSION_ACTIVE', guidanceKey: 'renderer.reading_test.alerts.precondition_blocked' };
      }

      const setInfo = readingTestPool.setShowBundledEntries(nextValue);
      if (!setInfo.ok) {
        log.warn('Reading-test bundled-entry visibility update rejected:', setInfo);
        return {
          ok: false,
          code: setInfo.code || 'READING_TEST_SET_SHOW_BUNDLED_ENTRIES_FAILED',
          guidanceKey: 'renderer.reading_test.alerts.pool_error',
        };
      }

      return { ok: true, showBundledEntries: setInfo.showBundledEntries };
    });

    ipcMain.handle('reading-test-start', async (event, payload) => {
      if (!isAuthorizedMainSender(event)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }
      const sourceMode = payload?.sourceMode;
      if (sourceMode !== 'pool' && sourceMode !== 'current_text') {
        log.warn('Reading-test start rejected an invalid source mode.');
        return { ok: false, code: 'INVALID_SOURCE_MODE' };
      }
      const blocked = checkEntryPreconditions();
      if (blocked) {
        return { ok: false, code: blocked.code, guidanceKey: blocked.guidanceKey };
      }
      if (sourceMode === 'current_text') {
        return startCurrentTextSession();
      }
      return startPoolSession(payload.selection);
    });

    ipcMain.handle('reading-test-get-state', async () => getState());
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================

  return {
    clearSession,
    getState,
    isInteractionLocked,
    getInteractionBlockReason,
    getSettingsWindows,
    handleFlotanteCommand,
    handleEditorClosed,
    handleFlotanteClosed,
    terminateForApplication,
    registerIpc,
  };
}

module.exports = {
  createController,
};

// =============================================================================
// End of electron/reading_test_session.js
// =============================================================================
