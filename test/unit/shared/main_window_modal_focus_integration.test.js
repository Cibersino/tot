'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const READING_TEST_ENTRY_ELEMENT_IDS = [
  'readingTestEntryModal',
  'readingTestEntryModalBackdrop',
  'readingTestEntryModalTitle',
  'readingTestEntryModalIntroToggle',
  'readingTestEntryModalIntro',
  'readingTestEntryModalWarning',
  'readingTestEntryModalEligibleCount',
  'readingTestEntryModalEligibleCountLabel',
  'readingTestEntryModalEligibleCountNumber',
  'readingTestEntryModalShowBundledLabel',
  'readingTestEntryModalShowBundled',
  'readingTestEntryModalShowBundledText',
  'readingTestEntryModalShowBundledDescription',
  'readingTestEntryModalGetMoreFiles',
  'readingTestEntryModalGetMoreFilesDescription',
  'readingTestEntryModalImport',
  'readingTestEntryModalImportDescription',
  'readingTestEntryModalReset',
  'readingTestEntryModalStart',
  'readingTestEntryModalStartDescription',
  'readingTestEntryModalStartCurrentText',
  'readingTestEntryModalStartCurrentTextDescription',
  'readingTestEntryModalClose',
  'readingTestEntryLanguageSection',
  'readingTestEntryLanguageHeading',
  'readingTestEntryLanguageOptions',
  'readingTestEntryTypeSection',
  'readingTestEntryTypeHeading',
  'readingTestEntryTypeOptions',
  'readingTestEntryDifficultySection',
  'readingTestEntryDifficultyHeading',
  'readingTestEntryDifficultyOptions',
];

function createElement(id = '') {
  const attributes = {};
  const listeners = new Map();
  const children = [];
  return {
    id,
    dataset: {},
    hidden: false,
    disabled: false,
    checked: false,
    value: '',
    href: '',
    title: '',
    textContent: '',
    scrollTop: 0,
    parentNode: null,
    panel: null,
    get _children() {
      return children;
    },
    appendChild(child) {
      child.parentNode = this;
      children.push(child);
      return child;
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((candidate) => candidate !== handler));
    },
    dispatch(type, event = {}) {
      const safeEvent = {
        target: this,
        preventDefault() {},
        ...event,
      };
      (listeners.get(type) || []).forEach((handler) => handler(safeEvent));
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name)
        ? attributes[name]
        : null;
    },
    querySelector() {
      return this.panel;
    },
    focus() {
      this.ownerDocument.activeElement = this;
    },
  };
}

function createEnvironment(ids) {
  const elements = {};
  const modalOpeners = new Map();
  const windowListeners = new Map();
  const document = {
    activeElement: null,
    getElementById(id) {
      return elements[id] || null;
    },
    createElement() {
      const element = createElement();
      element.ownerDocument = document;
      return element;
    },
    contains(element) {
      return !!element;
    },
  };
  ids.forEach((id) => {
    elements[id] = createElement(id);
    elements[id].ownerDocument = document;
    if (id === 'browserExtensionChromeStoreLink' || id === 'readingTestEntryModalGetMoreFiles') {
      const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
      elements[id].href = markup.match(new RegExp(`id="${id}"[^>]*href="([^"]+)"`))[1];
    }
  });

  const Notify = {
    activateModalFocus(modal, { initialFocus }) {
      modalOpeners.set(modal, document.activeElement);
      initialFocus.focus();
    },
    deactivateModalFocus(modal) {
      const opener = modalOpeners.get(modal);
      modalOpeners.delete(modal);
      if (opener) opener.focus();
    },
    confirm() {
      return true;
    },
    alert() {},
    toast() {},
  };

  const window = {
    Notify,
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
    RendererI18n: {
      tRenderer(key) { return key; },
      msgRenderer(key) { return key; },
    },
    addEventListener(type, handler) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      if (!windowListeners.has(type)) return;
      windowListeners.set(type, windowListeners.get(type).filter((candidate) => candidate !== handler));
    },
  };

  function run(relativePath) {
    const sandbox = { window, document, console };
    vm.createContext(sandbox);
    if (!window.ResourceOpeners) {
      vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/resource_openers.js'), 'utf8'), sandbox);
    }
    const source = fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
    vm.runInContext(source, sandbox, { filename: relativePath });
  }

  function dispatchWindow(type, event) {
    (windowListeners.get(type) || []).forEach((handler) => handler(event));
  }

  return { document, elements, run, window, dispatchWindow };
}

