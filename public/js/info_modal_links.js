// public/js/info_modal_links.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Enhance current info-modal screenshots with keyboard/lightbox semantics.
// - Bind delegated click and keyboard handlers once per info modal link container.
// - Route hash links to in-modal scroll with a manual fallback.
// - Route appdoc: links via electronAPI.openAppDoc.
// - Route external links via electronAPI.openExternalUrl.
// - Log recoverable failures and fallbacks.
// - Own the screenshot lightbox lifecycle, using Notify for focus and observing info modal closure.

(function () {
  // =============================================================================
  // Logger and renderer dependencies
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[info-modal-links] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('info-modal-links');
  const rendererIcons = window.RendererIcons || null;
  if (!rendererIcons || typeof rendererIcons.createIconButton !== 'function') {
    throw new Error('[info-modal-links] RendererIcons unavailable; cannot continue');
  }
  if (!window.RendererI18n || typeof window.RendererI18n.tRenderer !== 'function') {
    throw new Error('[info-modal-links] RendererI18n.tRenderer unavailable; cannot continue');
  }
  const { tRenderer } = window.RendererI18n;

  // =============================================================================
  // Link failure mapping
  // =============================================================================
  function mapExternalFailureReasonToKey(reason) {
    if (reason === 'blocked') return 'renderer.info.external.blocked';
    return 'renderer.info.external.error';
  }

  function mapAppDocFailureReasonToKey(reason) {
    if (reason === 'blocked') return 'renderer.info.appdoc.blocked';
    if (
      reason === 'not_found'
      || reason === 'not_available_in_dev'
      || reason === 'not_available_on_platform'
    ) {
      return 'renderer.info.appdoc.missing';
    }
    return 'renderer.info.appdoc.error';
  }

  // =============================================================================
  // Lightbox state and helpers
  // =============================================================================
  let lightboxEl = null;
  let lightboxImageEl = null;
  let lightboxCloseButtonEl = null;
  let modalStateObserver = null;

  function ensureLightbox() {
    if (lightboxEl) return lightboxEl;

    const overlay = document.createElement('div');
    overlay.className = 'info-media-lightbox';
    overlay.setAttribute('aria-hidden', 'true');
    const backdrop = document.createElement('div');
    backdrop.className = 'info-media-lightbox-backdrop';
    backdrop.setAttribute('data-info-lightbox-close', '1');

    const panel = document.createElement('div');
    panel.className = 'info-media-lightbox-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', tRenderer('renderer.info.media_lightbox.title'));

    const closeButton = rendererIcons.createIconButton({
      iconName: 'close',
      className: 'btn-standard btn-standard--square info-media-lightbox-close',
      ariaLabel: tRenderer('renderer.info.media_lightbox.close_aria'),
      type: 'button',
    });
    closeButton.setAttribute('data-info-lightbox-close', '1');

    const image = document.createElement('img');
    image.className = 'info-media-lightbox-image';
    image.alt = '';

    const media = document.createElement('div');
    media.className = 'info-media-lightbox-media';
    media.appendChild(image);
    media.appendChild(closeButton);
    panel.appendChild(media);
    overlay.appendChild(backdrop);
    overlay.appendChild(panel);

    overlay.addEventListener('click', (ev) => {
      const target = ev.target;
      if (target && target.dataset && target.dataset.infoLightboxClose === '1') {
        closeLightbox();
      }
    });

    document.body.appendChild(overlay);
    lightboxEl = overlay;
    lightboxImageEl = overlay.querySelector('.info-media-lightbox-image');
    lightboxCloseButtonEl = closeButton;
    return overlay;
  }

  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.setAttribute('aria-hidden', 'true');
    window.Notify.deactivateModalFocus(lightboxEl);
    if (lightboxImageEl) {
      lightboxImageEl.removeAttribute('src');
      lightboxImageEl.alt = '';
    }
  }

  function applyTranslations() {
    if (!lightboxEl) return;
    const panel = lightboxEl.querySelector('.info-media-lightbox-panel');
    if (panel) panel.setAttribute('aria-label', tRenderer('renderer.info.media_lightbox.title'));
    if (lightboxCloseButtonEl) {
      lightboxCloseButtonEl.setAttribute(
        'aria-label',
        tRenderer('renderer.info.media_lightbox.close_aria')
      );
    }
  }

  function openLightbox(sourceEl) {
    if (!sourceEl) return;
    const overlay = ensureLightbox();
    const source = sourceEl.currentSrc || sourceEl.src;
    if (!source) {
      log.warn('Info media lightbox could not open: screenshot source unavailable.');
      return;
    }
    if (!lightboxImageEl) {
      log.warn('Info media lightbox could not open: lightbox image unavailable.');
      return;
    }

    lightboxImageEl.src = source;
    lightboxImageEl.alt = sourceEl.alt || '';
    overlay.setAttribute('aria-hidden', 'false');
    window.Notify.activateModalFocus(overlay, {
      initialFocus: lightboxCloseButtonEl,
      fallbackFocus: lightboxCloseButtonEl,
    });
  }

  function ensureModalObserver() {
    if (modalStateObserver) return;
    if (typeof MutationObserver !== 'function') {
      log.warn(
        'Info media lightbox: MutationObserver unavailable; automatic closure when the info modal closes is unavailable.'
      );
      return;
    }
    const infoModal = document.getElementById('infoModal');
    if (!infoModal) {
      log.warn('Info media lightbox: info modal unavailable; automatic closure cannot be observed.');
      return;
    }

    modalStateObserver = new MutationObserver(() => {
      if (infoModal.getAttribute('aria-hidden') === 'true') {
        closeLightbox();
      }
    });
    modalStateObserver.observe(infoModal, { attributes: true, attributeFilter: ['aria-hidden'] });
  }

  // =============================================================================
  // Selector escaping
  // =============================================================================
  const escapeSelector = (value) => {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
    log.warn(
      'CSS.escape unavailable; using fallback selector escaping.'
    );
    return String(value).replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
  };

  // =============================================================================
  // Screenshot and link handlers
  // =============================================================================
  function enhanceInfoModalScreenshots(container) {
    if (!container) return;

    const screenshots = container.querySelectorAll('.instrucciones-media img');
    screenshots.forEach((screenshot) => {
      screenshot.setAttribute('tabindex', '0');
      screenshot.setAttribute('role', 'button');
      screenshot.setAttribute('aria-haspopup', 'dialog');
    });
  }

  function bindInfoModalLinks(container) {
    if (!container || container.dataset.externalLinksBound === '1') return;
    container.dataset.externalLinksBound = '1';
    ensureModalObserver();

    const openScreenshot = (screenshot, event) => {
      event.preventDefault();
      screenshot.focus({ preventScroll: true });
      openLightbox(screenshot);
    };

    container.addEventListener('click', (ev) => {
      try {
        const target = ev.target;
        if (!target || typeof target.closest !== 'function') return;

        const screenshot = target.closest('.instrucciones-media img');
        if (screenshot && container.contains(screenshot)) {
          openScreenshot(screenshot, ev);
          return;
        }

        const link = target.closest('a');
        if (!link || !container.contains(link)) return;

        const rawHref = (link.getAttribute('href') || '').trim();
        if (!rawHref) return;

        if (rawHref.startsWith('#')) {
          ev.preventDefault();
          const hash = rawHref.slice(1).trim();
          const panel = container.closest('.info-modal-panel');
          if (!hash) {
            if (panel) {
              panel.scrollTop = 0;
            } else {
              container.scrollTop = 0;
            }
            return;
          }
          const safeId = escapeSelector(hash);
          const targetEl = container.querySelector(`#${safeId}`);
          if (!targetEl) {
            log.warn('Info modal link target unavailable:', hash);
            return;
          }

          try {
            targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
          } catch (error) {
            if (!panel) {
              log.warn('scrollIntoView failed; manual scrolling unavailable because the info modal panel is missing:', error);
              return;
            }
            log.warn(
              'scrollIntoView failed; using manual scroll fallback:',
              error
            );
            const panelRect = panel.getBoundingClientRect();
            const targetRect = targetEl.getBoundingClientRect();
            const desired = (targetRect.top - panelRect.top) + panel.scrollTop;
            const finalTop = Math.max(0, Math.min(desired, panel.scrollHeight - panel.clientHeight));
            panel.scrollTo({ top: finalTop, behavior: 'auto' });
          }
          return;
        }

        ev.preventDefault();
        const api = window.electronAPI;

        if (rawHref.startsWith('appdoc:')) {
          const docKey = rawHref.slice('appdoc:'.length).trim();
          if (!api || typeof api.openAppDoc !== 'function') {
            log.warn(
              'openAppDoc not available; blocked app doc:',
              docKey
            );
            window.Notify.notifyMain('renderer.info.appdoc.blocked');
            return;
          }

          api.openAppDoc(docKey)
            .then((result) => {
              if (!result || result.ok !== true) {
                const notificationKey = mapAppDocFailureReasonToKey(result && result.reason);
                log.warn('App doc blocked or failed:', docKey, result);
                window.Notify.notifyMain(notificationKey);
              }
            })
            .catch((error) => {
              log.warn('App doc request or result handling failed:', docKey, error);
              window.Notify.notifyMain('renderer.info.appdoc.error');
            });
          return;
        }

        const resolvedHref = link.href || rawHref;
        if (!api || typeof api.openExternalUrl !== 'function') {
          log.warn(
            'openExternalUrl not available; blocked navigation to:',
            resolvedHref
          );
          window.Notify.notifyMain('renderer.info.external.blocked');
          return;
        }

        api.openExternalUrl(resolvedHref)
          .then((result) => {
            if (!result || result.ok !== true) {
              const notificationKey = mapExternalFailureReasonToKey(result && result.reason);
              log.warn('External URL blocked or failed:', resolvedHref, result);
              window.Notify.notifyMain(notificationKey);
            }
          })
          .catch((error) => {
            log.warn('External URL request or result handling failed:', resolvedHref, error);
            window.Notify.notifyMain('renderer.info.external.error');
          });
      } catch (error) {
        log.error('Error handling info modal link click:', error);
      }
    });

    container.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const target = ev.target;
      if (!target || typeof target.closest !== 'function') return;
      const screenshot = target.closest('.instrucciones-media img');
      if (!screenshot || !container.contains(screenshot)) return;
      openScreenshot(screenshot, ev);
    });
  }

  // =============================================================================
  // Lightbox Escape handling
  // =============================================================================
  window.addEventListener('keydown', (ev) => {
    if (!lightboxEl || lightboxEl.getAttribute('aria-hidden') !== 'false') return;
    if (!window.Notify.claimModalEscape(ev, lightboxEl)) return;
    ev.stopImmediatePropagation();
    closeLightbox();
  }, true);

  // =============================================================================
  // Exports / module surface
  // =============================================================================
  window.InfoModalLinks = {
    applyTranslations,
    bindInfoModalLinks,
    enhanceInfoModalScreenshots,
  };
})();

// =============================================================================
// End of public/js/info_modal_links.js
// =============================================================================
