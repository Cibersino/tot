// public/text_time_calculator.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer for the quick text/time calculator window.
// Responsibilities:
// - Load translations and number-format settings for the current language.
// - Keep the selected target plus raw editable values synchronized with the UI.
// - Delegate reading math and whole-second clock parsing/formatting to shared pure helpers.
// - Keep startup strict for required owners while degrading cleanly for optional settings sync.
// - Render inline validation without toasts or developer noise for normal input mistakes.

(() => {
  let log = null;
  function failCalculatorBootstrap(error) {
    if (log) log.error('Text-time calculator bootstrap failed; closing window:', error);
    else console.error('Text-time calculator bootstrap failed; closing window:', error);
    try {
      if (typeof window.close === 'function') window.close();
    } catch (closeError) {
      if (log) log.error('Text-time calculator bootstrap close failed:', closeError);
      else console.error('Text-time calculator bootstrap close failed:', closeError);
    }
    throw error;
  }

  function initializeRequiredCalculatorDependency(initialize) {
    try {
      return initialize();
    } catch (error) {
      return failCalculatorBootstrap(error);
    }
  }
  // =============================================================================
  // Runtime dependencies and owner surfaces
  // =============================================================================
  // This window depends on stable renderer-owned globals for logging, i18n, formatting, reading duration, clock parsing, calculator math, and default language.
  if (typeof window.getLogger !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] window.getLogger unavailable; cannot continue'));
  }
  log = initializeRequiredCalculatorDependency(() => window.getLogger('text-time-calculator'));

  const textTimeCalculatorApi = window.textTimeCalculatorAPI || null;
  const canGetSettings = !!textTimeCalculatorApi
    && typeof textTimeCalculatorApi.getSettings === 'function';
  const canWatchSettings = !!textTimeCalculatorApi
    && typeof textTimeCalculatorApi.onSettingsChanged === 'function';
  let calculatorTerminal = false;
  // The earliest required-dependency failure occurs before the field constants exist.
  // Static markup already keeps those fields disabled at that point; defer the dynamic lock until the normal-control surface has been created.
  let calculatorInteractionControlsInitialized = false;

  const rendererI18n = window.RendererI18n || null;
  if (!rendererI18n
    || typeof rendererI18n.getPreferenceScope !== 'function'
    || typeof rendererI18n.transitionRendererTranslations !== 'function'
    || typeof rendererI18n.tRenderer !== 'function') {
    reportTerminalCalculatorI18nFailure('startup-api');
    throw new Error('[text_time_calculator] RendererI18n unavailable; cannot continue');
  }

  const formatCore = window.FormatCore || null;
  if (!formatCore || typeof formatCore.createFormatUtils !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] FormatCore.createFormatUtils unavailable; cannot continue'));
  }

  const stopwatchTimeCore = window.StopwatchTimeCore || null;
  if (!stopwatchTimeCore || typeof stopwatchTimeCore.createStopwatchTimeUtils !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] StopwatchTimeCore.createStopwatchTimeUtils unavailable; cannot continue'));
  }

  const readingDurationUtils = window.ReadingDurationUtils || null;
  if (!readingDurationUtils
    || typeof readingDurationUtils.getEstimatedReadingSeconds !== 'function'
    || typeof readingDurationUtils.getWordsForDurationSeconds !== 'function'
    || typeof readingDurationUtils.getWpmForDurationSeconds !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] ReadingDurationUtils unavailable; cannot continue'));
  }

  const calculatorCore = window.TextTimeCalculatorCore || null;
  if (!calculatorCore || typeof calculatorCore.createTextTimeCalculatorUtils !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] TextTimeCalculatorCore.createTextTimeCalculatorUtils unavailable; cannot continue'));
  }

  const { AppConstants } = window;
  if (!AppConstants || typeof AppConstants.DEFAULT_LANG !== 'string' || !AppConstants.DEFAULT_LANG.trim()) {
    failCalculatorBootstrap(new Error('[text_time_calculator] AppConstants.DEFAULT_LANG unavailable; cannot continue'));
  }

  const DEFAULT_LANG = AppConstants.DEFAULT_LANG;
  const rendererCombobox = window.RendererCombobox || null;
  if (!rendererCombobox || typeof rendererCombobox.create !== 'function') {
    failCalculatorBootstrap(new Error('[text_time_calculator] RendererCombobox unavailable; cannot continue'));
  }
  const {
    getPreferenceScope,
    tRenderer,
    transitionRendererTranslations,
  } = rendererI18n;

  const formatUtils = initializeRequiredCalculatorDependency(() => formatCore.createFormatUtils({
    DEFAULT_LANG,
    getPreferenceScope,
  }));
  const stopwatchUtils = initializeRequiredCalculatorDependency(() => stopwatchTimeCore.createStopwatchTimeUtils());
  const integerFormatState = {
    format(value) {
      return String(value);
    },
  };
  const calculatorUtils = initializeRequiredCalculatorDependency(() => calculatorCore.createTextTimeCalculatorUtils({
    getEstimatedReadingSeconds: readingDurationUtils.getEstimatedReadingSeconds,
    getWordsForDurationSeconds: readingDurationUtils.getWordsForDurationSeconds,
    getWpmForDurationSeconds: readingDurationUtils.getWpmForDurationSeconds,
    formatClockSeconds: stopwatchUtils.formatClockSeconds,
    parseClockSeconds: stopwatchUtils.parseClockSeconds,
    formatInteger: (value) => integerFormatState.format(value),
  }));

  // =============================================================================
  // DOM references and field schema
  // =============================================================================
  const targetLabel = document.getElementById('textTimeCalculatorTargetLabel');
  const targetHost = document.getElementById('textTimeCalculatorTarget');
  const formulaValidation = document.getElementById('textTimeCalculatorFormulaValidation');

  const fields = {
    words: {
      label: document.getElementById('textTimeCalculatorWordsLabel'),
      input: document.getElementById('textTimeCalculatorWordsInput'),
      output: document.getElementById('textTimeCalculatorWordsOutput'),
      validation: document.getElementById('textTimeCalculatorWordsValidation'),
    },
    time: {
      label: document.getElementById('textTimeCalculatorTimeLabel'),
      input: document.getElementById('textTimeCalculatorTimeInput'),
      output: document.getElementById('textTimeCalculatorTimeOutput'),
      validation: document.getElementById('textTimeCalculatorTimeValidation'),
    },
    wpm: {
      label: document.getElementById('textTimeCalculatorWpmLabel'),
      input: document.getElementById('textTimeCalculatorWpmInput'),
      output: document.getElementById('textTimeCalculatorWpmOutput'),
      validation: document.getElementById('textTimeCalculatorWpmValidation'),
    },
  };
  const fieldNames = Object.keys(fields);

  const FIELD_LABEL_KEYS = {
    words: 'renderer.text_time_calculator.labels.words',
    time: 'renderer.text_time_calculator.labels.time',
    wpm: 'renderer.text_time_calculator.labels.wpm',
  };
  const TARGET_LABEL_KEYS = {
    words: 'renderer.text_time_calculator.targets.words',
    time: 'renderer.text_time_calculator.targets.time',
    wpm: 'renderer.text_time_calculator.targets.wpm',
  };
  const FIELD_VALIDATION_KEYS = {
    words: 'renderer.text_time_calculator.validation.words',
    time: 'renderer.text_time_calculator.validation.time',
    wpm: 'renderer.text_time_calculator.validation.wpm',
  };

  if (!targetLabel || !targetHost || !formulaValidation) {
    failCalculatorBootstrap(new Error('[text_time_calculator] Required DOM unavailable; cannot continue'));
  }
  fieldNames.forEach((field) => {
    const entry = fields[field];
    if (!entry.label || !entry.input || !entry.output || !entry.validation) {
      failCalculatorBootstrap(new Error(`[text_time_calculator] Missing DOM for field: ${field}`));
    }
  });
  calculatorInteractionControlsInitialized = true;

  // =============================================================================
  // Shared state and translation keys
  // =============================================================================
  let currentLanguage = DEFAULT_LANG;
  let settingsCache = null;
  let settingsApplicationQueue = Promise.resolve();
  let targetCombobox = null;
  const rawValues = {
    words: '',
    time: '',
    wpm: '',
  };

  // =============================================================================
  // Helpers
  // =============================================================================
  function getSelectedTarget() {
    if (!targetCombobox) return 'wpm';
    const selected = targetCombobox.getValue();
    return selected === 'words' || selected === 'time' ? selected : 'wpm';
  }

  function getTargetOptions() {
    return Object.entries(TARGET_LABEL_KEYS).map(([value, key]) => ({
      value,
      label: tRenderer(key),
    }));
  }

  function setFieldInvalidState(input, isInvalid) {
    input.classList.toggle('is-invalid', isInvalid);
    input.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
  }

  function applyRawValuesToInputs() {
    fieldNames.forEach((field) => {
      fields[field].input.value = rawValues[field];
    });
  }

  async function refreshIntegerFormatter() {
    const { separadorMiles: thousandsSeparator, separadorDecimal: decimalSeparator } = await formatUtils.obtenerSeparadoresDeNumeros(
      currentLanguage,
      settingsCache
    );
    integerFormatState.format = (value) => formatUtils.formatearNumero(
      value,
      thousandsSeparator,
      decimalSeparator
    );
  }

  async function applyTranslations() {
    document.title = tRenderer('renderer.text_time_calculator.title');
    targetLabel.textContent = tRenderer('renderer.text_time_calculator.calculate_label');
    const targetOptions = getTargetOptions();
    if (!targetCombobox) {
      targetCombobox = rendererCombobox.create({
        host: targetHost,
        mode: 'select',
        options: targetOptions,
        value: 'wpm',
        ariaLabelledBy: 'textTimeCalculatorTargetLabel',
        onChange: () => {
          if (!calculatorTerminal) renderCalculator();
        },
      });
    } else {
      targetCombobox.update({
        ariaLabelledBy: 'textTimeCalculatorTargetLabel',
        options: targetOptions,
      });
    }

    fieldNames.forEach((field) => {
      const entry = fields[field];
      entry.label.textContent = tRenderer(FIELD_LABEL_KEYS[field]);
    });
  }

  function renderCalculator() {
    applyRawValuesToInputs();

    const target = getSelectedTarget();
    const result = calculatorUtils.evaluateCalculatorState({
      target,
      wordsText: rawValues.words,
      timeText: rawValues.time,
      wpmText: rawValues.wpm,
    });

    fieldNames.forEach((field) => {
      const entry = fields[field];
      const derived = field === target;
      const labelTarget = derived ? entry.output.id : entry.input.id;
      if (entry.label.getAttribute('for') !== labelTarget) entry.label.setAttribute('for', labelTarget);
      entry.input.hidden = derived;
      entry.output.hidden = !derived;
      entry.output.textContent = derived && result.ok && result.derived && result.derived.kind === field
        ? result.derived.displayText
        : '';

      const isFieldInvalid = !derived && result.invalid[field] === true;
      setFieldInvalidState(entry.input, isFieldInvalid);
      entry.validation.hidden = !isFieldInvalid;
      entry.validation.textContent = isFieldInvalid
        ? tRenderer(FIELD_VALIDATION_KEYS[field])
        : '';
    });

    formulaValidation.hidden = !result.invalid.formula;
    formulaValidation.textContent = result.invalid.formula
      ? tRenderer('renderer.text_time_calculator.validation.formula')
      : '';
  }

  function bindFieldInput(field) {
    const entry = fields[field];
    entry.input.setAttribute('aria-invalid', 'false');
    entry.input.addEventListener('input', () => {
      if (calculatorTerminal) return;
      rawValues[field] = entry.input.value;
      renderCalculator();
    });
  }

  function setCalculatorFieldsInteractive(interactive) {
    fieldNames.forEach((field) => {
      fields[field].input.disabled = !interactive;
    });
  }

  function setCalculatorNormalInteractionAvailable(available) {
    const interactive = available === true && !calculatorTerminal;
    setCalculatorFieldsInteractive(interactive);
    if (targetHost) {
      targetHost.inert = !interactive;
      targetHost.setAttribute('aria-busy', interactive ? 'false' : 'true');
    }
    if (targetCombobox) {
      targetCombobox.update({ disabled: !interactive });
    }
  }

  function focusInitialWordsInput() {
    if (document.activeElement && document.activeElement !== document.body) return;
    fields.words.input.focus({ preventScroll: true });
  }

  async function applySettings(settings) {
    const nextSettings = settings && typeof settings === 'object' ? settings : {};
    const previousSettings = settingsCache;
    await transitionRendererTranslations(nextSettings.language || DEFAULT_LANG, {
      applyTranslations: async ({ language, restoring }) => {
        currentLanguage = language;
        settingsCache = restoring ? previousSettings : nextSettings;
        await refreshIntegerFormatter();
        await applyTranslations();
        renderCalculator();
      },
    });
  }

  function enqueueCalculatorSemanticWork(work) {
    const run = async () => {
      // Main-process closure is asynchronous. Do not admit queued semantic work after this window has entered a terminal failure state.
      if (calculatorTerminal) return;
      return work();
    };
    settingsApplicationQueue = settingsApplicationQueue.then(run, run);
    return settingsApplicationQueue;
  }

  function enqueueSettingsApplication(settings) {
    const run = async () => {
      try {
        await applySettings(settings);
      } catch (error) {
        reportCalculatorI18nFailure(error);
      }
    };
    // Preload listeners intentionally do not await async callbacks. Serialize every settings source so rollback snapshots are taken when its work begins.
    return enqueueCalculatorSemanticWork(run);
  }

  function reportCalculatorI18nFailure(error, { startup = false } = {}) {
    const transition = error && error.rendererI18nTransition;
    if (!transition) {
      return;
    }
    if (!startup && transition && transition.hadEstablishedState && !transition.restorationFailed) {
      log.error('Text-time calculator language transition failed; previous translation state remains authoritative:', error);
      return;
    }
    log.error('Text-time calculator i18n failure requires window closure:', error);
    reportTerminalCalculatorI18nFailure(startup ? 'startup' : 'transition-restoration');
  }

  function closeCalculatorAfterTerminalFailure() {
    if (typeof window.close !== 'function') {
      log.error('Text-time calculator local window close unavailable; terminal state remains active.');
      return;
    }
    try {
      window.close();
    } catch (error) {
      log.error('Text-time calculator local window close failed; terminal state remains active:', error);
    }
  }

  function enterCalculatorTerminalState() {
    if (calculatorTerminal) return false;
    calculatorTerminal = true;
    if (calculatorInteractionControlsInitialized) {
      try {
        setCalculatorNormalInteractionAvailable(false);
      } catch (error) {
        log.error('Text-time calculator terminal interaction lock failed (ignored); continuing terminal handling:', error);
      }
    }
    return true;
  }

  function terminateCalculatorAfterUnexpectedFailure(message, error) {
    log.error(message, error);
    enterCalculatorTerminalState();
    closeCalculatorAfterTerminalFailure();
  }

  function reportTerminalCalculatorI18nFailure(kind) {
    if (!enterCalculatorTerminalState()) return;
    if (textTimeCalculatorApi && typeof textTimeCalculatorApi.reportRendererI18nFailure === 'function') {
      try {
        textTimeCalculatorApi.reportRendererI18nFailure({ kind });
      } catch (error) {
        log.warn('textTimeCalculatorAPI.reportRendererI18nFailure failed (ignored); closing failed renderer locally:', error);
        closeCalculatorAfterTerminalFailure();
      }
      return;
    }
    log.warn('textTimeCalculatorAPI.reportRendererI18nFailure unavailable (ignored); closing failed renderer locally.');
    closeCalculatorAfterTerminalFailure();
  }

  // =============================================================================
  // App lifecycle and bootstrapping
  // =============================================================================
  async function bootstrap() {
    // The window is shown once its document is paintable, before the required settings-backed translation transition finishes.
    // Keep native fields from admitting input until that first semantic presentation succeeds.
    setCalculatorNormalInteractionAvailable(false);
    fieldNames.forEach(bindFieldInput);

    if (!textTimeCalculatorApi || !canWatchSettings) {
      log.error('BOOTSTRAP: textTimeCalculatorAPI.onSettingsChanged unavailable; closing calculator before normal interaction.');
      reportTerminalCalculatorI18nFailure('settings-listener');
      return;
    }
    try {
      textTimeCalculatorApi.onSettingsChanged((settings) => enqueueSettingsApplication(settings));
    } catch (error) {
      log.error('BOOTSTRAP: textTimeCalculatorAPI.onSettingsChanged registration failed; closing calculator before normal interaction:', error);
      reportTerminalCalculatorI18nFailure('settings-listener');
      return;
    }

    await enqueueCalculatorSemanticWork(async () => {
      if (!canGetSettings) {
        log.error('BOOTSTRAP: textTimeCalculatorAPI.getSettings unavailable; required settings aggregate cannot be established.');
        reportTerminalCalculatorI18nFailure('settings-bootstrap');
        return;
      }

      let initialSettings;
      try {
        initialSettings = await textTimeCalculatorApi.getSettings();
        if (!initialSettings || typeof initialSettings !== 'object' || Array.isArray(initialSettings)) {
          throw new Error('textTimeCalculatorAPI.getSettings returned an invalid required settings aggregate');
        }
      } catch (error) {
        log.error('BOOTSTRAP: text-time calculator required settings aggregate unavailable:', error);
        reportTerminalCalculatorI18nFailure('settings-bootstrap');
        return;
      }

      try {
        await applySettings(initialSettings);
      } catch (error) {
        reportCalculatorI18nFailure(error, { startup: true });
        return;
      }

      try {
        setCalculatorNormalInteractionAvailable(true);
      } catch (error) {
        terminateCalculatorAfterUnexpectedFailure(
          'BOOTSTRAP: Text-time calculator normal interaction initialization failed; closing calculator:',
          error
        );
        return;
      }

      try {
        focusInitialWordsInput();
      } catch (error) {
        log.warn('BOOTSTRAP: Text-time calculator initial Words focus failed (ignored):', error);
      }
    });
  }

  bootstrap().catch((error) => {
    terminateCalculatorAfterUnexpectedFailure(
      'BOOTSTRAP: text-time calculator initialization failed; closing calculator:',
      error
    );
  });
})();

// =============================================================================
// End of public/text_time_calculator.js
// =============================================================================
