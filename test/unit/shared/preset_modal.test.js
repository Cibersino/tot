'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id = '', tagName = 'div') {
  const listeners = {};
  return {
    id,
    tagName,
    value: '',
    placeholder: '',
    textContent: '',
    title: '',
    min: '',
    max: '',
    maxLength: 0,
    disabled: false,
    focusCount: 0,
    childNodes: [{ textContent: '' }],
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    addEventListener(type, listener) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(listener);
    },
    dispatch(type, event = {}) {
      const entries = listeners[type] || [];
      entries.forEach((listener) => listener(event));
    },
    listenerCount(type) {
      return (listeners[type] || []).length;
    },
    focus() {
      this.focusCount += 1;
    },
  };
}

function resolveDirectionFromText(text, fallbackDirection) {
  const value = String(text || '');
  if (!value.trim()) return fallbackDirection;
  if (value.startsWith('rtl:')) return 'rtl';
  if (value.startsWith('ltr:')) return 'ltr';
  if (value.startsWith('Google OCR')) return 'ltr';
  if (value.startsWith('250 WPM')) return 'ltr';
  return fallbackDirection;
}

function createHarness({
  initialLanguage = 'en',
  emptyInitialPlaceholders = false,
  presetNameMax = 20,
  presetDescMax = 120,
  holdSettings = false,
  transitionFailureAt = 0,
  transitionFailureAfterApplyAt = 0,
  transitionFailure = null,
  settingsListenerMode = 'available',
  initListenerMode = 'available',
  initReplayPayload = undefined,
  missingRequiredBridgeMethod = null,
  missingRequiredDomElement = null,
  loggerMode = 'available',
  missingAppConstants = false,
  captureBootstrapError = false,
  createPresetImpl = null,
  editPresetImpl = null,
  missingNotify = '',
  closeThrows = false,
} = {}) {
  const subscriptions = {};
  const transitionLanguages = [];
  const logs = [];
  const notifications = [];
  let establishedLanguage = null;
  let copyLanguage = initialLanguage;
  let reportRendererTerminalFailureCalls = 0;
  let closeCalls = 0;
  let getSettingsCalls = 0;
  let throwRendererCopy = false;
  let releaseSettings;
  let markSettingsRequested;
  const heldSettings = holdSettings
    ? new Promise((resolve) => { releaseSettings = resolve; })
    : null;
  const settingsRequested = holdSettings
    ? new Promise((resolve) => { markSettingsRequested = resolve; })
    : null;
  const elements = {
    presetHeading: createElement('presetHeading', 'h1'),
    presetForm: createElement('presetForm', 'form'),
    presetNameLabel: createElement('presetNameLabel', 'label'),
    presetWpmLabel: createElement('presetWpmLabel', 'label'),
    presetDescriptionLabel: createElement('presetDescriptionLabel', 'label'),
    presetName: createElement('presetName', 'input'),
    presetNameError: { ...createElement('presetNameError', 'p'), hidden: true },
    presetWpm: createElement('presetWpm', 'input'),
    presetWpmError: { ...createElement('presetWpmError', 'p'), hidden: true },
    presetWpmAdjustment: { ...createElement('presetWpmAdjustment', 'p'), hidden: true },
    presetDesc: createElement('presetDesc', 'textarea'),
    btnSave: createElement('btnSave', 'button'),
    btnCancel: createElement('btnCancel', 'button'),
    charCount: createElement('charCount'),
    hint: createElement('', 'div'),
  };

  elements.presetName.placeholder = emptyInitialPlaceholders ? '' : 'name';
  elements.presetDesc.placeholder = emptyInitialPlaceholders ? '' : 'desc';
  elements.presetHeading.textContent = 'Preset';
  elements.btnSave.textContent = 'Save';
  elements.btnCancel.textContent = 'Cancel';
  elements.charCount.textContent = '';
  elements.hint.textContent = 'hint';
  if (missingRequiredDomElement) delete elements[missingRequiredDomElement];

  const document = {
    title: '',
    documentElement: {
      dataset: { languageDirection: initialLanguage === 'ar' ? 'rtl' : 'ltr' },
    },
    addEventListener(type, listener) {
      if (type === 'DOMContentLoaded') {
        subscriptions.domContentLoaded = listener;
      }
    },
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector(selector) {
      if (selector === '.hint') return elements.hint;
      return null;
    },
    querySelectorAll() { return []; },
  };

  const logger = {
    debug(...args) { logs.push({ level: 'debug', args }); },
    warn(...args) { logs.push({ level: 'warn', args }); },
    warnOnce(...args) { logs.push({ level: 'warnOnce', args }); },
    error(...args) { logs.push({ level: 'error', args }); },
    errorOnce(...args) { logs.push({ level: 'errorOnce', args }); },
  };

  const sandbox = {
    window: {
      ...(loggerMode === 'missing' ? {} : {
        getLogger() {
          if (loggerMode === 'throw') {
            throw new Error('preset logger acquisition failed');
          }
          return logger;
        },
      }),
      ...(missingAppConstants ? {} : {
        AppConstants: {
          DEFAULT_LANG: 'en',
          PRESET_DESC_MAX: presetDescMax,
          PRESET_NAME_MAX: presetNameMax,
          WPM_MIN: 10,
          WPM_MAX: 700,
        },
      }),
      RendererI18n: {
        async transitionRendererTranslations(language, { applyTranslations } = {}) {
          transitionLanguages.push(language);
          if (transitionLanguages.length === transitionFailureAt) {
            throw transitionFailure || new Error(`Cannot apply ${language} translations`);
          }
          const previousLanguage = establishedLanguage;
          copyLanguage = language;
          document.documentElement.dataset.languageDirection = language === 'ar' ? 'rtl' : 'ltr';
          if (typeof applyTranslations === 'function') await applyTranslations({ language, restoring: false });
          if (transitionLanguages.length === transitionFailureAfterApplyAt) {
            if (previousLanguage && typeof applyTranslations === 'function') {
              copyLanguage = previousLanguage;
              document.documentElement.dataset.languageDirection = previousLanguage === 'ar' ? 'rtl' : 'ltr';
              await applyTranslations({ language: previousLanguage, restoring: true });
            }
            throw transitionFailure || new Error(`Cannot apply ${language} translations`);
          }
          establishedLanguage = language;
        },
        tRenderer(path) {
          if (throwRendererCopy) {
            throw new Error('Cannot apply preset renderer copy');
          }
          if (path === 'renderer.presets.alerts.name_empty') return `${copyLanguage}:name_empty`;
          return path;
        },
        msgRenderer(path, params = {}) {
          if (path === 'renderer.presets.preset_modal.char_count') {
            return `${params.remaining} remaining`;
          }
          if (path === 'renderer.presets.alerts.wpm_invalid') return `${copyLanguage}:wpm_invalid ${params.min}–${params.max}`;
          if (path === 'renderer.presets.preset_modal.reading_test_adjustment') return `${copyLanguage}:${params.measuredWpm} → ${params.presetWpm}`;
          return path;
        },
        resolveUserTextDirection(text) {
          return resolveDirectionFromText(
            text,
            document.documentElement.dataset.languageDirection === 'rtl' ? 'rtl' : 'ltr'
          );
        },
      },
      presetAPI: {
        reportRendererTerminalFailure() {
          reportRendererTerminalFailureCalls += 1;
        },
        ...(missingRequiredBridgeMethod === 'onInit' ? {} : {
          onInit(cb) {
            if (initListenerMode === 'throw') {
              throw new Error('init listener registration failed');
            }
            subscriptions.onInit = cb;
            if (typeof initReplayPayload !== 'undefined') cb(initReplayPayload);
          },
        }),
        ...(missingRequiredBridgeMethod === 'createPreset' ? {} : {
          async createPreset(preset) {
            if (createPresetImpl) return createPresetImpl(preset);
            return { ok: true };
          },
        }),
        ...(missingRequiredBridgeMethod === 'editPreset' ? {} : {
          async editPreset(originalName, preset) {
            if (editPresetImpl) return editPresetImpl(originalName, preset);
            return { ok: true };
          },
        }),
        ...(settingsListenerMode === 'missing' ? {} : {
          onSettingsChanged(cb) {
            if (settingsListenerMode === 'throw') {
              throw new Error('settings listener registration failed');
            }
            subscriptions.onSettingsChanged = cb;
          },
        }),
        async getSettings() {
          getSettingsCalls += 1;
          if (heldSettings) {
            markSettingsRequested();
            await heldSettings;
          }
          return { language: initialLanguage };
        },
      },
      Notify: {
        alert(key) { notifications.push(key); },
      },
      close() {
        closeCalls += 1;
        if (closeThrows) throw new Error('close failed');
      },
    },
    document,
    console,
    setTimeout,
    clearTimeout,
  };

  if (missingNotify === 'object') delete sandbox.window.Notify;
  else if (missingNotify) sandbox.window.Notify.alert = null;

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/preset_modal.js'),
    'utf8'
  );
  function runBootstrap() {
    vm.runInContext(source, sandbox, { filename: 'public/preset_modal.js' });
    if (typeof subscriptions.domContentLoaded === 'function') {
      subscriptions.domContentLoaded();
    }
  }

  let bootstrapError = null;
  if (captureBootstrapError) {
    try {
      runBootstrap();
    } catch (err) {
      bootstrapError = err;
    }
  } else {
    runBootstrap();
  }

  return {
    document,
    elements,
    subscriptions,
    transitionLanguages,
    notifications,
    getReportRendererI18nFailureCalls() {
      return reportRendererTerminalFailureCalls;
    },
    getCloseCalls() {
      return closeCalls;
    },
    getLogs() {
      return logs;
    },
    getSettingsCalls() {
      return getSettingsCalls;
    },
    getBootstrapError() {
      return bootstrapError;
    },
    failRendererCopy() {
      throwRendererCopy = true;
    },
    releaseSettings() {
      if (releaseSettings) releaseSettings();
    },
    async settleSemanticWork() {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await Promise.resolve();
      }
    },
    async waitForTransitionCount(count) {
      for (let attempt = 0; attempt < 10 && transitionLanguages.length < count; attempt += 1) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
    waitForSettingsRequest() {
      return settingsRequested || Promise.resolve();
    },
  };
}

