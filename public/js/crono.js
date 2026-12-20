// public/js/crono.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer-side stopwatch helpers and controller.
// Responsibilities:
// - Adapt shared stopwatch time utilities for renderer formatting and manual input.
// - Apply authoritative stopwatch state broadcasts to the Main Renderer UI.
// - Calculate Real WPM from authoritative elapsed time and CurrentTextRuntime's word count.
// - Retain the numeric Real WPM measurement for language and number-format changes.
// - Request Floating Stopwatch window opens and closes through the bridge.
// - Expose controller wiring and stopwatch helpers to renderer consumers.

(() => {
  // =============================================================================
  // Dependencies and logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[crono] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('crono');
  const rendererIcons = window.RendererIcons || null;
  if (!rendererIcons || typeof rendererIcons.applyIconToElement !== 'function') {
    throw new Error('[crono] RendererIcons.applyIconToElement unavailable; cannot continue');
  }
  const stopwatchTimeCore = window.StopwatchTimeCore || null;
  if (!stopwatchTimeCore || typeof stopwatchTimeCore.createStopwatchTimeUtils !== 'function') {
    throw new Error('[crono] StopwatchTimeCore.createStopwatchTimeUtils unavailable; cannot continue');
  }
  const stopwatchTimeUtils = stopwatchTimeCore.createStopwatchTimeUtils();
  const {
    formatStopwatchMs,
    parseStopwatchInput,
  } = stopwatchTimeUtils;

  // =============================================================================
  // Stopwatch time formatting and parsing
  // =============================================================================
  function formatCrono(ms) {
    return formatStopwatchMs(ms);
  }

  function parseCronoInput(input) {
    return parseStopwatchInput(input);
  }

  // =============================================================================
  // UI helpers
  // =============================================================================
  function applyToggleIcon(toggleButton, iconName = 'play') {
    if (!toggleButton) return;
    rendererIcons.applyIconToElement(toggleButton, iconName, {
      preserveContent: false,
    });
  }

  function setToggleChecked(toggleVF, isChecked) {
    if (!toggleVF) return;
    toggleVF.checked = !!isChecked;
  }

  function restoreDisplayValue(cronoDisplay, displayValue) {
    if (cronoDisplay) {
      cronoDisplay.value = displayValue;
    }
  }

  function setCronoDisplayInvalidState(cronoDisplay, isInvalid) {
    if (!cronoDisplay) return;
    cronoDisplay.classList.toggle('is-invalid', isInvalid);
    cronoDisplay.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
  }

  // =============================================================================
  // Floating Stopwatch bridge
  // =============================================================================

  async function requestFloatingWindow({ electronAPI, toggleVF, onWindowRequestBlocked }, opening) {
    const method = opening ? 'openFlotanteWindow' : 'closeFlotanteWindow';
    const action = opening ? 'flotante-open' : 'flotante-close';
    if (typeof electronAPI?.[method] !== 'function') {
      log.warn(`${method} unavailable; Floating Stopwatch request skipped.`);
      setToggleChecked(toggleVF, false);
      window.Notify.toast('renderer.main.alerts.floating_window_unavailable', { duration: 'long' });
      return false;
    }

    let result;
    try {
      result = await electronAPI[method]();
    } catch (error) {
      log.error('Floating Stopwatch request could not be confirmed:', action, error);
    }

    setToggleChecked(toggleVF, opening && result?.ok === true);
    if (result?.ok === true) return true;

    if (result?.ok === false) {
      if (result.code === 'BLOCKED' && onWindowRequestBlocked?.(action, result.reason)) return false;
      if (result.code === 'TERMINAL_OWNER' || result.code === 'SUPERSEDED') return false;
      if (result.code === (opening ? 'OPEN_FAILED' : 'CLOSE_FAILED')) {
        window.Notify.toast(opening ? 'renderer.main.alerts.floating_open_failed'
          : 'renderer.main.alerts.floating_close_failed', { duration: 'long' });
        return false;
      }
    }
    log.warn('Unconfirmed Floating Stopwatch request:', action, result);
    window.Notify.toast(opening ? 'renderer.main.alerts.floating_open_unconfirmed'
      : 'renderer.main.alerts.floating_close_unconfirmed', { duration: 'long' });
    return false;
  }

  function openFlotante(options) {
    return requestFloatingWindow(options, true);
  }

  async function closeFlotante({ electronAPI, toggleVF, onWindowRequestBlocked }) {
    await requestFloatingWindow({ electronAPI, toggleVF, onWindowRequestBlocked }, false);
  }

  // =============================================================================
  // Manual elapsed-time editing
  // =============================================================================

  async function applyManualTime({
    value,
    cronoDisplay,
    cronoModule = null,
    electronAPI = null,
    elapsed = 0,
    running = false,
    baselineDisplay = null
  }) {
    const currentDisplay = formatCrono(elapsed);
    const effectiveBaselineDisplay = baselineDisplay || currentDisplay;
    const inputValue = String(value || '').trim();

    // If the stopwatch is running, ignore manual edits and restore the current display
    if (running) {
      restoreDisplayValue(cronoDisplay, currentDisplay);
      return null;
    }

    // An unchanged edit does not replace the latest state or discard fractional milliseconds.
    if (inputValue === effectiveBaselineDisplay) {
      restoreDisplayValue(cronoDisplay, currentDisplay);
      return elapsed;
    }

    const parsed = (cronoModule && cronoModule.parseCronoInput)
      ? cronoModule.parseCronoInput(value)
      : parseCronoInput(value);

    if (parsed === null) {
      restoreDisplayValue(cronoDisplay, currentDisplay);
      return null;
    }

    const msRounded = Math.floor(parsed / 1000) * 1000;
    if (msRounded < 0) {
      restoreDisplayValue(cronoDisplay, currentDisplay);
      return null;
    }

    restoreDisplayValue(cronoDisplay, currentDisplay);

    if (electronAPI && typeof electronAPI.setCronoElapsed === 'function') {
      let result;
      try {
        result = await electronAPI.setCronoElapsed(msRounded);
      } catch (error) {
        log.warn('Manual elapsed edit outcome could not be confirmed:', error);
        window.Notify.toast('renderer.main.alerts.crono_edit_indeterminate', { duration: 'long' });
        return null;
      }
      if (result && result.status === 'accepted') return msRounded;
      if (result && result.status === 'rejected') {
        window.Notify.toast('renderer.main.alerts.crono_edit_rejected');
        return null;
      }
      log.warn('Manual elapsed edit outcome could not be confirmed:', result);
      window.Notify.toast('renderer.main.alerts.crono_edit_indeterminate', { duration: 'long' });
      return null;
    }

    log.warn('[crono] setCronoElapsed unavailable; manual elapsed edit ignored');
    window.Notify.toast('renderer.main.alerts.crono_edit_unavailable', { duration: 'long' });
    return null;
  }

  // =============================================================================
  // Controller factory
  // =============================================================================
  function createController(options = {}) {
    const elements = options.elements || {};
    const electronAPI = options.electronAPI || null;
    const { onWindowRequestBlocked } = options;

    const deps = {
      obtenerSeparadoresDeNumeros: options.obtenerSeparadoresDeNumeros,
      formatearNumero: options.formatearNumero,
      getLanguageId: typeof options.getLanguageId === 'function' ? options.getLanguageId : () => null,
      getCurrentCount: options.getCurrentCount,
      getSettingsCache: typeof options.getSettingsCache === 'function' ? options.getSettingsCache : () => null,
    };

    let playIconName = (typeof options.playIconName === 'string') ? options.playIconName : 'play';
    let pauseIconName = (typeof options.pauseIconName === 'string') ? options.pauseIconName : 'pause';

    let elapsed = 0;
    let running = false;
    let hasObservedState = false;
    let measurement = null;
    let cronoEditing = false;
    let baselineDisplay = null;
    let bound = false;
    let toggleNames = null;

    const updateToggleName = () => {
      if (!elements.tToggle || !toggleNames) return;
      const name = running ? toggleNames.pause : toggleNames.start;
      if (elements.tToggle.getAttribute('aria-label') !== name) {
        elements.tToggle.setAttribute('aria-label', name);
      }
    };

    const updateToggleNames = (names) => {
      toggleNames = names;
      updateToggleName();
    };

    const updateIcons = (icons = {}) => {
      if (typeof icons.playIconName === 'string') playIconName = icons.playIconName;
      if (typeof icons.pauseIconName === 'string') pauseIconName = icons.pauseIconName;
      applyToggleIcon(elements.tToggle, running ? pauseIconName : playIconName);
    };

    const showRealWpm = (value = '', unavailable = false) => {
      if (elements.realWpmDisplay) elements.realWpmDisplay.textContent = value || '\u00a0';
      if (elements.realWpmUnavailable) elements.realWpmUnavailable.hidden = !unavailable;
    };

    const formatRealWpm = () => {
      measurement.suspended = false;
      try {
        const { separadorMiles, separadorDecimal } = deps.obtenerSeparadoresDeNumeros(
          deps.getLanguageId(),
          deps.getSettingsCache()
        );
        showRealWpm(deps.formatearNumero(measurement.wpm, separadorMiles, separadorDecimal) + ' WPM');
      } catch (error) {
        log.error('Real WPM formatting failed:', error);
        showRealWpm('', true);
      }
    };

    const updateRealWpm = ({ paused = false, formatOnly = false } = {}) => {
      if (!hasObservedState) return;
      const { stats, inputVersion, failed } = deps.getCurrentCount();
      const words = stats?.palabras;
      if (measurement && (measurement.inputVersion !== inputVersion || failed
        || (stats && measurement.words !== words) || !(elapsed > 0))) {
        measurement = null;
      }
      if (!(words > 0) || !(elapsed > 0)) {
        if (measurement) measurement.suspended = true;
        showRealWpm('', failed && !running && elapsed > 0);
        return;
      }

      if (!formatOnly && !running && (paused || !measurement || measurement.elapsed !== elapsed)) {
        measurement = {
          inputVersion,
          words,
          elapsed,
          wpm: (words / (elapsed / 1000)) * 60,
          suspended: false,
        };
        formatRealWpm();
      } else if (measurement && (formatOnly || measurement.suspended)) {
        formatRealWpm();
      } else if (!measurement) {
        showRealWpm();
      }
    };

    const handleState = (state) => {
      const wasRunning = running;
      const previousElapsed = elapsed;
      const firstState = !hasObservedState;
      hasObservedState = true;
      elapsed = typeof state?.elapsed === 'number' ? state.elapsed : 0;
      running = !!state?.running;
      const { cronoDisplay, tToggle } = elements;
      if (cronoDisplay) {
        cronoDisplay.disabled = running;
        if (running) setCronoDisplayInvalidState(cronoDisplay, false);
        if (!cronoEditing) cronoDisplay.value = state?.display || formatCrono(elapsed);
      }
      applyToggleIcon(tToggle, running ? pauseIconName : playIconName);
      updateToggleName();

      if (firstState || elapsed === 0 || (!running && (wasRunning || previousElapsed !== elapsed))) {
        updateRealWpm({ paused: wasRunning && !running });
      }
    };

    const closeFlotanteWindow = async () => {
      await closeFlotante({ electronAPI, toggleVF: elements.toggleVF, onWindowRequestBlocked });
    };

    const bind = () => {
      if (bound) return;
      bound = true;

      if (elements.tToggle) {
        elements.tToggle.addEventListener('click', () => {
          if (electronAPI && typeof electronAPI.sendCronoToggle === 'function') {
            try {
              electronAPI.sendCronoToggle();
            } catch (error) {
              log.error('Stopwatch toggle request failed (ignored):', error);
            }
          } else {
            log.warn('[crono] sendCronoToggle unavailable; toggle action ignored');
          }
        });
      }

      if (elements.tReset) {
        elements.tReset.addEventListener('click', () => {
          if (electronAPI && typeof electronAPI.sendCronoReset === 'function') {
            try {
              electronAPI.sendCronoReset();
            } catch (error) {
              log.error('Stopwatch reset request failed (ignored):', error);
            }
          } else {
            log.warn('[crono] sendCronoReset unavailable; reset action ignored');
          }
        });
      }

      if (elements.toggleVF) {
        // This switch is a best-effort control, not an authoritative view of the floating window's lifecycle.
        // Rapid open/close reversals may leave the switch out of sync or a new open request unfulfilled.
        // Main retains ownership of the window and stopwatch state; these cases are recoverable.
        elements.toggleVF.addEventListener('change', async () => {
          const wantOpen = !!elements.toggleVF.checked;
          setToggleChecked(elements.toggleVF, wantOpen);

          if (wantOpen) {
            await openFlotante({ electronAPI, toggleVF: elements.toggleVF, onWindowRequestBlocked });
          } else {
            await closeFlotanteWindow();
          }
        });
      }

      if (electronAPI && typeof electronAPI.onFlotanteClosed === 'function') {
        try {
          electronAPI.onFlotanteClosed(() => {
            setToggleChecked(elements.toggleVF, false);
          });
        } catch (error) {
          log.warn('onFlotanteClosed registration failed; flotante toggle may desync:', error);
        }
      } else if (electronAPI) {
        log.warn('[crono] onFlotanteClosed unavailable; flotante toggle may desync');
      }

      if (elements.cronoDisplay) {
        elements.cronoDisplay.addEventListener('focus', () => {
          cronoEditing = true;
          baselineDisplay = elements.cronoDisplay.value;
        });

        elements.cronoDisplay.addEventListener('input', () => {
          setCronoDisplayInvalidState(
            elements.cronoDisplay,
            parseCronoInput(elements.cronoDisplay.value) === null
          );
        });

        elements.cronoDisplay.addEventListener('blur', () => {
          cronoEditing = false;
          void applyManualTime({
            value: elements.cronoDisplay.value,
            cronoDisplay: elements.cronoDisplay,
            cronoModule: window.RendererCrono,
            electronAPI,
            elapsed,
            running,
            baselineDisplay
          });
          setCronoDisplayInvalidState(elements.cronoDisplay, false);
          baselineDisplay = null;
        });

        elements.cronoDisplay.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            elements.cronoDisplay.blur();
          }
        });
      }
    };

    updateIcons({ playIconName, pauseIconName });

    return {
      bind,
      handleState,
      handleCountChange: () => updateRealWpm(),
      refreshNumberFormatting: () => updateRealWpm({ formatOnly: true }),
      updateIcons,
      updateToggleNames,
      getState: () => ({
        elapsed,
        running,
        cronoEditing
      })
    };
  }

  // =============================================================================
  // Module surface
  // =============================================================================
  window.RendererCrono = {
    formatCrono,
    parseCronoInput,
    openFlotante,
    closeFlotante,
    applyManualTime,
    createController
  };
})();

// =============================================================================
// End of public/js/crono.js
// =============================================================================
