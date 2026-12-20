// public/js/current_text_runtime.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-window runtime for current-text display and derived results.
// Responsibilities:
// - Maintain renderer-local current text, derived stats, and presentation status.
// - Render the current-text preview and result values through configured collaborators.
// - Coordinate refresh requests with pending main-owned current-text processing.
// - Acknowledge the active request's settled or unavailable result through its resolver.
// - Keep pending and unavailable presentation distinct when derived work cannot settle.

(() => {
  // =============================================================================
  // Logger, dependencies, and DOM references
  // =============================================================================

  if (typeof window.getLogger !== 'function') {
    throw new Error('[current-text-runtime] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('current-text-runtime');
  const {
    obtenerSeparadoresDeNumeros,
    formatearNumero,
  } = window.FormatUtils || {};
  if (!obtenerSeparadoresDeNumeros || !formatearNumero) {
    throw new Error('[current-text-runtime] FormatUtils unavailable; cannot continue');
  }

  const {
    createEstimatedReadingDuration,
    getRoundedReadingSeconds,
  } = window.ReadingDurationUtils || {};
  if (!createEstimatedReadingDuration || !getRoundedReadingSeconds) {
    throw new Error('[current-text-runtime] ReadingDurationUtils unavailable; cannot continue');
  }

  const stopwatchTimeCore = window.StopwatchTimeCore || null;
  if (!stopwatchTimeCore || typeof stopwatchTimeCore.createStopwatchTimeUtils !== 'function') {
    throw new Error('[current-text-runtime] StopwatchTimeCore.createStopwatchTimeUtils unavailable; cannot continue');
  }
  const { getClockTimeParts } = stopwatchTimeCore.createStopwatchTimeUtils();

  const {
    tRenderer,
    renderLocalizedLabelWithInvariantValue,
  } = window.RendererI18n || {};
  if (!tRenderer || !renderLocalizedLabelWithInvariantValue) {
    throw new Error('[current-text-runtime] RendererI18n unavailable; cannot continue');
  }

  const resChars = document.getElementById('resChars');
  const resCharsNoSpace = document.getElementById('resCharsNoSpace');
  const resWords = document.getElementById('resWords');
  const resCharsLabel = document.getElementById('resCharsLabel');
  const resCharsNoSpaceLabel = document.getElementById('resCharsNoSpaceLabel');
  const resWordsLabel = document.getElementById('resWordsLabel');
  const resTime = document.getElementById('resTime');
  const selectorSection = document.querySelector('.selector-text');
  const resultsSection = document.querySelector('.results');

  // =============================================================================
  // Refresh kinds and shared state
  // =============================================================================

  const REFRESH_KIND_TIME_ONLY = 'time_only';
  const REFRESH_KIND_STATS_DISPLAY = 'stats_display';
  const REFRESH_KIND_FULL = 'full';

  let deps = null;
  let currentText = '';
  let currentCount = null;
  let countFailed = false;
  let countInputVersion = 0;
  let countContext = null;
  let resultsPresentationEligible = false;
  let renderAuthoritySequence = 0;
  let pendingSettle = null;
  let currentTextAppliedRequestId = 0;
  let latestAuthoritativeRequestIdSeen = 0;
  let degradedRequestId = 0;
  let standaloneDerivedDegraded = false;
  let standaloneFullRefreshPendingState = {
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
    reason: '',
  };
  let currentTextProcessingState = {
    active: false,
    requestId: 0,
    sinceEpochMs: null,
    source: '',
    action: '',
  };
  let deferredBootstrapSettleRequestId = 0;
  let terminalPresentationUnavailable = false;

  // =============================================================================
  // Dependency and state normalization
  // =============================================================================

  function configure(nextDeps = {}) {
    deps = {
      currentTextSelectorSection: null,
      resultsTimeMultiplier: null,
      countText: null,
      getCountContext: null,
      getDefaultCountLocaleTag: null,
      getLanguageId: null,
      getSettingsCache: null,
      getWpm: null,
      applyStandaloneFullRefreshPendingState: null,
      resolveCurrentTextProcessing: null,
      onCountChanged: null,
      reportTerminalPresentationFailure: null,
      ...nextDeps,
    };

    const {
      currentTextSelectorSection,
      resultsTimeMultiplier,
      countText,
      getCountContext,
      getDefaultCountLocaleTag,
      getLanguageId,
      getSettingsCache,
      getWpm,
      applyStandaloneFullRefreshPendingState,
      resolveCurrentTextProcessing,
      onCountChanged,
      reportTerminalPresentationFailure,
    } = deps;

    if (!currentTextSelectorSection
      || typeof currentTextSelectorSection.renderPreview !== 'function') {
      throw new Error('[current-text-runtime] currentTextSelectorSection dependency incomplete');
    }
    if (!resultsTimeMultiplier
      || typeof resultsTimeMultiplier.clearBaseReadingDuration !== 'function'
      || typeof resultsTimeMultiplier.setBaseReadingDuration !== 'function') {
      throw new Error('[current-text-runtime] resultsTimeMultiplier dependency incomplete');
    }
    if (typeof countText !== 'function') {
      throw new Error('[current-text-runtime] countText dependency missing');
    }
    if (typeof getCountContext !== 'function') {
      throw new Error('[current-text-runtime] getCountContext dependency missing');
    }
    if (typeof getDefaultCountLocaleTag !== 'function') {
      throw new Error('[current-text-runtime] getDefaultCountLocaleTag dependency missing');
    }
    if (typeof getLanguageId !== 'function') {
      throw new Error('[current-text-runtime] getLanguageId dependency missing');
    }
    if (typeof getSettingsCache !== 'function') {
      throw new Error('[current-text-runtime] getSettingsCache dependency missing');
    }
    if (typeof getWpm !== 'function') {
      throw new Error('[current-text-runtime] getWpm dependency missing');
    }
    if (typeof applyStandaloneFullRefreshPendingState !== 'function') {
      throw new Error('[current-text-runtime] applyStandaloneFullRefreshPendingState dependency missing');
    }
    if (typeof resolveCurrentTextProcessing !== 'function') {
      throw new Error('[current-text-runtime] resolveCurrentTextProcessing dependency missing');
    }
    if (typeof onCountChanged !== 'function' || typeof reportTerminalPresentationFailure !== 'function') {
      throw new Error('[current-text-runtime] count or failure reporting dependency missing');
    }
  }

  function requireDeps() {
    if (!deps) {
      throw new Error('[current-text-runtime] configure() must run before usage');
    }
    return deps;
  }

  function normalizePositiveInteger(rawValue) {
    const value = Number(rawValue);
    if (!Number.isInteger(value) || value < 1) return 0;
    return value;
  }

  function copyCurrentTextUpdatedPayload(rawPayload) {
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)
      || typeof rawPayload.text !== 'string') {
      throw new Error('[current-text-runtime] current-text-updated requires an object with string text');
    }
    if (rawPayload.requestId !== null
      && typeof rawPayload.requestId !== 'undefined'
      && (!Number.isSafeInteger(rawPayload.requestId) || rawPayload.requestId < 1)) {
      throw new Error('[current-text-runtime] current-text-updated requestId must be a positive safe integer when supplied');
    }
    return {
      text: rawPayload.text,
      requestId: rawPayload.requestId === null || typeof rawPayload.requestId === 'undefined'
        ? 0
        : rawPayload.requestId,
    };
  }

  function copyCurrentTextProcessingState(rawState) {
    if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)
      || typeof rawState.active !== 'boolean'
      || !Number.isSafeInteger(rawState.requestId) || rawState.requestId < 0
      || typeof rawState.source !== 'string'
      || typeof rawState.action !== 'string') {
      throw new Error('[current-text-runtime] current-text processing state is invalid');
    }
    if (rawState.active) {
      if (rawState.requestId < 1
        || !Number.isSafeInteger(rawState.sinceEpochMs)
        || rawState.sinceEpochMs < 1) {
        throw new Error('[current-text-runtime] active current-text processing state is invalid');
      }
    } else if (rawState.sinceEpochMs !== null || rawState.source || rawState.action) {
      throw new Error('[current-text-runtime] inactive current-text processing state is invalid');
    }
    return {
      active: rawState.active,
      requestId: rawState.requestId,
      sinceEpochMs: rawState.sinceEpochMs,
      source: rawState.source,
      action: rawState.action,
    };
  }

  function setCurrentTextInternal(nextText, { requestId = 0 } = {}) {
    if (typeof nextText !== 'string') {
      throw new Error('[current-text-runtime] current text must be a string');
    }
    const textChanged = nextText !== currentText;
    currentText = nextText;
    if (requestId > 0) {
      currentTextAppliedRequestId = requestId;
      latestAuthoritativeRequestIdSeen = Math.max(latestAuthoritativeRequestIdSeen, requestId);
    } else {
      currentTextAppliedRequestId = 0;
    }
    if (textChanged) {
      countInputVersion += 1;
      resultsPresentationEligible = false;
      updateCurrentCount(null);
    }
  }

  function armDeferredBootstrapSettle(requestId) {
    deferredBootstrapSettleRequestId = normalizePositiveInteger(requestId);
  }

  function clearDeferredBootstrapSettle({ requestId = 0, force = false } = {}) {
    if (deferredBootstrapSettleRequestId < 1) return false;
    const normalizedRequestId = normalizePositiveInteger(requestId);
    if (!force && normalizedRequestId > 0 && deferredBootstrapSettleRequestId !== normalizedRequestId) {
      return false;
    }
    deferredBootstrapSettleRequestId = 0;
    return true;
  }

  function isDeferredBootstrapSettleRequest(requestId) {
    return deferredBootstrapSettleRequestId > 0
      && deferredBootstrapSettleRequestId === normalizePositiveInteger(requestId);
  }

  function resetDerivedDegradedState() {
    degradedRequestId = 0;
    standaloneDerivedDegraded = false;
  }

  function normalizeStandaloneFullRefreshPendingState(rawState) {
    const state = rawState && typeof rawState === 'object' ? rawState : {};
    const ownerSequence = normalizePositiveInteger(state.ownerSequence);
    if (state.active !== true || ownerSequence < 1) {
      return {
        active: false,
        ownerSequence: 0,
        sinceEpochMs: null,
        reason: '',
      };
    }
    return {
      active: true,
      ownerSequence,
      sinceEpochMs: Number.isFinite(Number(state.sinceEpochMs)) && Number(state.sinceEpochMs) > 0
        ? Math.floor(Number(state.sinceEpochMs))
        : Date.now(),
      reason: typeof state.reason === 'string' ? state.reason.trim() : '',
    };
  }

  function getCountArgs() {
    const { getCountContext, getDefaultCountLocaleTag } = requireDeps();
    const context = getCountContext() || {};
    const modoConteo = context.modoConteo === 'simple' ? 'simple' : 'preciso';
    if (modoConteo === 'simple') return { modoConteo };
    return {
      modoConteo,
      idioma: typeof context.idioma === 'string' && context.idioma.trim()
        ? context.idioma.trim()
        : getDefaultCountLocaleTag(),
    };
  }

  function getCurrentCount() {
    return { stats: currentCount, inputVersion: countInputVersion, failed: countFailed };
  }

  function updateCurrentCount(stats, failed = false) {
    currentCount = stats;
    countFailed = failed;
    if (!terminalPresentationUnavailable) requireDeps().onCountChanged();
  }

  function syncCountContext() {
    const next = getCountArgs();
    const changed = countContext
      && (next.modoConteo !== countContext.modoConteo || next.idioma !== countContext.idioma);
    countContext = next;
    if (changed) {
      countInputVersion += 1;
      resultsPresentationEligible = false;
      updateCurrentCount(null);
    }
  }

  function bumpRenderAuthoritySequence() {
    renderAuthoritySequence += 1;
    return renderAuthoritySequence;
  }

  // =============================================================================
  // Rendering and display-state application
  // =============================================================================

  function renderPreview() {
    if (terminalPresentationUnavailable) return;
    const { currentTextSelectorSection } = requireDeps();
    currentTextSelectorSection.renderPreview(currentText, {
      emptyText: tRenderer('renderer.main.selector_empty'),
    });
  }

  function syncStatusClasses() {
    if (terminalPresentationUnavailable) return;
    const pending = currentTextProcessingState.active === true
      || standaloneFullRefreshPendingState.active === true;
    const degraded = !pending && (degradedRequestId > 0 || standaloneDerivedDegraded);
    [selectorSection, resultsSection].forEach((element) => {
      if (!element) return;
      element.classList.toggle('current-text-status--pending', pending);
      element.classList.toggle('current-text-status--degraded', degraded);
      element.setAttribute('aria-busy', pending ? 'true' : 'false');
    });
  }

  function renderTimeValue(valueText) {
    if (terminalPresentationUnavailable) return;
    if (!resTime) return;
    renderLocalizedLabelWithInvariantValue(resTime, {
      labelText: tRenderer('renderer.main.results.time_label'),
      valueText,
      valueDirection: 'ltr',
    });
  }

  function renderDerivedValuePlaceholders(valueKey) {
    resultsPresentationEligible = false;
    if (terminalPresentationUnavailable) return;
    const { resultsTimeMultiplier } = requireDeps();
    const valueText = tRenderer(valueKey);
    renderPreview();
    resultsTimeMultiplier.clearBaseReadingDuration();
    renderCountMetrics({ wordsText: valueText, charsText: valueText, charsNoSpaceText: valueText });
    renderTimeValue(valueText);
    syncStatusClasses();
  }

  function renderPendingDerivedValues() {
    renderDerivedValuePlaceholders('renderer.main.results.value_pending');
  }

  function renderDegradedDerivedValues() {
    renderDerivedValuePlaceholders('renderer.main.results.value_unavailable');
  }

  function applyStandaloneFullRefreshPendingState(rawState, { source = 'unknown' } = {}) {
    const { applyStandaloneFullRefreshPendingState: applyPendingState } = requireDeps();
    standaloneFullRefreshPendingState = normalizeStandaloneFullRefreshPendingState(rawState);
    try {
      syncStatusClasses();
    } finally {
      applyPendingState(standaloneFullRefreshPendingState, { source });
    }
  }

  function beginStandaloneFullRefreshPending(ownerSequence, reason) {
    standaloneDerivedDegraded = false;
    applyStandaloneFullRefreshPendingState({
      active: true,
      ownerSequence,
      sinceEpochMs: Date.now(),
      reason,
    }, {
      source: 'standalone_full_refresh_begin',
    });
  }

  function clearStandaloneFullRefreshPending({
    ownerSequence = 0,
    source = 'unknown',
    force = false,
  } = {}) {
    if (!standaloneFullRefreshPendingState.active) return false;
    if (!force && standaloneFullRefreshPendingState.ownerSequence !== normalizePositiveInteger(ownerSequence)) {
      return false;
    }
    applyStandaloneFullRefreshPendingState({
      active: false,
      ownerSequence: 0,
      sinceEpochMs: null,
      reason: '',
    }, { source });
    return true;
  }

  function formatInvariantEstimatedDuration(hours, minutes, seconds) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  function getReadingDurationDisplay(words, wpm) {
    const readingDuration = createEstimatedReadingDuration(words, wpm);
    if (readingDuration === null) {
      throw new Error('[current-text-runtime] estimated reading duration inputs invalid');
    }
    const estimatedSeconds = getRoundedReadingSeconds(readingDuration);
    if (estimatedSeconds === null) {
      throw new Error('[current-text-runtime] estimated reading duration unavailable');
    }
    const timeParts = getClockTimeParts(estimatedSeconds);
    if (timeParts === null) {
      throw new Error('[current-text-runtime] estimated reading duration clock conversion failed');
    }
    return {
      readingDuration,
      timeText: formatInvariantEstimatedDuration(timeParts.hours, timeParts.minutes, timeParts.seconds),
    };
  }

  function renderCountMetrics({ wordsText, charsText, charsNoSpaceText }) {
    if (resWordsLabel) resWordsLabel.textContent = tRenderer('renderer.main.results.words');
    if (resCharsLabel) resCharsLabel.textContent = tRenderer('renderer.main.results.chars');
    if (resCharsNoSpaceLabel) resCharsNoSpaceLabel.textContent = tRenderer('renderer.main.results.chars_no_space');
    if (resWords) resWords.textContent = wordsText;
    if (resChars) resChars.textContent = charsText;
    if (resCharsNoSpace) resCharsNoSpace.textContent = charsNoSpaceText;
  }

  function applyDisplayDerivedState(derived, { previewMode = 'always' } = {}) {
    if (terminalPresentationUnavailable) return;
    const { resultsTimeMultiplier } = requireDeps();
    if (previewMode === 'always' || (previewMode === 'empty-only' && currentText.length === 0)) {
      renderPreview();
    }
    renderCountMetrics(derived);
    renderTimeValue(derived.timeText);
    resultsTimeMultiplier.setBaseReadingDuration(derived.readingDuration);
    syncStatusClasses();
  }

  function applyStatsDisplayDerivedState(derivedState) {
    applyDisplayDerivedState(derivedState, {
      previewMode: 'empty-only',
    });
  }

  // =============================================================================
  // Derived-state builders
  // =============================================================================

  function buildDisplayDerivedState(stats) {
    const { getLanguageId, getSettingsCache, getWpm } = requireDeps();
    const settingsCache = getSettingsCache();
    const { separadorMiles, separadorDecimal } = obtenerSeparadoresDeNumeros(
      getLanguageId(),
      settingsCache
    );
    const charsText = formatearNumero(stats.conEspacios, separadorMiles, separadorDecimal);
    const charsNoSpaceText = formatearNumero(stats.sinEspacios, separadorMiles, separadorDecimal);
    const wordsText = formatearNumero(stats.palabras, separadorMiles, separadorDecimal);
    const readingDisplay = getReadingDurationDisplay(stats.palabras, getWpm());
    return {
      charsText,
      charsNoSpaceText,
      wordsText,
      readingDuration: readingDisplay.readingDuration,
      timeText: readingDisplay.timeText,
    };
  }

  function applyFullDerivedResults() {
    let stats;
    try {
      stats = requireDeps().countText(currentText, countContext);
    } catch (error) {
      updateCurrentCount(null, true);
      throw error;
    }
    updateCurrentCount(stats);
    const derivedState = buildDisplayDerivedState(stats);
    resetDerivedDegradedState();
    applyDisplayDerivedState(derivedState);
    resultsPresentationEligible = !terminalPresentationUnavailable;
  }

  function presentDegradedResults(initialError, context, isCurrent) {
    log.error(`Current-text ${context} failed:`, initialError);
    try {
      renderDegradedDerivedValues();
      return true;
    } catch (error) {
      log.error(`Current-text ${context} could not present unavailable results:`, error);
    }
    if (!isCurrent()) return false;
    try {
      window.Notify.alert('renderer.main.alerts.current_text_results_terminal');
    } catch (error) {
      log.error('Current-text terminal failure notice failed:', error);
    } finally {
      if (isCurrent()) requireDeps().reportTerminalPresentationFailure();
    }
    return false;
  }

  // =============================================================================
  // Pending authoritative-settle lifecycle
  // =============================================================================

  function isActivePendingRequest(requestId) {
    return currentTextProcessingState.active === true
      && requestId > 0
      && requestId === currentTextProcessingState.requestId;
  }

  function isCurrentPendingSettle(owner) {
    return pendingSettle === owner
      && isActivePendingRequest(owner.requestId)
      && currentTextAppliedRequestId === owner.requestId;
  }

  async function resolveCurrentTextProcessing(owner, ok) {
    const { resolveCurrentTextProcessing: resolver } = requireDeps();
    owner.resolutionSent = true;
    try {
      const result = await resolver({ requestId: owner.requestId, ok });
      if (!result || result.ok !== true) {
        log.error('Current-text processing resolve returned non-ok result:', result);
        return;
      }
    } catch (error) {
      log.error('Current-text processing resolve failed:', error);
      return;
    }
    if (!isCurrentPendingSettle(owner)) return;
    applyCurrentTextProcessingState({
      active: false,
      requestId: owner.requestId,
      sinceEpochMs: null,
      source: '',
      action: '',
    }, { source: 'resolve_response' });
  }

  function startPendingSettle(reason) {
    const requestId = currentTextProcessingState.requestId;
    if (!isActivePendingRequest(requestId) || isDeferredBootstrapSettleRequest(requestId)
      || currentTextAppliedRequestId !== requestId || pendingSettle?.requestId === requestId) {
      return;
    }
    if (!countContext) syncCountContext();
    const owner = {
      requestId,
      resolutionSent: false,
      followupKind: null,
      followupReason: '',
    };
    pendingSettle = owner;
    log.debug('Current-text pending settle started:', { requestId, reason });
    let ok = true;
    try {
      applyFullDerivedResults();
    } catch (error) {
      degradedRequestId = requestId;
      if (!presentDegradedResults(error, 'pending settle', () => isCurrentPendingSettle(owner))) return;
      ok = false;
    }
    void resolveCurrentTextProcessing(owner, ok);
  }

  function getRefreshKindPriority(kind) {
    if (kind === REFRESH_KIND_FULL) return 3;
    if (kind === REFRESH_KIND_STATS_DISPLAY) return 2;
    if (kind === REFRESH_KIND_TIME_ONLY) return 1;
    return 0;
  }

  function requestRefreshDuringProcessing(kind, reason) {
    const owner = pendingSettle;
    if (owner?.requestId !== currentTextProcessingState.requestId) {
      startPendingSettle(reason);
      return;
    }
    if (owner.resolutionSent && getRefreshKindPriority(kind) >= getRefreshKindPriority(owner.followupKind)) {
      owner.followupKind = kind;
      owner.followupReason = reason;
    }
  }

  function handOffPendingRefresh(owner) {
    if (!owner?.followupKind) return;
    const { followupKind, followupReason } = owner;
    try {
      if (followupKind === REFRESH_KIND_FULL) requestDerivedRefresh(followupReason);
      else if (followupKind === REFRESH_KIND_STATS_DISPLAY) requestStatsDisplayRefresh(followupReason);
      else if (followupKind === REFRESH_KIND_TIME_ONLY) requestTimeOnlyRefresh(followupReason);
    } catch (error) {
      log.error('Current-text processing follow-up after resolution failed:', error);
    }
  }

  function deferPartialRefreshWhenBusy(kind, reason) {
    if (currentTextProcessingState.active) {
      requestRefreshDuringProcessing(kind, reason);
      return true;
    }
    // The scheduled full pass will read the latest display and WPM settings.
    return standaloneFullRefreshPendingState.active;
  }

  function renderTimeOnlyFromCurrentStats() {
    if (terminalPresentationUnavailable) return;
    if (!resultsPresentationEligible || !currentCount) {
      log.warnOnce(
        'current_text_runtime.timeOnly.noStats',
        'WPM-only update requested without current text stats; time not updated.'
      );
      return;
    }
    const { getWpm, resultsTimeMultiplier } = requireDeps();
    const readingDisplay = getReadingDurationDisplay(currentCount.palabras, getWpm());
    renderTimeValue(readingDisplay.timeText);
    resultsTimeMultiplier.setBaseReadingDuration(readingDisplay.readingDuration);
  }

  function runStandaloneStatsDisplayRefresh(reason) {
    if (!resultsPresentationEligible || !currentCount) {
      log.warn(
        'Display-only refresh requested without current text stats; results not updated.'
      );
      return;
    }
    try {
      applyStatsDisplayDerivedState(buildDisplayDerivedState(currentCount));
    } catch (error) {
      log.error(`Current-text display-only refresh failed after ${reason}:`, error);
    }
  }

  // =============================================================================
  // Standalone derived-refresh lifecycle
  // =============================================================================

  function runStandaloneDerivedRefresh(
    reason,
    refreshSequence = bumpRenderAuthoritySequence(),
    { ownsStandalonePending = false } = {}
  ) {
    if (!countContext) syncCountContext();
    const inputVersion = countInputVersion;
    resultsPresentationEligible = false;
    let outcome = 'settled';
    try {
      applyFullDerivedResults();
    } catch (error) {
      standaloneDerivedDegraded = ownsStandalonePending;
      const isCurrent = () => refreshSequence === renderAuthoritySequence
        && !currentTextProcessingState.active
        && inputVersion === countInputVersion;
      if (!presentDegradedResults(error, `standalone derived refresh after ${reason}`, isCurrent)) return;
      outcome = 'failed';
    }
    if (!ownsStandalonePending) return;
    try {
      clearStandaloneFullRefreshPending({ ownerSequence: refreshSequence, source: `standalone_full_refresh_${outcome}` });
    } catch (error) {
      log.error('Current-text standalone refresh cleanup failed:', error);
    }
  }

  function scheduleStandaloneFullRefresh(reason, refreshSequence) {
    try {
      beginStandaloneFullRefreshPending(refreshSequence, reason);
      renderPendingDerivedValues();
    } catch (error) {
      log.error(`Current-text standalone full refresh setup failed after ${reason}:`, error);
      try {
        clearStandaloneFullRefreshPending({ ownerSequence: refreshSequence, source: 'standalone_full_refresh_setup_failed' });
      } catch (error) {
        log.error('Current-text standalone full refresh cleanup failed:', error);
      }
      return;
    }
    setTimeout(() => {
      if (refreshSequence !== renderAuthoritySequence) {
        clearStandaloneFullRefreshPending({ ownerSequence: refreshSequence, source: 'standalone_full_refresh_stale_before_start' });
        return;
      }
      if (currentTextProcessingState.active) {
        clearStandaloneFullRefreshPending({ ownerSequence: refreshSequence, source: 'standalone_full_refresh_merged_before_start' });
        return;
      }
      if (standaloneFullRefreshPendingState.ownerSequence !== refreshSequence) return;
      runStandaloneDerivedRefresh(reason, refreshSequence, { ownsStandalonePending: true });
    }, 0);
  }

  // =============================================================================
  // Public API
  // =============================================================================

  function setTerminalPresentationUnavailable() {
    terminalPresentationUnavailable = true;
  }

  function syncBootstrapState({ initialText, processingState } = {}) {
    const nextProcessingState = copyCurrentTextProcessingState(processingState);
    setCurrentTextInternal(initialText, {
      requestId: nextProcessingState.active ? nextProcessingState.requestId : 0,
    });
    bumpRenderAuthoritySequence();
    currentTextProcessingState = nextProcessingState;
    latestAuthoritativeRequestIdSeen = Math.max(latestAuthoritativeRequestIdSeen, nextProcessingState.requestId);
    if (nextProcessingState.active) {
      resetDerivedDegradedState();
      // Bootstrap may expose current text as pending before READY, but its derived settle is intentionally armed here and kicked off only after the startup unlock.
      armDeferredBootstrapSettle(nextProcessingState.requestId);
      renderPendingDerivedValues();
      return;
    }
    clearDeferredBootstrapSettle({ force: true });
    syncStatusClasses();
    runStandaloneDerivedRefresh('bootstrap');
  }

  function applyCurrentTextProcessingState(rawState, { source = 'unknown' } = {}) {
    const nextState = copyCurrentTextProcessingState(rawState);
    if (nextState.requestId < latestAuthoritativeRequestIdSeen) return false;
    const previousState = currentTextProcessingState;
    currentTextProcessingState = nextState;
    latestAuthoritativeRequestIdSeen = Math.max(latestAuthoritativeRequestIdSeen, nextState.requestId);
    if (!nextState.active) {
      const settled = pendingSettle?.requestId === nextState.requestId ? pendingSettle : null;
      pendingSettle = null;
      clearDeferredBootstrapSettle({ force: true });
      // Renderer still has to apply the accepted inactive state to the status UI.
      try {
        syncStatusClasses();
      } catch (error) {
        log.error('Current-text inactive status presentation failed:', error);
      }
      handOffPendingRefresh(settled);
      return true;
    }
    if (previousState.active && previousState.requestId === nextState.requestId) return true;
    pendingSettle = null;
    if (!isDeferredBootstrapSettleRequest(nextState.requestId)) clearDeferredBootstrapSettle({ force: true });
    bumpRenderAuthoritySequence();
    if (nextState.requestId !== currentTextAppliedRequestId) updateCurrentCount(null);
    resetDerivedDegradedState();
    clearStandaloneFullRefreshPending({
      force: true,
      source: `standalone_full_refresh_taken_over:${source}`,
    });
    renderPendingDerivedValues();
    startPendingSettle(`state:${source}`);
    return true;
  }

  function startDeferredBootstrapSettle() {
    const requestId = deferredBootstrapSettleRequestId;
    if (requestId < 1) return;
    if (!isActivePendingRequest(requestId) || currentTextAppliedRequestId !== requestId) {
      clearDeferredBootstrapSettle({ force: true });
      log.info('Startup current-text deferred bootstrap settle cancelled before kickoff.', {
        deferredRequestId: requestId,
        activeRequestId: currentTextProcessingState.requestId,
        currentTextAppliedRequestId,
      });
      return;
    }
    clearDeferredBootstrapSettle({ requestId });
    log.info('Startup current-text deferred bootstrap settle starting.', {
      requestId,
      textLength: currentText.length,
    });
    startPendingSettle('bootstrap');
  }

  function handleCurrentTextUpdated(payload) {
    const currentTextUpdate = copyCurrentTextUpdatedPayload(payload);
    const { requestId } = currentTextUpdate;
    if (requestId > 0 && requestId < latestAuthoritativeRequestIdSeen) {
      log.info('Stale current-text-updated payload ignored:', {
        requestId,
        latestAuthoritativeRequestIdSeen,
      });
      return;
    }

    if (requestId > 0 && currentTextAppliedRequestId === requestId && currentText === currentTextUpdate.text) return;
    setCurrentTextInternal(currentTextUpdate.text, { requestId });
    const refreshSequence = bumpRenderAuthoritySequence();

    if (isActivePendingRequest(requestId)) {
      resetDerivedDegradedState();
      clearStandaloneFullRefreshPending({
        force: true,
        source: 'standalone_full_refresh_taken_over:current_text_updated',
      });
      renderPendingDerivedValues();
      startPendingSettle('current_text_updated');
      return;
    }

    if (currentTextProcessingState.active) return;
    renderPreview();
    runStandaloneDerivedRefresh('current-text update', refreshSequence);
  }

  function requestDerivedRefresh(reason) {
    syncCountContext();
    if (currentTextProcessingState.active) {
      requestRefreshDuringProcessing(REFRESH_KIND_FULL, reason);
      return;
    }
    scheduleStandaloneFullRefresh(reason, bumpRenderAuthoritySequence());
  }

  function requestStatsDisplayRefresh(reason) {
    if (deferPartialRefreshWhenBusy(REFRESH_KIND_STATS_DISPLAY, reason)) {
      return;
    }
    runStandaloneStatsDisplayRefresh(reason);
  }

  function requestTimeOnlyRefresh(reason) {
    if (deferPartialRefreshWhenBusy(REFRESH_KIND_TIME_ONLY, reason)) {
      return;
    }
    renderTimeOnlyFromCurrentStats();
  }

  window.CurrentTextRuntime = {
    applyCurrentTextProcessingState,
    copyCurrentTextProcessingState,
    configure,
    getCurrentCount,
    handleCurrentTextUpdated,
    requestDerivedRefresh,
    requestStatsDisplayRefresh,
    requestTimeOnlyRefresh,
    setTerminalPresentationUnavailable,
    startDeferredBootstrapSettle,
    syncBootstrapState,
    syncCountContext,
  };
})();

// =============================================================================
// End of public/js/current_text_runtime.js
// =============================================================================