test('preset stays locked when required Notify is missing, including if local close fails', () => {
  for (const missingNotify of ['object', 'alert']) {
    for (const closeThrows of [false, true]) {
      const harness = createHarness({ missingNotify, closeThrows, captureBootstrapError: true });
      assert.equal(harness.getCloseCalls(), 1);
      for (const id of ['presetName', 'presetWpm', 'presetDesc', 'btnSave']) {
        assert.equal(harness.elements[id].disabled, true);
      }
      assert.equal(harness.subscriptions.onInit, undefined);
      assert.equal(harness.getSettingsCalls(), 0);
      assert.equal(harness.getReportRendererI18nFailureCalls(), 0);
      assert.equal(!!harness.getBootstrapError(), closeThrows);
    }
  }
});

test('preset translation populates initially empty placeholders', async () => {
  const harness = createHarness({ emptyInitialPlaceholders: true });
  harness.subscriptions.onInit({ wpm: 300 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  assert.equal(harness.elements.presetName.placeholder, 'renderer.presets.preset_modal.name_placeholder');
  assert.equal(harness.elements.presetDesc.placeholder, 'renderer.presets.preset_modal.description_placeholder');
});

test('form submission prevents navigation and stays locked until initial presentation', async () => {
  const created = [];
  const harness = createHarness({ createPresetImpl(preset) { created.push(preset); return { ok: true }; } });
  harness.elements.presetName.value = 'Draft';
  harness.elements.presetWpm.value = '250';
  let prevented = 0;
  const submit = () => harness.elements.presetForm.dispatch('submit', { preventDefault() { prevented += 1; } });
  submit();
  assert.equal(prevented, 1);
  assert.equal(created.length, 0);

  harness.subscriptions.onInit({ wpm: 250 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  submit();
  await harness.settleSemanticWork();
  assert.equal(prevented, 2);
  assert.equal(created.length, 1);
});

test('a proposed WPM is editable and the edited value is submitted when creating a preset', async () => {
  const created = [];
  const harness = createHarness({
    createPresetImpl(preset) {
      created.push(JSON.parse(JSON.stringify(preset)));
      return { ok: true };
    },
  });
  harness.subscriptions.onInit({ wpm: 700 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  assert.equal(harness.elements.presetWpm.value, 700);
  harness.elements.presetName.value = 'Measured';
  harness.elements.presetWpm.value = '325';
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();

  assert.deepEqual(created, [{ name: 'Measured', wpm: 325, description: '' }]);
  assert.equal(harness.getCloseCalls(), 1);
});

test('a WPM change fills the empty name before implicit form submission', async () => {
  const created = [];
  const harness = createHarness({ createPresetImpl(preset) { created.push({ ...preset }); return { ok: true }; } });
  harness.subscriptions.onInit({ wpm: 250 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  const { presetName, presetNameError, presetWpm, presetForm } = harness.elements;
  assert.equal(presetName.value, '250wpm');
  presetName.value = '';
  const submit = () => presetForm.dispatch('submit', { preventDefault() {} });
  submit();
  assert.equal(presetName.getAttribute('aria-invalid'), 'true');
  assert.deepEqual(created, []);

  for (const value of ['1', '10', '100']) {
    presetWpm.value = value;
    presetWpm.dispatch('input');
    assert.equal(presetName.value, '');
    assert.equal(presetNameError.hidden, false);
  }

  // Chromium dispatches the WPM change before submitting the form on Enter.
  presetWpm.dispatch('change');
  assert.equal(presetName.value, '100wpm');
  assert.equal(presetNameError.hidden, true);
  assert.equal(presetName.getAttribute('aria-invalid'), null);
  submit();
  await harness.settleSemanticWork();
  assert.deepEqual(created, [{ name: '100wpm', wpm: 100, description: '' }]);
});

test('committing WPM generates a rounded name only for a valid value and an empty name', async () => {
  const harness = createHarness();
  harness.subscriptions.onInit({ wpm: 250 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  const { presetName, presetWpm } = harness.elements;
  const commitWpm = (value) => {
    presetWpm.value = value;
    presetWpm.dispatch('input');
    presetWpm.dispatch('change');
  };
  presetName.value = '';
  for (const value of ['', '9', '701']) {
    commitWpm(value);
    assert.equal(presetName.value, '');
  }
  commitWpm('100.6');
  assert.equal(presetName.value, '101wpm');
  presetName.value = 'My preset';
  commitWpm('120');
  assert.equal(presetName.value, 'My preset');
});

test('form submission shows field errors, focuses the first invalid field and clears each error on correction', async () => {
  let createCalls = 0;
  const harness = createHarness({ createPresetImpl() { createCalls += 1; return { ok: true }; } });
  harness.subscriptions.onInit({ wpm: 250 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  const { presetName, presetWpm, presetNameError, presetWpmError, presetForm } = harness.elements;
  presetName.value = ' ';
  presetWpm.value = '5';
  presetForm.dispatch('submit', { preventDefault() {} });
  assert.equal(presetNameError.textContent, 'en:name_empty');
  assert.equal(presetWpmError.textContent, 'en:wpm_invalid 10–700');
  assert.equal(presetName.getAttribute('aria-invalid'), 'true');
  assert.equal(presetWpm.getAttribute('aria-invalid'), 'true');
  assert.equal(presetName.focusCount, 1);
  assert.equal(presetWpm.focusCount, 0);
  assert.deepEqual(harness.notifications, []);
  assert.equal(createCalls, 0);

  harness.subscriptions.onSettingsChanged({ language: 'es' });
  await harness.settleSemanticWork();
  assert.equal(presetNameError.textContent, 'es:name_empty');
  assert.equal(presetWpmError.textContent, 'es:wpm_invalid 10–700');
  assert.equal(presetName.focusCount, 1);

  presetName.value = 'Draft';
  presetName.dispatch('input');
  assert.equal(presetNameError.hidden, true);
  assert.equal(presetName.getAttribute('aria-invalid'), null);
  assert.equal(presetWpmError.hidden, false);
  presetForm.dispatch('submit', { preventDefault() {} });
  assert.equal(presetWpm.focusCount, 1);
  presetWpm.value = '250';
  presetWpm.dispatch('input');
  assert.equal(presetWpmError.hidden, true);
  assert.equal(presetWpm.getAttribute('aria-invalid'), null);
  presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();
  assert.equal(createCalls, 1);
});

test('canceling a preset proposal closes without creating a preset', async () => {
  let createCalls = 0;
  const harness = createHarness({ createPresetImpl() { createCalls += 1; return { ok: true }; } });
  harness.subscriptions.onInit({ wpm: 300 });
  await harness.settleSemanticWork();
  harness.elements.btnCancel.dispatch('click');

  assert.equal(createCalls, 0);
  assert.equal(harness.getCloseCalls(), 1);
});

test('Reading Test preset payload remains a creation request', async () => {
  const created = [];
  const harness = createHarness({ createPresetImpl(preset) { created.push(preset); return { ok: true }; } });
  harness.subscriptions.onInit({ wpm: 300, preset: { name: 'Test 1', wpm: 300, description: 'User tested speed (Test 1).' } });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  assert.equal(harness.elements.btnSave.disabled, false);
  assert.equal(harness.elements.presetWpm.value, 300);
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();
  assert.equal(created.length, 1);
  assert.equal(created[0].wpm, 300);
});

test('the Reading Test preset adjustment tracks the unedited prefill and clears on input or an ordinary payload', async () => {
  const harness = createHarness();
  const { presetWpm, presetWpmAdjustment } = harness.elements;
  harness.subscriptions.onInit({ wpm: 700, readingTestMeasuredWpm: 801 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  assert.equal(presetWpm.value, 700);
  assert.equal(presetWpmAdjustment.hidden, false);
  assert.equal(presetWpmAdjustment.textContent, 'en:801 → 700');

  harness.subscriptions.onSettingsChanged({ language: 'es' });
  await harness.waitForTransitionCount(2);
  await harness.settleSemanticWork();
  assert.equal(presetWpmAdjustment.textContent, 'es:801 → 700');
  presetWpm.value = '600';
  presetWpm.dispatch('input');
  assert.equal(presetWpmAdjustment.hidden, true);
  assert.equal(presetWpmAdjustment.textContent, '');

  harness.subscriptions.onInit({ wpm: 10, readingTestMeasuredWpm: 9 });
  await harness.settleSemanticWork();
  assert.equal(presetWpmAdjustment.textContent, 'es:9 → 10');
  harness.subscriptions.onInit({ wpm: 250 });
  await harness.settleSemanticWork();
  assert.equal(presetWpm.value, 250);
  assert.equal(presetWpmAdjustment.hidden, true);
  assert.equal(presetWpmAdjustment.textContent, '');
});

test('a rejected preset creation leaves the proposal open', async () => {
  const harness = createHarness({ createPresetImpl: () => ({ ok: false, code: 'SAVE_FAILED' }) });
  harness.subscriptions.onInit({ wpm: 300 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();

  assert.equal(harness.getCloseCalls(), 0);
  assert.deepEqual(harness.notifications, ['renderer.presets.alerts.create_error']);
  assert.ok(harness.getLogs().some((entry) => entry.args[0] === 'Preset modal save response failed:'));
});

test('a failed preset edit keeps the entered values and displays the error', async () => {
  const harness = createHarness({ editPresetImpl: () => ({ ok: false, error: 'disk full' }) });
  harness.subscriptions.onInit({ mode: 'edit', preset: { name: 'Original', wpm: 250, description: 'Before' } });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  harness.elements.presetName.value = 'Changed';
  harness.elements.presetDesc.value = 'After';
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();

  assert.equal(harness.getCloseCalls(), 0);
  assert.equal(harness.elements.presetName.value, 'Changed');
  assert.equal(harness.elements.presetDesc.value, 'After');
  assert.deepEqual(harness.notifications, ['renderer.presets.alerts.edit_error']);
});

test('withdrawn consent preserves create and edit form values without an alert', async () => {
  for (const mode of ['new', 'edit']) {
    const declined = () => ({ ok: false, code: 'CANCELLED' });
    const harness = createHarness({ createPresetImpl: declined, editPresetImpl: declined });
    harness.subscriptions.onInit({ mode, wpm: 250, preset: { name: 'Original', wpm: 250, description: 'Before' } });
    await harness.settleSemanticWork();
    harness.elements.presetName.value = 'Draft';
    harness.elements.presetWpm.value = '300';
    harness.elements.presetDesc.value = 'Entered description';
    harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
    await harness.settleSemanticWork();
    assert.equal(harness.getCloseCalls(), 0);
    assert.deepEqual(harness.notifications, []);
    assert.equal(harness.elements.presetName.value, 'Draft');
    assert.equal(harness.elements.presetWpm.value, '300');
    assert.equal(harness.elements.presetDesc.value, 'Entered description');
  }
});

test('preset modal closes before normal interaction when live settings registration is unavailable or throws', () => {
  for (const settingsListenerMode of ['missing', 'throw']) {
    const harness = createHarness({ settingsListenerMode });

    assert.equal(harness.getReportRendererI18nFailureCalls(), 1, settingsListenerMode);
    assert.equal(harness.subscriptions.onSettingsChanged, undefined, settingsListenerMode);
    assert.equal(typeof harness.subscriptions.onInit, 'function', settingsListenerMode);
    assert.equal(harness.elements.presetName.disabled, true, settingsListenerMode);
    assert.equal(harness.elements.btnSave.disabled, true, settingsListenerMode);
  }
});

test('preset modal blocks synchronously replayed init work when settings registration fails', async () => {
  const harness = createHarness({ settingsListenerMode: 'throw', initReplayPayload: { wpm: 300 } });
  await harness.settleSemanticWork();
  assert.equal(harness.getReportRendererI18nFailureCalls(), 1);
  assert.equal(harness.getSettingsCalls(), 0);
  assert.equal(harness.elements.btnSave.disabled, true);
  assert.equal(harness.elements.presetWpm.value, '');
});

test('preset modal stops bootstrap after a synchronously replayed invalid init', async () => {
  const harness = createHarness({ initReplayPayload: { mode: 'edit' } });
  await harness.settleSemanticWork();
  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.subscriptions.onSettingsChanged, undefined);
  assert.equal(harness.getSettingsCalls(), 0);
  assert.equal(harness.elements.btnSave.disabled, true);
});

test('preset modal closes before DOM initialization when a required presetAPI method is unavailable', () => {
  for (const missingRequiredBridgeMethod of ['onInit', 'createPreset', 'editPreset']) {
    const harness = createHarness({ missingRequiredBridgeMethod });

    assert.equal(harness.getCloseCalls(), 1, missingRequiredBridgeMethod);
    assert.equal(harness.subscriptions.domContentLoaded, undefined, missingRequiredBridgeMethod);
    assert.equal(harness.subscriptions.onInit, undefined, missingRequiredBridgeMethod);
    assert.equal(harness.subscriptions.onSettingsChanged, undefined, missingRequiredBridgeMethod);
  }
});

test('preset modal requests local closure before aborting when logger acquisition fails', () => {
  for (const loggerMode of ['missing', 'throw']) {
    const harness = createHarness({ loggerMode, captureBootstrapError: true });

    assert.equal(harness.getCloseCalls(), 1, loggerMode);
    assert.equal(harness.subscriptions.domContentLoaded, undefined, loggerMode);
    assert.equal(harness.subscriptions.onInit, undefined, loggerMode);
    assert.equal(harness.subscriptions.onSettingsChanged, undefined, loggerMode);
    assert.match(
      harness.getBootstrapError().message,
      loggerMode === 'missing'
        ? /window\.getLogger unavailable/
        : /preset logger acquisition failed/
    );
  }
});

test('preset modal closes during DOM bootstrap when AppConstants is unavailable', () => {
  const harness = createHarness({ missingAppConstants: true });

  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.subscriptions.onInit, undefined);
  assert.equal(harness.subscriptions.onSettingsChanged, undefined);
  assert.ok(harness.getLogs().some((entry) => (
    entry.level === 'error'
    && entry.args[0] === 'BOOTSTRAP: AppConstants unavailable; closing modal.'
  )));
});

test('preset modal aborts DOM initialization when presetAPI.onInit registration throws', () => {
  const harness = createHarness({ initListenerMode: 'throw' });

  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.subscriptions.onInit, undefined);
  assert.equal(harness.subscriptions.onSettingsChanged, undefined);
  assert.equal(harness.elements.presetDesc.listenerCount('input'), 0);
  assert.equal(harness.elements.presetName.listenerCount('input'), 0);
  assert.equal(harness.elements.presetForm.listenerCount('submit'), 0);
  assert.equal(harness.elements.btnCancel.listenerCount('click'), 0);
  assert.equal(harness.elements.presetWpm.listenerCount('input'), 0);
});

test('preset modal fails closed on an invalid first init payload', async () => {
  const harness = createHarness();

  harness.subscriptions.onInit(null);
  harness.subscriptions.onSettingsChanged({ language: 'es' });
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Late preset', wpm: 250, description: 'Late description' },
  });
  await harness.settleSemanticWork();

  assert.equal(harness.getCloseCalls(), 1);
  assert.deepEqual(harness.transitionLanguages, []);
  assert.equal(harness.elements.presetName.value, '');
  assert.equal(harness.elements.btnSave.disabled, true);
  assert.equal(harness.elements.btnSave.focusCount, 0);
  assert.ok(harness.getLogs().some((entry) => (
    entry.level === 'error'
    && entry.args[0] === 'BOOTSTRAP: invalid preset-init payload; closing modal before initial presentation.'
  )));
});

test('preset modal rejects incomplete edit initialization without enabling creation', async () => {
  for (const preset of [
    undefined, {}, { name: 'Existing', wpm: NaN, description: '' },
    { name: 'Existing', wpm: 9, description: '' },
    { name: 'Existing', wpm: 250 },
  ]) {
    const harness = createHarness();
    harness.subscriptions.onInit({ mode: 'edit', preset });
    await harness.settleSemanticWork();
    assert.equal(harness.getCloseCalls(), 1);
    assert.equal(harness.elements.btnSave.disabled, true);
    assert.equal(harness.elements.presetName.disabled, true);
    assert.equal(harness.elements.btnSave.focusCount, 0);
    assert.deepEqual(harness.notifications, []);
    assert.ok(harness.getLogs().some((entry) => entry.level === 'error'
      && entry.args[0].includes('invalid preset-init edit payload')));
  }
});

test('incomplete edit during settings acquisition aborts the pending initial presentation', async () => {
  const harness = createHarness({ holdSettings: true });
  harness.subscriptions.onInit({ mode: 'edit', preset: { name: 'Pending', wpm: 250, description: '' } });
  await harness.waitForSettingsRequest();
  harness.subscriptions.onInit({ mode: 'edit' });
  harness.releaseSettings();
  await harness.settleSemanticWork();
  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.elements.btnSave.disabled, true);
  assert.equal(harness.elements.btnSave.focusCount, 0);
  assert.deepEqual(harness.transitionLanguages, []);
});

test('incomplete edit refresh preserves the established edit and entered values', async () => {
  const edits = [];
  let creates = 0;
  const harness = createHarness({
    createPresetImpl() { creates += 1; return { ok: true }; },
    editPresetImpl(name, preset) { edits.push({ name, preset }); return { ok: true }; },
  });
  harness.subscriptions.onInit({ mode: 'edit', preset: { name: 'Original', wpm: 250, description: 'Before' } });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  harness.elements.presetName.value = 'Changed';
  harness.subscriptions.onInit({ mode: 'edit', preset: { name: '', wpm: 300, description: '' } });
  await harness.settleSemanticWork();
  assert.equal(harness.elements.presetName.value, 'Changed');
  assert.equal(harness.elements.presetWpm.value, 250);
  assert.equal(harness.getCloseCalls(), 0);
  assert.deepEqual(harness.notifications, []);
  assert.ok(harness.getLogs().some((entry) => entry.level === 'warn'
    && entry.args[0].includes('preserving established modal presentation')));
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();
  assert.equal(creates, 0);
  assert.equal(edits.length, 1);
  assert.equal(edits[0].name, 'Original');
  assert.equal(edits[0].preset.name, 'Changed');
});

test('incomplete edit refresh preserves an established creation form', async () => {
  const created = [];
  let edits = 0;
  const harness = createHarness({
    createPresetImpl(preset) { created.push(preset); return { ok: true }; },
    editPresetImpl() { edits += 1; return { ok: true }; },
  });
  harness.subscriptions.onInit({ wpm: 300 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  harness.elements.presetName.value = 'Draft';
  harness.subscriptions.onInit({ mode: 'edit' });
  await harness.settleSemanticWork();
  assert.equal(harness.elements.presetName.value, 'Draft');
  assert.equal(harness.getCloseCalls(), 0);
  harness.elements.presetForm.dispatch('submit', { preventDefault() {} });
  await harness.settleSemanticWork();
  assert.equal(edits, 0);
  assert.equal(created.length, 1);
  assert.equal(created[0].name, 'Draft');
});

test('preset modal keeps its form locked when an invalid first payload arrives during init settings loading', async () => {
  const harness = createHarness({ holdSettings: true });

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Pending preset', wpm: 250, description: 'Pending description' },
  });
  await harness.waitForSettingsRequest();

  harness.subscriptions.onInit(null);
  harness.releaseSettings();
  await harness.settleSemanticWork();

  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.elements.btnSave.disabled, true);
  assert.equal(harness.elements.btnSave.focusCount, 0);
  assert.deepEqual(harness.transitionLanguages, []);
});

test('preset modal preserves an established presentation after an invalid later init payload', async () => {
  const harness = createHarness();

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Established preset', wpm: 250, description: 'Established description' },
  });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  harness.subscriptions.onInit(null);
  await harness.settleSemanticWork();

  assert.equal(harness.getCloseCalls(), 0);
  assert.deepEqual(harness.transitionLanguages, ['en']);
  assert.equal(harness.elements.presetName.value, 'Established preset');
  assert.equal(harness.elements.presetWpm.value, 250);
  assert.equal(harness.elements.presetDesc.value, 'Established description');
  assert.equal(harness.elements.btnSave.focusCount, 1);
  assert.ok(harness.getLogs().some((entry) => (
    entry.level === 'warn'
    && entry.args[0] === 'Invalid preset-init payload ignored; preserving established modal presentation.'
  )));
});

test('preset modal does not reacquire settings for a later valid init payload', async () => {
  const harness = createHarness({ initialLanguage: 'en' });

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'First', wpm: 250, description: 'First payload' },
  });
  await harness.settleSemanticWork();
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Second', wpm: 300, description: 'Second payload' },
  });
  await harness.settleSemanticWork();

  assert.equal(harness.getSettingsCalls(), 1);
  assert.equal(harness.elements.presetName.value, 'Second');
  assert.equal(harness.elements.btnSave.focusCount, 2);
});

test('preset modal logs a bootstrap error when required modal DOM is unavailable', () => {
  const harness = createHarness({ missingRequiredDomElement: 'presetName' });

  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.subscriptions.onInit, undefined);
  assert.equal(harness.subscriptions.onSettingsChanged, undefined);
  assert.ok(harness.getLogs().some((entry) => (
    entry.level === 'error'
    && entry.args[0] === 'BOOTSTRAP: required preset modal DOM unavailable; initialization cannot continue.'
  )));
});

test('preset modal applies shared direction policy on init, input, and language changes', async () => {
  const harness = createHarness({ initialLanguage: 'ar' });
  const { elements, subscriptions } = harness;

  assert.equal(elements.presetName.maxLength, 20);
  assert.equal(elements.presetDesc.maxLength, 120);

  await subscriptions.onInit({
    mode: 'edit',
    preset: {
      name: 'Arabic',
      wpm: 250,
      description: 'rtl:وصف',
    },
  });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();
  assert.equal(elements.btnSave.focusCount, 1);
  assert.equal(elements.presetDesc.value, 'rtl:وصف');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'rtl');

  elements.presetDesc.value = 'ltr:English';
  elements.presetDesc.dispatch('input');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'ltr');

  elements.presetDesc.value = 'Google OCR وصف';
  elements.presetDesc.dispatch('input');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'ltr');

  elements.presetDesc.value = 'rtl:وصف Google OCR';
  elements.presetDesc.dispatch('input');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'rtl');

  elements.presetDesc.value = '250 WPM وصف';
  elements.presetDesc.dispatch('input');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'ltr');

  elements.presetDesc.value = '   250   ';
  await subscriptions.onSettingsChanged({ language: 'en' });
  await harness.settleSemanticWork();
  assert.equal(elements.presetDesc.getAttribute('dir'), 'ltr');
});

