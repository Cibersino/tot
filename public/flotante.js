// public/flotante.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer logic for the flotante window.
// Responsibilities:
// - Acquire DOM elements for timer + controls and report missing elements.
// - Render stopwatch state and format display with a fallback formatter.
// - Apply i18n labels and react to settings changes.
// - Wire flotanteAPI callbacks and send control commands.
// - Handle local input (buttons and keyboard) for toggle/reset.

// =============================================================================
// Logger / globals
// =============================================================================

function terminateFlotanteBootstrap(log, message, cause) {
  try {
    if (log) {
      if (typeof cause === 'undefined') {
        log.error(message);
      } else {
        log.error(message, cause);
      }
    }
  } finally {
    if (typeof window.close === 'function') window.close();
  }

  if (typeof cause === 'undefined') {
    throw new Error(message);
  }
  throw new Error(message, { cause });
}

if (typeof window.getLogger !== 'function') {
  terminateFlotanteBootstrap(null, '[flotante] window.getLogger unavailable; cannot continue');
}

let log;
try {
  log = window.getLogger('flotante');
} catch (error) {
  terminateFlotanteBootstrap(
    null,
    '[flotante] window.getLogger acquisition failed; cannot continue',
    error
  );
}

const rendererIcons = window.RendererIcons || null;
if (!rendererIcons || typeof rendererIcons.applyIconToElement !== 'function') {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: RendererIcons.applyIconToElement unavailable; closing Floating Stopwatch before normal interaction.'
  );
}

// =============================================================================
// Constants / config
// =============================================================================

const { AppConstants } = window;
if (!AppConstants) {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: AppConstants unavailable; closing Floating Stopwatch before normal interaction.'
  );
}
const { DEFAULT_LANG } = AppConstants;

// =============================================================================
// DOM wiring
// =============================================================================

const cronoEl = document.getElementById('crono');
const btnToggle = document.getElementById('toggle');
const btnReset = document.getElementById('reset');

// flotante.html provides these IDs; #crono is tolerated, but either missing control terminates bootstrap.
if (!cronoEl) {
  log.error('element #crono not found');
}
if (!btnToggle) {
  log.error('element #toggle not found');
}
if (!btnReset) {
  log.error('element #reset not found');
}

if (!btnToggle || !btnReset) {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: required Floating Stopwatch controls unavailable; closing window before normal interaction.'
  );
}

if (!window.flotanteAPI) {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: flotanteAPI unavailable; closing Floating Stopwatch before normal interaction.'
  );
}
if (typeof window.flotanteAPI.onState !== 'function') {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: flotanteAPI.onState unavailable; closing Floating Stopwatch before normal interaction.'
  );
}
if (typeof window.flotanteAPI.sendCommand !== 'function') {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: flotanteAPI.sendCommand unavailable; closing Floating Stopwatch before normal interaction.'
  );
}
if (typeof window.flotanteAPI.getSettings !== 'function') {
  log.warn('flotanteAPI.getSettings missing; using default language (ignored).');
}
// =============================================================================
// Shared state
// =============================================================================

let lastState = { elapsed: 0, running: false, display: '00:00:00' };
let playIconName = 'play';
let pauseIconName = 'pause';
let translationsLoadedFor = null;
let flotanteTerminal = false;
let flotanteSemanticQueue = Promise.resolve();
let toggleNames = null;
const { transitionRendererTranslations, tRenderer } = window.RendererI18n || {};
if (!transitionRendererTranslations || !tRenderer) {
  reportTerminalFlotanteI18nFailure('startup-api');
  throw new Error('[flotante] RendererI18n unavailable; cannot continue');
}

try {
  setFlotanteControlsLocked(true);
} catch (error) {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: Floating Stopwatch initial control lock failed; closing window before normal interaction.',
    error
  );
}

// =============================================================================
// Helpers
// =============================================================================

function setFlotanteControlsLocked(locked) {
  [btnToggle, btnReset].forEach((element) => {
    if (element) element.disabled = locked === true;
  });
}

function renderToggle() {
  const running = !!lastState.running;
  rendererIcons.applyIconToElement(btnToggle, running ? pauseIconName : playIconName, {
    preserveContent: false,
  });
  if (toggleNames) {
    const name = running ? toggleNames.pause : toggleNames.start;
    if (btnToggle.getAttribute('aria-label') !== name) btnToggle.setAttribute('aria-label', name);
  }
}

