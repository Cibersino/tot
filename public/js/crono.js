// public/js/crono.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer-side stopwatch helpers and controller.
// Responsibilities:
// - Adapt shared stopwatch time utilities for renderer formatting and manual input.
// - Compute real WPM from elapsed time and current text.
// - Apply received stopwatch state to the main renderer UI.
// - Coordinate Floating Stopwatch bridge calls and post-open state refresh.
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
  // Stopwatch formatting and WPM helpers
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

  async function openFlotante({
    electronAPI,
    toggleVF,
    onWindowRequestBlocked,
    cronoDisplay,
    cronoEditing,
    tToggle,
    setElapsedRunning,
    playIconName = 'play',
    pauseIconName = 'pause'
  }) {
    if (!await requestFloatingWindow({ electronAPI, toggleVF, onWindowRequestBlocked }, true)) return null;

    if (typeof electronAPI.getCronoState !== 'function') {
      log.warn('getCronoState unavailable; direct stopwatch refresh skipped after Floating Stopwatch open');
      return null;
    }
    try {
      const state = await electronAPI.getCronoState();
      if (!state) {
        log.warn('getCronoState returned no state; direct stopwatch refresh skipped after Floating Stopwatch open');
        return null;
      }

      const elapsed = typeof state.elapsed === 'number' ? state.elapsed : 0;
      const running = !!state.running;
      if (setElapsedRunning) setElapsedRunning(elapsed, running);
      if (cronoDisplay && !cronoEditing) {
        cronoDisplay.value = state.display || formatCrono(elapsed);
      }
      applyToggleIcon(tToggle, running ? pauseIconName : playIconName);
      return { elapsed, running, display: cronoDisplay ? cronoDisplay.value : state.display };
    } catch (error) {
      log.warn('Floating Stopwatch post-open state refresh failed (ignored):', error);
      return null;
    }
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
      contarTexto: options.contarTexto,
      obtenerSeparadoresDeNumeros: options.obtenerSeparadoresDeNumeros,
      formatearNumero: options.formatearNumero,
      getLanguageId: typeof options.getLanguageId === 'function' ? options.getLanguageId : () => null,
      getCurrentText: typeof options.getCurrentText === 'function' ? options.getCurrentText : () => '',
      getSettingsCache: typeof options.getSettingsCache === 'function' ? options.getSettingsCache : () => null,
    };

    let playIconName = (typeof options.playIconName === 'string') ? options.playIconName : 'play';
    let pauseIconName = (typeof options.pauseIconName === 'string') ? options.pauseIconName : 'pause';

    let elapsed = 0;
    let running = false;
    let lastComputedElapsedForWpm = null;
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

    const updateDeps = (next = {}) => {
      if (next.contarTexto) deps.contarTexto = next.contarTexto;
      if (next.obtenerSeparadoresDeNumeros) deps.obtenerSeparadoresDeNumeros = next.obtenerSeparadoresDeNumeros;
      if (next.formatearNumero) deps.formatearNumero = next.formatearNumero;
      if (typeof next.getLanguageId === 'function') deps.getLanguageId = next.getLanguageId;
      if (typeof next.getCurrentText === 'function') deps.getCurrentText = next.getCurrentText;
      if (typeof next.getSettingsCache === 'function') deps.getSettingsCache = next.getSettingsCache;
    };

    const showRealWpm = (value = '', unavailable = false) => {
      if (elements.realWpmDisplay) elements.realWpmDisplay.textContent = value || '\u00a0';
      if (elements.realWpmUnavailable) elements.realWpmUnavailable.hidden = !unavailable;
    };

    const refreshRealWpm = (text) => {
      try {
        if (!text || !(elapsed > 0)) {
          showRealWpm();
          return;
        }
        const words = deps.contarTexto(text)?.palabras;
        if (!(words > 0)) {
          showRealWpm();
          return;
        }
        const { separadorMiles, separadorDecimal } = deps.obtenerSeparadoresDeNumeros(
          deps.getLanguageId(),
          deps.getSettingsCache()
        );
        const wpm = (words / (elapsed / 1000)) * 60;
        showRealWpm(deps.formatearNumero(wpm, separadorMiles, separadorDecimal) + ' WPM');
      } catch (error) {
        log.error('Real WPM update failed:', error);
        showRealWpm('', true);
      }
    };

    const handleState = (state) => {
      const wasRunning = running;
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

      if (!running && (wasRunning || lastComputedElapsedForWpm !== elapsed)) {
        refreshRealWpm(deps.getCurrentText());
        lastComputedElapsedForWpm = elapsed;
      }
    };

    const handleTextChange = (previousText, nextText) => {
      if (previousText === nextText) return;
      if (running || !nextText) {
        lastComputedElapsedForWpm = null;
        showRealWpm();
        return;
      }
      refreshRealWpm(nextText);
      lastComputedElapsedForWpm = elapsed;
    };

    const openFlotanteWindow = async () => {
      const openResult = await openFlotante({
        electronAPI,
        onWindowRequestBlocked,
        toggleVF: elements.toggleVF,
        cronoDisplay: elements.cronoDisplay,
        cronoEditing,
        tToggle: elements.tToggle,
        setElapsedRunning: (elapsedVal, runningVal) => {
          elapsed = elapsedVal;
          running = runningVal;
          updateToggleName();
        },
        playIconName,
        pauseIconName
      });
      if (openResult && typeof openResult.elapsed === 'number') {
        lastComputedElapsedForWpm = openResult.elapsed;
      }
      return openResult;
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
            await openFlotanteWindow();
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
      handleTextChange,
      updateIcons,
      updateToggleNames,
      updateDeps,
      getState: () => ({
        elapsed,
        running,
        prevRunning: running,
        lastComputedElapsedForWpm,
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