test('preset modal presents the mode-specific heading and title before unlocking its form', async () => {
  const harness = createHarness();
  const { document, elements, subscriptions } = harness;

  subscriptions.onInit({ mode: 'new', wpm: 250 });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  assert.equal(document.title, 'renderer.presets.preset_modal.title_new');
  assert.equal(elements.presetHeading.textContent, 'renderer.presets.preset_modal.heading_new');
  assert.equal(elements.btnSave.disabled, false);

  subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Existing preset', wpm: 300, description: 'Description' },
  });
  await harness.settleSemanticWork();

  assert.equal(document.title, 'renderer.presets.preset_modal.title_edit');
  assert.equal(elements.presetHeading.textContent, 'renderer.presets.preset_modal.heading_edit');
});

test('preset modal keeps direction aligned with the final truncated description value', () => {
  const harness = createHarness({ initialLanguage: 'ar', presetDescMax: 5 });
  const { elements } = harness;

  elements.presetDesc.value = 'rtl:abcdef';
  elements.presetDesc.dispatch('input');

  assert.equal(elements.presetDesc.value, 'rtl:a');
  assert.equal(elements.presetDesc.getAttribute('dir'), 'rtl');
});

test('preset modal admits a live language update after its queued init settings snapshot', async () => {
  const harness = createHarness({ holdSettings: true });
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: {
      name: 'Queued preset',
      wpm: 250,
      description: 'Description',
    },
  });
  await harness.waitForSettingsRequest();
  harness.subscriptions.onSettingsChanged({ language: 'es' });
  assert.deepEqual(harness.transitionLanguages, []);

  harness.releaseSettings();
  await harness.waitForTransitionCount(2);

  assert.deepEqual(harness.transitionLanguages, ['en', 'es']);
  assert.equal(harness.elements.presetName.value, 'Queued preset');
});

