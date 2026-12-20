// public/js/text_extraction_ocr_disconnect.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Own the main-window Google OCR disconnect action flow.
// - Keep renderer.js limited to wiring and shared app-level helpers.
// - Request the main-process disconnect IPC and surface user feedback.

(() => {
  // =============================================================================
  // Logger bootstrap
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[text-extraction-ocr-disconnect] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('text-extraction-ocr-disconnect');
  // =============================================================================
  // Shared state
  // =============================================================================
  let deps = null;

  function configure({
    getOptionalElectronMethod = null,
    ocrConnectionFlow = null,
    isTerminationAttempt = () => false,
  } = {}) {
    deps = {
      getOptionalElectronMethod,
      ocrConnectionFlow,
      isTerminationAttempt,
    };
  }

  // =============================================================================
  // Helpers
  // =============================================================================
  function requireConfiguredDeps() {
    if (!deps) {
      throw new Error('[text-extraction-ocr-disconnect] configure() must run before using the disconnect flow');
    }
    return deps;
  }

  function getDisconnectMethod() {
    const { getOptionalElectronMethod } = requireConfiguredDeps();
    if (typeof getOptionalElectronMethod !== 'function') {
      throw new Error('[text-extraction-ocr-disconnect] getOptionalElectronMethod dependency missing');
    }

    return getOptionalElectronMethod('disconnectTextExtractionOcr', {
      unavailableMessage: 'disconnectTextExtractionOcr unavailable; OCR disconnect action skipped.'
    });
  }

  // =============================================================================
  // Public entrypoint
  // =============================================================================
  async function startFromPreferencesMenu() {
    const ocrConnectionFlow = deps && deps.ocrConnectionFlow;
    if (!ocrConnectionFlow || typeof ocrConnectionFlow.runDisconnectFlow !== 'function') {
      log.error('OCR connection flow unavailable; disconnect action blocked.');
      if (!(deps && deps.isTerminationAttempt())) window.Notify.alert('renderer.text_extraction.alerts.ocr.disconnect_failed');
      return;
    }
    const result = await ocrConnectionFlow.runDisconnectFlow(disconnect);
    if (result && result.code === 'ocr_operation_in_progress') {
      if (!deps.isTerminationAttempt()) window.Notify.toast('renderer.text_extraction.alerts.ocr.operation_in_progress', { duration: 'long' });
    }
  }

  async function disconnect() {
    const failureAlertKey = 'renderer.text_extraction.alerts.ocr.disconnect_failed';
    const unknownAlertKey = 'renderer.text_extraction.alerts.ocr.disconnect_outcome_unknown';

    let disconnectTextExtractionOcr = null;
    try {
      disconnectTextExtractionOcr = getDisconnectMethod();
    } catch (error) {
      log.error('Error resolving disconnectTextExtractionOcr bridge:', error);
      if (!(deps && deps.isTerminationAttempt())) window.Notify.alert(failureAlertKey);
      return;
    }

    if (!disconnectTextExtractionOcr) {
      if (!(deps && deps.isTerminationAttempt())) window.Notify.alert(failureAlertKey);
      return;
    }

    let result = null;
    try {
      result = await disconnectTextExtractionOcr({
        source: 'preferences_menu',
        reason: 'user_disconnect_google_ocr',
      });
    } catch (error) {
      log.error('Error invoking disconnectTextExtractionOcr:', error);
      if (!deps.isTerminationAttempt()) window.Notify.alert(unknownAlertKey);
      return;
    }

    if (!result || typeof result.ok !== 'boolean') {
      log.error('disconnectTextExtractionOcr returned invalid result:', result);
      if (!deps.isTerminationAttempt()) window.Notify.alert(unknownAlertKey);
      return;
    }

    if (result.code === 'ocr_operation_in_progress') return result;

    if (result.cancelled === true) {
      return;
    }

    const alertKey = typeof result.alertKey === 'string'
      ? result.alertKey.trim()
      : '';
    if (!alertKey) {
      log.warn('disconnectTextExtractionOcr returned invalid alertKey; using fallback alert key:', result);
    }

    if (deps.isTerminationAttempt()) return;
    if (result.ok) {
      window.Notify.toast(alertKey || 'renderer.text_extraction.alerts.ocr.disconnect_success', { duration: 'long' });
    } else if (result.code === 'not_connected') {
      window.Notify.toast(alertKey || 'renderer.text_extraction.alerts.ocr.disconnect_not_connected', { duration: 'long' });
    } else {
      window.Notify.alert(alertKey || unknownAlertKey);
    }
  }

  // =============================================================================
  // Module surface
  // =============================================================================
  window.TextExtractionOcrDisconnect = {
    configure,
    startFromPreferencesMenu,
  };
})();

// =============================================================================
// End of public/js/text_extraction_ocr_disconnect.js
// =============================================================================
