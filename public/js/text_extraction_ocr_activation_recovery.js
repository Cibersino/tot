// public/js/text_extraction_ocr_activation_recovery.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Recover text extraction OCR flow when setup/activation blocks prepare-stage OCR routing or a user-selected OCR route.
// - Prepare credentials readiness, show disclosure consent, and then launch OCR activation.
// - Share setup recovery between extraction workflows and retry single-file preparation after activation.

(() => {
  // =============================================================================
  // Imports / logger
  // =============================================================================

  if (typeof window.getLogger !== 'function') {
    throw new Error('[text-extraction-ocr-activation-recovery] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('text-extraction-ocr-activation-recovery');
  // =============================================================================
  // Shared state
  // =============================================================================

  let deps = null;

  function configure({
    ocrConnectionFlow = null,
    isTerminationAttempt = () => false,
  } = {}) {
    deps = {
      ocrConnectionFlow,
      isTerminationAttempt,
    };
  }

  // =============================================================================
  // Helpers
  // =============================================================================

  function requireConfiguredDeps() {
    if (!deps) {
      throw new Error('[text-extraction-ocr-activation-recovery] configure() must run before using the recovery flow');
    }
    return deps;
  }

  function getActivationFlow() {
    const { ocrConnectionFlow } = requireConfiguredDeps();
    if (!ocrConnectionFlow || typeof ocrConnectionFlow.startActivationFlow !== 'function') {
      throw new Error('[text-extraction-ocr-activation-recovery] ocrConnectionFlow dependency incomplete');
    }
    return ocrConnectionFlow;
  }

  function resolveRecoveryCode({ preparation, routePreference } = {}) {
    if (!preparation || preparation.ok !== true) return '';

    const routeMetadata = preparation.routeMetadata && typeof preparation.routeMetadata === 'object'
      ? preparation.routeMetadata
      : null;
    const availableRoutes = Array.isArray(routeMetadata && routeMetadata.availableRoutes)
      ? routeMetadata.availableRoutes
      : [];

    if (preparation.prepareFailed === true) {
      if (!availableRoutes.includes('ocr')) return '';
      return preparation.error && typeof preparation.error.code === 'string'
        ? preparation.error.code
        : '';
    }

    if (routePreference !== 'ocr') return '';
    if (!routeMetadata) return '';
    if (!availableRoutes.includes('ocr')) return '';

    const setupState = typeof routeMetadata.ocrSetupState === 'string'
      ? routeMetadata.ocrSetupState
      : '';
    if (setupState === 'ready') return '';

    const setupCode = typeof routeMetadata.ocrSetupCode === 'string'
      ? routeMetadata.ocrSetupCode.trim()
      : '';
    if (setupCode) return setupCode;
    if (setupState === 'ocr_activation_required') return 'ocr_activation_required';
    return '';
  }

  function needsSetupRecovery({ preparation, routePreference, availability } = {}) {
    const code = availability
      ? (availability.ok === true && availability.available === false ? availability.code : '')
      : resolveRecoveryCode({ preparation, routePreference });
    return code === 'ocr_activation_required'
      || code === 'ocr_token_state_invalid'
      || code === 'auth_failed';
  }

  function mapRecoveryActivationAlertKey(activationResult) {
    const safeResult = activationResult && typeof activationResult === 'object'
      ? activationResult
      : {};
    const code = typeof safeResult.code === 'string' ? safeResult.code : '';

    if (code === 'ocr_operation_in_progress') {
      return 'renderer.text_extraction.alerts.ocr.operation_in_progress';
    }
    if (code === 'credentials_missing') {
      return 'renderer.text_extraction.alerts.ocr.setup_missing_credentials';
    }
    if (code === 'credentials_invalid') {
      return 'renderer.text_extraction.alerts.ocr.setup_invalid_credentials';
    }
    if (code === 'ocr_token_state_invalid') {
      return 'renderer.text_extraction.alerts.ocr.token_state_invalid';
    }
    if (code === 'connectivity_failed') {
      return 'renderer.text_extraction.alerts.ocr.connectivity_failed';
    }
    if (code === 'quota_or_rate_limited') {
      return 'renderer.text_extraction.alerts.ocr.quota_or_rate_limited';
    }
    if (code === 'ocr_activation_cancelled') {
      return 'renderer.text_extraction.alerts.ocr.activation_cancelled';
    }
    if (safeResult.providerResult?.alertKey === 'renderer.text_extraction.alerts.ocr.unavailable') {
      return 'renderer.text_extraction.alerts.ocr.unavailable';
    }
    return 'renderer.text_extraction.alerts.ocr.activation_failed';
  }

  // =============================================================================
  // Public entrypoints
  // =============================================================================

  async function activateForRecovery({
    canContinue = () => true,
    successKey = 'renderer.text_extraction.alerts.ocr.activation_success',
  } = {}) {
    let activationFlow = null;
    try {
      activationFlow = getActivationFlow();
    } catch (error) {
      log.warn('text extraction OCR activation flow unavailable for setup recovery:', error);
      return { activated: false, handled: false };
    }

    const isCurrent = () => canContinue() && !requireConfiguredDeps().isTerminationAttempt();
    if (!isCurrent()) return { activated: false, handled: true };
    const activationResult = await activationFlow.startActivationFlow({
      source: 'text_extraction_recovery',
      canPresentDisclosure: isCurrent,
    });
    if (!isCurrent()) return { activated: false, handled: true };
    if (!activationResult || activationResult.ok !== true) {
      if (activationResult
        && activationResult.state === 'unavailable'
        && activationResult.stage === 'bridge') {
        return { activated: false, handled: false };
      }
      if (activationResult
        && activationResult.state === 'cancelled'
        && activationResult.code === 'ocr_activation_disclosure_declined') {
        return { activated: false, handled: true };
      }
      window.Notify.alert(mapRecoveryActivationAlertKey(activationResult));
      return { activated: false, handled: true };
    }

    try {
      window.Notify.toast(successKey, { duration: 'long' });
    } catch (error) {
      log.error('OCR recovery success notice failed:', error);
    }
    return { activated: true };
  }

  async function recoverAfterSetupFailure({
    preparation,
    retryPrepare,
    routePreference = '',
  } = {}) {
    if (typeof retryPrepare !== 'function' || !needsSetupRecovery({ preparation, routePreference })) {
      return { preparation, handled: false };
    }

    const activation = await activateForRecovery();
    if (!activation.activated) return { preparation, handled: activation.handled };
    const retriedPreparationRun = await retryPrepare();
    if (retriedPreparationRun && retriedPreparationRun.stale === true) {
      log.info('text extraction prepare retry became stale after OCR activation.');
      return { preparationRun: retriedPreparationRun, handled: true };
    }

    return { preparationRun: retriedPreparationRun, handled: false };
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================

  window.TextExtractionOcrActivationRecovery = {
    configure,
    needsSetupRecovery,
    activateForRecovery,
    recoverAfterSetupFailure,
  };
})();

// =============================================================================
// End of public/js/text_extraction_ocr_activation_recovery.js
// =============================================================================