test('preset modal does not retransition an established language for a later init', async () => {
  const harness = createHarness();

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Established preset', wpm: 250, description: 'First payload' },
  });
  await harness.settleSemanticWork();
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Updated preset', wpm: 300, description: 'Second payload' },
  });
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['en']);
  assert.equal(harness.getReportRendererI18nFailureCalls(), 0);
  assert.equal(harness.elements.presetName.value, 'Updated preset');
  assert.equal(harness.elements.presetWpm.value, 300);
  assert.equal(harness.elements.presetDesc.value, 'Second payload');
  assert.equal(harness.elements.btnSave.focusCount, 2);
});

test('preset modal does not retransition an established declared language for its first init', async () => {
  const harness = createHarness({ initialLanguage: 'es' });

  harness.subscriptions.onSettingsChanged({ language: 'es' });
  await harness.settleSemanticWork();

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Initial preset', wpm: 250, description: 'Initial description' },
  });
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['es']);
  assert.equal(harness.getReportRendererI18nFailureCalls(), 0);
  assert.equal(harness.elements.presetName.value, 'Initial preset');
  assert.equal(harness.elements.presetWpm.value, 250);
  assert.equal(harness.elements.presetDesc.value, 'Initial description');
  assert.equal(harness.elements.btnSave.focusCount, 1);
});

