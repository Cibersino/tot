'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DOMParser } = require('@xmldom/xmldom');

const questionsCore = require('../../../public/js/lib/reading_test_questions_core');

function createDomHarness(requiredIds, queryElements = {}) {
  let activeElement = null;
  let domContentLoaded = null;

  function createElement(id = '', tagName = 'div') {
    const attributes = {};
    const children = [];
    const listeners = new Map();
    let textContent = '';

    return {
      id,
      tagName,
      className: '',
      dataset: {},
      dir: '',
      href: '',
      type: '',
      name: '',
      value: '',
      checked: false,
      disabled: false,
      parentNode: null,
      get _children() {
        return children;
      },
      get textContent() {
        if (children.length) return children.map((child) => child.textContent).join('');
        return textContent;
      },
      set textContent(value) {
        textContent = String(value);
        children.splice(0, children.length);
      },
      set innerHTML(value) {
        textContent = String(value || '');
        children.splice(0, children.length);
      },
      appendChild(child) {
        child.parentNode = this;
        children.push(child);
        return child;
      },
      contains(node) {
        if (node === this) return true;
        return children.some((child) => child.contains(node));
      },
      addEventListener(type, handler) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(handler);
      },
      dispatch(type, event = {}) {
        (listeners.get(type) || []).forEach((handler) => handler(event));
      },
      setAttribute(name, value) {
        attributes[name] = String(value);
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name)
          ? attributes[name]
          : null;
      },
      querySelector(selector) {
        if (selector !== 'input[type="radio"]') return null;
        const pending = children.slice();
        while (pending.length) {
          const candidate = pending.shift();
          if (candidate.tagName === 'input' && candidate.type === 'radio') return candidate;
          pending.push(...candidate._children);
        }
        return null;
      },
      querySelectorAll(selector) {
        if (selector !== 'input[type="radio"]') return [];
        const radios = [];
        const pending = children.slice();
        while (pending.length) {
          const candidate = pending.shift();
          if (candidate.tagName === 'input' && candidate.type === 'radio') radios.push(candidate);
          pending.push(...candidate._children);
        }
        return radios;
      },
      focus() {
        activeElement = this;
      },
      getBoundingClientRect() {
        return { top: 0 };
      },
    };
  }

  const elements = {};
  requiredIds.forEach((id) => {
    elements[id] = createElement(id);
  });
  if (elements.readingTestResultSummary) {
    for (const name of ['Status', 'WpmMetric', 'PresetAdjustment']) {
      const id = `readingTestResult${name}`;
      elements[id] = createElement(id);
    }
    for (const name of ['Elapsed', 'Words']) {
      const metric = createElement(`readingTestResult${name}Metric`);
      const label = createElement(`readingTestResult${name}Label`);
      const value = createElement(`readingTestResult${name}Value`);
      elements[metric.id] = metric;
      elements[label.id] = label;
      elements[value.id] = value;
      metric.appendChild(label);
      metric.appendChild(value);
      elements.readingTestResultSummary.appendChild(metric);
    }
  }
  Object.entries(queryElements).forEach(([selector, id]) => {
    elements[id] = elements[id] || createElement(id);
    queryElements[selector] = elements[id];
  });

  const document = {
    title: '',
    documentElement: { dataset: { languageDirection: 'ltr' } },
    get activeElement() {
      return activeElement;
    },
    addEventListener(type, handler) {
      if (type === 'DOMContentLoaded') domContentLoaded = handler;
    },
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector(selector) {
      return queryElements[selector] || null;
    },
    createElement(tagName) {
      return createElement('', tagName);
    },
    createTextNode(text) {
      const node = createElement('', '#text');
      node.textContent = text;
      return node;
    },
  };

  return {
    createElement,
    document,
    elements,
    getActiveElement() {
      return activeElement;
    },
    start() {
      domContentLoaded();
    },
  };
}

