'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement() {
  const attributes = {};
  return {
    textContent: '',
    disabled: false,
    clientHeight: 600,
    scrollHeight: 600,
    scrollTop: 0,
    setAttribute(name, value) { attributes[name] = String(value); },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

function readRendererValue(language, key) {
  const bundle = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, `../../../i18n/${language}/renderer.json`),
    'utf8'
  ));
  return key.split('.').reduce((value, segment) => value?.[segment], bundle);
}

function createHarness() {
  let activeLanguage = 'en';
  const dom = Object.fromEntries([
    'editorMain', 'editorTitle', 'editorWrap', 'editorLayout', 'editorLeftGutter', 'editorTextColumn', 'editorRightGutter',
    'editor', 'btnTrash', 'calcWhileTyping', 'spellcheckToggle', 'btnCalc', 'calcLabel',
    'spellcheckLabel', 'applyDescription', 'autoApplyDescription', 'spellcheckDescription',
    'textSizeControls', 'textSizeLabel', 'btnTextSizeDecrease', 'btnTextSizeIncrease',
    'btnTextSizeReset', 'textSizeValue', 'readProgressLabel',
    'readProgressValue', 'bottomBar', 'readingTestPrestartOverlay', 'readingTestPrestartMessage',
  ].map((name) => [name, createElement()]));
  const state = {
    idiomaActual: 'en',
    translationsLoadedFor: null,
    editorFontSizePx: 20,
    editorWindowMaximized: false,
    maximizedTextWidthPx: 960,
    readProgressFramePending: false,
    canonicalTextSyncIsolated: false,
  };
  const sandbox = {
    window: {
      getLogger() {
        return { warn() {}, warnOnce() {}, error() {} };
      },
      requestAnimationFrame(callback) { callback(); },
    },
    document: {
      title: '',
      documentElement: { style: { setProperty() {} } },
      body: { classList: { toggle() {} } },
    },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/editor_ui.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/editor_ui.js' });
  const ui = sandbox.window.EditorUI.createEditorUI({
    editorAPI: {},
    DEFAULT_LANG: 'en',
    EDITOR_FONT_SIZE_DEFAULT_PX: 20,
    EDITOR_FONT_SIZE_MIN_PX: 12,
    EDITOR_FONT_SIZE_MAX_PX: 36,
    rendererI18n: {
      tRenderer(key) { return readRendererValue(activeLanguage, key) || key; },
      resolveUserTextDirection() { return 'ltr'; },
      getLocaleTag(language) { return String(language || 'en'); },
    },
    dom,
    state,
    engine: {},
  });
  return {
    dom,
    state,
    ui,
    setActiveLanguage(language) { activeLanguage = language; },
  };
}

test('Editor translation updates keep compact control names separate from shared description/tooltip help', async () => {
  const harness = createHarness();

  await harness.ui.applyEditorTranslations();

  assert.equal(harness.dom.editorTitle.textContent, 'toT — Text Editor');
  assert.equal(harness.dom.bottomBar.getAttribute('aria-label'), 'Editor controls');
  assert.equal(harness.dom.textSizeLabel.textContent, 'Size');
  assert.equal(harness.dom.textSizeValue.textContent, '20');
  assert.equal(harness.dom.readProgressLabel.textContent, 'Read');
  assert.equal(harness.dom.readProgressValue.textContent, '100%');

  assert.equal(harness.dom.btnCalc.getAttribute('aria-label'), 'Apply');
  assert.equal(
    harness.dom.btnCalc.getAttribute('data-tot-tooltip'),
    'Apply the editor text as the current text'
  );
  assert.equal(
    harness.dom.applyDescription.textContent,
    'Apply the editor text as the current text'
  );
  assert.equal(harness.dom.calcWhileTyping.getAttribute('aria-label'), 'Auto');
  assert.equal(
    harness.dom.calcLabel.getAttribute('data-tot-tooltip'),
    'Automatically apply editor changes to the current text while typing'
  );
  assert.equal(
    harness.dom.autoApplyDescription.textContent,
    'Automatically apply editor changes to the current text while typing'
  );
  assert.equal(harness.dom.spellcheckToggle.getAttribute('aria-label'), 'Spellcheck');
  assert.equal(
    harness.dom.spellcheckLabel.getAttribute('data-tot-tooltip'),
    'Turn spellcheck on or off for the editor text'
  );
  assert.equal(
    harness.dom.spellcheckDescription.textContent,
    'Turn spellcheck on or off for the editor text'
  );

  harness.state.idiomaActual = 'es';
  harness.setActiveLanguage('es');
  await harness.ui.applyEditorTranslations();
  assert.equal(harness.dom.editorTitle.textContent, 'toT — Editor de Texto');
  assert.equal(harness.dom.bottomBar.getAttribute('aria-label'), 'Controles del editor');
  assert.equal(harness.dom.textSizeLabel.textContent, 'Tamaño');
  assert.equal(harness.dom.readProgressLabel.textContent, 'Leído');
  assert.equal(harness.dom.btnCalc.getAttribute('aria-label'), 'Aplicar');
  assert.equal(
    harness.dom.btnCalc.getAttribute('data-tot-tooltip'),
    'Aplicar el texto del editor como texto actual'
  );
  assert.equal(
    harness.dom.applyDescription.textContent,
    'Aplicar el texto del editor como texto actual'
  );
  assert.equal(harness.dom.spellcheckToggle.getAttribute('aria-label'), 'Ortografía');
  assert.equal(
    harness.dom.spellcheckDescription.textContent,
    'Activar o desactivar el corrector ortográfico en el texto del editor'
  );
});

test('Editor markup relates each compact control to its stable description node', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/editor.html'), 'utf8');

  assert.match(markup, /id="btnCalc"[^>]*aria-describedby="editorApplyDescription"/);
  assert.match(markup, /id="calcWhileTyping"[^>]*aria-describedby="editorAutoApplyDescription"/);
  assert.match(markup, /id="spellcheckToggle"[^>]*aria-describedby="editorSpellcheckDescription"/);
});

