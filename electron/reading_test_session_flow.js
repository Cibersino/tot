// electron/reading_test_session_flow.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Reading-test session flow helpers.
// Responsibilities:
// - Start sessions and orchestrate arming/running/result/questions/preset stages.
// - Calculate WPM and construct prefilled preset payloads.
// - Cancel and clean up sessions after failed transitions or window events.
// - Route Floating Stopwatch commands within active session stages.
// - Use injected collaborators for state, windows, notices, and persistence.

// =============================================================================
// Session state and lifecycle helpers
// =============================================================================

function clearSessionTextIfNeeded(selectedEntry, tryClearCurrentText) {
  const shouldClearCurrentText = !selectedEntry || selectedEntry.sourceMode !== 'current_text';
  if (!shouldClearCurrentText) return;

  tryClearCurrentText('Reading-test session current-text clear failed (ignored):');
}

function isArmingOrRunningSession(state) {
  return !!(state.active && (state.stage === 'arming' || state.stage === 'running'));
}

function isArmingEntry(state, entry) {
  return !!(state.active && state.stage === 'arming' && state.selectedEntry === entry);
}

function isLifecycleOwnedEditorStartupFailure(error) {
  const lifecycle = error && error.editorStartupLifecycle;
  return !!(lifecycle && (lifecycle.disclosure === 'main-native' || lifecycle.disclosure === 'silent'));
}

// =============================================================================
// Session entry and arming
// =============================================================================

async function startPoolSession(selection, options = {}) {
  const {
    state,
    ensureEligibleSelection,
    chooseRandomEntry,
    applyCurrentText,
    buildSessionEntry,
    setStage,
    continueArmingSession,
    log,
  } = options;

  try {
    if (state.active) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.precondition_blocked', code: 'SESSION_ACTIVE' };
    }

    const selectionInfo = ensureEligibleSelection(selection);
    if (!selectionInfo.ok) return selectionInfo;

    const selectedEntry = chooseRandomEntry(selectionInfo.eligibleEntries);
    if (!selectedEntry) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.no_matching_files', code: 'NO_MATCHING_FILES' };
    }

    const applyResult = applyCurrentText(selectedEntry.text, {
      source: 'main-window',
      action: 'overwrite',
    });
    if (!applyResult || applyResult.ok !== true) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.start_failed', code: 'TEXT_APPLY_FAILED' };
    }

    const sessionEntry = buildSessionEntry('pool', selectedEntry);
    setStage('arming', { selectedEntry: sessionEntry });
    void continueArmingSession(sessionEntry);
    return { ok: true };
  } catch (error) {
    log.error('Reading-test pool session start failed:', error);
    throw error;
  }
}

async function startCurrentTextSession(options = {}) {
  const {
    state,
    hasCurrentText,
    buildSessionEntry,
    setStage,
    continueArmingSession,
    log,
  } = options;

  try {
    if (state.active) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.precondition_blocked', code: 'SESSION_ACTIVE' };
    }
    if (!hasCurrentText()) {
      return { ok: false, guidanceKey: 'renderer.reading_test.alerts.current_text_empty', code: 'CURRENT_TEXT_EMPTY' };
    }

    const sessionEntry = buildSessionEntry('current_text');
    setStage('arming', {
      selectedEntry: sessionEntry,
    });
    void continueArmingSession(sessionEntry);
    return { ok: true };
  } catch (error) {
    log.error('Reading-test current-text session start failed:', error);
    throw error;
  }
}

function failArmingSession(selectedEntry, noticeKey, options = {}) {
  const {
    state,
    resetAndCloseActiveSession,
    emitNotice,
  } = options;

  if (!isArmingEntry(state, selectedEntry)) return;

  resetAndCloseActiveSession(selectedEntry, 'Reading-test arming failure crono reset failed (ignored):');

  if (noticeKey) {
    emitNotice(noticeKey, { type: 'error' });
  }
}

async function continueArmingSession(selectedEntry, options = {}) {
  const {
    state,
    openReadingSessionWindows,
    setActiveSessionWindows,
    showEditorPrestart,
    setArmingReady,
    showEditorWindow,
    waitForWindowVisible,
    failArmingSession,
    log,
  } = options;

  if (!isArmingEntry(state, selectedEntry)) return;

  try {
    const { editorWin, flotanteWin } = await openReadingSessionWindows();
    if (!isArmingEntry(state, selectedEntry)) return;

    setActiveSessionWindows({ editorWin, flotanteWin });
    showEditorPrestart(editorWin, true);
    showEditorWindow({ maximize: true });
    await waitForWindowVisible(editorWin, 'EDITOR');
    if (!isArmingEntry(state, selectedEntry)) return;
    setArmingReady(true);
  } catch (error) {
    log.error('Reading-test session arming failed:', error);
    failArmingSession(
      selectedEntry,
      isLifecycleOwnedEditorStartupFailure(error) ? null : 'renderer.reading_test.alerts.start_failed'
    );
  }
}