test('preset modal keeps form interaction locked after settings establish translations until the first init payload is presented', async () => {
  const harness = createHarness({ initialLanguage: 'es' });
  const { elements, subscriptions } = harness;

  assert.equal(elements.presetName.disabled, true);
  assert.equal(elements.presetWpm.disabled, true);
  assert.equal(elements.presetDesc.disabled, true);
  assert.equal(elements.btnSave.disabled, true);
  assert.equal(elements.btnCancel.disabled, false);

  subscriptions.onSettingsChanged({ language: 'es' });
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['es']);
  assert.equal(elements.presetName.disabled, true);
  assert.equal(elements.presetWpm.disabled, true);
  assert.equal(elements.presetDesc.disabled, true);
  assert.equal(elements.btnSave.disabled, true);

  subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Authoritative preset', wpm: 250, description: 'Initial description' },
  });
  await harness.settleSemanticWork();

  assert.equal(elements.presetName.value, 'Authoritative preset');
  assert.equal(elements.presetWpm.value, 250);
  assert.equal(elements.presetDesc.value, 'Initial description');
  assert.equal(elements.presetName.disabled, false);
  assert.equal(elements.presetWpm.disabled, false);
  assert.equal(elements.presetDesc.disabled, false);
  assert.equal(elements.btnSave.disabled, false);
  assert.equal(elements.btnCancel.disabled, false);
});

