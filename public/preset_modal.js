// public/preset_modal.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Enforce required bootstrap dependencies and modal DOM before normal interaction.
// - Consume preset-init and settings updates from presetAPI.
// - Keep translated copy, text direction, form limits, and counters synchronized.
// - Keep the form locked until the first preset payload is presented successfully.
// - Send validated create/edit requests through presetAPI.

(function () {

  // =============================================================================
  // Logger and required bridge boundary
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    if (typeof window.close === 'function') window.close();
    throw new Error('[preset_modal] window.getLogger unavailable; cannot continue');
  }
  let log;
  try {
    log = window.getLogger('preset-modal');
  } catch (error) {
    if (typeof window.close === 'function') window.close();
    throw error;
  }

  const presetApi = window.presetAPI;
  if (!presetApi
    || typeof presetApi.onInit !== 'function'
    || typeof presetApi.createPreset !== 'function'
    || typeof presetApi.editPreset !== 'function') {
    log.error('BOOTSTRAP: required presetAPI methods unavailable; closing modal.');
    if (typeof window.close === 'function') window.close();
    return;
  }

  document.addEventListener('DOMContentLoaded', function () {
    // =============================================================================
    // DOM references and required bootstrap guard
    // =============================================================================
    const headingEl = document.getElementById('presetHeading');
    const formEl = document.getElementById('presetForm');
    const nameEl = document.getElementById('presetName');
    const nameErrorEl = document.getElementById('presetNameError');
    const wpmEl = document.getElementById('presetWpm');
    const wpmErrorEl = document.getElementById('presetWpmError');
    const wpmAdjustmentEl = document.getElementById('presetWpmAdjustment');
    const descEl = document.getElementById('presetDesc');
    const btnSave = document.getElementById('btnSave');
    const btnCancel = document.getElementById('btnCancel');
    const charCountEl = document.getElementById('charCount');
    const hintEl = document.querySelector('.hint');

    if (!headingEl || !formEl || !nameEl || !nameErrorEl || !wpmEl || !wpmErrorEl || !wpmAdjustmentEl
      || !descEl || !btnSave || !btnCancel || !charCountEl) {
      log.error('BOOTSTRAP: required preset modal DOM unavailable; initialization cannot continue.');
      if (typeof window.close === 'function') window.close();
      return;
    }

    // Do not expose the form if a required notification dependency failed to establish.
    setPresetFormInteractionLocked(true);
    if (!window.Notify || typeof window.Notify.alert !== 'function') {
      log.error('BOOTSTRAP: required Notify.alert unavailable; closing preset modal.');
      if (typeof window.close === 'function') window.close();
      return;
    }

    // =============================================================================
    // Constants / limits
    // =============================================================================
    const { AppConstants } = window;
    if (!AppConstants) {
      log.error('BOOTSTRAP: AppConstants unavailable; closing modal.');
      if (typeof window.close === 'function') window.close();
      return;
    }
    const { DEFAULT_LANG, PRESET_DESC_MAX, PRESET_NAME_MAX, WPM_MIN, WPM_MAX } = AppConstants;

    const descMaxLength = PRESET_DESC_MAX;
    const nameMaxLength = PRESET_NAME_MAX;
    wpmEl.min = String(WPM_MIN);
    wpmEl.max = String(WPM_MAX);
    nameEl.maxLength = nameMaxLength;
    descEl.maxLength = descMaxLength;

    // =============================================================================
    // Modal state
    // =============================================================================
    let mode = 'new';
    let originalName = null;
    let readingTestMeasuredWpm = null;
    let idiomaActual = DEFAULT_LANG;
    let presetTranslationsEstablished = false;
    let presetInitialPayloadPresentationEstablished = false;
    let presetInitializationAborted = false;
    let presetI18nTerminal = false;
    let presetSemanticQueue = Promise.resolve();

    // =============================================================================
    // Renderer i18n and form presentation
    // =============================================================================
    const {
      transitionRendererTranslations,
      tRenderer,
      msgRenderer,
      resolveUserTextDirection,
    } = window.RendererI18n || {};
    if (!transitionRendererTranslations || !tRenderer || !msgRenderer || !resolveUserTextDirection) {
      reportTerminalPresetI18nFailure('startup-api');
      throw new Error('[preset_modal] RendererI18n unavailable; cannot continue');
    }
    const tr = (path) => tRenderer(path);
    const mr = (path, params = {}) => msgRenderer(path, params);

    function updateCharCount() {
      const currentLength = descEl.value ? descEl.value.length : 0;
      const remaining = Math.max(0, descMaxLength - currentLength);
      charCountEl.textContent = mr('renderer.presets.preset_modal.char_count', { remaining });
    }

    function updatePresetDescriptionDirection() {
      const direction = resolveUserTextDirection(descEl.value || '');
      descEl.setAttribute('dir', direction);
      return direction;
    }

    function setPresetFormInteractionLocked(locked) {
      [nameEl, wpmEl, descEl, btnSave].forEach((element) => {
        element.disabled = locked === true;
      });
    }

    function establishInitialPresetPayloadPresentation() {
      if (presetInitialPayloadPresentationEstablished) return;
      presetInitialPayloadPresentationEstablished = true;
      setPresetFormInteractionLocked(false);
    }

    async function applyPresetTranslations(modeForHeading = mode) {
      const isEdit = modeForHeading === 'edit';
      const headingKey = isEdit ? 'renderer.presets.preset_modal.heading_edit' : 'renderer.presets.preset_modal.heading_new';
      const titleKey = isEdit ? 'renderer.presets.preset_modal.title_edit' : 'renderer.presets.preset_modal.title_new';
      document.title = tr(titleKey);
      headingEl.textContent = tr(headingKey);
      const nameLabel = document.getElementById('presetNameLabel');
      const wpmLabel = document.getElementById('presetWpmLabel');
      const descriptionLabel = document.getElementById('presetDescriptionLabel');
      if (nameLabel && nameLabel.firstChild) nameLabel.firstChild.textContent = tr('renderer.presets.preset_modal.name');
      if (wpmLabel && wpmLabel.firstChild) wpmLabel.firstChild.textContent = tr('renderer.presets.preset_modal.wpm');
      if (descriptionLabel && descriptionLabel.firstChild) descriptionLabel.firstChild.textContent = tr('renderer.presets.preset_modal.description');
      if (nameEl) nameEl.placeholder = tr('renderer.presets.preset_modal.name_placeholder');
      if (descEl) descEl.placeholder = tr('renderer.presets.preset_modal.description_placeholder');
      if (charCountEl) charCountEl.textContent = mr('renderer.presets.preset_modal.char_count', { remaining: descMaxLength });
      if (hintEl) hintEl.textContent = tr('renderer.presets.preset_modal.hint');
      if (btnSave) btnSave.textContent = tr('renderer.presets.preset_modal.save');
      if (btnCancel) btnCancel.textContent = tr('renderer.presets.preset_modal.cancel');
      if (!nameErrorEl.hidden) nameErrorEl.textContent = tr('renderer.presets.alerts.name_empty');
      if (!wpmErrorEl.hidden) wpmErrorEl.textContent = formatWpmValidationMessage();
      renderWpmAdjustment();
    }

    async function applyPresetLanguagePresentation() {
      await applyPresetTranslations(mode);
      updatePresetDescriptionDirection();
      updateCharCount();
    }

    async function transitionPresetTranslations(language) {
      await transitionRendererTranslations(language || DEFAULT_LANG, {
        applyTranslations: async ({ language: appliedLanguage }) => {
          idiomaActual = appliedLanguage;
          await applyPresetLanguagePresentation();
        },
      });
      presetTranslationsEstablished = true;
    }

    // =============================================================================
    // Semantic work and i18n failure handling
    // =============================================================================

    function enqueuePresetSemanticWork(work) {
      const run = async () => {
        // A queued continuation can run after this modal starts closing. Do not admit work after terminal i18n failure or aborted initialization.
        if (presetI18nTerminal || presetInitializationAborted) return;
        return work();
      };
      presetSemanticQueue = presetSemanticQueue.then(run, run);
      return presetSemanticQueue;
    }

    async function getPresetSettingsLanguage() {
      if (typeof presetApi.getSettings !== 'function') {
        log.warn('presetAPI.getSettings missing; using default language.');
        return DEFAULT_LANG;
      }
      try {
        const settings = await presetApi.getSettings();
        return settings && settings.language ? settings.language : DEFAULT_LANG;
      } catch (error) {
        log.warn('presetAPI.getSettings failed; using default language:', error);
        return DEFAULT_LANG;
      }
    }

    function getEffectivePresetLanguage(language) {
      return typeof language === 'string' && language.trim() ? language.trim() : DEFAULT_LANG;
    }

    async function applyPresetTranslationUpdate(language) {
      try {
        await transitionPresetTranslations(language);
        return true;
      } catch (error) {
        if (error && error.rendererI18nTransition) {
          reportPresetI18nFailure(error, {
            startup: !presetTranslationsEstablished,
          });
        } else {
          log.error('Preset modal semantic update failed:', error);
        }
        return false;
      }
    }

    function reportPresetI18nFailure(error, { startup = false } = {}) {
      const transition = error && error.rendererI18nTransition;
      if (!transition) {
        return;
      }
      if (!startup && transition && transition.hadEstablishedState && !transition.restorationFailed) {
        log.error('Preset modal language transition failed; previous translation state remains authoritative:', error);
        return;
      }
      log.error('Preset modal i18n failure requires window closure:', error);
      reportTerminalPresetI18nFailure(startup ? 'startup' : 'transition-restoration');
    }

    function reportTerminalPresetI18nFailure(kind) {
      if (presetI18nTerminal) return;
      presetI18nTerminal = true;
      setPresetFormInteractionLocked(true);
      if (typeof presetApi.reportRendererI18nFailure !== 'function') {
        log.warn('presetAPI.reportRendererI18nFailure unavailable (ignored); closing failed renderer locally.');
        if (typeof window.close === 'function') window.close();
        return;
      }
      try {
        presetApi.reportRendererI18nFailure({ kind });
      } catch (error) {
        log.warn('presetAPI.reportRendererI18nFailure failed (ignored); closing failed renderer locally:', error);
        if (typeof window.close === 'function') window.close();
      }
    }

    // =============================================================================
    // Preset payload and persistence
    // =============================================================================

    function applyIncomingPresetPayload(payload) {
      setFieldError(nameEl, nameErrorEl, '');
      setFieldError(wpmEl, wpmErrorEl, '');
      readingTestMeasuredWpm = null;
      if (payload.mode === 'edit') {
        mode = 'edit';
        originalName = payload.preset.name;
        nameEl.value = payload.preset.name;
        descEl.value = payload.preset.description;
        wpmEl.value = Math.round(payload.preset.wpm);
        return;
      }

      mode = 'new';

      if (typeof payload.wpm === 'number') {
        wpmEl.value = Math.round(payload.wpm);
        if (!nameEl.value.trim()) nameEl.value = `${Math.round(payload.wpm)}wpm`;
        if (isValidWpm(payload.wpm) && Number.isInteger(payload.readingTestMeasuredWpm)
          && payload.readingTestMeasuredWpm >= 0 && payload.readingTestMeasuredWpm !== Math.round(payload.wpm)) {
          readingTestMeasuredWpm = payload.readingTestMeasuredWpm;
        }
      }
    }

    function renderWpmAdjustment() {
      const adjusted = readingTestMeasuredWpm !== null;
      wpmAdjustmentEl.textContent = adjusted
        ? mr('renderer.presets.preset_modal.reading_test_adjustment', {
          measuredWpm: readingTestMeasuredWpm,
          presetWpm: wpmEl.value,
        })
        : '';
      wpmAdjustmentEl.hidden = !adjusted;
    }

    async function savePreset(preset) {
      const editing = mode === 'edit';
      let result;
      try {
        result = editing ? await presetApi.editPreset(originalName, preset) : await presetApi.createPreset(preset);
      } catch (error) {
        log.error('Preset modal save request failed:', error);
        window.Notify.alert('renderer.presets.alerts.process_error');
        return;
      }
      if (result?.ok === true) {
        window.close();
        return;
      }
      if (result?.code === 'CANCELLED') return;
      log.error('Preset modal save response failed:', editing ? 'edit' : 'create', result);
      const failureKey = result?.code === 'PRESET_CONTEXT_CHANGED' ? 'renderer.presets.alerts.save_context_changed'
        : (editing ? 'renderer.presets.alerts.edit_error' : 'renderer.presets.alerts.create_error');
      window.Notify.alert(failureKey);
    }

    // =============================================================================
    // Bridge listener registration and initialization
    // =============================================================================

    function registerPresetSettingsChanged() {
      if (typeof presetApi.onSettingsChanged !== 'function') {
        log.error('BOOTSTRAP: presetAPI.onSettingsChanged unavailable; closing modal before normal interaction.');
        reportTerminalPresetI18nFailure('settings-listener');
        return false;
      }
      try {
        presetApi.onSettingsChanged((settings) => {
          if (presetI18nTerminal) return;
          enqueuePresetSemanticWork(async () => {
            const nextLang = settings && typeof settings.language === 'string' ? settings.language.trim() : '';
            if (!nextLang || nextLang === idiomaActual) return;
            await applyPresetTranslationUpdate(nextLang);
          });
        });
        return true;
      } catch (error) {
        log.error('BOOTSTRAP: presetAPI.onSettingsChanged registration failed; closing modal before normal interaction:', error);
        reportTerminalPresetI18nFailure('settings-listener');
        return false;
      }
    }

    function registerPresetInit() {
      try {
        presetApi.onInit((payload) => {
          if (presetI18nTerminal || presetInitializationAborted) return;
          const invalidEdit = payload && payload.mode === 'edit' && (
            !payload.preset
            || typeof payload.preset.name !== 'string'
            || !payload.preset.name.trim()
            || typeof payload.preset.wpm !== 'number'
            || !Number.isFinite(payload.preset.wpm)
            || payload.preset.wpm < WPM_MIN
            || payload.preset.wpm > WPM_MAX
            || typeof payload.preset.description !== 'string'
          );
          if (!payload || invalidEdit) {
            if (!presetInitialPayloadPresentationEstablished) {
              presetInitializationAborted = true;
              setPresetFormInteractionLocked(true);
              log.error(invalidEdit
                ? 'BOOTSTRAP: invalid preset-init edit payload; closing modal before initial presentation.'
                : 'BOOTSTRAP: invalid preset-init payload; closing modal before initial presentation.');
              if (typeof window.close === 'function') window.close();
              return;
            }
            log.warn(invalidEdit
              ? 'Invalid preset-init edit payload ignored; preserving established modal presentation.'
              : 'Invalid preset-init payload ignored; preserving established modal presentation.');
            return;
          }
          enqueuePresetSemanticWork(async () => {
            applyIncomingPresetPayload(payload);
            const needsInitialSettingsAcquisition = !presetInitialPayloadPresentationEstablished;
            if (presetTranslationsEstablished) {
              try {
                await applyPresetLanguagePresentation();
                if (presetI18nTerminal || presetInitializationAborted) return;
                establishInitialPresetPayloadPresentation();
              } catch (error) {
                log.error('Preset modal required language presentation failed:', error);
                reportTerminalPresetI18nFailure('semantic-application');
                return;
              }
            }
            if (!needsInitialSettingsAcquisition) {
              btnSave.focus({ preventScroll: true });
              return;
            }
            const language = getEffectivePresetLanguage(await getPresetSettingsLanguage());
            if (presetI18nTerminal || presetInitializationAborted) return;
            if (!presetTranslationsEstablished || language !== idiomaActual) {
              if (!await applyPresetTranslationUpdate(language)) {
                return;
              }
            }
            if (presetI18nTerminal || presetInitializationAborted) return;
            establishInitialPresetPayloadPresentation();
            btnSave.focus({ preventScroll: true });
          });
        });
        return true;
      } catch (error) {
        log.error('BOOTSTRAP: presetAPI.onInit listener setup failed; closing modal before normal interaction:', error);
        if (typeof window.close === 'function') window.close();
        return false;
      }
    }

    if (!registerPresetInit()) return;
    if (presetInitializationAborted || presetI18nTerminal) return;
    if (!registerPresetSettingsChanged()) return;

    // =============================================================================
    // Input validation / preset builder
    // =============================================================================
    function setFieldError(input, messageEl, message) {
      messageEl.textContent = message;
      messageEl.hidden = !message;
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }

    function isValidWpm(wpm) {
      return Number.isFinite(wpm) && wpm >= WPM_MIN && wpm <= WPM_MAX;
    }

    function formatWpmValidationMessage() {
      return mr('renderer.presets.alerts.wpm_invalid', { min: WPM_MIN, max: WPM_MAX });
    }

    function buildPresetFromInputs() {
      const name = (nameEl.value || '').trim();
      const wpm = Number(wpmEl.value);
      const desc = (descEl.value || '').trim();

      const validWpm = isValidWpm(wpm);
      setFieldError(nameEl, nameErrorEl, name ? '' : tr('renderer.presets.alerts.name_empty'));
      setFieldError(wpmEl, wpmErrorEl, validWpm ? '' : formatWpmValidationMessage());
      if (!name || !validWpm) {
        (name ? wpmEl : nameEl).focus();
        return null;
      }

      return { name, wpm: Math.round(wpm), description: desc };
    }

    // =============================================================================
    // UI event listeners
    // =============================================================================
    descEl.addEventListener('input', () => {
      if (presetI18nTerminal) return;
      if (descEl.value.length > descMaxLength) {
        descEl.value = descEl.value.substring(0, descMaxLength);
      }
      updatePresetDescriptionDirection();
      updateCharCount();
    });

    nameEl.addEventListener('input', () => {
      if (presetI18nTerminal) return;
      if (nameEl.value.length >= nameMaxLength) {
        nameEl.value = nameEl.value.substring(0, nameMaxLength);
      }
      if (!nameErrorEl.hidden && nameEl.value.trim()) setFieldError(nameEl, nameErrorEl, '');
    });

    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (presetI18nTerminal || presetInitializationAborted || !presetInitialPayloadPresentationEstablished) return;
      const preset = buildPresetFromInputs();
      if (!preset) return;

      await savePreset(preset);
    });

    btnCancel.addEventListener('click', () => {
      window.close();
    });

    wpmEl.addEventListener('input', () => {
      if (presetI18nTerminal) return;
      if (readingTestMeasuredWpm !== null) {
        readingTestMeasuredWpm = null;
        renderWpmAdjustment();
      }
      if (!wpmErrorEl.hidden && isValidWpm(Number(wpmEl.value))) setFieldError(wpmEl, wpmErrorEl, '');
    });

    wpmEl.addEventListener('change', () => {
      if (presetI18nTerminal || nameEl.value.trim()) return;
      const wpm = Number(wpmEl.value);
      if (!isValidWpm(wpm)) return;
      nameEl.value = `${Math.round(wpm)}wpm`;
      if (!nameErrorEl.hidden) setFieldError(nameEl, nameErrorEl, '');
    });

  });
})();

// =============================================================================
// End of public/preset_modal.js
// =============================================================================
