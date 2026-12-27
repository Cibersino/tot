'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DOMParser } = require('@xmldom/xmldom');
const languageResourceGraph = require('../../../public/js/lib/language_resource_graph');
const languageCatalog = require('../../../i18n/languages.json');

const languageWindowSource = fs.readFileSync(
  path.resolve(__dirname, '../../../public/language_window.js'),
  'utf8'
);

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    dispatch(type, event = {}) {
      const safeEvent = {
        target: this,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...event,
      };
      (listeners.get(type) || []).slice().forEach((listener) => listener(safeEvent));
      return safeEvent;
    },
  };
}

function createClassList(element) {
  const read = () => new Set(String(element.className || '').split(/\s+/).filter(Boolean));
  const write = (values) => {
    element.className = [...values].join(' ');
  };
  return {
    contains(name) {
      return read().has(name);
    },
    toggle(name, force) {
      const values = read();
      const enabled = force === undefined ? !values.has(name) : Boolean(force);
      if (enabled) values.add(name);
      else values.delete(name);
      write(values);
      return enabled;
    },
  };
}

function createElement(document, tagName = 'div') {
  const element = createEventTarget();
  const attributes = {};
  const children = [];
  let innerHtml = '';

  Object.assign(element, {
    tagName,
    id: '',
    className: '',
    dataset: {},
    value: '',
    textContent: '',
    hidden: false,
    disabled: false,
    parentNode: null,
    children,
    appendChild(child) {
      child.parentNode = this;
      children.push(child);
      return child;
    },
    append(...nextChildren) {
      nextChildren.forEach((child) => this.appendChild(child));
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    removeAttribute(name) {
      delete attributes[name];
    },
    querySelectorAll(selector) {
      if (selector !== '.lang-item') return [];
      return children.filter((child) => child.classList.contains('lang-item'));
    },
    closest(selector) {
      let current = this;
      while (current) {
        if (selector === '.lang-item' && current.classList.contains('lang-item')) {
          return current;
        }
        current = current.parentNode;
      }
      return null;
    },
    focus() {
      document.activeElement = this;
    },
  });

  Object.defineProperty(element, 'innerHTML', {
    get() {
      return innerHtml;
    },
    set(value) {
      innerHtml = String(value);
      if (innerHtml === '') {
        children.forEach((child) => {
          child.parentNode = null;
        });
        children.splice(0, children.length);
      }
    },
  });

  element.classList = createClassList(element);
  return element;
}

async function createHarness({
  availableLanguages = [
    { id: 'ar', label: 'العربية', localeTag: 'ar', searchTerms: ['árabe', 'Arabic'] },
    { id: 'en', label: 'English', localeTag: 'en', searchTerms: ['inglés'] },
    { id: 'es', label: 'Español', localeTag: 'es', searchTerms: ['castellano', 'Spanish', 'Castilian'] },
  ],
  currentLanguage = 'en',
  availableLanguagesError = null,
  currentLanguageError = null,
  setLanguageError = null,
  setLanguageErrors = [],
  currentLanguageApiAvailable = true,
  setLanguageApiAvailable = true,
  firstRun = false,
  reportBootstrapFailure = null,
  onClose = null,
  focusError = null,
} = {}) {
  const document = { activeElement: null };
  const elements = new Map();
  const register = (id, tagName = 'div') => {
    const element = createElement(document, tagName);
    element.id = id;
    elements.set(id, element);
    return element;
  };

  const langFilter = register('langFilter', 'input');
  if (focusError) langFilter.focus = () => { throw focusError; };
  const langList = register('langList');
  langList.className = 'lang-list';
  const statusLine = register('statusLine');
  statusLine.className = 'status';
  const statusNoMatches = register('languageStatusNoMatches', 'span');
  const statusApplying = register('languageStatusApplying', 'span');
  const statusSelectionError = register('languageStatusSelectionError', 'span');
  const statusSelectionUnconfirmed = register('languageStatusSelectionUnconfirmed', 'span');
  const statusCloseError = register('languageStatusCloseError', 'span');
  statusSelectionUnconfirmed.hidden = true;
  statusCloseError.hidden = true;
  statusNoMatches.hidden = true;
  statusApplying.hidden = true;
  statusSelectionError.hidden = true;

  document.getElementById = (id) => elements.get(id) || null;
  document.createElement = (tagName) => createElement(document, tagName);

  const warnings = [];
  const errors = [];
  const selectedLanguages = [];
  const pendingSetLanguageErrors = Array.isArray(setLanguageErrors)
    ? setLanguageErrors.slice()
    : [];
  let closeCount = 0;
  const logger = {
    debug() {},
    warn(...args) {
      warnings.push(args);
    },
    warnOnce(...args) {
      warnings.push(args);
    },
    error(...args) {
      errors.push(args);
    },
  };
  const languageAPI = {
    async getAvailableLanguages() {
      if (availableLanguagesError) throw availableLanguagesError;
      return availableLanguages;
    },
  };
  if (currentLanguageApiAvailable) {
    languageAPI.getCurrentLanguage = async () => {
      if (currentLanguageError) throw currentLanguageError;
      return currentLanguage;
    };
  }
  if (setLanguageApiAvailable) {
    languageAPI.setLanguage = async (language) => {
      selectedLanguages.push(language);
      if (pendingSetLanguageErrors.length) throw pendingSetLanguageErrors.shift();
      if (setLanguageError) throw setLanguageError;
      return { ok: true, language };
    };
  }
  if (typeof reportBootstrapFailure === 'function') {
    languageAPI.reportBootstrapFailure = reportBootstrapFailure;
  }

  const window = {
    location: {
      search: firstRun ? '?languageChooserFirstRun=1' : '',
    },
    getLogger() {
      return logger;
    },
    languageAPI,
    close() {
      closeCount += 1;
      if (typeof onClose === 'function') onClose();
    },
  };

  const sandbox = { window, document, console };
  vm.createContext(sandbox);
  vm.runInContext(languageWindowSource, sandbox, { filename: 'public/language_window.js' });
  await new Promise((resolve) => setImmediate(resolve));

  return {
    document,
    langFilter,
    langList,
    statusLine,
    statusNoMatches,
    statusApplying,
    statusSelectionError,
    statusSelectionUnconfirmed,
    statusCloseError,
    warnings,
    errors,
    selectedLanguages,
    getCloseCount() {
      return closeCount;
    },
    async settle() {
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

function runBootstrapFailureHarness({ failureKind, firstRun }) {
  const document = { activeElement: null };
  const elements = new Map();
  const register = (id, tagName = 'div') => {
    const element = createElement(document, tagName);
    element.id = id;
    elements.set(id, element);
    return element;
  };

  if (failureKind !== 'missingLangFilter') register('langFilter', 'input');
  if (failureKind !== 'missingLangList') register('langList');
  register('statusLine');
  register('languageStatusNoMatches', 'span');
  register('languageStatusApplying', 'span');
  register('languageStatusSelectionError', 'span');
  register('languageStatusSelectionUnconfirmed', 'span');
  register('languageStatusCloseError', 'span');
  document.getElementById = (id) => elements.get(id) || null;
  document.createElement = (tagName) => createElement(document, tagName);

  const loggedErrors = [];
  const logger = {
    debug() {},
    error(...args) {
      loggedErrors.push(args);
    },
  };
  let closeCount = 0;
  const window = {
    location: {
      search: firstRun ? '?languageChooserFirstRun=1' : '',
    },
    languageAPI: {},
    close() {
      closeCount += 1;
    },
  };
  if (failureKind === 'throwingLogger') {
    window.getLogger = () => {
      throw new Error('logger unavailable');
    };
  } else if (failureKind !== 'missingLogger') {
    window.getLogger = () => logger;
  }

  const consoleErrors = [];
  const sandbox = {
    window,
    document,
    console: {
      error(...args) {
        consoleErrors.push(args);
      },
    },
  };
  vm.createContext(sandbox);

  let bootstrapError = null;
  try {
    vm.runInContext(languageWindowSource, sandbox, { filename: 'public/language_window.js' });
  } catch (error) {
    bootstrapError = error;
  }

  return { bootstrapError, closeCount, consoleErrors, loggedErrors };
}

test('bootstrap guards close first-run and later chooser instances', () => {
  const failureKinds = [
    'missingLogger',
    'throwingLogger',
    'missingLangFilter',
    'missingLangList',
  ];

  failureKinds.forEach((failureKind) => {
    const firstRun = runBootstrapFailureHarness({ failureKind, firstRun: true });
    assert.ok(firstRun.bootstrapError, `${failureKind} should remain fail-fast`);
    assert.equal(
      firstRun.consoleErrors.length + firstRun.loggedErrors.length,
      1,
      `${failureKind} should retain a bootstrap diagnostic`
    );
    assert.equal(firstRun.closeCount, 1, `${failureKind} should close the first-run chooser`);

    const laterOpen = runBootstrapFailureHarness({ failureKind, firstRun: false });
    assert.ok(laterOpen.bootstrapError, `${failureKind} should remain fail-fast`);
    assert.equal(
      laterOpen.consoleErrors.length + laterOpen.loggedErrors.length,
      1,
      `${failureKind} should retain a bootstrap diagnostic`
    );
    assert.equal(laterOpen.closeCount, 1, `${failureKind} should close the later chooser`);
  });
});

test('first-run catalog failure reports before closing; later chooser closes locally', async () => {
  const firstRunEvents = [];
  const firstRun = await createHarness({
    firstRun: true,
    availableLanguagesError: new Error('required catalog unavailable'),
    reportBootstrapFailure: async () => {
      await Promise.resolve();
      firstRunEvents.push('reported');
    },
    onClose() { firstRunEvents.push('closed'); },
  });

  assert.deepEqual(firstRunEvents, ['reported', 'closed']);
  assert.equal(firstRun.getCloseCount(), 1);
  assert.equal(firstRun.errors.length, 2);

  let laterReportCalls = 0;
  const laterOpen = await createHarness({
    availableLanguagesError: new Error('required catalog unavailable'),
    reportBootstrapFailure: async () => {
      laterReportCalls += 1;
    },
  });

  assert.equal(laterReportCalls, 0);
  assert.equal(laterOpen.getCloseCount(), 1);
  assert.equal(laterOpen.errors.length, 2);
});

test('later chooser retains its catalog when initial focus fails', async () => {
  const harness = await createHarness({ focusError: new Error('focus failed') });
  assert.equal(harness.getCloseCount(), 0);
  assert.equal(harness.langList.children.length, 3);
  assert.ok(harness.warnings.some(([message]) => /focus failed/.test(message)));
});

test('current language selection remains separate from roving keyboard focus', async () => {
  const harness = await createHarness();
  harness.langFilter.value = 'no matching language';
  harness.langFilter.dispatch('input');
  assert.equal(harness.langList.getAttribute('role'), null);
  harness.langFilter.value = '';
  harness.langFilter.dispatch('input');
  const items = harness.langList.children;

  assert.equal(harness.document.activeElement, harness.langFilter);
  assert.equal(items.length, 3);
  assert.equal(items[1].dataset.languageId, 'en');
  assert.equal(items[1].getAttribute('aria-selected'), 'true');
  assert.equal(items[1].getAttribute('tabindex'), '0');
  assert.equal(items[0].getAttribute('aria-selected'), 'false');
  assert.equal(items[1].children[0].getAttribute('lang'), 'en');
  assert.equal(items[1].children[0].getAttribute('dir'), 'auto');
  assert.equal(items[1].children[1].tagName, 'bdi');
  assert.equal(items[1].children[1].getAttribute('dir'), 'ltr');

  harness.langFilter.dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(harness.document.activeElement, items[1]);

  harness.langList.dispatch('keydown', { key: 'ArrowDown', target: items[1] });
  assert.equal(harness.document.activeElement, items[2]);
  assert.equal(items[1].getAttribute('aria-selected'), 'true');
  assert.equal(items[2].getAttribute('aria-selected'), 'false');
  assert.equal(items[2].getAttribute('tabindex'), '0');

  harness.langList.dispatch('keydown', { key: 'Home', target: items[2] });
  assert.equal(harness.document.activeElement, items[0]);
  harness.langList.dispatch('keydown', { key: 'End', target: items[0] });
  assert.equal(harness.document.activeElement, items[2]);
  harness.langList.dispatch('keydown', { key: 'ArrowUp', target: items[2] });
  assert.equal(harness.document.activeElement, items[1]);
  harness.langList.dispatch('keydown', { key: 'End', target: items[1] });
  assert.equal(harness.document.activeElement, items[2]);

  harness.langList.dispatch('keydown', { key: ' ', target: items[2] });
  assert.equal(harness.statusApplying.hidden, false);
  assert.equal(harness.langFilter.disabled, true);
  assert.equal(harness.langList.getAttribute('aria-disabled'), 'true');
  harness.langList.dispatch('click', { target: items[0] });
  assert.deepEqual(harness.selectedLanguages, ['es']);
  await harness.settle();
  assert.deepEqual(harness.selectedLanguages, ['es']);
  assert.equal(harness.getCloseCount(), 1);
});

test('first-run selection with an unconfirmed result keeps the chooser usable and permits a successful retry', async () => {
  const harness = await createHarness({
    firstRun: true,
    currentLanguage: '',
    setLanguageErrors: [new Error('transient language save failure')],
  });

  harness.langFilter.dispatch('keydown', { key: 'ArrowDown' });
  const selectedItem = harness.document.activeElement;
  harness.langList.dispatch('keydown', { key: 'Enter', target: selectedItem });
  await harness.settle();

  assert.deepEqual(harness.selectedLanguages, ['ar']);
  assert.equal(harness.getCloseCount(), 0);
  assert.equal(harness.statusSelectionUnconfirmed.hidden, false);
  assert.equal(harness.statusSelectionError.hidden, true);
  assert.equal(harness.statusLine.classList.contains('is-error'), true);
  assert.equal(harness.langFilter.disabled, false);
  assert.equal(harness.langList.classList.contains('is-disabled'), false);
  assert.equal(harness.langList.getAttribute('aria-disabled'), 'false');

  harness.langList.dispatch('keydown', { key: 'Enter', target: selectedItem });
  await harness.settle();

  assert.deepEqual(harness.selectedLanguages, ['ar', 'ar']);
  assert.equal(harness.getCloseCount(), 1);
});

test('a failed close after successful selection is reported and leaves the chooser usable', async () => {
  const harness = await createHarness({
    firstRun: true,
    currentLanguage: '',
    onClose() { throw new Error('close failed'); },
  });
  harness.langFilter.dispatch('keydown', { key: 'ArrowDown' });
  harness.langList.dispatch('keydown', { key: 'Enter', target: harness.document.activeElement });
  await harness.settle();
  assert.deepEqual(harness.selectedLanguages, ['ar']);
  assert.equal(harness.getCloseCount(), 1);
  assert.equal(harness.statusCloseError.hidden, false);
  assert.equal(harness.statusSelectionError.hidden, true);
  assert.equal(harness.document.activeElement.getAttribute('aria-selected'), 'true');
  assert.equal(harness.langFilter.disabled, false);
  assert.match(harness.errors[0][0], /Language selected but chooser close failed/);
});

test('first run has no selected option and empty filtering uses the external live status', async () => {
  const harness = await createHarness({ currentLanguage: '' });

  assert.equal(
    harness.langList.children.some((item) => item.getAttribute('aria-selected') === 'true'),
    false
  );
  assert.equal(harness.langList.children[0].getAttribute('tabindex'), '0');
  assert.equal(harness.langList.getAttribute('role'), 'listbox');
  assert.equal(harness.langList.getAttribute('aria-labelledby'), 'lang-list-label');
  assert.equal(harness.langFilter.getAttribute('aria-controls'), 'langList');

  harness.langFilter.value = 'missing-language';
  harness.langFilter.dispatch('input');
  assert.equal(harness.langList.children.length, 0);
  assert.equal(harness.statusNoMatches.hidden, false);
  assert.equal(harness.langList.getAttribute('role'), null);
  assert.equal(harness.langList.getAttribute('aria-labelledby'), null);
  assert.equal(harness.langList.getAttribute('aria-disabled'), null);
  assert.equal(harness.langFilter.getAttribute('aria-controls'), null);
  assert.equal(harness.langFilter.dispatch('keydown', { key: 'ArrowDown' }).defaultPrevented, false);

  harness.langFilter.value = '';
  harness.langFilter.dispatch('input');
  assert.equal(harness.langList.children.length, 3);
  assert.equal(harness.statusNoMatches.hidden, true);
  assert.equal(harness.langList.getAttribute('role'), 'listbox');
  assert.equal(harness.langList.getAttribute('aria-labelledby'), 'lang-list-label');
  assert.equal(harness.langList.getAttribute('aria-disabled'), 'false');
  assert.equal(harness.langFilter.getAttribute('aria-controls'), 'langList');
  assert.equal(harness.langList.children[0].getAttribute('tabindex'), '0');
  assert.equal(harness.langList.children.some((item) => item.getAttribute('aria-selected') === 'true'), false);
});

test('initial loading keeps an empty container semantic-free until filtered options arrive', async () => {
  let resolveCatalog;
  const availableLanguages = new Promise((resolve) => { resolveCatalog = resolve; });
  const harness = await createHarness({ availableLanguages });
  assert.equal(harness.langList.getAttribute('role'), null);
  assert.equal(harness.langFilter.getAttribute('aria-controls'), null);

  harness.langFilter.value = 'english';
  harness.langFilter.dispatch('input');
  assert.equal(harness.statusNoMatches.hidden, false);
  resolveCatalog([{ id: 'en', label: 'English', localeTag: 'en', searchTerms: [] }]);
  await harness.settle();

  assert.equal(harness.statusNoMatches.hidden, true);
  assert.equal(harness.langList.getAttribute('role'), 'listbox');
  assert.equal(harness.langList.getAttribute('aria-labelledby'), 'lang-list-label');
  assert.equal(harness.langFilter.getAttribute('aria-controls'), 'langList');
  assert.equal(harness.langList.children[0].getAttribute('aria-selected'), 'true');
});

test('catalog search covers approved names, IDs and selectable ordering', async () => {
  const graph = languageResourceGraph.validateCatalog(languageCatalog, { defaultLanguage: 'en' });
  const availableLanguages = languageResourceGraph.getSelectableLanguages(graph).map(({ id, label, localeTag, searchTerms }) => ({ id, label, localeTag, searchTerms }));
  const harness = await createHarness({ availableLanguages, currentLanguage: 'ja' });
  const queries = [
    ['english', ['en']], ['MAORI', ['mi']], ['maori', ['mi']], ['Māori', ['mi']],
    ['maorí', ['mi']], ['portugues', ['pt']], ['espanol', ['es']], ['castellano', ['es']],
    ['mapuzugun', ['arn']], ['euskera', ['eu']], ['Basque', ['eu']],
    ['bengalí', ['bn']], ['Bengali', ['bn']], ['Bangla', ['bn']], ['catalán', ['ca']], ['Catalan', ['ca']],
    ['japones', ['ja']], ['Japanese', ['ja']], ['Nihongo', ['ja']], ['ruso', ['ru']],
    ['Russian', ['ru']], ['Russkiy', ['ru']], ['arabe', ['ar']], ['Arabic', ['ar']],
    ['swahili', ['sw']], ['suajili', ['sw']], ['zulu', ['zu']], ['zulú', ['zu']],
    ['Italian', ['it']], ['한국어', ['ko']], ['Hangugeo', ['ko']],
    ['chino', ['zh-Hans', 'zh-Hant']], ['Chinese', ['zh-Hans', 'zh-Hant']],
    ['mandarín', ['zh-Hans', 'zh-Hant']], ['Mandarin', ['zh-Hans', 'zh-Hant']],
    ['zhongwen', ['zh-Hans', 'zh-Hant']], ['中文', ['zh-Hans', 'zh-Hant']],
    ['chino simplificado', ['zh-Hans']], ['Simplified Chinese', ['zh-Hans']], ['简体中文', ['zh-Hans']],
    ['chino tradicional', ['zh-Hant']], ['Traditional Chinese', ['zh-Hant']], ['繁體中文', ['zh-Hant']],
    ['ZH-HANS', ['zh-Hans']], ['hans', ['zh-Hans']],
  ];
  for (const [query, expected] of queries) {
    harness.langFilter.value = query;
    harness.langFilter.dispatch('input');
    const ids = harness.langList.children.map((item) => item.dataset.languageId);
    expected.forEach((id) => assert.ok(ids.includes(id), `${query} should include ${id}`));
    assert.equal(new Set(ids).size, ids.length, `${query} must not duplicate choices`);
    assert.deepEqual(ids, availableLanguages.map((language) => language.id).filter((id) => ids.includes(id)));
    assert.ok(!ids.includes('es-CL'));
  }
  for (const language of availableLanguages) {
    for (const term of language.searchTerms) {
      harness.langFilter.value = term;
      harness.langFilter.dispatch('input');
      assert.ok(harness.langList.children.some((item) => item.dataset.languageId === language.id), `${term} should include ${language.id}`);
    }
  }
  harness.langFilter.value = 'chino simplificado';
  harness.langFilter.dispatch('input');
  assert.deepEqual(harness.langList.children.map((item) => item.dataset.languageId), ['zh-Hans']);
  harness.langFilter.value = 'Traditional Chinese';
  harness.langFilter.dispatch('input');
  assert.deepEqual(harness.langList.children.map((item) => item.dataset.languageId), ['zh-Hant']);
  harness.langFilter.value = '  ';
  harness.langFilter.dispatch('input');
  assert.deepEqual(harness.langList.children.map((item) => item.dataset.languageId), availableLanguages.map((language) => language.id));
});

test('search applies canonical normalization, script-aware marks and literal simple case folding', async () => {
  const availableLanguages = [
    { id: 'latin', label: 'Māori A\u1ab0', localeTag: 'en', searchTerms: ['alpha', 'beta', 'a.b'] },
    { id: 'greek', label: 'ά Α\u1ab0 Σ', localeTag: 'el', searchTerms: [] },
    { id: 'marked', label: 'A\u20dd', localeTag: 'en', searchTerms: [] },
  ];
  const harness = await createHarness({ availableLanguages });
  const search = (query) => {
    harness.langFilter.value = query;
    harness.langFilter.dispatch('input');
    return harness.langList.children.map((item) => item.dataset.languageId);
  };
  assert.deepEqual(search('Ma\u0304ori'), ['latin']);
  assert.deepEqual(search('maori'), ['latin']);
  assert.deepEqual(search('A\u1ab0'), ['latin', 'marked']);
  assert.deepEqual(search('ά'), search('α\u0301'));
  assert.deepEqual(search('ά'), ['greek']);
  assert.deepEqual(search('Α\u1ab0'), ['greek']);
  assert.deepEqual(search('\u1ab0'), ['greek']);
  assert.deepEqual(search('ς'), ['greek']);
  assert.deepEqual(search('A\u20dd'), ['marked']);
  assert.deepEqual(search('alpha beta'), []);
  assert.deepEqual(search('a.b'), ['latin']);
  assert.deepEqual(search('a*b'), []);
  assert.deepEqual(search('['), []);
});

test('alternative-term selection sends the canonical ID with the unchanged label', async () => {
  const graph = languageResourceGraph.validateCatalog(languageCatalog, { defaultLanguage: 'en' });
  const availableLanguages = languageResourceGraph.getSelectableLanguages(graph).map(({ id, label, localeTag, searchTerms }) => ({ id, label, localeTag, searchTerms }));
  for (const method of ['keyboard', 'pointer']) {
    const harness = await createHarness({ availableLanguages, currentLanguage: 'en', firstRun: method === 'keyboard' });
    harness.langFilter.value = 'traditional Chinese';
    harness.langFilter.dispatch('input');
    const [item] = harness.langList.children;
    assert.equal(item.dataset.languageId, 'zh-Hant');
    assert.equal(item.children[0].textContent, '中文 (繁體)');
    assert.equal(item.getAttribute('aria-selected'), 'false');
    if (method === 'keyboard') {
      harness.langFilter.dispatch('keydown', { key: 'ArrowDown' });
      harness.langList.dispatch('keydown', { key: 'Enter', target: item });
    } else {
      harness.langList.dispatch('click', { target: item.children[0] });
    }
    await harness.settle();
    assert.deepEqual(harness.selectedLanguages, ['zh-Hant']);
    assert.equal(harness.getCloseCount(), 1);
  }
});

test('malformed delivered search terms fail chooser bootstrap without fallback', async () => {
  const events = [];
  const harness = await createHarness({
    firstRun: true,
    availableLanguages: [{ id: 'en', label: 'English', localeTag: 'en', searchTerms: [' '] }],
    reportBootstrapFailure: async () => { events.push('reported'); },
    onClose() { events.push('closed'); },
  });
  assert.deepEqual(events, ['reported', 'closed']);
  assert.equal(harness.langList.children.length, 0);
  assert.match(String(harness.errors[0][1]), /required language catalog list is invalid/);
});

test('a non-selectable or undeclared current identity does not falsely select a language option', async () => {
  const harness = await createHarness({ currentLanguage: 'es-CL' });

  assert.equal(
    harness.langList.children.some((item) => item.getAttribute('aria-selected') === 'true'),
    false
  );
  assert.equal(harness.langList.children[0].getAttribute('tabindex'), '0');
  assert.equal(harness.warnings.length, 1);
  assert.match(String(harness.warnings[0][0]), /not present in the available list/);
});

test('a required catalog failure exposes no hard-coded fallback choices', async () => {
  const harness = await createHarness({
    availableLanguagesError: new Error('manifest unavailable'),
    currentLanguageError: new Error('settings unavailable'),
  });

  assert.equal(harness.langList.children.length, 0);
  assert.equal(harness.warnings.length, 1);
  assert.equal(harness.getCloseCount(), 1);
  assert.equal(harness.errors.length, 2);
});

test('missing optional current read and required selection bridge degrade explicitly', async () => {
  const harness = await createHarness({
    currentLanguageApiAvailable: false,
    setLanguageApiAvailable: false,
  });

  assert.equal(
    harness.langList.children.some((item) => item.getAttribute('aria-selected') === 'true'),
    false
  );
  assert.equal(harness.warnings.length, 1);

  harness.langFilter.dispatch('keydown', { key: 'ArrowDown' });
  harness.langList.dispatch('keydown', {
    key: 'Enter',
    target: harness.document.activeElement,
  });

  assert.deepEqual(harness.selectedLanguages, []);
  assert.equal(harness.statusSelectionError.hidden, false);
  assert.equal(harness.statusLine.classList.contains('is-error'), true);
  assert.equal(harness.warnings.length, 2);
});

test('markup owns bilingual semantics without adding a visible filter label', () => {
  const html = fs.readFileSync(
    path.resolve(__dirname, '../../../public/language_window.html'),
    'utf8'
  );
  const stylesheet = fs.readFileSync(
    path.resolve(__dirname, '../../../public/language_window.css'),
    'utf8'
  );
  const document = new DOMParser({
    onError(level, message) {
      if (level !== 'warning') console.error(message);
    },
  }).parseFromString(html, 'text/html');
  const title = document.getElementById('lang-title');
  const main = document.getElementsByTagName('main')[0];
  const filterLabel = document.getElementsByTagName('label')[0];
  const filter = document.getElementById('langFilter');
  const list = document.getElementById('langList');
  const status = document.getElementById('statusLine');
  const noMatches = document.getElementById('languageStatusNoMatches');
  const assertBilingualText = (element, spanish, english) => {
    assert.ok(element);
    const spans = Array.from(element.getElementsByTagName('span'));
    const normalizedText = (node) => node.textContent.replace(/\s+/g, ' ').trim();
    assert.ok(spans.some((span) => span.getAttribute('lang') === 'es' && normalizedText(span) === spanish));
    assert.ok(spans.some((span) => span.getAttribute('lang') === 'en' && normalizedText(span) === english));
    assert.equal(normalizedText(element), `${spanish} / ${english}`);
  };

  assert.equal(document.documentElement.tagName, 'html');
  assert.equal(document.documentElement.getAttribute('lang'), 'es');
  assert.ok(main);
  assert.equal(main.hasAttribute('role'), false);
  assert.equal(main.hasAttribute('aria-labelledby'), false);
  assertBilingualText(title, 'Seleccione idioma', 'Select language');
  assert.ok(filterLabel.getAttribute('class').split(/\s+/).includes('language-visually-hidden'));
  assert.equal(filterLabel.getAttribute('for'), 'langFilter');
  assertBilingualText(filterLabel, 'Buscar idioma', 'Search language');
  assert.equal(filter.getAttribute('placeholder'), 'Buscar / Search');
  assert.equal(filter.hasAttribute('aria-labelledby'), false);
  assert.equal(filter.hasAttribute('aria-controls'), false);
  assert.equal(list.hasAttribute('role'), false);
  assert.equal(list.hasAttribute('aria-labelledby'), false);
  assert.equal(list.hasAttribute('aria-disabled'), false);
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.getAttribute('aria-live'), 'polite');
  assert.equal(status.getAttribute('aria-atomic'), 'true');
  assertBilingualText(noMatches, 'Sin coincidencias', 'No matches');
  assert.doesNotMatch(html, /tooltips\.(?:css|js)/);
  assert.equal(filter.hasAttribute('aria-label'), false);
  assert.equal(list.hasAttribute('aria-label'), false);
  assert.doesNotMatch(languageWindowSource, /Applying language|Unable to change language|No matches/);

  assert.match(stylesheet, /\.language-visually-hidden\s*{/);
  assert.doesNotMatch(stylesheet, /\.lang-empty/);
});