function createBrowserExtensionEnvironment(openExternalUrl) {
  const env = createEnvironment([
    'browserExtensionLogoLink', 'browserExtensionModal', 'browserExtensionModalBackdrop',
    'browserExtensionModalClose', 'browserExtensionModalTitle', 'browserExtensionModalSubtitle',
    'browserExtensionChromeStoreLink', 'browserExtensionModalAvailability',
  ]);
  const notifications = [];
  const logs = [];
  env.elements.browserExtensionModal.setAttribute('aria-hidden', 'true');
  env.window.Notify.toast = (key, { duration }) => notifications.push({ key, duration });
  env.window.Notify.claimModalEscape = (event) => event.key === 'Escape';
  env.window.getLogger = () => ({
    warn(...args) { logs.push({ level: 'warn', args }); },
    error(...args) { logs.push({ level: 'error', args }); },
  });
  env.window.electronAPI = openExternalUrl ? { openExternalUrl } : {};
  env.run('../../../public/js/browser_extension_modal.js');
  env.window.BrowserExtensionModal.configure({
    hasBlockingModalOpen: () => false,
  });
  env.elements.browserExtensionLogoLink.focus();
  env.elements.browserExtensionLogoLink.dispatch('click');
  return { ...env, notifications, logs };
}

test('browser-extension modal focuses Close and restores its per-open trigger', () => {
  const env = createEnvironment([
    'browserExtensionLogoLink',
    'browserExtensionModal',
    'browserExtensionModalBackdrop',
    'browserExtensionModalClose',
    'browserExtensionModalTitle',
    'browserExtensionModalSubtitle',
    'browserExtensionChromeStoreLink',
    'browserExtensionModalAvailability',
  ]);
  env.elements.browserExtensionModal.setAttribute('aria-hidden', 'true');
  env.elements.browserExtensionModal.panel = createElement('browserExtensionPanel');
  env.elements.browserExtensionModal.panel.ownerDocument = env.document;
  env.run('../../../public/js/browser_extension_modal.js');
  env.window.BrowserExtensionModal.configure({ hasBlockingModalOpen: () => false });
  env.window.BrowserExtensionModal.applyTranslations();

  assert.equal(
    env.elements.browserExtensionLogoLink.getAttribute('aria-label'),
    'renderer.main.aria.browser_extension'
  );
  assert.equal(
    env.elements.browserExtensionLogoLink.getAttribute('data-tot-tooltip'),
    'renderer.main.tooltips.browser_extension'
  );
  assert.equal(env.elements.browserExtensionLogoLink.title, '');
  assert.equal(
    env.elements.browserExtensionChromeStoreLink.getAttribute('aria-label'),
    'renderer.browser_extension.chrome_store_aria'
  );
  assert.equal(env.elements.browserExtensionChromeStoreLink.getAttribute('data-tot-tooltip'), null);

  env.elements.browserExtensionLogoLink.focus();
  env.elements.browserExtensionLogoLink.dispatch('click');
  assert.equal(env.document.activeElement, env.elements.browserExtensionModalClose);

  env.elements.browserExtensionModalClose.dispatch('click');
  assert.equal(env.document.activeElement, env.elements.browserExtensionLogoLink);
});

