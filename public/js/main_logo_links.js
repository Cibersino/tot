// public/js/main_logo_links.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Own main-window brand-logo external link bindings.
// - Route fixed brand links through the shared electronAPI.openExternalUrl bridge.
// - Apply translated names and visual-tooltip labels for the clickable brand logos.

(() => {
  // =============================================================================
  // Logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[main-logo-links] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('main-logo-links');
  // =============================================================================
  // Constants
  // =============================================================================
  const LOGO_LINK_CONFIG = Object.freeze({
    devLogoLink: Object.freeze({
      url: 'https://totapp.org/',
      nameKey: 'renderer.main.names.cibersino_website',
    }),
    kofiLogoLink: Object.freeze({
      url: 'https://ko-fi.com/cibersino/',
      nameKey: 'renderer.main.names.cibersino_kofi',
    }),
  });

  // =============================================================================
  // Helpers
  // =============================================================================
  function getLogoControl(id) {
    const element = document.getElementById(id);
    if (element) return element;
    log.warnOnce(`main_logo_links.element.${id}.missing`, 'Main logo link element missing:', id);
    return null;
  }

  function setControlLabel(element, label) {
    if (!element || typeof label !== 'string') return;
    const normalizedLabel = label.trim();
    element.setAttribute('aria-label', normalizedLabel);
    element.setAttribute('data-tot-tooltip', normalizedLabel);
  }

  // =============================================================================
  // Public API
  // =============================================================================
  function applyTranslations({ tRenderer } = {}) {
    if (typeof tRenderer !== 'function') {
      throw new Error('[main-logo-links] tRenderer unavailable; cannot apply main logo link semantics');
    }

    Object.entries(LOGO_LINK_CONFIG).forEach(([id, config]) => {
      const element = getLogoControl(id);
      if (!element) return;
      const translatedLabel = tRenderer(config.nameKey);
      setControlLabel(element, translatedLabel);
    });
  }

  function bindBrandLinks({ canAcceptBrandLinkAction } = {}) {
    Object.entries(LOGO_LINK_CONFIG).forEach(([id, config]) => {
      const element = getLogoControl(id);
      if (!element) return;

      element.addEventListener('click', async () => {
        if (typeof canAcceptBrandLinkAction === 'function' && !canAcceptBrandLinkAction()) {
          log.warnOnce(
            `main_logo_links.action_not_admitted.${id}`,
            'Main logo external URL action ignored: main renderer or logo capability is unavailable.',
            id
          );
          return;
        }

        const api = window.electronAPI;
        if (!api || typeof api.openExternalUrl !== 'function') {
          log.warn('openExternalUrl unavailable; main logo external link open failed (ignored).');
          window.Notify.notifyMain('renderer.info.external.error');
          return;
        }

        let result;
        try {
          result = await api.openExternalUrl(config.url);
        } catch (error) {
          log.error('Main logo external URL request failed:', config.url, error);
          window.Notify.notifyMain('renderer.info.external.error');
          return;
        }

        if (!result || result.ok !== true) {
          log.warn('Main logo external URL blocked or failed:', config.url, result);
          window.Notify.notifyMain(result && result.ok === false && result.reason === 'blocked'
            ? 'renderer.info.external.blocked'
            : 'renderer.info.external.error');
        }
      });
    });
  }

  window.MainLogoLinks = {
    applyTranslations,
    bindBrandLinks,
  };
})();

// =============================================================================
// End of public/js/main_logo_links.js
// =============================================================================
