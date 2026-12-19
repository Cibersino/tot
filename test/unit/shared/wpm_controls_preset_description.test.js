'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(tagName = 'div') {
  const listeners = {};
  const classes = new Set();
  return {
    tagName,
    value: '',
    textContent: '',
    innerHTML: '',
    selectedIndex: -1,
    min: '',
    max: '',
    step: '',
    disabled: false,
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
    attributes: {},
    childNodes: [],
    addEventListener(type, listener) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(listener);
    },
    dispatch(type, event = {}) {
      const entries = listeners[type] || [];
      entries.forEach((listener) => listener(event));
    },
    appendChild(node) {
      this.childNodes.push(node);
      return node;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    blur() {
      this.dispatch('blur');
    },
  };
}

function createCombobox() {
  return {
    value: '',
    options: [],
    update(config = {}) {
      if (Object.prototype.hasOwnProperty.call(config, 'value')) this.value = String(config.value || '');
      if (Object.prototype.hasOwnProperty.call(config, 'options')) this.options = config.options.slice();
    },
    getValue() {
      return this.value;
    },
  };
}

function resolveDirectionFromText(text, fallbackDirection) {
  const value = String(text || '');
  if (!value.trim()) return fallbackDirection;
  if (value.startsWith('rtl:')) return 'rtl';
  if (value.startsWith('Google OCR')) return 'ltr';
  return 'ltr';
}

function createHarness({ languageDirection = 'rtl', setSelectedPresetImpl = null } = {}) {
  const notifications = [];
  const document = {
    documentElement: {
      dataset: { languageDirection },
    },
    createElement(tagName) {
      return createElement(tagName);
    },
  };

  const sandbox = {
    window: {
      getLogger() {
        return {
          debug() {},
          warn() {},
          warnOnce() {},
          error() {},
        };
      },
      AppConstants: {
        WPM_MIN: 10,
        WPM_MAX: 700,
        DEFAULT_LANG: 'en',
      },
      RendererI18n: {
        getPreferenceScope(lang) {
          return String(lang || '').trim() || 'en';
        },
        resolveUserTextDirection(text) {
          return resolveDirectionFromText(
            text,
            document.documentElement.dataset.languageDirection === 'rtl' ? 'rtl' : 'ltr'
          );
        },
      },
      Notify: {
        toast(key) {
          notifications.push(key);
        },
      },
    },
    document,
    console,
  };

  vm.createContext(sandbox);
  const presetsSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/presets.js'),
    'utf8'
  );
  vm.runInContext(presetsSource, sandbox, { filename: 'public/js/presets.js' });

  const wpmControlsSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/wpm_controls.js'),
    'utf8'
  );
  vm.runInContext(wpmControlsSource, sandbox, { filename: 'public/js/wpm_controls.js' });

  const dom = {
    wpmInput: createElement('input'),
    wpmSlider: createElement('input'),
    presetsCombobox: createCombobox(),
    presetDescription: createElement('div'),
  };
  dom.wpmInput.value = '200';
  dom.wpmSlider.value = '200';

  const selectionPersists = [];
  const electronAPI = {
    async getDefaultPresets() {
      return {
        general: [
          { name: 'default', wpm: 200, description: 'rtl:الوصف الافتراضي' },
          { name: 'latin', wpm: 250, description: 'Google OCR وصف' },
        ],
        catalogResources: { general: true },
        defaultPresetsByScope: {},
      };
    },
    async setSelectedPreset(name) {
      selectionPersists.push(String(name));
      if (typeof setSelectedPresetImpl === 'function') {
        return setSelectedPresetImpl(name);
      }
      return { ok: true };
    },
  };

  const controller = sandbox.window.WpmControls.createController({
    wpmInput: dom.wpmInput,
    wpmSlider: dom.wpmSlider,
    presetsCombobox: dom.presetsCombobox,
    presetDescription: dom.presetDescription,
    onPresetSelectionChanged() {},
  });
  controller.bind();

  return {
    controller,
    dom,
    electronAPI,
    rendererPresets: sandbox.window.RendererPresets,
    selectionPersists,
    notifications,
  };
}