function createBaseWindow() {
  const translations = {
    'renderer.reading_test.result.summary_aria': 'Result summary',
  };
  return {
    getLogger() {
      return {
        debug() {},
        info() {},
        warn() {},
        warnOnce() {},
        error() {},
        errorOnce() {},
      };
    },
    AppConstants: { DEFAULT_LANG: 'en' },
    RendererI18n: {
      async transitionRendererTranslations(language, { applyTranslations } = {}) {
        if (typeof applyTranslations === 'function') {
          await applyTranslations({ language, restoring: false });
        }
      },
      tRenderer(key) { return translations[key] || key; },
      msgRenderer(key, params) {
        if (key === 'renderer.reading_test.questions.random_value') {
          return 'Random probability: {percentage}';
        }
        if (key === 'renderer.reading_test.result.preset_adjustment') return `Preset: ${params.presetWpm} WPM`;
        return key;
      },
      renderLocalizedLabelWithInvariantValue(element, { labelText, valueText }) {
        element.textContent = `${labelText}${valueText}`;
      },
    },
    FormatUtils: {
      async obtenerSeparadoresDeNumeros() {
        return { separadorMiles: ',', separadorDecimal: '.' };
      },
      formatearNumero(value) {
        return String(value);
      },
    },
    close() {},
    scrollBy() {},
  };
}

