// public/js/resource_openers.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Request external URLs and app documents through the supplied window's preload provider.
// - Validate results and diagnose request failures, returning notification keys for failures.
// - Leave notification presentation to the calling feature.

(() => {
  // =============================================================================
  // Logger
  // =============================================================================

  const log = window.getLogger('resource-openers');

  // =============================================================================
  // Shared request handling
  // =============================================================================

  async function request(api, method, destination, errorKey, failureKey) {
    if (!api || typeof api[method] !== 'function') {
      log.warn(`${method} unavailable; resource opening failed:`, destination);
      return { ok: false, notificationKey: errorKey };
    }

    let result;
    try {
      result = await api[method](destination);
    } catch (error) {
      log.error(`${method} request failed:`, destination, error);
      return { ok: false, notificationKey: errorKey };
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)
      || typeof result.ok !== 'boolean') {
      log.error(`${method} returned an invalid result:`, destination, result);
      return { ok: false, notificationKey: errorKey };
    }
    if (result.ok) return { ok: true };
    log.warn(`${method} blocked or failed:`, destination, result);
    return { ok: false, notificationKey: failureKey(result.reason) };
  }

  // =============================================================================
  // Resource opening operations
  // =============================================================================

  function openExternalUrl(api, url) {
    const errorKey = 'renderer.info.external.error';
    return request(api, 'openExternalUrl', url, errorKey, (reason) => (
      reason === 'blocked' ? 'renderer.info.external.blocked' : errorKey
    ));
  }

  function openAppDoc(api, docKey) {
    const errorKey = 'renderer.info.appdoc.error';
    return request(api, 'openAppDoc', docKey, errorKey, (reason) => {
      if (reason === 'blocked') return 'renderer.info.appdoc.blocked';
      if (['not_found', 'not_available_in_dev', 'not_available_on_platform'].includes(reason)) {
        return 'renderer.info.appdoc.missing';
      }
      return errorKey;
    });
  }

  // =============================================================================
  // Public surface
  // =============================================================================

  window.ResourceOpeners = { openExternalUrl, openAppDoc };
})();

// =============================================================================
// End of public/js/resource_openers.js
// =============================================================================