test('Editor metric markup names the live output and keeps read progress non-live', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/editor.html'), 'utf8');
  assert.match(markup, /id="editorTextSizeControls"[^>]*aria-labelledby="editorTextSizeLabel"/);
  assert.match(markup, /<output\s+id="editorTextSizeValue"[^>]*aria-live="polite"[^>]*aria-labelledby="editorTextSizeLabel"/);
  assert.match(markup, /<dl class="editor-read-progress">\s*<dt\s+id="editorReadProgressLabel"[^>]*>[^<]*<\/dt>\s*<dd\s+id="editorReadProgressValue"[^>]*>[^<]*<\/dd>\s*<\/dl>/);
});

test('Editor synchronization isolation disables only canonical-write controls and preserves their descriptions', async () => {
  const harness = createHarness();
  harness.dom.calcWhileTyping.checked = true;

  await harness.ui.applyEditorTranslations();
  harness.ui.syncCanonicalTextSyncControls();
  assert.equal(harness.dom.calcWhileTyping.disabled, false);
  assert.equal(harness.dom.btnCalc.disabled, true);

  harness.state.canonicalTextSyncIsolated = true;
  harness.ui.syncCanonicalTextSyncControls();
  await harness.ui.applyEditorTranslations();
  assert.equal(harness.dom.calcWhileTyping.checked, false);
  assert.equal(harness.dom.calcWhileTyping.disabled, true);
  assert.equal(harness.dom.btnCalc.disabled, true);
  assert.equal(
    harness.dom.applyDescription.textContent,
    'Apply the editor text as the current text'
  );
  assert.equal(
    harness.dom.autoApplyDescription.textContent,
    'Automatically apply editor changes to the current text while typing'
  );
  assert.equal(
    harness.dom.btnCalc.getAttribute('data-tot-tooltip'),
    'Apply the editor text as the current text'
  );
  assert.equal(
    harness.dom.calcLabel.getAttribute('data-tot-tooltip'),
    'Automatically apply editor changes to the current text while typing'
  );
});

test('Editor synchronization isolation alert explains local-work preservation in English and Spanish', () => {
  const english = readRendererValue('en', 'renderer.editor.alerts.sync_isolated');
  const spanish = readRendererValue('es', 'renderer.editor.alerts.sync_isolated');

  assert.match(english, /not synchronized/i);
  assert.match(english, /Copy or save/i);
  assert.match(spanish, /no se sincronizan/i);
  assert.match(spanish, /Copia o guarda/i);
});