test('browser-extension configuration rejects invalid admission without installing listeners or replacing valid state', async () => {
  const env = createEnvironment([
    'browserExtensionLogoLink', 'browserExtensionModal', 'browserExtensionModalBackdrop',
    'browserExtensionModalClose', 'browserExtensionModalTitle', 'browserExtensionModalSubtitle',
    'browserExtensionChromeStoreLink', 'browserExtensionModalAvailability',
  ]);
  const notices = [];
  const opened = [];
  let providerReads = 0;
  let provider = null;
  Object.defineProperty(env.window, 'electronAPI', {
    get() { providerReads += 1; return provider; },
  });
  env.elements.browserExtensionModal.setAttribute('aria-hidden', 'true');
  env.window.Notify.toast = (key, { duration }) => notices.push({ key, duration });
  env.run('../../../public/js/browser_extension_modal.js');
  const extension = env.window.BrowserExtensionModal;
  for (const hasBlockingModalOpen of [undefined, null, false, 'invalid']) {
    assert.throws(() => extension.configure({ hasBlockingModalOpen }), /configure requires hasBlockingModalOpen/);
  }
  env.elements.browserExtensionLogoLink.dispatch('click');
  assert.equal(env.elements.browserExtensionModal.getAttribute('aria-hidden'), 'true');
  assert.equal(env.elements.browserExtensionChromeStoreLink.href, 'https://chromewebstore.google.com/detail/aaadjdlieimolidjdkbimjcdojologld');

  let blocked = true;
  provider = { openExternalUrl: (url) => { opened.push(url); return { ok: true }; } };
  extension.configure({
    hasBlockingModalOpen: () => blocked,
  });
  assert.throws(() => extension.configure({}), /configure requires hasBlockingModalOpen/);
  env.elements.browserExtensionLogoLink.dispatch('click');
  assert.equal(env.elements.browserExtensionModal.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(notices, [{ key: 'renderer.browser_extension.alerts.modal_open_blocked', duration: 'long' }]);
  assert.equal(providerReads, 0);

  blocked = false;
  env.elements.browserExtensionLogoLink.dispatch('click');
  env.elements.browserExtensionChromeStoreLink.dispatch('click');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(opened.length, 1);
  assert.equal(providerReads, 1);
  assert.equal(env.elements.browserExtensionModal.getAttribute('aria-hidden'), 'false');
});

test('browser-extension store action acquires the current provider and preserves its receiver', async () => {
  const env = createBrowserExtensionEnvironment(() => { throw new Error('old provider should not be used'); });
  const opened = [];
  const provider = {
    openExternalUrl(url) {
      assert.equal(this, provider);
      opened.push(url);
      return { ok: true };
    },
  };
  env.window.electronAPI = provider;
  env.elements.browserExtensionChromeStoreLink.dispatch('click');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(opened, ['https://chromewebstore.google.com/detail/aaadjdlieimolidjdkbimjcdojologld']);
  assert.equal(env.elements.browserExtensionModal.getAttribute('aria-hidden'), 'false');
  assert.deepEqual(env.notifications, []);
});

test('opening the store leaves the modal open and independent close actions still work', async () => {
  const pending = [];
  const urls = [];
  const env = createBrowserExtensionEnvironment((url) => {
    urls.push(url);
    return new Promise((resolve) => pending.push(resolve));
  });
  const { browserExtensionLogoLink: trigger, browserExtensionModal: modal,
    browserExtensionChromeStoreLink: link, browserExtensionModalClose: close,
    browserExtensionModalBackdrop: backdrop } = env.elements;
  link.focus();
  let defaultPrevented = false;
  link.dispatch('click', { preventDefault() { defaultPrevented = true; } });
  assert.equal(defaultPrevented, true);
  assert.equal(urls[0], 'https://chromewebstore.google.com/detail/aaadjdlieimolidjdkbimjcdojologld');
  pending[0]({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(env.document.activeElement, link);
  assert.deepEqual(env.notifications, []);

  link.dispatch('click');
  close.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  assert.equal(env.document.activeElement, trigger);
  trigger.dispatch('click');
  link.focus();
  pending[1]({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(env.document.activeElement, link);

  backdrop.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  trigger.dispatch('click');
  env.dispatchWindow('keydown', { key: 'Escape' });
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
});

test('temporary interaction locks preserve the open browser-extension modal and its actions', async () => {
  const pending = [];
  const urls = [];
  const env = createBrowserExtensionEnvironment((url) => {
    urls.push(url);
    return new Promise((resolve) => pending.push(resolve));
  });
  const { browserExtensionLogoLink: trigger, browserExtensionModal: modal,
    browserExtensionChromeStoreLink: link, browserExtensionModalClose: close } = env.elements;
  link.focus();
  link.dispatch('click');
  env.window.BrowserExtensionModal.setInteractionLocked(true);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(env.document.activeElement, link);
  assert.equal(trigger.disabled, true);

  pending[0]({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(env.document.activeElement, link);
  link.dispatch('click');
  assert.equal(urls.length, 2);
  pending[1]({ ok: false, reason: 'blocked' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(env.notifications, [{ key: 'renderer.info.external.blocked', duration: 'long' }]);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');

  close.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  trigger.dispatch('click');
  link.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  assert.equal(urls.length, 2);
  env.window.BrowserExtensionModal.setInteractionLocked(false);
  trigger.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
});

test('an explicit capability lock closes the browser-extension modal', () => {
  const env = createBrowserExtensionEnvironment(() => ({ ok: true }));
  const modal = env.elements.browserExtensionModal;
  env.window.BrowserExtensionModal.setInteractionLocked(true, { closeOpenModal: true });
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  assert.equal(env.elements.browserExtensionLogoLink.disabled, true);
  env.elements.browserExtensionLogoLink.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
});

test('store-link failure paths retain their feedback and leave the modal open', async () => {
  const cases = [
    { open: null, key: 'renderer.info.external.error', level: 'warn' },
    { open: () => ({ ok: false, reason: 'blocked' }), key: 'renderer.info.external.blocked', level: 'warn' },
    { open: () => ({ ok: false, reason: 'error' }), key: 'renderer.info.external.error', level: 'warn' },
    { open: () => ({}), key: 'renderer.info.external.error', level: 'error' },
    { open: () => Promise.reject(new Error('request failed')), key: 'renderer.info.external.error', level: 'error' },
    { open: () => { throw new Error('request failed'); }, key: 'renderer.info.external.error', level: 'error' },
  ];
  for (const { open, key, level } of cases) {
    const env = createBrowserExtensionEnvironment(open);
    env.elements.browserExtensionChromeStoreLink.dispatch('click');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(env.elements.browserExtensionModal.getAttribute('aria-hidden'), 'false');
    assert.deepEqual(env.notifications, [{ key, duration: 'long' }]);
    assert.equal(env.logs.at(-1).level, level);
  }
});

test('reading-test entry modal focuses Show instructions and restores its opener', async () => {
  const env = createEnvironment([
    ...READING_TEST_ENTRY_ELEMENT_IDS,
    'readingTestOpener',
  ]);
  env.elements.readingTestEntryModal.setAttribute('aria-hidden', 'true');
  env.elements.readingTestEntryModal.panel = createElement('readingTestPanel');
  env.elements.readingTestEntryModal.panel.ownerDocument = env.document;
  env.window.ReadingTestFiltersCore = {
    normalizeSelection(selection) {
      return {
        language: Array.isArray(selection && selection.language) ? selection.language : [],
        type: Array.isArray(selection && selection.type) ? selection.type : [],
        difficulty: Array.isArray(selection && selection.difficulty) ? selection.difficulty : [],
      };
    },
    computeFilterState(entries) {
      return {
        eligibleCount: entries.length,
        options: { language: [], type: [], difficulty: [] },
      };
    },
  };
  env.window.SnapshotTagCatalog = {
    LANGUAGE_OPTIONS: [],
    TYPE_OPTIONS: [],
    DIFFICULTY_OPTIONS: [],
    resolveTagLabel() { return ''; },
  };
  env.window.electronAPI = {
    onReadingTestStateChanged() { return () => {}; },
    onReadingTestNotice() { return () => {}; },
    async getReadingTestState() { return { active: false }; },
    async getReadingTestEntryData() {
      return {
        ok: true,
        canOpen: true,
        entries: [{}],
        poolExhausted: false,
        currentTextAvailable: true,
        showBundledEntries: true,
        entryEmptyState: 'none',
      };
    },
  };
  env.run('../../../public/js/reading_speed_test.js');
  env.window.ReadingSpeedTestUi.configure({ canOpenEntry: () => true });

  env.elements.readingTestOpener.focus();
  await env.window.ReadingSpeedTestUi.openEntryFlow();
  assert.equal(env.document.activeElement, env.elements.readingTestEntryModalIntroToggle);
  [
    ['readingTestEntryModalShowBundledLabel', 'readingTestEntryModalShowBundledDescription',
      'renderer.reading_test.entry.help.show_bundled_entries'],
    ['readingTestEntryModalGetMoreFiles', 'readingTestEntryModalGetMoreFilesDescription',
      'renderer.reading_test.entry.help.get_more_files'],
    ['readingTestEntryModalImport', 'readingTestEntryModalImportDescription',
      'renderer.reading_test.entry.help.import_files'],
    ['readingTestEntryModalStart', 'readingTestEntryModalStartDescription',
      'renderer.reading_test.entry.help.start_random_text'],
    ['readingTestEntryModalStartCurrentText', 'readingTestEntryModalStartCurrentTextDescription',
      'renderer.reading_test.entry.help.start_current_text'],
  ].forEach(([visualTargetId, descriptionId, key]) => {
    assert.equal(env.elements[visualTargetId].getAttribute('data-tot-tooltip'), key);
    assert.equal(env.elements[descriptionId].textContent, key);
  });
  assert.equal(
    env.elements.readingTestEntryModalReset.getAttribute('aria-label'),
    'renderer.reading_test.entry.names.reset_pool'
  );
  assert.equal(
    env.elements.readingTestEntryModalReset.getAttribute('data-tot-tooltip'),
    'renderer.reading_test.entry.names.reset_pool'
  );

  env.elements.readingTestEntryModalClose.dispatch('click');
  assert.equal(env.document.activeElement, env.elements.readingTestOpener);
});

test('reading-test setup and early session state do not resolve translated copy', () => {
  const env = createEnvironment(READING_TEST_ENTRY_ELEMENT_IDS);
  let stateChangedHandler = null;
  let translationCalls = 0;
  env.elements.readingTestEntryModal.setAttribute('aria-hidden', 'true');
  env.window.ReadingTestFiltersCore = {
    normalizeSelection(selection) {
      return {
        language: Array.isArray(selection && selection.language) ? selection.language : [],
        type: Array.isArray(selection && selection.type) ? selection.type : [],
        difficulty: Array.isArray(selection && selection.difficulty) ? selection.difficulty : [],
      };
    },
    computeFilterState(entries) {
      return {
        eligibleCount: entries.length,
        options: { language: [], type: [], difficulty: [] },
      };
    },
  };
  env.window.SnapshotTagCatalog = {
    LANGUAGE_OPTIONS: [],
    TYPE_OPTIONS: [],
    DIFFICULTY_OPTIONS: [],
    resolveTagLabel() { return ''; },
  };
  env.window.electronAPI = {
    onReadingTestStateChanged(handler) {
      stateChangedHandler = handler;
    },
  };
  env.window.RendererI18n.tRenderer = () => {
    translationCalls += 1;
    throw new Error('renderer translation state is not established');
  };
  env.run('../../../public/js/reading_speed_test.js');

  assert.doesNotThrow(() => env.window.ReadingSpeedTestUi.configure({ canOpenEntry: () => true }));
  assert.equal(translationCalls, 0);
  assert.equal(typeof stateChangedHandler, 'function');

  assert.doesNotThrow(() => stateChangedHandler({ active: false, stage: 'idle', blocked: false }));
  assert.equal(translationCalls, 0);

  assert.throws(
    () => env.window.ReadingSpeedTestUi.applyTranslations(),
    /renderer translation state is not established/
  );
  assert.equal(translationCalls, 1);
});

test('reading-test entry markup relates material help to each actual control', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
  [
    ['readingTestEntryModalShowBundled', 'readingTestEntryModalShowBundledDescription'],
    ['readingTestEntryModalGetMoreFiles', 'readingTestEntryModalGetMoreFilesDescription'],
    ['readingTestEntryModalImport', 'readingTestEntryModalImportDescription'],
    ['readingTestEntryModalStart', 'readingTestEntryModalStartDescription'],
    ['readingTestEntryModalStartCurrentText', 'readingTestEntryModalStartCurrentTextDescription'],
  ].forEach(([controlId, descriptionId]) => {
    assert.match(
      markup,
      new RegExp(`id="${controlId}"[^>]*aria-describedby="${descriptionId}"`)
    );
    assert.match(
      markup,
      new RegExp(`id="${descriptionId}"[^>]*class="main-accessible-description"`)
    );
  });
});

function createReadingTestEnvironment({ registration = 'success', noticeRegistration = 'success', getState } = {}) {
  const env = createEnvironment(READING_TEST_ENTRY_ELEMENT_IDS);
  const starts = [];
  const notices = [];
  const toasts = [];
  const warnings = [];
  let stateChanged;
  let noticeReceived;
  env.elements.readingTestEntryModal.setAttribute('aria-hidden', 'true');
  env.window.ReadingTestFiltersCore = require('../../../public/js/lib/reading_test_filters_core');
  env.window.SnapshotTagCatalog = require('../../../public/js/lib/snapshot_tag_catalog');
  env.window.Notify.alert = (key) => notices.push(key);
  env.window.Notify.toast = (key, { duration } = {}) => toasts.push({ key, duration });
  env.window.getLogger = () => ({
    debug() {},
    warn(...args) { warnings.push(args); },
    warnOnce(...args) { warnings.push(args); },
    error() {},
  });
  env.window.electronAPI = {
    getReadingTestState: getState || (async () => ({ active: false })),
    async getReadingTestEntryData() {
      return {
        ok: true, canOpen: true, entries: [{ used: false, tags: {} }],
        poolExhausted: false, currentTextAvailable: true,
        showBundledEntries: true, entryEmptyState: 'none',
      };
    },
    async startReadingTest(payload) {
      starts.push(payload.sourceMode);
      return { ok: true };
    },
  };
  if (noticeRegistration !== 'missing') {
    env.window.electronAPI.onReadingTestNotice = (handler) => {
      noticeReceived = handler;
      if (noticeRegistration === 'throws') throw new Error('notice registration failed');
      return () => {};
    };
  }
  if (registration !== 'missing') {
    env.window.electronAPI.onReadingTestStateChanged = (handler) => {
      stateChanged = handler;
      if (registration === 'throws') throw new Error('registration failed');
      return () => {};
    };
  }
  env.run('../../../public/js/reading_speed_test.js');
  return {
    ...env, starts, notices, toasts, warnings,
    emitState: (state) => stateChanged(state),
    emitNotice: (notice) => noticeReceived(notice),
  };
}

async function flushReadingTestWork() {
  await new Promise((resolve) => setImmediate(resolve));
}

function assertReadingTestUnavailable(env) {
  assert.deepEqual(env.notices, []);
  assert.deepEqual(env.toasts, [{ key: 'renderer.reading_test.alerts.unavailable', duration: 'long' }]);
}

test('reading-test notice type retains feature-owned toast and alert routing', () => {
  const env = createReadingTestEnvironment();
  const calls = [];
  env.window.Notify.toast = (key, options) => calls.push({ method: 'toast', key, options });
  env.window.Notify.alert = (key, params) => calls.push({ method: 'alert', key, params });
  env.window.ReadingSpeedTestUi.configure({ canOpenEntry: () => true });
  env.emitNotice({ key: 'info.key', type: 'info', params: { count: 2 } });
  env.emitNotice({ key: 'short.key', type: 'info', duration: 'short' });
  env.emitNotice({ key: 'warning.key', type: 'warn', params: { count: 3 } });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    { method: 'toast', key: 'info.key', options: { duration: 'long', params: { count: 2 } } },
    { method: 'toast', key: 'short.key', options: { duration: 'short', params: {} } },
    { method: 'alert', key: 'warning.key', params: { count: 3 } },
  ]);
});

test('a late reading test entry request leaves the current modal in control', async () => {
  const env = createReadingTestEnvironment();
  let resolveEntry;
  let allowed = true;
  const notices = [];
  env.window.Notify.toast = (key) => notices.push(key);
  env.window.electronAPI.getReadingTestEntryData = () => new Promise((resolve) => { resolveEntry = resolve; });
  env.window.ReadingSpeedTestUi.configure({ canOpenEntry: () => allowed });
  await flushReadingTestWork();
  const opening = env.window.ReadingSpeedTestUi.openEntryFlow();
  allowed = false;
  resolveEntry({
    ok: true, canOpen: true, entries: [], poolExhausted: false,
    currentTextAvailable: false, showBundledEntries: true, entryEmptyState: 'none',
  });
  await opening;
  assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(notices, ['renderer.main.alerts.modal_action_blocked']);
});

test('reading-test registration preserves both start paths and live session locking', async () => {
  for (const [button, mode] of [
    ['readingTestEntryModalStart', 'pool'],
    ['readingTestEntryModalStartCurrentText', 'current_text'],
  ]) {
    const env = createReadingTestEnvironment();
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    await flushReadingTestWork();
    await ui.openEntryFlow();
    assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'false');
    env.elements[button].dispatch('click');
    await flushReadingTestWork();
    assert.deepEqual(env.starts, [mode]);
    env.emitNotice({ key: 'renderer.reading_test.alerts.start_failed', type: 'error' });
    assert.deepEqual(env.notices, ['renderer.reading_test.alerts.start_failed']);
    env.emitState({ active: true });
    assert.equal(ui.isInteractionLocked(), true);
    env.emitState({ active: false });
    assert.equal(ui.isInteractionLocked(), false);
  }
});

test('invalid reading-test state events preserve an active session lock and report the anomaly', async () => {
  const env = createReadingTestEnvironment();
  const ui = env.window.ReadingSpeedTestUi;
  ui.configure({ canOpenEntry: () => true });
  await flushReadingTestWork();
  ui.applyTranslations();
  env.emitState({ active: true });

  const invalidStates = [null, [], {}, { active: null }, { active: 0 }, { active: 'false' }];
  for (const state of invalidStates) {
    const warningsBefore = env.warnings.length;
    env.emitState(state);
    assert.equal(ui.isSessionActive(), true);
    assert.equal(ui.isInteractionLocked(), true);
    assert.equal(env.warnings.length, warningsBefore + 1);
  }

  env.emitState({ active: false });
  assert.equal(ui.isSessionActive(), false);
  assert.equal(ui.isInteractionLocked(), false);
});

test('invalid truthy reading-test state does not close an inactive entry modal', async () => {
  const env = createReadingTestEnvironment();
  const ui = env.window.ReadingSpeedTestUi;
  ui.configure({ canOpenEntry: () => true });
  await flushReadingTestWork();
  await ui.openEntryFlow();
  assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'false');

  env.emitState({ active: 'false' });
  assert.equal(ui.isSessionActive(), false);
  assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'false');
  assert.ok(env.warnings.some((args) => args.some((arg) => String(arg).includes('state-changed payload invalid'))));

  env.emitState({ active: true });
  assert.equal(ui.isSessionActive(), true);
  assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'true');
});

test('invalid initial reading-test state preserves an observed active session and is diagnosed', async () => {
  for (const invalidState of [null, [], {}, { active: null }, { active: 0 }]) {
    let resolveState;
    const env = createReadingTestEnvironment({
      getState: () => new Promise((resolve) => { resolveState = resolve; }),
    });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    env.emitState({ active: true });
    resolveState(invalidState);
    await flushReadingTestWork();
    assert.equal(ui.isSessionActive(), true);
    assert.equal(ui.isInteractionLocked(), true);
    assert.ok(env.warnings.some((args) => args.some((arg) => String(arg).includes('initial session state'))));
  }
});

test('invalid initial truthy state preserves inactivity and valid snapshots remain effective', async () => {
  for (const [initialState, expectedActive] of [
    [{ active: 'false' }, false],
    [{ active: true }, true],
    [{ active: false }, false],
  ]) {
    const env = createReadingTestEnvironment({ getState: async () => initialState });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    await flushReadingTestWork();
    assert.equal(ui.isSessionActive(), expectedActive);
    assert.equal(ui.isInteractionLocked(), expectedActive);
    assert.equal(env.warnings.length, typeof initialState.active === 'boolean' ? 0 : 1);
  }
});

for (const registration of ['missing', 'throws']) {
  test(`reading-test ${registration} subscription prevents entry and both start actions`, async () => {
    const env = createReadingTestEnvironment({ registration });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    assert.equal(ui.isInteractionLocked(), false);
    await flushReadingTestWork();
    assert.equal(ui.isInteractionLocked(), false);
    await ui.openEntryFlow();
    env.elements.readingTestEntryModalStart.dispatch('click');
    env.elements.readingTestEntryModalStartCurrentText.dispatch('click');
    await flushReadingTestWork();
    assert.deepEqual(env.starts, []);
    assertReadingTestUnavailable(env);
    assert.ok(env.warnings.some((args) => args.some((arg) => String(arg).includes('onReadingTestStateChanged'))));
  });
}

for (const noticeRegistration of ['missing', 'throws']) {
  test(`reading-test ${noticeRegistration} notice subscription prevents entry and both start actions`, async () => {
    const env = createReadingTestEnvironment({ noticeRegistration });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    await flushReadingTestWork();
    assert.equal(ui.isInteractionLocked(), false);
    await ui.openEntryFlow();
    env.elements.readingTestEntryModalStart.dispatch('click');
    env.elements.readingTestEntryModalStartCurrentText.dispatch('click');
    await flushReadingTestWork();
    assert.equal(env.elements.readingTestEntryModal.getAttribute('aria-hidden'), 'true');
    assert.deepEqual(env.starts, []);
    assertReadingTestUnavailable(env);
    assert.ok(env.warnings.some((args) => args.some((arg) => String(arg).includes('onReadingTestNotice'))));
  });

  test(`reading-test ${noticeRegistration} notice subscription preserves live and initial session locking`, async () => {
    const env = createReadingTestEnvironment({ noticeRegistration, getState: async () => ({ active: true }) });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    await flushReadingTestWork();
    assert.equal(ui.isInteractionLocked(), true);
    env.emitState({ active: false });
    assert.equal(ui.isInteractionLocked(), false);
    await ui.openEntryFlow();
    assertReadingTestUnavailable(env);
    env.emitState({ active: true });
    assert.equal(ui.isInteractionLocked(), true);
    env.emitState({ active: false });
    assert.equal(ui.isInteractionLocked(), false);
    assert.deepEqual(env.starts, []);
  });
}

test('failed subscription leaves Main unlocked when the initial session state is unknown', async () => {
  for (const getState of [
    async () => ({}),
    async () => { throw new Error('state unavailable'); },
    () => new Promise(() => {}),
  ]) {
    const env = createReadingTestEnvironment({ registration: 'missing', getState });
    const ui = env.window.ReadingSpeedTestUi;
    ui.configure({ canOpenEntry: () => true });
    await flushReadingTestWork();
    assert.equal(ui.isSessionActive(), false);
    assert.equal(ui.isInteractionLocked(), false);
    ui.applyTranslations();
    assert.deepEqual(env.notices, []);
    await ui.openEntryFlow();
    assertReadingTestUnavailable(env);
    assert.deepEqual(env.starts, []);
  }
  const missingQuery = createReadingTestEnvironment({ registration: 'missing' });
  delete missingQuery.window.electronAPI.getReadingTestState;
  missingQuery.window.ReadingSpeedTestUi.configure({ canOpenEntry: () => true });
  await flushReadingTestWork();
  assert.equal(missingQuery.window.ReadingSpeedTestUi.isInteractionLocked(), false);
});

test('failed subscription locks Main when an active initial session is observed', async () => {
  const env = createReadingTestEnvironment({
    registration: 'missing',
    getState: async () => ({ active: true }),
  });
  const ui = env.window.ReadingSpeedTestUi;
  ui.configure({ canOpenEntry: () => true });
  await flushReadingTestWork();
  assert.equal(ui.isSessionActive(), true);
  assert.equal(ui.isInteractionLocked(), true);
  ui.applyTranslations();
  assert.deepEqual(env.notices, []);
  await ui.openEntryFlow();
  assert.deepEqual(env.starts, []);
});

test('a failed partial registration cannot release an observed active session using an older snapshot', async () => {
  let resolveState;
  const env = createReadingTestEnvironment({
    registration: 'throws',
    getState: () => new Promise((resolve) => { resolveState = resolve; }),
  });
  const ui = env.window.ReadingSpeedTestUi;
  ui.configure({ canOpenEntry: () => true });
  assert.equal(ui.isInteractionLocked(), false);
  env.emitState({ active: true });
  assert.equal(ui.isInteractionLocked(), true);
  resolveState({ active: false });
  await flushReadingTestWork();
  env.emitState({ active: false });
  assert.equal(ui.isInteractionLocked(), true);
});