function runRendererScript(relativePath, window, document) {
  const sandbox = {
    window,
    document,
    console,
    requestAnimationFrame(handler) {
      handler();
    },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
  vm.runInContext(source, sandbox, { filename: relativePath });
}

async function flushAsyncWork() {
  for (let index = 0; index < 5; index += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test('reading-test questions focuses the first answer and uses Continue when no answer exists', async () => {
  const dom = createDomHarness([
    'readingTestQuestionsTitle',
    'readingTestQuestionsIntro',
    'readingTestQuestionsRandomTitle',
    'readingTestQuestionsRandomValue',
    'readingTestQuestionsFeedbackTitle',
    'readingTestQuestionsFeedbackPrefix',
    'readingTestQuestionsFeedbackLink',
    'readingTestQuestionsIncomplete',
    'readingTestQuestionsResult',
    'readingTestQuestionsChance',
    'readingTestQuestionsFatal',
    'readingTestQuestionsForm',
    'readingTestQuestionsCheck',
    'readingTestQuestionsContinue',
    'readingTestQuestionsActions',
  ], {
    '.reading-test-questions__actions': 'readingTestQuestionsActions',
  });
  let onInitData = null;
  const window = {
    ...createBaseWindow(),
    Notify: { alert() {} },
    ReadingTestQuestionsCore: questionsCore,
    readingTestQuestionsAPI: {
      async getSettings() {
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged() {
        return () => {};
      },
      reportRendererTerminalFailure() {},
    },
  };

  runRendererScript('../../../public/reading_test_questions.js', window, dom.document);
  dom.start();
  onInitData({
    questions: [{
      id: 'q1',
      prompt: 'Question one?',
      correctOptionId: 'a',
      options: [
        { id: 'a', text: 'Answer A' },
        { id: 'b', text: 'Answer B' },
      ],
    }],
  });
  await flushAsyncWork();

  const firstAnswer = dom.elements.readingTestQuestionsForm.querySelector('input[type="radio"]');
  assert.ok(firstAnswer);
  const card = dom.elements.readingTestQuestionsForm._children[0];
  const fieldset = card._children[0];
  assert.equal(card.tagName, 'div');
  assert.equal(fieldset.tagName, 'fieldset');
  assert.equal(fieldset._children[0].tagName, 'legend');
  assert.equal(fieldset._children[0].textContent, 'renderer.reading_test.questions.question_heading');
  assert.equal(firstAnswer.checked, false);
  assert.equal(dom.getActiveElement(), firstAnswer);

  onInitData({ questions: [] });
  await flushAsyncWork();
  assert.equal(dom.getActiveElement(), dom.elements.readingTestQuestionsContinue);
});

test('reading-test result exposes measured and summary metrics as descriptions', () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../../../public/reading_test_result.html'), 'utf8');
  const doc = new DOMParser({
    onError(level, message) {
      if (level !== 'warning') console.error(message);
    },
  }).parseFromString(html, 'text/html');
  const label = doc.getElementById('readingTestResultWpmLabel');
  const value = doc.getElementById('readingTestResultWpmValue');
  assert.equal(label.tagName, 'dt');
  assert.equal(value.tagName, 'dd');
  assert.equal(value.textContent.trim(), '');
  assert.equal(label.parentNode.tagName, 'dl');
  assert.equal(label.parentNode.parentNode.getAttribute('aria-live'), 'polite');
  assert.equal(doc.getElementById('readingTestResultSummary').tagName, 'dl');
  for (const name of ['Elapsed', 'Words']) {
    assert.equal(doc.getElementById(`readingTestResult${name}Label`).tagName, 'dt');
    assert.equal(doc.getElementById(`readingTestResult${name}Value`).parentNode.tagName, 'dd');
    assert.equal(doc.getElementById(`readingTestResult${name}Value`).getAttribute('dir'), 'ltr');
    assert.equal(doc.getElementById(`readingTestResult${name}Value`).textContent.trim(), '');
  }
});

test('reading-test result focuses Continue after result data renders', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  let onInitData = null;
  let onSettingsChanged = null;
  const window = {
    ...createBaseWindow(),
    readingTestResultAPI: {
      async getSettings() {
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged(handler) {
        onSettingsChanged = handler;
        return () => {};
      },
      reportRendererTerminalFailure() {},
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  await flushAsyncWork();
  assert.equal(dom.elements.readingTestResultStatus.textContent, 'renderer.reading_test.result.pending');
  assert.equal(dom.elements.readingTestResultWpmMetric.hidden, true);
  onInitData({ measuredWpm: 240, elapsedMs: 60000, wordCount: 240 });
  await flushAsyncWork();

  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '240');
  assert.equal(dom.elements.readingTestResultElapsedValue.textContent, '00:01:00');
  assert.equal(dom.elements.readingTestResultWordsValue.textContent, '240');
  assert.equal(dom.elements.readingTestResultStatus.hidden, true);
  assert.equal(dom.elements.readingTestResultPresetAdjustment.hidden, true);
  assert.equal(dom.elements.readingTestResultElapsedMetric.dir, 'ltr');
  assert.equal(dom.elements.readingTestResultWordsMetric.dir, 'ltr');
  assert.equal(dom.getActiveElement(), dom.elements.readingTestResultContinue);
  assert.equal(
    dom.elements.readingTestResultSummaryRegion.getAttribute('aria-label'),
    'Result summary'
  );

  const originalSummaryRow = dom.elements.readingTestResultSummary._children[0];
  onSettingsChanged({ language: 'en', modeConteo: 'simple' });
  await flushAsyncWork();

  assert.equal(dom.elements.readingTestResultSummary._children[0], originalSummaryRow);
  assert.equal(dom.getActiveElement(), dom.elements.readingTestResultContinue);

  dom.document.documentElement.dataset.languageDirection = 'rtl';
  onSettingsChanged({ language: 'ar' });
  await flushAsyncWork();
  assert.equal(dom.elements.readingTestResultSummary._children[0], originalSummaryRow);
  assert.equal(dom.elements.readingTestResultElapsedMetric.dir, 'rtl');
  assert.equal(dom.elements.readingTestResultWordsMetric.dir, 'rtl');
  assert.equal(dom.elements.readingTestResultElapsedValue.textContent, '00:01:00');
  assert.equal(dom.elements.readingTestResultWordsValue.textContent, '240');

  onInitData({ measuredWpm: 9.4, elapsedMs: 60000, wordCount: 9, adjustedPresetWpm: 10 });
  await flushAsyncWork();
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '9');
  assert.equal(dom.elements.readingTestResultPresetAdjustment.textContent, 'Preset: 10 WPM');
  assert.equal(dom.elements.readingTestResultPresetAdjustment.hidden, false);

  onInitData({ measuredWpm: 700.6, elapsedMs: 60000, wordCount: 701, adjustedPresetWpm: 700 });
  await flushAsyncWork();
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '701');
  assert.equal(dom.elements.readingTestResultPresetAdjustment.textContent, 'Preset: 700 WPM');

  onInitData({ measuredWpm: null, elapsedMs: 60000, wordCount: 701, adjustedPresetWpm: 700 });
  await flushAsyncWork();
  assert.equal(dom.elements.readingTestResultStatus.textContent, 'renderer.reading_test.result.invalid');
  assert.equal(dom.elements.readingTestResultStatus.hidden, false);
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '');
  assert.equal(dom.elements.readingTestResultWpmMetric.hidden, true);
  assert.equal(dom.elements.readingTestResultSummaryRegion.hidden, true);
  assert.equal(dom.elements.readingTestResultPresetAdjustment.hidden, true);
  assert.equal(dom.getActiveElement(), dom.elements.readingTestResultContinue);
});

test('reading-test result preserves canonical Chinese application IDs during settings transitions', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  const translationRequests = [];
  let onSettingsChanged = null;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    RendererI18n: {
      ...baseWindow.RendererI18n,
      async transitionRendererTranslations(language, options) {
        translationRequests.push(language);
        return baseWindow.RendererI18n.transitionRendererTranslations(language, options);
      },
    },
    readingTestResultAPI: {
      async getSettings() {
        return {
          language: 'zh-Hans',
          numberFormattingByScope: {
            'zh-Hans': { separadorMiles: ',', separadorDecimal: '.' },
          },
        };
      },
      onInitData() {},
      onSettingsChanged(handler) {
        onSettingsChanged = handler;
        return () => {};
      },
      reportRendererTerminalFailure() {},
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  await flushAsyncWork();
  assert.equal(translationRequests.at(-1), 'zh-Hans');

  onSettingsChanged({
    language: 'zh-Hant',
    numberFormattingByScope: {
      'zh-Hant': { separadorMiles: ',', separadorDecimal: '.' },
    },
  });
  await flushAsyncWork();
  assert.equal(translationRequests.at(-1), 'zh-Hant');
});

test('reading-test result terminates when the required settings aggregate is unavailable', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  const errors = [];
  const formatRequests = [];
  const translationRequests = [];
  const warnings = [];
  let closeCalls = 0;
  let onInitData = null;
  let onSettingsChanged = null;
  let reporterCalls = 0;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    FormatUtils: {
      async obtenerSeparadoresDeNumeros(language, settings) {
        formatRequests.push({ language, settingsKeys: Object.keys(settings || {}) });
        return { separadorMiles: ',', separadorDecimal: '.' };
      },
      formatearNumero(value, thousands, decimal) {
        return `${value}[${thousands}${decimal}]`;
      },
    },
    RendererI18n: {
      ...baseWindow.RendererI18n,
      async transitionRendererTranslations(language, options) {
        translationRequests.push(language);
        await baseWindow.RendererI18n.transitionRendererTranslations(language, options);
      },
    },
    getLogger() {
      return {
        ...baseWindow.getLogger(),
        error(...args) {
          errors.push(args);
        },
        warn(...args) {
          warnings.push(args);
        },
      };
    },
    readingTestResultAPI: {
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged(handler) {
        onSettingsChanged = handler;
      },
      reportRendererTerminalFailure() {
        reporterCalls += 1;
      },
    },
    close() {
      closeCalls += 1;
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  onInitData({ elapsedMs: 62000, measuredWpm: 237, wordCount: 6543 });
  await flushAsyncWork();

  assert.equal(typeof onSettingsChanged, 'function');
  assert.deepEqual(translationRequests, []);
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '');
  assert.equal(dom.elements.readingTestResultSummary.textContent, '');
  assert.equal(formatRequests.length, 0);
  assert.equal(closeCalls, 0);
  assert.equal(reporterCalls, 1);
  assert.ok(errors.some(([message]) => (
    message === 'BOOTSTRAP: readingTestResultAPI.getSettings unavailable; required settings aggregate cannot be established.'
  )));
  assert.equal(warnings.length, 0);
});