function startArmedSession(options = {}) {
  const {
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
  } = options;

  if (!state.active || state.stage !== 'arming' || !state.selectedEntry) return;
  if (state.armingReady !== true) {
    log.warnOnce(
      'reading_test_session.flotante_toggle_arming_not_ready',
      'Reading-test arming toggle ignored: session windows are not ready yet.'
    );
    return;
  }

  const selectedEntry = state.selectedEntry;
  const { editorWin, flotanteWin } = getActiveSessionWindows();
  if (!isAliveWindow(editorWin) || !isAliveWindow(flotanteWin)) {
    log.error('Reading-test start-from-arming failed: session window unavailable.');
    failArmingSession(selectedEntry, 'renderer.reading_test.alerts.start_failed');
    return;
  }

  let poolUsageCommitted = false;

  try {
    if (selectedEntry.sourceMode === 'pool') {
      const writeInfo = readingTestPool.markPoolEntryUsed(selectedEntry.snapshotRelPath, true);
      if (!writeInfo.ok) {
        throw new Error(writeInfo.code || 'POOL_WRITE_FAILED');
      }
      poolUsageCommitted = true;
    }

    showEditorPrestart(editorWin, false);
    startCrono();
    setArmingReady(false);
    setStage('running', { selectedEntry });
  } catch (error) {
    if (poolUsageCommitted && selectedEntry.sourceMode === 'pool') {
      try {
        const rollbackInfo = readingTestPool.markPoolEntryUsed(selectedEntry.snapshotRelPath, false);
        if (!rollbackInfo.ok) {
          log.warn('Reading-test pool usage rollback failed (ignored):', rollbackInfo.code || 'POOL_WRITE_FAILED');
        }
      } catch (error) {
        log.warn('Reading-test pool usage rollback failed (ignored):', error);
      }
    }
    log.error('Reading-test start-from-arming failed:', error);
    failArmingSession(selectedEntry, 'renderer.reading_test.alerts.start_failed');
  }
}

// =============================================================================
// Result calculation and preset preparation
// =============================================================================

function computeCurrentWpm(options = {}) {
  const {
    getCronoState,
    getCurrentText,
    getSettingsSnapshot,
    getLocaleTag,
    countUtils,
    fallbackPreciseCountingToSimple,
    PRESET_WPM_MIN,
    PRESET_WPM_MAX,
    log,
  } = options;

  const cronoState = getCronoState();
  const elapsed = cronoState && typeof cronoState.elapsed === 'number'
    ? cronoState.elapsed
    : 0;
  if (!(elapsed > 0)) {
    return { ok: false, guidanceKey: 'renderer.reading_test.alerts.result_invalid', code: 'ELAPSED_INVALID' };
  }

  const currentText = String(getCurrentText() || '');
  const settings = getSettingsSnapshot();
  const modoConteo = settings.modeConteo === 'simple' ? 'simple' : 'preciso';
  const countOptions = {
    modoConteo,
  };
  if (modoConteo === 'preciso') {
    const languageId = settings.language;
    countOptions.idioma = getLocaleTag(languageId);
  }
  let stats;
  try {
    stats = countUtils.contarTexto(currentText, countOptions);
  } catch (error) {
    if (!countUtils.isPreciseCountFailure(error)) throw error;
    if (typeof fallbackPreciseCountingToSimple !== 'function') {
      throw new Error('Reading-test Precise fallback owner unavailable');
    }
    const fallbackInfo = fallbackPreciseCountingToSimple({
      source: 'reading-test',
      code: error.code,
      stage: error.stage,
    });
    if (!fallbackInfo || fallbackInfo.ok !== true) {
      return {
        ok: false,
        guidanceKey: 'renderer.reading_test.alerts.result_invalid',
        code: 'PRECISE_FALLBACK_FAILED',
      };
    }
    stats = countUtils.contarTexto(currentText, { modoConteo: 'simple' });
  }
  const wordCount = stats && typeof stats.palabras === 'number' ? stats.palabras : 0;
  if (!(wordCount > 0)) {
    return { ok: false, guidanceKey: 'renderer.reading_test.alerts.result_invalid', code: 'WORD_COUNT_INVALID' };
  }

  const rawWpm = (wordCount / (elapsed / 1000)) * 60;
  if (!Number.isFinite(rawWpm)) {
    return { ok: false, guidanceKey: 'renderer.reading_test.alerts.result_invalid', code: 'WPM_INVALID' };
  }

  const roundedWpm = Math.round(rawWpm);
  const clampedWpm = Math.min(Math.max(roundedWpm, PRESET_WPM_MIN), PRESET_WPM_MAX);

  if (clampedWpm !== roundedWpm) {
    log.debug(
      'Reading-test WPM clamped to preset range:',
      { rawWpm, roundedWpm, clampedWpm, min: PRESET_WPM_MIN, max: PRESET_WPM_MAX }
    );
  }

  return {
    ok: true,
    wpm: clampedWpm,
    rawWpm,
    elapsed,
    wordCount,
    clamped: clampedWpm !== roundedWpm,
  };
}

