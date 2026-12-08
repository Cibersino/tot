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
      nameKey: 'renderer.main.names.cibersino_website',
    }),
    kofiLogoLink: Object.freeze({
      nameKey: 'renderer.main.names.cibersino_kofi',
    }),
  });

  // =============================================================================
  // Helpers
  // =============================================================================
  function getLogoControl(id) {
    const element = document.getElementById(id);
    if (!element) throw new Error(`[main-logo-links] required logo link missing: ${id}`);
    if (element.tagName !== 'A' || !element.getAttribute('href')) {
      throw new Error(`[main-logo-links] required logo destination missing: ${id}`);
    }
    return element;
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
      const translatedLabel = tRenderer(config.nameKey);
      setControlLabel(element, translatedLabel);
    });
  }

  function bindBrandLinks({ canAcceptBrandLinkAction } = {}) {
    if (typeof canAcceptBrandLinkAction !== 'function') {
      throw new Error('[main-logo-links] readiness predicate unavailable; cannot bind links');
    }
    const elements = Object.keys(LOGO_LINK_CONFIG).map(getLogoControl);
    elements.forEach((element) => {
      const activate = async (event) => {
        event.preventDefault();
        if (event.type === 'auxclick' && event.button !== 1) return;
        if (!canAcceptBrandLinkAction()) {
          log.warn(
            'Main logo external URL action ignored: main renderer is not ready.',
            element.id
          );
          return;
        }

        const api = window.electronAPI;
        if (!api || typeof api.openExternalUrl !== 'function') {
          log.warn('openExternalUrl unavailable; main logo external link open failed (ignored).');
          window.Notify.alert('renderer.info.external.error');
          return;
        }

        const url = element.href;
        let result;
        try {
          result = await api.openExternalUrl(url);
        } catch (error) {
          log.error('Main logo external URL request failed:', url, error);
          window.Notify.alert('renderer.info.external.error');
          return;
        }

        if (!result || result.ok !== true) {
          log.warn('Main logo external URL blocked or failed:', url, result);
          window.Notify.alert(result && result.ok === false && result.reason === 'blocked'
            ? 'renderer.info.external.blocked'
            : 'renderer.info.external.error');
        }
      };
      element.addEventListener('click', activate);
      element.addEventListener('auxclick', activate);
    });
    elements.forEach((element) => { element.inert = false; });
  }

  window.MainLogoLinks = {
    applyTranslations,
    bindBrandLinks,
  };
})();

// =============================================================================
// End of public/js/main_logo_links.js
// =============================================================================