test('reading-test result ignores init after settings-listener registration throws', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  const errors = [];
  const registrationError = new Error('settings listener registration failed');
  let getSettingsCalls = 0;
  let reporterCalls = 0;
  let onInitData;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    getLogger() {
      return {
        ...baseWindow.getLogger(),
        error(...args) {
          errors.push(args);
        },
      };
    },
    readingTestResultAPI: {
      async getSettings() {
        getSettingsCalls += 1;
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged() {
        throw registrationError;
      },
      reportRendererTerminalFailure() {
        reporterCalls += 1;
      },
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  onInitData({ measuredWpm: 200, elapsedMs: 60000, wordCount: 200 });
  await flushAsyncWork();

  assert.equal(getSettingsCalls, 0);
  assert.equal(reporterCalls, 1);
  assert.ok(errors.some(([message, error]) => (
    /onSettingsChanged/u.test(message) && error === registrationError
  )));
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '');
});

test('reading-test result ignores init after its registration throws', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  const errors = [];
  const registrationError = new Error('init listener registration failed');
  let closeCalls = 0;
  let getSettingsCalls = 0;
  let reporterCalls = 0;
  let settingsListenerRegistrations = 0;
  let onInitData;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    getLogger() {
      return {
        ...baseWindow.getLogger(),
        error(...args) {
          errors.push(args);
        },
      };
    },
    readingTestResultAPI: {
      async getSettings() {
        getSettingsCalls += 1;
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
        throw registrationError;
      },
      onSettingsChanged() {
        settingsListenerRegistrations += 1;
      },
      reportRendererTerminalFailure(payload) {
        assert.equal(payload.kind, 'init-listener');
        reporterCalls += 1;
      },
    },
    close() {
      closeCalls += 1;
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  onInitData({ measuredWpm: 200, elapsedMs: 60000, wordCount: 200 });
  await flushAsyncWork();

  assert.equal(closeCalls, 0);
  assert.equal(getSettingsCalls, 0);
  assert.equal(reporterCalls, 1);
  assert.equal(settingsListenerRegistrations, 0);
  assert.ok(errors.some(([message, error]) => (
    /onInitData/u.test(message) && error === registrationError
  )));
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '');
});