test('preset modal retains established interaction after a recoverable language-transition failure', async () => {
  const recoverableFailure = new Error('Cannot apply Spanish preset semantics');
  recoverableFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: false,
  };
  const harness = createHarness({
    transitionFailureAfterApplyAt: 2,
    transitionFailure: recoverableFailure,
  });
  const { elements, subscriptions } = harness;

  subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Established preset', wpm: 250, description: 'Authoritative description' },
  });
  await harness.waitForTransitionCount(1);
  await harness.settleSemanticWork();

  elements.presetWpm.value = '5';
  elements.presetForm.dispatch('submit', { preventDefault() {} });
  assert.equal(elements.presetWpmError.textContent, 'en:wpm_invalid 10–700');
  subscriptions.onSettingsChanged({ language: 'es' });
  await harness.waitForTransitionCount(2);
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['en', 'es']);
  assert.equal(harness.getReportRendererI18nFailureCalls(), 0);
  assert.equal(elements.presetName.value, 'Established preset');
  assert.equal(elements.presetWpm.value, '5');
  assert.equal(elements.presetWpmError.textContent, 'en:wpm_invalid 10–700');
  assert.equal(elements.presetWpm.getAttribute('aria-invalid'), 'true');
  assert.equal(elements.presetDesc.value, 'Authoritative description');
  assert.equal(elements.presetName.disabled, false);
  assert.equal(elements.presetWpm.disabled, false);
  assert.equal(elements.presetDesc.disabled, false);
  assert.equal(elements.btnSave.disabled, false);
  assert.equal(elements.btnCancel.disabled, false);
});

