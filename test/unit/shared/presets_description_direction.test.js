'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(tagName = 'div') {
  return {
    tagName,
    value: '',
    textContent: '',
    innerHTML: '',
    selectedIndex: -1,
    childNodes: [],
    attributes: {},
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
  };
}

function resolveDirectionFromText(text, fallbackDirection) {
  const value = String(text || '');
  if (!value.trim()) return fallbackDirection;
  if (value.startsWith('rtl:')) return 'rtl';
  if (value.startsWith('ltr:')) return 'ltr';
  if (value.startsWith('Google OCR')) return 'ltr';
  return fallbackDirection;
}

function createHarness({ languageDirection = 'rtl' } = {}) {
  const persistedSelections = [];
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
    },
    document,
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/presets.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/presets.js' });

  return {
    api: sandbox.window.RendererPresets,
    persistedSelections,
    createElectronApi() {
      return {
        async setSelectedPreset(name) {
          persistedSelections.push(String(name));
          return { ok: true };
        },
      };
    },
  };
}

test('shared preset description helper writes both text and direction', () => {
  const harness = createHarness({ languageDirection: 'rtl' });
  const descriptionEl = createElement();

  harness.api.applyPresetDescriptionText(descriptionEl, 'rtl:وصف');
  assert.equal(descriptionEl.textContent, 'rtl:وصف');
  assert.equal(descriptionEl.getAttribute('dir'), 'rtl');

  harness.api.applyPresetDescriptionText(descriptionEl, 'Google OCR وصف');
  assert.equal(descriptionEl.getAttribute('dir'), 'ltr');

  harness.api.applyPresetDescriptionText(descriptionEl, '');
  assert.equal(descriptionEl.textContent, '');
  assert.equal(descriptionEl.getAttribute('dir'), 'rtl');
});

test('default preset catalogs use exact preference-scope IDs rather than normalized language strings', () => {
  const harness = createHarness();

  const presets = harness.api.combinePresets({
    settings: {
      language: 'zh-Hans',
      presetsByScope: {},
      disabledDefaultPresetsByScope: {},
    },
    defaults: {
      general: [],
      defaultPresetsByScope: {
        'zh-Hans': [{ name: 'Declared scope', wpm: 250, description: '' }],
        'zh-hans': [{ name: 'Undeclared casing', wpm: 300, description: '' }],
      },
    },
  });

  assert.equal(presets.map((preset) => preset.name).join(','), 'Declared scope');
});

test('preset resolution refuses an absent settings language instead of deriving a default scope', () => {
  const harness = createHarness();

  assert.throws(
    () => harness.api.combinePresets({
      settings: {
        presetsByScope: {},
        disabledDefaultPresetsByScope: {},
      },
      defaults: { general: [], defaultPresetsByScope: {} },
    }),
    /selected language is required/
  );
});

test('preset selection flows use the shared description helper for selected and clear states', async () => {
  const harness = createHarness({ languageDirection: 'rtl' });
  const combobox = {
    value: '',
    update(config) {
      if (Object.prototype.hasOwnProperty.call(config, 'value')) this.value = config.value;
    },
    getValue() {
      return this.value;
    },
  };
  const descriptionEl = createElement();

  harness.api.applyPresetSelection(
    { name: 'Arabic', description: 'rtl:وصف' },
    { combobox, presetDescription: descriptionEl }
  );
  assert.equal(combobox.getValue(), 'Arabic');
  assert.equal(descriptionEl.getAttribute('dir'), 'rtl');

  const selected = await harness.api.resolvePresetSelection({
    list: [
      { name: 'default', description: 'rtl:default' },
      { name: 'latin', description: 'Google OCR وصف' },
    ],
    settings: {
      language: 'ar',
      selectedPresetByScope: { ar: 'latin' },
      presetsByScope: {},
    },
    language: 'ar',
    currentPresetName: null,
    combobox,
    presetDescription: descriptionEl,
    electronAPI: harness.createElectronApi(),
  });

  assert.equal(selected.preset.name, 'latin');
  assert.equal(descriptionEl.textContent, 'Google OCR وصف');
  assert.equal(descriptionEl.getAttribute('dir'), 'ltr');

  await harness.api.resolvePresetSelection({
    list: [],
    settings: {
      language: 'ar',
      selectedPresetByScope: {},
      presetsByScope: {},
    },
    language: 'ar',
    currentPresetName: null,
    combobox,
    presetDescription: descriptionEl,
    electronAPI: harness.createElectronApi(),
  });

  assert.equal(combobox.getValue(), '');
  assert.equal(descriptionEl.textContent, '');
  assert.equal(descriptionEl.getAttribute('dir'), 'rtl');
});