// Refresh view (expected to receive { elapsed, running, display })
function renderState(state) {
  if (flotanteTerminal) return;
  if (!state) return;
  lastState = Object.assign({}, lastState, state || {});
  // We prefer display if you send it
  if (cronoEl) {
    if (state.display) {
      cronoEl.textContent = state.display;
    } else if (typeof state.elapsed === 'number') {
      if (window.RendererCrono && typeof window.RendererCrono.formatCrono === 'function') {
        cronoEl.textContent = window.RendererCrono.formatCrono(state.elapsed);
      } else {
        log.warn('formatCrono unavailable; using simple formatter (ignored).');
        // simple fallback
        const totalSeconds = Math.floor(state.elapsed / 1000);
        const h = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
        const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
        const s = String(totalSeconds % 60).padStart(2, '0');
        cronoEl.textContent = `${h}:${m}:${s}`;
      }
    }
  }
  // Button status
  renderToggle();
}

async function applyFlotanteTranslations(languageId) {
  const targetLanguageId = typeof languageId === 'string' && languageId.trim()
    ? languageId.trim()
    : DEFAULT_LANG;
  await transitionRendererTranslations(targetLanguageId, {
    applyTranslations: ({ language }) => {
      playIconName = 'play';
      pauseIconName = 'pause';
      document.title = tRenderer('renderer.main.names.floating_window');
      if (cronoEl) cronoEl.setAttribute('aria-label', tRenderer('renderer.main.aria.crono_display'));
      toggleNames = {
        start: tRenderer('renderer.main.names.crono_start'),
        pause: tRenderer('renderer.main.names.crono_pause'),
      };
      renderToggle();
      if (btnReset) {
        const resetLabel = tRenderer('renderer.main.names.crono_reset');
        btnReset.setAttribute('aria-label', resetLabel);
        rendererIcons.applyIconToElement(btnReset, 'stop', {
          preserveContent: false,
          ariaLabel: resetLabel,
        });
      }
      translationsLoadedFor = language;
    },
  });
}

function reportFlotanteI18nFailure(error, { startup = false } = {}) {
  const transition = error && error.rendererI18nTransition;
  if (!transition) {
    return;
  }
  if (!startup && transition && transition.hadEstablishedState && !transition.restorationFailed) {
    log.error('Floating Stopwatch language transition failed; previous translation state remains authoritative:', error);
    return;
  }
  log.error('Floating Stopwatch i18n failure requires window closure:', error);
  reportTerminalFlotanteI18nFailure(startup ? 'startup' : 'transition-restoration');
}

function closeFlotanteAfterTerminalFailure() {
  if (typeof window.close !== 'function') {
    log.error('Floating Stopwatch local window close unavailable; terminal state remains active.');
    return;
  }
  try {
    window.close();
  } catch (error) {
    log.error('Floating Stopwatch local window close failed; terminal state remains active:', error);
  }
}

function enterFlotanteTerminalState() {
  if (flotanteTerminal) return false;
  flotanteTerminal = true;
  try {
    setFlotanteControlsLocked(true);
  } catch (error) {
    log.error('Floating Stopwatch terminal control lock failed (ignored); continuing terminal handling:', error);
  }
  return true;
}

function terminateFlotanteAfterUnexpectedFailure(message, error) {
  log.error(message, error);
  enterFlotanteTerminalState();
  closeFlotanteAfterTerminalFailure();
}

function reportTerminalFlotanteI18nFailure(kind) {
  if (!enterFlotanteTerminalState()) return;
  if (typeof window.flotanteAPI.reportRendererI18nFailure !== 'function') {
    log.warn('flotanteAPI.reportRendererI18nFailure unavailable (ignored); closing failed renderer locally.');
    closeFlotanteAfterTerminalFailure();
    return;
  }
  try {
    window.flotanteAPI.reportRendererI18nFailure({ kind });
  } catch (error) {
    log.warn('flotanteAPI.reportRendererI18nFailure failed (ignored); closing failed renderer locally:', error);
    closeFlotanteAfterTerminalFailure();
  }
}

// =============================================================================
// Bridge integration (flotanteAPI)
// =============================================================================

