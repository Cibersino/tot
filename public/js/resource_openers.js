// public/js/resource_openers.js
'use strict';

// Request resource openings through the supplied window's preload provider.
(() => {
  const log = window.getLogger('resource-openers');

  async function request(api, method, destination, errorKey, failureKey) {
    if (!api || typeof api[method] !== 'function') {
      log.warn(`${method} unavailable; resource opening failed:`, destination);
      return { ok: false, kind: 'unavailable', notificationKey: errorKey };
    }

    let result;
    try {
      result = await api[method](destination);
    } catch (error) {
      log.error(`${method} request failed:`, destination, error);
      return { ok: false, kind: 'request_failed', notificationKey: errorKey };
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)
      || typeof result.ok !== 'boolean') {
      log.error(`${method} returned an invalid result:`, destination, result);
      return { ok: false, kind: 'invalid_result', notificationKey: errorKey };
    }
    if (result.ok) return { ok: true };
    log.warn(`${method} blocked or failed:`, destination, result);
    return { ok: false, kind: 'rejected', reason: result.reason, notificationKey: failureKey(result.reason) };
  }

  function openExternalUrl(api, url) {
    return request(api, 'openExternalUrl', url, 'renderer.info.external.error', (reason) => (
      reason === 'blocked' ? 'renderer.info.external.blocked' : 'renderer.info.external.error'
    ));
  }

  function openAppDoc(api, docKey) {
    return request(api, 'openAppDoc', docKey, 'renderer.info.appdoc.error', (reason) => {
      if (reason === 'blocked') return 'renderer.info.appdoc.blocked';
      if (['not_found', 'not_available_in_dev', 'not_available_on_platform'].includes(reason)) {
        return 'renderer.info.appdoc.missing';
      }
      return 'renderer.info.appdoc.error';
    });
  }

  window.ResourceOpeners = { openExternalUrl, openAppDoc };
})();

// =============================================================================
// End of public/js/resource_openers.js
// =============================================================================