test('wpm controls apply and clear preset descriptions through the shared direction helper', async () => {
  const harness = createHarness({ languageDirection: 'rtl' });
  const { controller, dom, electronAPI } = harness;

  await controller.loadPresets({
    settingsSnapshot: {
      language: 'ar',
      selectedPresetByScope: { ar: 'default' },
      presetsByScope: {},
    },
    language: 'ar',
    electronAPI,
  });

  assert.equal(dom.presetDescription.textContent, 'rtl:الوصف الافتراضي');
  assert.equal(dom.presetDescription.getAttribute('dir'), 'rtl');

  dom.presetsCombobox.update({ value: 'latin' });
  const selected = await controller.handlePresetSelectionChange({
    settingsSnapshot: {
      language: 'ar',
      selectedPresetByScope: {},
      presetsByScope: {},
    },
    language: 'ar',
    electronAPI,
  });

  assert.equal(selected.preset.name, 'latin');
  assert.equal(dom.presetDescription.textContent, 'Google OCR وصف');
  assert.equal(dom.presetDescription.getAttribute('dir'), 'ltr');

  dom.wpmInput.value = '333';
  dom.wpmInput.blur();
  assert.equal(dom.presetDescription.textContent, '');
  assert.equal(dom.presetDescription.getAttribute('dir'), 'rtl');
});

test('wpm controls reset stale preset descriptions on preset reload failure', async () => {
  const harness = createHarness({ languageDirection: 'rtl' });
  const { controller, dom, electronAPI, rendererPresets } = harness;

  dom.presetDescription.textContent = 'stale';
  dom.presetDescription.setAttribute('dir', 'ltr');

  rendererPresets.loadPresetsIntoCombobox = async () => {
    throw new Error('boom');
  };

  await controller.loadPresets({
    settingsSnapshot: {
      language: 'ar',
      selectedPresetByScope: {},
      presetsByScope: {},
    },
    language: 'ar',
    electronAPI,
  });

  assert.equal(dom.presetDescription.textContent, '');
  assert.equal(dom.presetDescription.getAttribute('dir'), 'rtl');
});

test('wpm controls roll back to the previous preset when selection persistence fails', async () => {
  const harness = createHarness({
    languageDirection: 'rtl',
    async setSelectedPresetImpl() {
      throw new Error('disk full');
    },
  });
  const { controller, dom, electronAPI, selectionPersists, notifications } = harness;

  await controller.loadPresets({
    settingsSnapshot: {
      language: 'ar',
      selectedPresetByScope: { ar: 'default' },
      presetsByScope: {},
    },
    language: 'ar',
    electronAPI,
  });

  dom.presetsCombobox.update({ value: 'latin' });
  const selected = await controller.handlePresetSelectionChange({
    settingsSnapshot: {
      language: 'ar',
      selectedPresetByScope: {},
      presetsByScope: {},
    },
    language: 'ar',
    electronAPI,
  });

  assert.deepEqual(selectionPersists, ['latin']);
  assert.equal(selected.preset.name, 'default');
  assert.equal(dom.presetsCombobox.getValue(), 'default');
  assert.equal(dom.presetDescription.textContent, 'rtl:الوصف الافتراضي');
  assert.equal(dom.presetDescription.getAttribute('dir'), 'rtl');
  assert.equal(dom.wpmInput.value, '200');
  assert.equal(dom.wpmSlider.value, '200');
  assert.equal(selected.persistenceFailure, 'restored');
  assert.deepEqual(notifications, []);
});

test('wpm controls retain the new preset and apply its description and WPM when no preset can be restored', async () => {
  const harness = createHarness({ setSelectedPresetImpl: () => ({ ok: false, error: 'disk full' }) });
  const { controller, dom, electronAPI, selectionPersists, notifications } = harness;
  const settingsSnapshot = { language: 'ar', selectedPresetByScope: { ar: 'default' } };
  await controller.loadPresets({ settingsSnapshot, electronAPI });
  dom.wpmInput.value = '333';
  dom.wpmInput.blur();
  dom.presetsCombobox.update({ value: 'latin' });
  const updates = [];
  const result = await controller.handlePresetSelectionChange({
    settingsSnapshot,
    electronAPI,
    onWpmChanged(wpm) { updates.push(wpm); },
  });
  assert.equal(result.persistenceFailure, 'retained');
  assert.equal(result.preset.name, 'latin');
  assert.deepEqual(selectionPersists, ['latin']);
  assert.equal(dom.presetsCombobox.getValue(), 'latin');
  assert.ok(dom.presetDescription.textContent.startsWith('Google OCR'));
  assert.equal(dom.wpmInput.value, '250');
  assert.deepEqual(updates, [250]);
  assert.deepEqual(notifications, []);
});