test('preset modal fails closed when a later presentation cannot be applied', async () => {
  const harness = createHarness();

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Established preset', wpm: 250, description: 'First payload' },
  });
  await harness.settleSemanticWork();

  harness.failRendererCopy();
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Failed update', wpm: 300, description: 'Second payload' },
  });
  await harness.settleSemanticWork();

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Ignored update', wpm: 350, description: 'Third payload' },
  });
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['en']);
  assert.equal(harness.getReportRendererI18nFailureCalls(), 1);
  assert.equal(harness.elements.btnSave.disabled, true);
  assert.equal(harness.elements.presetName.value, 'Failed update');
  assert.equal(harness.elements.presetWpm.value, 300);
  assert.equal(harness.elements.presetDesc.value, 'Second payload');
  assert.equal(harness.elements.btnSave.focusCount, 1);
});

test('preset modal stops queued semantic work after terminal i18n failure', async () => {
  const transitionFailure = new Error('Cannot establish renderer translation state');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: false,
    restorationFailed: false,
  };
  const harness = createHarness({
    transitionFailureAt: 1,
    transitionFailure,
  });

  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'First payload', wpm: 250, description: 'First description' },
  });
  await harness.settleSemanticWork();

  harness.subscriptions.onSettingsChanged({ language: 'es' });
  harness.subscriptions.onInit({
    mode: 'edit',
    preset: { name: 'Later payload', wpm: 300, description: 'Later description' },
  });
  await harness.settleSemanticWork();

  assert.deepEqual(harness.transitionLanguages, ['en']);
  assert.equal(harness.getReportRendererI18nFailureCalls(), 1);
  assert.equal(harness.elements.presetName.value, 'First payload');
  assert.equal(harness.elements.btnSave.disabled, true);
});

test('preset name HTML fallback matches the shared character limit and validation describes the fields', () => {
  const markup = fs.readFileSync(
    path.resolve(__dirname, '../../../public/preset_modal.html'),
    'utf8'
  );

  assert.match(markup, /id="presetName"[^>]*maxlength="20"/);
  assert.match(markup, /<h1 id="presetHeading">/);
  assert.match(markup, /<label id="presetNameLabel">/);
  assert.match(markup, /<label id="presetWpmLabel">/);
  assert.match(markup, /<label id="presetDescriptionLabel">/);
  assert.match(markup, /id="presetName"[^>]*aria-describedby="presetNameError"/);
  assert.match(markup, /id="presetWpm"[^>]*aria-describedby="presetWpmError presetWpmAdjustment"/);
  assert.match(markup, /id="presetNameError"[^>]*\bhidden\b/);
  assert.match(markup, /id="presetWpmError"[^>]*\bhidden\b/);
});