test('reading-test result closes locally when its required DOM contract is unavailable', () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  let closeCalls = 0;
  let settingsReads = 0;
  let initSubscriptions = 0;
  let settingsSubscriptions = 0;
  const window = {
    ...createBaseWindow(),
    readingTestResultAPI: {
      async getSettings() {
        settingsReads += 1;
        return { language: 'en' };
      },
      onInitData() {
        initSubscriptions += 1;
      },
      onSettingsChanged() {
        settingsSubscriptions += 1;
      },
      reportRendererTerminalFailure() {},
    },
    close() {
      closeCalls += 1;
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();

  assert.equal(closeCalls, 1);
  assert.equal(settingsReads, 0);
  assert.equal(initSubscriptions, 0);
  assert.equal(settingsSubscriptions, 0);
});

test('reading-test result treats an init render transition failure as recoverable after initial settings', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  let transitionCount = 0;
  let reporterCalls = 0;
  let closeCalls = 0;
  let onInitData;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    RendererI18n: {
      ...baseWindow.RendererI18n,
      async transitionRendererTranslations(language, { applyTranslations } = {}) {
        transitionCount += 1;
        if (transitionCount === 2) {
          const error = new Error('Cannot prepare init render');
          error.rendererI18nTransition = {
            hadEstablishedState: true,
            restorationFailed: false,
          };
          throw error;
        }
        if (typeof applyTranslations === 'function') {
          await applyTranslations({ language, restoring: false });
        }
      },
    },
    readingTestResultAPI: {
      async getSettings() {
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged() {
        return () => {};
      },
      reportRendererTerminalFailure() {
        reporterCalls += 1;
      },
    },
    close() {
      closeCalls += 1;
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  onInitData({ measuredWpm: 240, elapsedMs: 60000, wordCount: 240 });
  await flushAsyncWork();

  assert.equal(transitionCount, 2);
  assert.equal(reporterCalls, 0);
  assert.equal(closeCalls, 0);
});

test('reading-test result stops queued init and settings work after terminal i18n failure', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  let transitionCount = 0;
  let reporterCalls = 0;
  let onInitData = null;
  let onSettingsChanged = null;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    RendererI18n: {
      ...baseWindow.RendererI18n,
      async transitionRendererTranslations() {
        transitionCount += 1;
        const err = new Error('Cannot establish renderer translation state');
        err.rendererI18nTransition = {
          hadEstablishedState: false,
          restorationFailed: false,
        };
        throw err;
      },
    },
    readingTestResultAPI: {
      async getSettings() {
        return { language: 'en' };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged(handler) {
        onSettingsChanged = handler;
        return () => {};
      },
      reportRendererTerminalFailure() {
        reporterCalls += 1;
      },
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  await flushAsyncWork();

  onInitData({ measuredWpm: 240, elapsedMs: 60000, wordCount: 240 });
  onSettingsChanged({ language: 'es' });
  await flushAsyncWork();

  assert.equal(transitionCount, 1);
  assert.equal(reporterCalls, 1);
  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '');
});

test('reading-test result preserves its established language and formatting after preparation fails', async () => {
  const dom = createDomHarness([
    'readingTestResultTitle',
    'readingTestResultWpmLabel',
    'readingTestResultWpmValue',
    'readingTestResultSummary',
    'readingTestResultContinue',
    'readingTestResultSummaryRegion',
  ], {
    '.reading-test-result__meta': 'readingTestResultSummaryRegion',
  });
  let onInitData = null;
  let onSettingsChanged = null;
  let rejectSpanishPreparation = true;
  const baseWindow = createBaseWindow();
  const window = {
    ...baseWindow,
    FormatUtils: {
      async obtenerSeparadoresDeNumeros(language, settings) {
        return settings.numberFormattingByScope[language] || settings.numberFormattingByScope.en;
      },
      formatearNumero(value, thousands, decimal) {
        return `${value}[${thousands}${decimal}]`;
      },
    },
    RendererI18n: {
      ...baseWindow.RendererI18n,
      async transitionRendererTranslations(language, options) {
        if (language === 'es' && rejectSpanishPreparation) {
          rejectSpanishPreparation = false;
          const err = new Error('Cannot prepare Spanish translations');
          err.rendererI18nTransition = {
            hadEstablishedState: true,
            restorationFailed: false,
          };
          throw err;
        }
        return baseWindow.RendererI18n.transitionRendererTranslations(language, options);
      },
    },
    readingTestResultAPI: {
      async getSettings() {
        return {
          language: 'en',
          numberFormattingByScope: {
            en: { separadorMiles: ',', separadorDecimal: '.' },
          },
        };
      },
      onInitData(handler) {
        onInitData = handler;
      },
      onSettingsChanged(handler) {
        onSettingsChanged = handler;
        return () => {};
      },
      reportRendererTerminalFailure() {},
    },
  };

  runRendererScript('../../../public/reading_test_result.js', window, dom.document);
  dom.start();
  await flushAsyncWork();

  onSettingsChanged({
    language: 'es',
    numberFormattingByScope: {
      es: { separadorMiles: '.', separadorDecimal: ',' },
    },
  });
  await flushAsyncWork();

  onInitData({ measuredWpm: 240, elapsedMs: 60000, wordCount: 240 });
  await flushAsyncWork();

  assert.equal(dom.elements.readingTestResultWpmValue.textContent, '240[,.]');
});