// onState now listens to 'crono-state' (main)
try {
  window.flotanteAPI.onState((state) => {
    if (flotanteTerminal) return;
    try {
      renderState(state);
    } catch (error) {
      log.error('Floating Stopwatch state render failed:', error);
    }
  });
} catch (error) {
  terminateFlotanteBootstrap(
    log,
    'BOOTSTRAP: flotanteAPI.onState registration failed; closing Floating Stopwatch before normal interaction.',
    error
  );
}

// =============================================================================
// Bootstrapping
// =============================================================================

function enqueueFlotanteSemanticWork(work) {
  const run = async () => {
    // Main-process closure is asynchronous. Do not admit queued semantic work after this window has entered a terminal failure state.
    if (flotanteTerminal) return;
    return work();
  };
  flotanteSemanticQueue = flotanteSemanticQueue.then(run, run);
  return flotanteSemanticQueue;
}

function enqueueFlotanteSettingsApplication(settings) {
  const run = async () => {
    const nextLang = settings && settings.language ? settings.language : '';
    if (!nextLang || nextLang === translationsLoadedFor) return;
    try {
      await applyFlotanteTranslations(nextLang);
    } catch (error) {
      reportFlotanteI18nFailure(error);
    }
  };
  // Preload listeners do not await async callbacks. Admit full settings snapshots after the preceding root semantic operation has settled.
  return enqueueFlotanteSemanticWork(run);
}

if (typeof window.flotanteAPI.onSettingsChanged !== 'function') {
  log.error('BOOTSTRAP: flotanteAPI.onSettingsChanged unavailable; closing window before normal interaction.');
  reportTerminalFlotanteI18nFailure('settings-listener');
} else {
  try {
    window.flotanteAPI.onSettingsChanged((settings) => enqueueFlotanteSettingsApplication(settings));
  } catch (error) {
    log.error('BOOTSTRAP: flotanteAPI.onSettingsChanged registration failed; closing window before normal interaction:', error);
    reportTerminalFlotanteI18nFailure('settings-listener');
  }
}

// Start state and settings delivery before the initial transition so the main-owned stopwatch state remains current. 
// Bind commands only after the first required semantic presentation has completed successfully.
// Floating Stopwatch intentionally has no programmatic initial DOM focus.
enqueueFlotanteSemanticWork(async () => {
  let lang = DEFAULT_LANG;
  if (typeof window.flotanteAPI.getSettings === 'function') {
    try {
      const settings = await window.flotanteAPI.getSettings();
      if (settings && settings.language) lang = settings.language;
    } catch (error) {
      log.warn('BOOTSTRAP: flotanteAPI.getSettings failed; using default language:', error);
    }
  }

  try {
    await applyFlotanteTranslations(lang);
  } catch (error) {
    reportFlotanteI18nFailure(error, { startup: true });
    return;
  }

  try {
    bindFlotanteControls();
  } catch (error) {
    terminateFlotanteAfterUnexpectedFailure(
      'BOOTSTRAP: Floating Stopwatch control binding failed; closing window:',
      error
    );
    return;
  }

  try {
    setFlotanteControlsLocked(false);
  } catch (error) {
    terminateFlotanteAfterUnexpectedFailure(
      'BOOTSTRAP: Floating Stopwatch control unlock failed; closing window:',
      error
    );
  }
});

// =============================================================================
// UI events
// =============================================================================

function bindFlotanteControls() {
  btnToggle.addEventListener('click', () => {
    if (flotanteTerminal) return;
    window.flotanteAPI.sendCommand({ cmd: 'toggle' });
  });
  btnReset.addEventListener('click', () => {
    if (flotanteTerminal) return;
    window.flotanteAPI.sendCommand({ cmd: 'reset' });
  });

  // Local shortcuts apply only while the Floating Stopwatch has focus.
  window.addEventListener('keydown', (ev) => {
    if (flotanteTerminal || ev.defaultPrevented || ev.isComposing || ev.repeat) return;
    if (!ev.ctrlKey || !ev.shiftKey || ev.altKey || ev.metaKey || ev.getModifierState('AltGraph')) return;

    const isToggle = ev.key.toLowerCase() === 'p';
    const isReset = ev.key === 'Backspace';
    if ((!isToggle && !isReset) || (isToggle ? btnToggle.disabled : btnReset.disabled)) return;

    ev.preventDefault();
    window.flotanteAPI.sendCommand({ cmd: isToggle ? 'toggle' : 'reset' });
  });
}

// =============================================================================
// End of public/flotante.js
// =============================================================================