function buildPrefilledPresetPayload(wpm, options = {}) {
  const {
    getSettingsSnapshot,
    settingsState,
  } = options;

  const settings = getSettingsSnapshot();
  const preferenceScopeId = settingsState.getPreferenceScope(settings.language);
  const userPresets = settings && settings.presetsByScope && Array.isArray(settings.presetsByScope[preferenceScopeId])
    ? settings.presetsByScope[preferenceScopeId]
    : [];

  let nextNumber = 1;
  for (const preset of userPresets) {
    const name = preset && typeof preset.name === 'string' ? preset.name.trim() : '';
    const match = /^Test\s+(\d+)$/i.exec(name);
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isFinite(n) && n >= nextNumber) {
      nextNumber = n + 1;
    }
  }

  const name = `Test ${nextNumber}`;
  const description = preferenceScopeId === 'en'
    ? `User tested speed (${name}).`
    : `Velocidad testeada del usuario (${name}).`;

  return {
    wpm,
    preset: {
      name,
      wpm,
      description,
    },
  };
}

function beginPresetStep(wpm, options = {}) {
  const {
    state,
    setStage,
    openPresetWindow,
    buildPrefilledPresetPayload,
    measuredWpm,
    emitNotice,
    clearSession,
    log,
  } = options;

  const selectedEntry = state.selectedEntry;
  setStage('preset');

  let presetWin = null;
  try {
    const payload = buildPrefilledPresetPayload(wpm);
    if (measuredWpm !== undefined) payload.readingTestMeasuredWpm = measuredWpm;
    presetWin = openPresetWindow(payload);
  } catch (error) {
    log.warn('Reading-test preset window open failed (ignored):', error);
    clearSession();
    emitNotice('renderer.reading_test.alerts.preset_unavailable', { type: 'error' });
    return;
  }
  if (!presetWin || presetWin.isDestroyed()) {
    log.warn('Reading-test preset window unavailable (ignored): openPresetWindow returned no live window.');
    clearSession();
    emitNotice('renderer.reading_test.alerts.preset_unavailable', { type: 'error' });
    return;
  }

  const onClosed = () => {
    try {
      presetWin.removeListener('closed', onClosed);
    } catch (error) {
      log.warn('Reading-test preset close listener detach failed (ignored):', error);
    }
    if (state.active && state.selectedEntry === selectedEntry) clearSession();
  };

  presetWin.on('closed', onClosed);
}

// =============================================================================
// Session completion
// =============================================================================

async function finishRunningSession(options = {}) {
  const {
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
    log,
  } = options;

  if (!state.active || state.stage !== 'running' || !state.selectedEntry) return;

  const selectedEntry = state.selectedEntry;
  let measurementAvailable = false;

  try {
    stopCrono();
    closeReadingWindows();

    const wpmInfo = computeCurrentWpm();
    if (!wpmInfo.ok) {
      clearSession();
      emitNotice(wpmInfo.guidanceKey, { type: 'error' });
      return;
    }
    measurementAvailable = true;

    setStage('result');
    const resultWindowInfo = await openResultWindow({
      measuredWpm: wpmInfo.rawWpm,
      elapsedMs: wpmInfo.elapsed,
      wordCount: wpmInfo.wordCount,
      ...(wpmInfo.clamped ? { adjustedPresetWpm: wpmInfo.wpm } : {}),
    });
    if (!state.active || state.selectedEntry !== selectedEntry) return;
    if (!resultWindowInfo.ok) {
      emitNotice('renderer.reading_test.alerts.result_unavailable', { type: 'warn' });
    }

    if (selectedEntry.hasValidQuestions) {
      setStage('questions');
      const questionsWindowInfo = await openQuestionsWindow(selectedEntry.questions);
      if (!state.active || state.selectedEntry !== selectedEntry) return;
      if (!questionsWindowInfo.ok) {
        emitNotice('renderer.reading_test.alerts.questions_unavailable', { type: 'warn' });
      }
    }

    beginPresetStep(wpmInfo.wpm, wpmInfo.clamped ? Math.round(wpmInfo.rawWpm) : undefined);
  } catch (error) {
    if (!state.active || state.selectedEntry !== selectedEntry) return;
    log.error('Reading-test session finish failed:', error);
    options.resetAndCloseActiveSession(
      selectedEntry,
      'Reading-test finish failure crono reset failed (ignored):'
    );
    emitNotice(measurementAvailable
      ? 'renderer.reading_test.alerts.finish_failed_after_measurement'
      : 'renderer.reading_test.alerts.finish_failed_before_measurement', { type: 'error' });
  }
}

