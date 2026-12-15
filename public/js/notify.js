// public/js/notify.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Resolve renderer i18n keys to displayable text.
// - Show blocking alerts and confirms for renderer notices.
// - Show transient toast notifications across renderer contexts.
// - Own stack-aware renderer modal focus containment and per-open restoration.
// - Provide a small, stable window.Notify surface for callers.

(() => {
  // =============================================================================
  // Logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[notify] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('notify');
  // =============================================================================
  // Helpers (i18n + toast rendering)
  // =============================================================================
  function resolveText(key, params = {}) {
    const { RendererI18n } = window || {};
    if (!RendererI18n || typeof RendererI18n.msgRenderer !== 'function') {
      throw new Error('[notify] RendererI18n.msgRenderer unavailable; cannot resolve renderer dialog text');
    }
    return RendererI18n.msgRenderer(key, params);
  }

  function requireInformationalI18n() {
    const { RendererI18n } = window;
    if (!RendererI18n || typeof RendererI18n.msgRenderer !== 'function'
      || typeof RendererI18n.assertRendererTranslationState !== 'function') {
      throw new Error('[notify] required RendererI18n notification methods unavailable');
    }
    RendererI18n.assertRendererTranslationState();
    return RendererI18n;
  }

  function notificationErrorCategory(error) {
    if (error instanceof TypeError) return 'TypeError';
    if (error instanceof RangeError) return 'RangeError';
    if (error instanceof SyntaxError) return 'SyntaxError';
    return 'Error';
  }

  function ensureToastContainer() {
    let container = document.getElementById('totToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'totToastContainer';
      container.className = 'tot-toast-container';
      document.body.appendChild(container);
    }
    return container;
  }

  function afterToastTransitions(toast, phase, complete) {
    const transitions = toast.getAnimations().filter((animation) =>
      animation.effect.target === toast &&
      (animation.transitionProperty === 'opacity' || animation.transitionProperty === 'transform')
    );
    if (transitions.length === 0) {
      complete();
      return;
    }

    // Allow delayed transitions to finish, but do not retain a stalled toast indefinitely.
    const maxTime = Math.max(...transitions.map((animation) => {
      const endTime = animation.effect.getComputedTiming().endTime;
      const time = endTime / Math.abs(animation.playbackRate);
      return Number.isFinite(time) ? time : 60000;
    }));
    const watchdogDelay = Math.min(60000, Math.max(1000, maxTime + 1000));
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      complete();
    };
    const watchdog = setTimeout(() => {
      log.warn('Toast transition did not settle; continuing lifecycle:', phase);
      for (const transition of transitions) transition.cancel();
      finish();
    }, watchdogDelay);
    Promise.allSettled(transitions.map((animation) => animation.finished)).then(finish);
  }

  function toastText(text, duration) {
    if (!document || !document.body) {
      throw new Error('[notify] toastText unavailable: document/body not ready.');
    }

    const msg = (typeof text === 'string') ? text : String(text);
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = 'tot-toast';
    toast.dataset.state = 'entering';
    toast.textContent = msg;

    container.appendChild(toast);
    // Establish the entering style before switching states so CSS can transition it.
    window.getComputedStyle(toast).getPropertyValue('opacity');
    toast.dataset.state = 'visible';
    afterToastTransitions(toast, 'entering', () => {
      if (!toast.parentNode) return;
      setTimeout(() => {
        if (!toast.parentNode || toast.dataset.state !== 'visible') return;
        toast.dataset.state = 'closing';
        afterToastTransitions(toast, 'closing', () => {
          if (toast.parentNode && toast.dataset.state === 'closing') {
            toast.parentNode.removeChild(toast);
          }
        });
      }, duration);
    });
  }

  // =============================================================================
  // Modal focus containment / restoration
  // =============================================================================

  const sequentialFocusSelector = [
    'a[href]',
    'area[href]',
    'button',
    'input:not([type="hidden"])',
    'select',
    'textarea',
    'iframe',
    'object',
    'embed',
    '[contenteditable]:not([contenteditable="false"])',
    '[tabindex]',
  ].join(',');
  const modalFocusStack = [];
  let modalKeydownListening = false;

  function getAttribute(element, name) {
    return element && typeof element.getAttribute === 'function'
      ? element.getAttribute(name)
      : null;
  }

  function isElementConnected(element) {
    if (!element) return false;
    if (typeof element.isConnected === 'boolean') return element.isConnected;
    return !document || typeof document.contains !== 'function' || document.contains(element);
  }

  function isWithinModal(modal, element) {
    if (!modal || !element) return false;
    if (modal === element) return true;
    return typeof modal.contains === 'function' && modal.contains(element);
  }

  function isElementDisabled(element) {
    return !!(element
      && (element.disabled === true
        || getAttribute(element, 'aria-disabled') === 'true'));
  }

  function isElementVisiblyAvailable(element, modal) {
    if (!element || !isElementConnected(element) || !isWithinModal(modal, element)) return false;

    let current = element;
    while (current) {
      if (current.hidden === true
        || current.inert === true
        || getAttribute(current, 'hidden') !== null
        || getAttribute(current, 'inert') !== null
        || getAttribute(current, 'aria-hidden') === 'true') {
        return false;
      }
      if (typeof window.getComputedStyle === 'function') {
        const style = window.getComputedStyle(current);
        if (style && (style.display === 'none' || style.visibility === 'hidden')) {
          return false;
        }
      }
      if (current === modal) break;
      current = current.parentElement || current.parentNode || null;
    }
    return current === modal;
  }

  function isSequentialFocusTarget(element, modal) {
    if (!element
      || typeof element.focus !== 'function'
      || isElementDisabled(element)
      || !isElementVisiblyAvailable(element, modal)) {
      return false;
    }
    const tabIndex = Number(element.tabIndex);
    return Number.isFinite(tabIndex) && tabIndex >= 0;
  }

  function getSequentialFocusTargets(modal) {
    if (!modal || typeof modal.querySelectorAll !== 'function') return [];
    const targets = Array.from(modal.querySelectorAll(sequentialFocusSelector))
      .filter((element) => isSequentialFocusTarget(element, modal));

    return targets
      .map((element, domIndex) => ({ element, domIndex, tabIndex: Number(element.tabIndex) }))
      .sort((left, right) => {
        const leftPositive = left.tabIndex > 0;
        const rightPositive = right.tabIndex > 0;
        if (leftPositive && rightPositive && left.tabIndex !== right.tabIndex) {
          return left.tabIndex - right.tabIndex;
        }
        if (leftPositive !== rightPositive) return leftPositive ? -1 : 1;
        return left.domIndex - right.domIndex;
      })
      .map(({ element }) => element);
  }

  function focusWithoutScroll(element) {
    if (!element || typeof element.focus !== 'function') return false;
    try {
      element.focus({ preventScroll: true });
    } catch (error) {
      log.warn(
        'focus({ preventScroll: true }) failed; falling back to focus().',
        error
      );
      try {
        element.focus();
      } catch {
        log.warn('Fallback focus failed; focus was not moved.');
        return false;
      }
    }
    return document.activeElement === element;
  }

  function ensureFallbackFocusable(entry) {
    const fallback = entry && entry.fallbackFocus;
    if (!fallback || typeof fallback.focus !== 'function') return false;
    const tabIndex = Number(fallback.tabIndex);
    if (Number.isFinite(tabIndex) && tabIndex >= 0) return true;
    if (getAttribute(fallback, 'tabindex') === null && typeof fallback.setAttribute === 'function') {
      fallback.setAttribute('tabindex', '-1');
      entry.addedFallbackTabIndex = true;
    }
    return true;
  }

  function focusEntryFallback(entry) {
    if (!entry
      || !isElementVisiblyAvailable(entry.fallbackFocus, entry.modal)
      || !ensureFallbackFocusable(entry)
      || !focusWithoutScroll(entry.fallbackFocus)) {
      log.error('Modal focus fallback unavailable; focus containment invariant failed.');
      return false;
    }
    return true;
  }

  function focusEntryBoundary(entry, reverse) {
    const targets = getSequentialFocusTargets(entry.modal);
    if (!targets.length) return focusEntryFallback(entry);
    return focusWithoutScroll(reverse ? targets[targets.length - 1] : targets[0]);
  }

  function handleModalFocusKeydown(event) {
    if (!event || event.key !== 'Tab' || event.defaultPrevented || !modalFocusStack.length) return;

    const entry = modalFocusStack[modalFocusStack.length - 1];
    const targets = getSequentialFocusTargets(entry.modal);
    if (!targets.length) {
      event.preventDefault();
      focusEntryFallback(entry);
      return;
    }

    const activeElement = document.activeElement;
    const activeIndex = targets.indexOf(activeElement);
    const reverse = event.shiftKey === true;
    const shouldWrap = activeIndex === -1
      || (!reverse && activeIndex === targets.length - 1)
      || (reverse && activeIndex === 0);
    if (!shouldWrap) return;

    event.preventDefault();
    focusWithoutScroll(reverse ? targets[targets.length - 1] : targets[0]);
  }

  function isTopModal(modal) {
    const activeEntry = modalFocusStack[modalFocusStack.length - 1] || null;
    return !!activeEntry && activeEntry.modal === modal;
  }

  function claimModalEscape(event, modal) {
    if (!event
      || event.key !== 'Escape'
      || event.defaultPrevented
      || !isTopModal(modal)) {
      return false;
    }

    event.preventDefault();
    return true;
  }

  function syncModalKeydownListener() {
    if (modalFocusStack.length && !modalKeydownListening) {
      document.addEventListener('keydown', handleModalFocusKeydown, true);
      modalKeydownListening = true;
      return;
    }
    if (!modalFocusStack.length && modalKeydownListening) {
      document.removeEventListener('keydown', handleModalFocusKeydown, true);
      modalKeydownListening = false;
    }
  }

  function activateModalFocus(modal, { initialFocus = null, fallbackFocus = modal } = {}) {
    if (!modal || typeof modal.querySelectorAll !== 'function') {
      throw new Error('[notify] activateModalFocus requires a modal element');
    }
    if (!fallbackFocus || !isWithinModal(modal, fallbackFocus)) {
      throw new Error('[notify] activateModalFocus requires a fallback inside the modal');
    }
    if (modalFocusStack.some((entry) => entry.modal === modal)) return;

    const entry = {
      modal,
      opener: document.activeElement || null,
      fallbackFocus,
      addedFallbackTabIndex: false,
    };
    modalFocusStack.push(entry);
    syncModalKeydownListener();

    if (isSequentialFocusTarget(initialFocus, modal) && focusWithoutScroll(initialFocus)) return;
    if (initialFocus) {
      log.warn('Modal initial focus target unavailable; using modal focus fallback.');
    }
    focusEntryBoundary(entry, false);
  }

  function isRestorableFocusTarget(element, activeModal = null) {
    if (!element
      || typeof element.focus !== 'function'
      || !isElementConnected(element)
      || isElementDisabled(element)) {
      return false;
    }
    if (activeModal && !isWithinModal(activeModal, element)) return false;

    let current = element;
    while (current) {
      if (current !== document
        && (current.hidden === true
          || current.inert === true
          || getAttribute(current, 'hidden') !== null
          || getAttribute(current, 'inert') !== null
          || getAttribute(current, 'aria-hidden') === 'true')) {
        return false;
      }
      if (current === activeModal) break;
      current = current.parentElement || current.parentNode || null;
    }
    return !activeModal || current === activeModal;
  }

  function removeFallbackTabIndex(entry) {
    if (!entry || !entry.addedFallbackTabIndex) return;
    if (entry.fallbackFocus && typeof entry.fallbackFocus.removeAttribute === 'function') {
      entry.fallbackFocus.removeAttribute('tabindex');
    }
    entry.addedFallbackTabIndex = false;
  }

  function deactivateModalFocus(modal) {
    const modalIndex = modalFocusStack.findIndex((entry) => entry.modal === modal);
    if (modalIndex < 0) return;

    const removedEntries = modalFocusStack.splice(modalIndex);
    const closedEntry = removedEntries[0];
    removedEntries.forEach(removeFallbackTabIndex);
    syncModalKeydownListener();

    const activeEntry = modalFocusStack[modalFocusStack.length - 1] || null;
    if (isRestorableFocusTarget(closedEntry.opener, activeEntry && activeEntry.modal)
      && focusWithoutScroll(closedEntry.opener)) {
      return;
    }
    if (activeEntry) {
      log.warn('Modal focus restoration target unavailable; using parent modal focus fallback.');
      focusEntryBoundary(activeEntry, false);
      return;
    }
    if (closedEntry.opener) {
      log.warn('Modal focus restoration target unavailable; focus was not restored.');
    }
  }

  // =============================================================================
  // Dialog helpers and public entry points
  // =============================================================================
  function alertNotice(key, params = {}) {
    const i18n = requireInformationalI18n();
    let msg;
    try {
      msg = i18n.msgRenderer(key, params);
    } catch (error) {
      log.error('Informational alert message resolution failed:', notificationErrorCategory(error));
      return;
    }
    try {
      alertText(msg);
    } catch (error) {
      log.error('Informational alert presentation failed:', notificationErrorCategory(error));
    }
  }

  // Toast fallbacks receive display text, not i18n keys, so they must not resolve it again.
  function alertText(text) {
    alert(text);
  }

  function confirmNotice(key, params = {}) {
    const msg = resolveText(key, params);
    return confirm(msg);
  }

  function registerCustomPrompt(name, handler) {
    const promptName = (typeof name === 'string') ? name.trim() : '';
    if (!/^prompt[A-Za-z0-9_]+$/.test(promptName)) {
      throw new Error('[notify] registerCustomPrompt requires a prompt* method name');
    }
    if (typeof handler !== 'function') {
      throw new Error('[notify] registerCustomPrompt requires a function handler');
    }
    if (Object.prototype.hasOwnProperty.call(notifyApi, promptName)) {
      throw new Error(`[notify] registerCustomPrompt duplicate name: ${promptName}`);
    }
    notifyApi[promptName] = handler;
  }

  function toast(key, { duration = 'short', params = {} } = {}) {
    let durationMs;
    if (duration === 'short') {
      durationMs = 4500;
    } else if (duration === 'long') {
      durationMs = 9000;
    } else if (Number.isFinite(duration) && duration > 0 && duration <= 2147483647) {
      durationMs = duration;
    } else {
      log.warn('Invalid toast duration; using short duration:', duration);
      durationMs = 4500;
    }
    const i18n = requireInformationalI18n();
    let msg;
    try {
      msg = i18n.msgRenderer(key, params);
    } catch (error) {
      log.error('Informational toast message resolution failed:', notificationErrorCategory(error));
      return;
    }
    try {
      toastText(msg, durationMs);
    } catch (error) {
      log.warn('Toast presentation failed; falling back to alert:', notificationErrorCategory(error));
      try {
        alertText(msg);
      } catch (error) {
        log.error('Toast alert fallback failed:', notificationErrorCategory(error));
      }
    }
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================
  const notifyApi = {
    activateModalFocus,
    claimModalEscape,
    confirm: confirmNotice,
    deactivateModalFocus,
    isTopModal,
    alert: alertNotice,
    registerCustomPrompt,
    toast
  };
  window.Notify = notifyApi;
})();

// =============================================================================
// End of public/js/notify.js
// =============================================================================
