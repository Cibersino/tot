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

  const REFRESH_KIND_NONE = 'none';
  const REFRESH_KIND_TIME_ONLY = 'time_only';
  const REFRESH_KIND_STATS_DISPLAY = 'stats_display';
  const REFRESH_KIND_FULL = 'full';

  let deps = null;
  let currentText = '';
  let currentTextStats = null;
  let derivedConfigVersion = 0;
  let renderAuthoritySequence = 0;
  let pendingSettleInFlight = false;
  let pendingSettleRerunRequested = false;
  let currentTextAppliedRequestId = 0;
  let latestAuthoritativeRequestIdSeen = 0;
  let degradedRequestId = 0;
  let standaloneDerivedDegraded = false;
  let standaloneDerivedRefreshInFlight = false;
  let standaloneDerivedRefreshSequence = 0;
  let standaloneFullRefreshPendingState = {
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
    reason: '',
  };
  let queuedStandaloneFollowupKind = 'none';
  let queuedStandaloneFollowupReason = '';
  let queuedStandaloneFollowupOwnerSequence = 0;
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

  function createEmptyStats() {
    return {
      conEspacios: 0,
      sinEspacios: 0,
      palabras: 0,
    };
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
    currentText = nextText;
    if (requestId > 0) {
      currentTextAppliedRequestId = requestId;
      latestAuthoritativeRequestIdSeen = Math.max(latestAuthoritativeRequestIdSeen, requestId);
    } else {
      currentTextAppliedRequestId = 0;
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

  function bumpRenderAuthoritySequence() {
    renderAuthoritySequence += 1;
    return renderAuthoritySequence;
  }

  function getRefreshKindPriority(kind) {
    if (kind === REFRESH_KIND_FULL) return 3;
    if (kind === REFRESH_KIND_STATS_DISPLAY) return 2;
    if (kind === REFRESH_KIND_TIME_ONLY) return 1;
    return 0;
  }

  // =============================================================================
  // Refresh coordination
  // =============================================================================

  function mergeRefreshKind(currentKind, nextKind) {
    return getRefreshKindPriority(nextKind) > getRefreshKindPriority(currentKind)
      ? nextKind
      : currentKind;
  }

  function clearQueuedStandaloneFollowup() {
    queuedStandaloneFollowupKind = REFRESH_KIND_NONE;
    queuedStandaloneFollowupReason = '';
    queuedStandaloneFollowupOwnerSequence = 0;
  }

  function clearQueuedStandaloneFollowupForOwner(ownerSequence) {
    const normalizedOwnerSequence = normalizePositiveInteger(ownerSequence);
    if (normalizedOwnerSequence < 1) return;
    if (queuedStandaloneFollowupOwnerSequence !== normalizedOwnerSequence) return;
    clearQueuedStandaloneFollowup();
  }

  function queueStandaloneFollowup(kind, reason, ownerSequence) {
    const normalizedOwnerSequence = normalizePositiveInteger(ownerSequence);
    if (normalizedOwnerSequence < 1) {
      log.error('Standalone follow-up queue requested without an active owner sequence.');
      return;
    }
    if (queuedStandaloneFollowupOwnerSequence !== normalizedOwnerSequence) {
      queuedStandaloneFollowupKind = kind;
      queuedStandaloneFollowupReason = typeof reason === 'string' ? reason : '';
      queuedStandaloneFollowupOwnerSequence = normalizedOwnerSequence;
      return;
    }
    const mergedKind = mergeRefreshKind(queuedStandaloneFollowupKind, kind);
    if (mergedKind !== queuedStandaloneFollowupKind) {
      queuedStandaloneFollowupKind = mergedKind;
      queuedStandaloneFollowupReason = reason;
      return;
    }
    if (mergedKind === kind && typeof reason === 'string' && reason) {
      queuedStandaloneFollowupReason = reason;
    }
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
    currentTextStats = null;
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
    syncStatusClasses();
    applyPendingState(standaloneFullRefreshPendingState, { source });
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

  function releaseStandaloneRefreshOwner(ownerSequence, source) {
    clearStandaloneFullRefreshPending({
      ownerSequence,
      source,
    });
    clearQueuedStandaloneFollowupForOwner(ownerSequence);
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

  function applyDisplayDerivedState(derivedState, {
    previewMode = 'always',
    persistStats = false,
  } = {}) {
    const derived = derivedState && typeof derivedState === 'object' ? derivedState : {};
    const stats = derived.stats || createEmptyStats();
    if (persistStats) {
      currentTextStats = stats;
    }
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

  function applySettledDerivedState(derivedState) {
    resetDerivedDegradedState();
    applyDisplayDerivedState(derivedState, {
      previewMode: 'always',
      persistStats: true,
    });
  }

  function applyStatsDisplayDerivedState(derivedState) {
    applyDisplayDerivedState(derivedState, {
      previewMode: 'empty-only',
      persistStats: false,
    });
  }

  // =============================================================================
  // Derived-state builders
  // =============================================================================

  async function buildDisplayDerivedStateFromNormalizedStats(stats) {
    const { getLanguageId, getSettingsCache, getWpm } = requireDeps();
    const settingsCache = getSettingsCache();
    const { separadorMiles, separadorDecimal } = await obtenerSeparadoresDeNumeros(
      getLanguageId(),
      settingsCache
    );
    const charsText = formatearNumero(stats.conEspacios, separadorMiles, separadorDecimal);
    const charsNoSpaceText = formatearNumero(stats.sinEspacios, separadorMiles, separadorDecimal);
    const wordsText = formatearNumero(stats.palabras, separadorMiles, separadorDecimal);
    const readingDisplay = getReadingDurationDisplay(stats.palabras, getWpm());
    return {
      stats,
      charsText,
      charsNoSpaceText,
      wordsText,
      readingDuration: readingDisplay.readingDuration,
      timeText: readingDisplay.timeText,
    };
  }

  async function buildSettledDerivedState() {
    const countArgs = getCountArgs();
    const { countText } = requireDeps();
    const stats = countText(currentText, countArgs);
    return buildDisplayDerivedStateFromNormalizedStats(stats);
  }

  async function buildDisplayDerivedStateFromStats(stats) {
    const normalizedStats = stats && typeof stats === 'object' ? stats : createEmptyStats();
    return buildDisplayDerivedStateFromNormalizedStats(normalizedStats);
  }

  // =============================================================================
  // Pending authoritative-settle lifecycle
  // =============================================================================

  function isActivePendingRequest(requestId) {
    return currentTextProcessingState.active === true
      && requestId > 0
      && requestId === currentTextProcessingState.requestId;
  }

  function applyLocalResolvedProcessingState(requestId) {
    if (!isActivePendingRequest(requestId)) return;
    currentTextProcessingState = {
      active: false,
      requestId: currentTextProcessingState.requestId,
      sinceEpochMs: null,
      source: '',
      action: '',
    };
    syncStatusClasses();
  }

  async function resolveCurrentTextProcessing(requestId, ok) {
    const { resolveCurrentTextProcessing: resolver } = requireDeps();
    try {
      const result = await resolver({
        requestId,
        ok,
      });
      if (!result || result.ok !== true) {
        log.error('Current-text processing resolve returned non-ok result:', result);
        return false;
      }
      applyLocalResolvedProcessingState(requestId);
      return true;
    } catch (error) {
      log.error('Current-text processing resolve failed:', error);
      return false;
    }
  }

  async function runPendingSettleLoop(requestId, reason) {
    pendingSettleInFlight = true;
    log.debug('Current-text pending settle loop started:', { requestId, reason });
    try {
      while (isActivePendingRequest(requestId)) {
        const settleConfigVersion = derivedConfigVersion;
        pendingSettleRerunRequested = false;
        try {
          const derivedState = await buildSettledDerivedState();
          if (!isActivePendingRequest(requestId)) {
            return;
          }
          if (settleConfigVersion !== derivedConfigVersion || pendingSettleRerunRequested) {
            continue;
          }
          applySettledDerivedState(derivedState);
          if (!isActivePendingRequest(requestId)) {
            return;
          }
          if (settleConfigVersion !== derivedConfigVersion || pendingSettleRerunRequested) {
            continue;
          }
          await resolveCurrentTextProcessing(requestId, true);
          return;
        } catch (error) {
          if (!isActivePendingRequest(requestId)) {
            return;
          }
          log.error('Current-text pending settle failed:', error);
          degradedRequestId = requestId;
          renderDegradedDerivedValues();
          await resolveCurrentTextProcessing(requestId, false);
          return;
        }
      }
    } finally {
      pendingSettleInFlight = false;
      if (currentTextProcessingState.active && currentTextProcessingState.requestId !== requestId) {
        schedulePendingSettle(`followup:${reason}`);
      }
    }
  }

  function schedulePendingSettle(reason) {
    const requestId = currentTextProcessingState.requestId;
    if (!isActivePendingRequest(requestId)) return;
    if (isDeferredBootstrapSettleRequest(requestId)) {
      return;
    }
    if (currentTextAppliedRequestId !== requestId) {
      return;
    }
    if (pendingSettleInFlight) {
      pendingSettleRerunRequested = true;
      return;
    }
    void runPendingSettleLoop(requestId, reason);
  }

  function mergeDerivedRefreshIntoPendingSettle(reason) {
    derivedConfigVersion += 1;
    schedulePendingSettle(`merge:${reason}`);
  }

  function deferDerivedRefreshWhenBusy(kind, reason) {
    if (currentTextProcessingState.active) {
      mergeDerivedRefreshIntoPendingSettle(reason);
      return true;
    }
    if (standaloneFullRefreshPendingState.active) {
      queueStandaloneFollowup(
        kind,
        reason,
        standaloneFullRefreshPendingState.ownerSequence
      );
      return true;
    }
    if (standaloneDerivedRefreshInFlight) {
      queueStandaloneFollowup(kind, reason, standaloneDerivedRefreshSequence);
      return true;
    }
    return false;
  }

  function renderTimeOnlyFromCurrentStats() {
    if (terminalPresentationUnavailable) return;
    if (!currentTextStats) {
      log.warnOnce(
        'current_text_runtime.timeOnly.noStats',
        'WPM-only update requested without current text stats; time not updated.'
      );
      return;
    }
    const { getWpm, resultsTimeMultiplier } = requireDeps();
    const readingDisplay = getReadingDurationDisplay(currentTextStats.palabras, getWpm());
    renderTimeValue(readingDisplay.timeText);
    resultsTimeMultiplier.setBaseReadingDuration(readingDisplay.readingDuration);
  }

  function runStandaloneStatsDisplayRefresh(reason, refreshSequence = bumpRenderAuthoritySequence()) {
    if (!currentTextStats) {
      log.warn(
        'Display-only refresh requested without current text stats; results not updated.'
      );
      return;
    }
    void buildDisplayDerivedStateFromStats(currentTextStats)
      .then((derivedState) => {
        if (refreshSequence !== renderAuthoritySequence || currentTextProcessingState.active) {
          return;
        }
        applyStatsDisplayDerivedState(derivedState);
      })
      .catch((error) => {
        if (refreshSequence !== renderAuthoritySequence || currentTextProcessingState.active) {
          return;
        }
        log.error(`Current-text display-only refresh failed after ${reason}:`, error);
      });
  }

  // =============================================================================
  // Standalone derived-refresh lifecycle
  // =============================================================================

  function runQueuedStandaloneFollowup(refreshSequence) {
    if (refreshSequence !== renderAuthoritySequence || currentTextProcessingState.active) {
      clearQueuedStandaloneFollowupForOwner(refreshSequence);
      return;
    }
    if (queuedStandaloneFollowupOwnerSequence !== refreshSequence) {
      clearQueuedStandaloneFollowup();
      return;
    }
    const followupKind = queuedStandaloneFollowupKind;
    const followupReason = queuedStandaloneFollowupReason;
    clearQueuedStandaloneFollowup();
    if (followupKind === REFRESH_KIND_TIME_ONLY) {
      renderTimeOnlyFromCurrentStats();
      return;
    }
    if (followupKind === REFRESH_KIND_STATS_DISPLAY) {
      runStandaloneStatsDisplayRefresh(followupReason || 'standalone followup');
    }
  }

  function runStandaloneDerivedRefresh(
    reason,
    refreshSequence = bumpRenderAuthoritySequence(),
    { ownsStandalonePending = false } = {}
  ) {
    standaloneDerivedRefreshInFlight = true;
    standaloneDerivedRefreshSequence = refreshSequence;
    void buildSettledDerivedState()
      .then((derivedState) => {
        if (refreshSequence !== renderAuthoritySequence) {
          releaseStandaloneRefreshOwner(refreshSequence, 'standalone_full_refresh_superseded');
          log.info('Stale standalone current-text derived refresh ignored:', {
            reason,
            refreshSequence,
            renderAuthoritySequence,
          });
          return;
        }
        if (currentTextProcessingState.active) {
          releaseStandaloneRefreshOwner(refreshSequence, 'standalone_full_refresh_taken_over');
          return;
        }
        applySettledDerivedState(derivedState);
        if (ownsStandalonePending) {
          clearStandaloneFullRefreshPending({
            ownerSequence: refreshSequence,
            source: 'standalone_full_refresh_settled',
          });
        }
        runQueuedStandaloneFollowup(refreshSequence);
      })
      .catch((error) => {
        if (refreshSequence !== renderAuthoritySequence || currentTextProcessingState.active) {
          releaseStandaloneRefreshOwner(refreshSequence, 'standalone_full_refresh_abandoned');
          return;
        }
        clearQueuedStandaloneFollowupForOwner(refreshSequence);
        standaloneDerivedDegraded = ownsStandalonePending;
        renderDegradedDerivedValues();
        if (ownsStandalonePending) {
          clearStandaloneFullRefreshPending({
            ownerSequence: refreshSequence,
            source: 'standalone_full_refresh_failed',
          });
        }
        log.error(`Current-text standalone derived refresh failed after ${reason}:`, error);
      })
      .finally(() => {
        if (standaloneDerivedRefreshSequence === refreshSequence) {
          standaloneDerivedRefreshSequence = 0;
          standaloneDerivedRefreshInFlight = false;
        }
      });
  }

  function scheduleStandaloneFullRefresh(reason, refreshSequence) {
    beginStandaloneFullRefreshPending(refreshSequence, reason);
    renderPendingDerivedValues();
    setTimeout(() => {
      if (refreshSequence !== renderAuthoritySequence) {
        releaseStandaloneRefreshOwner(refreshSequence, 'standalone_full_refresh_stale_before_start');
        return;
      }
      if (currentTextProcessingState.active) {
        releaseStandaloneRefreshOwner(refreshSequence, 'standalone_full_refresh_merged_before_start');
        return;
      }
      if (standaloneFullRefreshPendingState.ownerSequence !== refreshSequence) {
        clearQueuedStandaloneFollowupForOwner(refreshSequence);
        return;
      }
      runStandaloneDerivedRefresh(reason, refreshSequence, { ownsStandalonePending: true });
    }, 0);
  }

  // =============================================================================
  // Public API
  // =============================================================================

  function getCurrentText() {
    return currentText;
  }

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
    if (nextProcessingState.active) {
      resetDerivedDegradedState();
      clearQueuedStandaloneFollowup();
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
    currentTextProcessingState = nextState;
    if (!nextState.active) {
      clearDeferredBootstrapSettle({ force: true });
    } else if (
      deferredBootstrapSettleRequestId > 0
      && deferredBootstrapSettleRequestId !== nextState.requestId
    ) {
      clearDeferredBootstrapSettle({ force: true });
    }
    if (nextState.active) {
      bumpRenderAuthoritySequence();
      resetDerivedDegradedState();
      clearStandaloneFullRefreshPending({
        force: true,
        source: `standalone_full_refresh_taken_over:${source}`,
      });
      clearQueuedStandaloneFollowup();
      renderPendingDerivedValues();
      schedulePendingSettle(`state:${source}`);
      return;
    }
    syncStatusClasses();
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
    schedulePendingSettle('bootstrap');
  }

  function handleCurrentTextUpdated(payload, { onAuthoritativeTextChanged = null } = {}) {
    const currentTextUpdate = copyCurrentTextUpdatedPayload(payload);
    const { requestId } = currentTextUpdate;
    if (requestId > 0 && requestId < latestAuthoritativeRequestIdSeen) {
      log.info('Stale current-text-updated payload ignored:', {
        requestId,
        latestAuthoritativeRequestIdSeen,
      });
      return;
    }

    const previousText = currentText;
    setCurrentTextInternal(currentTextUpdate.text, { requestId });
    const refreshSequence = bumpRenderAuthoritySequence();
    if (typeof onAuthoritativeTextChanged === 'function' && previousText !== currentText) {
      onAuthoritativeTextChanged(previousText, currentText);
    }

    if (isActivePendingRequest(requestId)) {
      resetDerivedDegradedState();
      clearStandaloneFullRefreshPending({
        force: true,
        source: 'standalone_full_refresh_taken_over:current_text_updated',
      });
      clearQueuedStandaloneFollowup();
      renderPendingDerivedValues();
      schedulePendingSettle('current_text_updated');
      return;
    }

    renderPreview();
    runStandaloneDerivedRefresh('current-text update', refreshSequence);
  }

  function requestDerivedRefresh(reason) {
    derivedConfigVersion += 1;
    const refreshSequence = bumpRenderAuthoritySequence();
    if (currentTextProcessingState.active) {
      schedulePendingSettle(`merge:${reason}`);
      return;
    }
    scheduleStandaloneFullRefresh(reason, refreshSequence);
  }

  function requestStatsDisplayRefresh(reason) {
    if (deferDerivedRefreshWhenBusy(REFRESH_KIND_STATS_DISPLAY, reason)) {
      return;
    }
    runStandaloneStatsDisplayRefresh(reason);
  }

  function requestTimeOnlyRefresh(reason) {
    if (deferDerivedRefreshWhenBusy(REFRESH_KIND_TIME_ONLY, reason)) {
      return;
    }
    bumpRenderAuthoritySequence();
    renderTimeOnlyFromCurrentStats();
  }

  window.CurrentTextRuntime = {
    applyCurrentTextProcessingState,
    copyCurrentTextProcessingState,
    configure,
    getCurrentText,
    handleCurrentTextUpdated,
    requestDerivedRefresh,
    requestStatsDisplayRefresh,
    requestTimeOnlyRefresh,
    setTerminalPresentationUnavailable,
    startDeferredBootstrapSettle,
    syncBootstrapState,
  };
})();

// =============================================================================
// End of public/js/current_text_runtime.js
// =============================================================================