// =============================================================================
// Session cancellation and external events
// =============================================================================

function resetAndCloseActiveSession(selectedEntry, resetWarningMessage, options = {}) {
  const {
    tryResetCrono,
    closeReadingWindows,
    clearSessionTextIfNeeded,
    clearSession,
  } = options;

  tryResetCrono(resetWarningMessage);
  closeReadingWindows();
  clearSessionTextIfNeeded(selectedEntry);
  clearSession();
}

function cancelActiveSession(noticeKey, notifyOptions = {}, options = {}) {
  const {
    state,
    resetAndCloseActiveSession,
    emitNotice,
  } = options;

  if (!isArmingOrRunningSession(state)) return;

  const selectedEntry = state.selectedEntry;

  resetAndCloseActiveSession(selectedEntry, 'Reading-test cancel crono reset failed (ignored):');

  if (noticeKey) {
    emitNotice(noticeKey, notifyOptions);
  }
}

function handleUnexpectedWindowClosed(flagName, options = {}) {
  const {
    state,
    runtimeFlags,
    cancelActiveSession,
  } = options;

  if (!isArmingOrRunningSession(state)) return;
  if (runtimeFlags[flagName]) {
    runtimeFlags[flagName] = false;
    return;
  }
  cancelActiveSession('renderer.reading_test.alerts.cancelled_window_closed', { type: 'warn' });
}

function handleFlotanteCommand(cmd, options = {}) {
  const {
    state,
    startArmedSession,
    cancelActiveSession,
    finishRunningSession,
    log,
  } = options;

  if (!isArmingOrRunningSession(state)) return false;
  if (!cmd || typeof cmd.cmd !== 'string') {
    log.warn(
      'Reading-test floating command ignored: payload missing a string cmd (ignored).'
    );
    return true;
  }

  if (state.stage === 'arming') {
    if (cmd.cmd === 'toggle') {
      startArmedSession();
      return true;
    }
    if (cmd.cmd === 'reset') {
      cancelActiveSession('renderer.reading_test.alerts.cancelled', { type: 'info', duration: 'short' });
      return true;
    }
    log.warn(
      'Reading-test floating command ignored during arming: unknown cmd (ignored):',
      cmd.cmd
    );
    return true;
  }

  if (cmd.cmd === 'toggle') {
    void finishRunningSession();
    return true;
  }

  if (cmd.cmd === 'reset') {
    if (state.selectedEntry?.sourceMode === 'pool') {
      cancelActiveSession('renderer.reading_test.alerts.cancelled_pool_used', { type: 'info', duration: 'long' });
    } else {
      cancelActiveSession('renderer.reading_test.alerts.cancelled', { type: 'info', duration: 'short' });
    }
    return true;
  }

  return false;
}

function handleEditorClosed(options = {}) {
  handleUnexpectedWindowClosed('suppressUnexpectedEditorClose', options);
}

function handleFlotanteClosed(options = {}) {
  handleUnexpectedWindowClosed('suppressUnexpectedFlotanteClose', options);
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  clearSessionTextIfNeeded,
  failArmingSession,
  continueArmingSession,
  startArmedSession,
  computeCurrentWpm,
  buildPrefilledPresetPayload,
  beginPresetStep,
  finishRunningSession,
  resetAndCloseActiveSession,
  cancelActiveSession,
  startPoolSession,
  startCurrentTextSession,
  handleFlotanteCommand,
  handleEditorClosed,
  handleFlotanteClosed,
};

// =============================================================================
// End of electron/reading_test_session_flow.js
// =============================================================================
