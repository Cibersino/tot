// public/reading_test_result.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer script for the reading-test result window.
// Responsibilities:
// - Validate required renderer bridges before the window boots.
// - Resolve bootstrap settings and late init payloads through one render path.
// - Load renderer translations for the active window language.
// - Render the measured WPM summary and invariant numeric values.
// - Handle translation failure reporting and local closure when reporting is unavailable.

(() => {
  // =============================================================================
  // Renderer bridges / logger
  // =============================================================================
  let log = null;

  function failClosedResultBootstrap(error) {
    try {
      if (log && typeof log.error === 'function') {
        log.error('Reading-test result bootstrap failed; closing window:', error);
      }
    } finally {
      if (typeof window.close === 'function') window.close();
    }
    throw error;
  }

  if (typeof window.getLogger !== 'function') {
    failClosedResultBootstrap(new Error('[reading-test-result] window.getLogger unavailable; cannot continue'));
  }
  try {
    log = window.getLogger('reading-test-result');
  } catch (error) {
    failClosedResultBootstrap(error);
  }

  const resultApi = window.readingTestResultAPI || null;
  if (!resultApi) {
    failClosedResultBootstrap(new Error('[reading-test-result] readingTestResultAPI unavailable; cannot continue'));
  }
  let resultTerminal = false;
  if (typeof resultApi.onInitData !== 'function') {
    const error = new Error('[reading-test-result] readingTestResultAPI.onInitData unavailable or non-callable; cannot continue');
    log.error('Reading-test result bootstrap failed:', error);
    reportTerminalResultFailure('init-listener');
    throw error;
  }
  const i18nApi = window.RendererI18n || null;
  if (!i18nApi
    || typeof i18nApi.transitionRendererTranslations !== 'function'
    || typeof i18nApi.tRenderer !== 'function'
    || typeof i18nApi.msgRenderer !== 'function') {
    reportTerminalResultFailure('startup-api');
    throw new Error('[reading-test-result] RendererI18n unavailable; cannot continue');
  }
  const {
    transitionRendererTranslations,
    tRenderer,
    msgRenderer,
  } = i18nApi;

  const appConstants = window.AppConstants || null;
  if (!appConstants || typeof appConstants.DEFAULT_LANG !== 'string' || !appConstants.DEFAULT_LANG.trim()) {
    throw new Error('[reading-test-result] AppConstants.DEFAULT_LANG unavailable; cannot continue');
  }
  const formatUtils = window.FormatUtils || null;
  if (!formatUtils
    || typeof formatUtils.obtenerSeparadoresDeNumeros !== 'function'
    || typeof formatUtils.formatearNumero !== 'function') {
    failClosedResultBootstrap(new Error('[reading-test-result] FormatUtils unavailable; cannot continue'));
  }
  const { obtenerSeparadoresDeNumeros, formatearNumero } = formatUtils;

  if (typeof resultApi.onSettingsChanged !== 'function') {
    const error = new Error(
      '[reading-test-result] readingTestResultAPI.onSettingsChanged unavailable; required settings synchronization cannot be established'
    );
    log.error(
      'Reading-test result bootstrap failed: readingTestResultAPI.onSettingsChanged unavailable; required settings synchronization cannot be established.',
      error
    );
    reportTerminalResultFailure('settings-listener');
    throw error;
  }

  // =============================================================================
  // Bootstrap helpers / lifecycle wiring
  // =============================================================================
  document.addEventListener('DOMContentLoaded', initReadingTestResultWindow);

  function reportTerminalResultFailure(kind) {
    if (resultTerminal) return;
    resultTerminal = true;
    if (typeof resultApi.reportRendererTerminalFailure !== 'function') {
      log.warn('readingTestResultAPI.reportRendererTerminalFailure unavailable (ignored); closing failed renderer locally.');
      if (typeof window.close === 'function') window.close();
      return;
    }
    try {
      resultApi.reportRendererTerminalFailure({ kind });
    } catch (error) {
      log.warn('readingTestResultAPI.reportRendererTerminalFailure failed (ignored); closing failed renderer locally:', error);
      if (typeof window.close === 'function') window.close();
    }
  }

  // Keep the required DOM contract explicit so the window aborts early if the HTML shell drifts away from the renderer script expectations.
  function getRequiredElements() {
    const requiredElements = {
      title: document.getElementById('readingTestResultTitle'),
      status: document.getElementById('readingTestResultStatus'),
      wpmMetric: document.getElementById('readingTestResultWpmMetric'),
      presetAdjustment: document.getElementById('readingTestResultPresetAdjustment'),
      wpmLabel: document.getElementById('readingTestResultWpmLabel'),
      wpmValue: document.getElementById('readingTestResultWpmValue'),
      summary: document.getElementById('readingTestResultSummary'),
      elapsedMetric: document.getElementById('readingTestResultElapsedMetric'),
      elapsedLabel: document.getElementById('readingTestResultElapsedLabel'),
      elapsedValue: document.getElementById('readingTestResultElapsedValue'),
      wordsMetric: document.getElementById('readingTestResultWordsMetric'),
      wordsLabel: document.getElementById('readingTestResultWordsLabel'),
      wordsValue: document.getElementById('readingTestResultWordsValue'),
      summaryRegion: document.querySelector('.reading-test-result__meta'),
      btnContinue: document.getElementById('readingTestResultContinue'),
    };

    if (Object.values(requiredElements).some((element) => !element)) {
      log.error('Reading-test result window missing required DOM; script aborted.');
      if (typeof window.close === 'function') window.close();
      return null;
    }

    return requiredElements;
  }

  function initReadingTestResultWindow() {
    if (resultTerminal) return;
    const elements = getRequiredElements();
    if (!elements) return;

    // =============================================================================
    // Constants / shared state
    // =============================================================================
    const DEFAULT_LANG = appConstants.DEFAULT_LANG.trim();
    const state = {
      currentLanguage: DEFAULT_LANG,
      translationsLoadedFor: '',
      settingsCache: {},
      result: undefined,
    };
    // Chain UI updates so result data and bootstrap settings are applied in order.
    let uiSyncChain = Promise.resolve();
    // Summary metrics keep invariant values LTR even when the window language is RTL.
    let currentWindowLanguageDirection = null;

    // =============================================================================
    // Helpers
    // =============================================================================
    function normalizeLanguageId(language, fallback = DEFAULT_LANG) {
      const normalized = typeof language === 'string'
        ? language.trim()
        : '';
      return normalized || fallback;
    }

    async function transitionResultTranslations(language, settings) {
      const target = normalizeLanguageId(language || state.currentLanguage);
      const previousLanguage = state.currentLanguage;
      const previousSettings = state.settingsCache;
      const nextSettings = typeof settings === 'undefined'
        ? state.settingsCache
        : settings || {};
      await transitionRendererTranslations(target, {
        applyTranslations: async ({ language: appliedLanguage, restoring }) => {
          state.currentLanguage = restoring ? previousLanguage : appliedLanguage;
          state.settingsCache = restoring ? previousSettings : nextSettings;
          currentWindowLanguageDirection = document.documentElement.dataset.languageDirection;
          await renderUi();
        },
      });
      state.translationsLoadedFor = state.currentLanguage;
    }

    function reportResultI18nFailure(error, { startup = false } = {}) {
      const transition = error && error.rendererI18nTransition;
      if (!transition) {
        return;
      }
      if (!startup && transition && transition.hadEstablishedState && !transition.restorationFailed) {
        log.error('Reading-test result language transition failed; previous translation state remains authoritative:', error);
        return;
      }
      log.error('Reading-test result i18n failure requires window closure:', error);
      reportTerminalResultFailure(startup ? 'startup' : 'transition-restoration');
    }

    function applyPayloadState(payload) {
      const { measuredWpm, elapsedMs, wordCount, adjustedPresetWpm } = payload || {};
      if (!Number.isFinite(measuredWpm) || measuredWpm <= 0
        || !Number.isFinite(elapsedMs) || elapsedMs <= 0
        || !Number.isInteger(wordCount) || wordCount <= 0) {
        state.result = null;
        log.warn('Reading-test result payload has invalid metrics.');
        return;
      }
      state.result = { measuredWpm, elapsedMs, wordCount, adjustedPresetWpm };
    }

    function formatElapsedTime(ms) {
      const numericMs = Number(ms);
      const totalSeconds = Number.isFinite(numericMs) && numericMs > 0
        ? Math.floor(numericMs / 1000)
        : 0;
      const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
      const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
      const seconds = (totalSeconds % 60).toString().padStart(2, '0');
      return `${hours}:${minutes}:${seconds}`;
    }

    // RendererI18n owns the copy; this function only maps current state into DOM.
    async function renderUi() {
      document.title = tRenderer('renderer.reading_test.result.title');
      elements.title.textContent = tRenderer('renderer.reading_test.result.title');
      elements.wpmLabel.textContent = tRenderer('renderer.reading_test.result.measured_wpm');
      elements.summaryRegion.setAttribute('aria-label', tRenderer('renderer.reading_test.result.summary_aria'));
      elements.btnContinue.textContent = tRenderer('renderer.reading_test.result.continue_button');
      const result = state.result;
      if (!result) {
        elements.wpmMetric.hidden = true;
        elements.summaryRegion.hidden = true;
        elements.status.hidden = false;
        elements.status.textContent = tRenderer(result === undefined
          ? 'renderer.reading_test.result.pending'
          : 'renderer.reading_test.result.invalid');
        elements.wpmValue.textContent = '';
        elements.elapsedValue.textContent = '';
        elements.wordsValue.textContent = '';
        elements.presetAdjustment.textContent = '';
        elements.presetAdjustment.hidden = true;
        return;
      }

      const { separadorMiles, separadorDecimal } = await obtenerSeparadoresDeNumeros(
        state.currentLanguage || DEFAULT_LANG,
        state.settingsCache
      );
      if (resultTerminal) return;
      const formatInteger = (value) => formatearNumero(Math.round(value), separadorMiles, separadorDecimal);
      const metricDirection = currentWindowLanguageDirection === 'rtl' ? 'rtl' : 'ltr';
      elements.wpmValue.textContent = formatInteger(result.measuredWpm);
      elements.elapsedMetric.dir = metricDirection;
      elements.wordsMetric.dir = metricDirection;
      elements.elapsedLabel.textContent = `${tRenderer('renderer.reading_test.result.elapsed_time')}: `;
      elements.wordsLabel.textContent = `${tRenderer('renderer.reading_test.result.word_count')}: `;
      elements.elapsedValue.textContent = formatElapsedTime(result.elapsedMs);
      elements.wordsValue.textContent = formatInteger(result.wordCount);
      const adjusted = Number.isInteger(result.adjustedPresetWpm) && result.adjustedPresetWpm > 0
        && result.adjustedPresetWpm !== Math.round(result.measuredWpm);
      elements.presetAdjustment.textContent = adjusted
        ? msgRenderer('renderer.reading_test.result.preset_adjustment', { presetWpm: formatInteger(result.adjustedPresetWpm) })
        : '';
      elements.presetAdjustment.hidden = !adjusted;
      elements.status.textContent = '';
      elements.status.hidden = true;
      elements.wpmMetric.hidden = false;
      elements.summaryRegion.hidden = false;
    }

    // Every state-changing entrypoint funnels through this queue so translation readiness and DOM rendering observe the same ordering.
    function enqueueUiSync(updateFn) {
      const runUpdate = async () => {
        // Window closure can be asynchronous. Do not admit queued semantic work after the terminal state is recorded.
        if (resultTerminal) return;
        const transitionRequest = await updateFn();
        if (transitionRequest === false) return;
        await transitionResultTranslations(
          transitionRequest && transitionRequest.language,
          transitionRequest && transitionRequest.settings
        );
      };
      uiSyncChain = uiSyncChain.then(runUpdate, runUpdate);
      return uiSyncChain;
    }

    // =============================================================================
    // Event handlers / bootstrap updates
    // =============================================================================
    // Keep event-driven updates and bootstrap settings on the same queued render path so translation loading and DOM writes stay serialized.
    function handleInitData(payload) {
      if (resultTerminal) return;
      enqueueUiSync(async () => {
        applyPayloadState(payload);
      }).then(() => {
        if (resultTerminal) return;
        elements.btnContinue.focus({ preventScroll: true });
      }).catch((error) => {
        log.error('Reading-test result init failed:', error);
        reportResultI18nFailure(error, { startup: !state.translationsLoadedFor });
      });
    }

    function loadInitialSettings() {
      enqueueUiSync(async () => {
        let nextSettings;
        if (typeof resultApi.getSettings !== 'function') {
          log.error('BOOTSTRAP: readingTestResultAPI.getSettings unavailable; required settings aggregate cannot be established.');
          reportTerminalResultFailure('settings-bootstrap');
          return false;
        } else {
          try {
            nextSettings = await resultApi.getSettings();
            if (!nextSettings || typeof nextSettings !== 'object' || Array.isArray(nextSettings)) {
              throw new Error('readingTestResultAPI.getSettings returned an invalid required settings aggregate');
            }
          } catch (error) {
            log.error('BOOTSTRAP: Reading-test result required settings aggregate unavailable:', error);
            reportTerminalResultFailure('settings-bootstrap');
            return false;
          }
        }
        return {
          language: normalizeLanguageId(nextSettings.language),
          settings: nextSettings,
        };
      }).catch((error) => {
        log.error('BOOTSTRAP: Reading-test result initial render failed:', error);
        reportResultI18nFailure(error, { startup: !state.translationsLoadedFor });
      });
    }

    function handleSettingsChanged(settings) {
      if (resultTerminal) return;
      enqueueUiSync(async () => {
        const nextSettings = settings || {};
        const nextLanguage = normalizeLanguageId(nextSettings.language);
        const languageChanged = nextLanguage !== state.currentLanguage;
        const needsTranslationRetry = state.translationsLoadedFor !== nextLanguage;
        if (!languageChanged && !needsTranslationRetry) {
          state.settingsCache = nextSettings;
          return false;
        }
        return { language: nextLanguage, settings: nextSettings };
      }).catch((error) => {
        reportResultI18nFailure(error);
      });
    }

    // =============================================================================
    // UI and bridge wiring
    // =============================================================================
    elements.btnContinue.addEventListener('click', () => {
      window.close();
    });

    loadInitialSettings();

    try {
      resultApi.onInitData(handleInitData);
    } catch (error) {
      log.error('Reading-test result bootstrap failed while registering readingTestResultAPI.onInitData:', error);
      reportTerminalResultFailure('init-listener');
      return;
    }

    try {
      resultApi.onSettingsChanged(handleSettingsChanged);
    } catch (error) {
      log.error('Reading-test result bootstrap failed while registering readingTestResultAPI.onSettingsChanged:', error);
      reportTerminalResultFailure('settings-listener');
      return;
    }
  }
})();

// =============================================================================
// End of public/reading_test_result.js
// =============================================================================
