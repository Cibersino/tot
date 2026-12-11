// public/js/info_modal_links.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Enhance current info-modal screenshots with native lightbox buttons.
// - Bind delegated click handlers once per info modal link container.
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
  // Lightbox state and helpers
  // =============================================================================
  let lightboxEl = null;
  let lightboxImageEl = null;
  let lightboxCloseButtonEl = null;
  let infoContainer = null;
  let screenshotId = 0;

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
      lightboxImageEl.removeAttribute('lang');
      lightboxImageEl.removeAttribute('dir');
      lightboxImageEl.alt = '';
    }
  }

  function applyTranslations() {
    if (infoContainer) {
      const labels = infoContainer.querySelectorAll('.info-media-open-label');
      if (labels.length) {
        const action = tRenderer('renderer.info.media_lightbox.open_aria');
        labels.forEach((label) => {
          label.textContent = action;
          label.setAttribute('lang', document.documentElement.lang);
        });
      }
    }
    if (lightboxEl) {
      const panel = lightboxEl.querySelector('.info-media-lightbox-panel');
      if (panel) panel.setAttribute('aria-label', tRenderer('renderer.info.media_lightbox.title'));
      if (lightboxCloseButtonEl) {
        lightboxCloseButtonEl.setAttribute(
          'aria-label',
          tRenderer('renderer.info.media_lightbox.close_aria')
        );
      }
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
    for (const attribute of ['lang', 'dir']) {
      const owner = sourceEl.closest(`[${attribute}]`);
      if (owner) lightboxImageEl.setAttribute(attribute, owner.getAttribute(attribute));
      else lightboxImageEl.removeAttribute(attribute);
    }
    overlay.setAttribute('aria-hidden', 'false');
    window.Notify.activateModalFocus(overlay, {
      initialFocus: lightboxCloseButtonEl,
      fallbackFocus: lightboxCloseButtonEl,
    });
  }

  function ensureModalObserver() {
    const infoModal = document.getElementById('infoModal');
    const modalStateObserver = new MutationObserver(() => {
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
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'info-media-open';
      button.setAttribute('aria-haspopup', 'dialog');
      screenshotId += 1;
      const label = document.createElement('span');
      label.className = 'info-media-open-label main-accessible-description';
      label.id = `info-media-open-label-${screenshotId}`;
      label.textContent = tRenderer('renderer.info.media_lightbox.open_aria');
      label.setAttribute('lang', document.documentElement.lang);
      if (!screenshot.id) screenshot.id = `info-media-image-${screenshotId}`;
      button.setAttribute('aria-labelledby', `${label.id} ${screenshot.id}`);
      screenshot.before(button);
      button.appendChild(label);
      button.appendChild(screenshot);
    });
  }

  function bindInfoModalLinks(container) {
    ensureModalObserver();
    infoContainer = container;

    const openScreenshot = (button, event) => {
      event.preventDefault();
      button.focus({ preventScroll: true });
      openLightbox(button.querySelector('img'));
    };

    container.addEventListener('click', (ev) => {
      try {
        const target = ev.target;
        if (!target || typeof target.closest !== 'function') return;

        const screenshotButton = target.closest('.info-media-open');
        if (screenshotButton && container.contains(screenshotButton)) {
          openScreenshot(screenshotButton, ev);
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
        const request = rawHref.startsWith('appdoc:')
          ? window.ResourceOpeners.openAppDoc(window.electronAPI, rawHref.slice('appdoc:'.length).trim())
          : window.ResourceOpeners.openExternalUrl(window.electronAPI, link.href || rawHref);
        return request.then((result) => {
          if (!result.ok) window.Notify.alert(result.notificationKey);
        });
      } catch (error) {
        log.error('Error handling info modal link click:', error);
      }
    });

    container.addEventListener('auxclick', (ev) => {
      const link = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('a') : null;
      if (ev.button === 1 && link && container.contains(link)) ev.preventDefault();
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
