'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadNotify({
  document: documentOverride = {},
  logger = null,
  alertHandler = () => {},
  confirmHandler = () => true,
  setTimeoutHandler = (handler) => {
    if (typeof handler === 'function') handler();
    return 0;
  },
  clearTimeoutHandler = () => {},
  windowOverrides = {},
} = {}) {
  const sandbox = {
    window: {
      getLogger() {
        return logger || {
          debug() {},
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
          errorOnce() {},
        };
      },
      RendererI18n: {
        msgRenderer(key) {
          return key;
        },
      },
      ...windowOverrides,
    },
    document: documentOverride,
    alert: alertHandler,
    confirm: confirmHandler,
    setTimeout: setTimeoutHandler,
    clearTimeout: clearTimeoutHandler,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/notify.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/notify.js' });
  return sandbox.window.Notify;
}

function createRendererLoggerHarness() {
  const warnings = [];
  const sandbox = {
    window: {},
    localStorage: {
      getItem() {
        return 'warn';
      },
      setItem() {},
    },
    console: {
      debug() {},
      error() {},
      info() {},
      warn(...args) {
        warnings.push(args);
      },
    },
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/log.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/log.js' });

  return {
    logger: sandbox.window.getLogger('notify'),
    warnings,
  };
}

function createToastHarness({ logger = null, animations = () => [] } = {}) {
  const elementsById = new Map();
  const pendingTimers = [];

  function createElement() {
    const children = [];
    return {
      children,
      className: '',
      dataset: {},
      id: '',
      parentNode: null,
      style: {},
      textContent: '',
      getAnimations() { return animations(this); },
      appendChild(child) {
        child.parentNode = this;
        children.push(child);
        if (child.id) elementsById.set(child.id, child);
        return child;
      },
      removeChild(child) {
        const index = children.indexOf(child);
        if (index >= 0) children.splice(index, 1);
        child.parentNode = null;
        return child;
      },
    };
  }

  const body = createElement();
  const document = {
    body,
    createElement,
    getElementById(id) {
      return elementsById.get(id) || null;
    },
  };
  const notify = loadNotify({
    document,
    logger,
    setTimeoutHandler(handler, delay) {
      const timer = { handler, delay };
      pendingTimers.push(timer);
      return timer;
    },
    clearTimeoutHandler(timer) {
      const index = pendingTimers.indexOf(timer);
      if (index >= 0) pendingTimers.splice(index, 1);
    },
    windowOverrides: {
      getComputedStyle() { return { getPropertyValue() { return '0'; } }; },
    },
  });

  return { body, notify, pendingTimers };
}

function createModalFocusHarness({ logger = null } = {}) {
  const documentListeners = new Map();
  const document = {
    activeElement: null,
    addEventListener(type, handler) {
      if (!documentListeners.has(type)) documentListeners.set(type, []);
      documentListeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      if (!documentListeners.has(type)) return;
      documentListeners.set(
        type,
        documentListeners.get(type).filter((candidate) => candidate !== handler)
      );
    },
    contains(element) {
      return !!element && element.connected !== false;
    },
  };

  function createElement(id, { tabIndex = -1, disabled = false, hidden = false } = {}) {
    const attributes = {};
    const children = [];
    const element = {
      id,
      tabIndex,
      disabled,
      hidden,
      inert: false,
      connected: true,
      parentElement: null,
      parentNode: null,
      children,
      focusCount: 0,
      scrollCalls: [],
      styleState: { display: 'block', visibility: 'visible' },
      appendChild(child) {
        child.parentElement = this;
        child.parentNode = this;
        child.connected = this.connected;
        children.push(child);
        return child;
      },
      removeChild(child) {
        const index = children.indexOf(child);
        if (index >= 0) children.splice(index, 1);
        child.parentElement = null;
        child.parentNode = null;
        child.connected = false;
        return child;
      },
      contains(candidate) {
        if (candidate === this) return true;
        return children.some((child) => child.contains(candidate));
      },
      querySelectorAll() {
        const descendants = [];
        const visit = (node) => {
          node.children.forEach((child) => {
            descendants.push(child);
            visit(child);
          });
        };
        visit(this);
        return descendants;
      },
      setAttribute(name, value) {
        attributes[name] = String(value);
        if (name === 'tabindex') this.tabIndex = Number(value);
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name)
          ? attributes[name]
          : null;
      },
      removeAttribute(name) {
        delete attributes[name];
        if (name === 'tabindex') this.tabIndex = -1;
      },
      focus() {
        this.focusCount += 1;
        document.activeElement = this;
      },
      scrollIntoView(options) {
        this.scrollCalls.push(options);
      },
    };
    return element;
  }

  function dispatchTab({ shiftKey = false } = {}) {
    const event = {
      key: 'Tab',
      shiftKey,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    const handlers = documentListeners.get('keydown') || [];
    handlers.slice().forEach((handler) => handler(event));
    return event;
  }

  const warnings = [];
  const errors = [];
  const defaultLogger = {
    debug() {},
    info() {},
    warn(...args) { warnings.push(args); },
    warnOnce() {},
    error(...args) { errors.push(args); },
    errorOnce() {},
  };
  const notify = loadNotify({
    document,
    logger: logger || defaultLogger,
    windowOverrides: {
      getComputedStyle(element) {
        return element.styleState;
      },
    },
  });

  return {
    createElement,
    dispatchTab,
    document,
    errors,
    notify,
    warnings,
    getKeydownListenerCount() {
      return (documentListeners.get('keydown') || []).length;
    },
  };
}

test('notify registerCustomPrompt owns public prompt registration and rejects collisions', () => {
  const notify = loadNotify();
  const promptHandler = async () => null;

  notify.registerCustomPrompt('promptExample', promptHandler);

  assert.equal(notify.promptExample, promptHandler);
  assert.throws(
    () => notify.registerCustomPrompt('promptExample', async () => null),
    /duplicate name: promptExample/
  );
});

test('alert and confirm resolve parameters and synchronously preserve the decision', () => {
  const calls = [];
  const notify = loadNotify({
    alertHandler: (message) => calls.push(['alert', message]),
    confirmHandler: (message) => { calls.push(['confirm', message]); return false; },
    windowOverrides: { RendererI18n: { msgRenderer: (key, params) => `${key}:${params.value}` } },
  });
  assert.equal(notify.alert('notice', { value: 1 }), undefined);
  assert.equal(notify.confirm('choice', { value: 2 }), false);
  assert.deepEqual(calls, [['alert', 'notice:1'], ['confirm', 'choice:2']]);
});

test('notify registerCustomPrompt validates prompt names and handlers', () => {
  const notify = loadNotify();

  assert.throws(
    () => notify.registerCustomPrompt('example', async () => null),
    /prompt\* method name/
  );
  assert.throws(
    () => notify.registerCustomPrompt('promptExample', null),
    /function handler/
  );
});

test('notify toasts expose semantic state without inline presentation', () => {
  const harness = createToastHarness();

  harness.notify.toast('Saved');

  const container = harness.body.children[0];
  const toast = container.children[0];
  assert.equal(container.id, 'totToastContainer');
  assert.equal(container.className, 'tot-toast-container');
  assert.equal(toast.className, 'tot-toast');
  assert.equal(toast.dataset.type, undefined);
  assert.equal(toast.dataset.state, 'visible');
  assert.deepEqual(toast.style, {});
  assert.equal(harness.pendingTimers.length, 1);
  assert.equal(harness.pendingTimers[0].delay, 4500);
});

function controlledToastTransition(toast, property) {
  let resolve;
  let reject;
  const finished = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return {
    transitionProperty: property,
    effect: { target: toast, getComputedTiming: () => ({ endTime: 200 }) },
    playbackRate: 1,
    finished,
    resolve,
    cancel() { reject(new Error('transition canceled')); },
  };
}

test('toast waits for entrance and exit transitions, including a canceled transform', async () => {
  const phases = [];
  const harness = createToastHarness({
    animations(toast) {
      const transitions = ['opacity', 'transform'].map((property) => controlledToastTransition(toast, property));
      phases.push(transitions);
      return transitions;
    },
  });
  harness.notify.toast('Message', { duration: 1 });
  const toast = harness.body.children[0].children[0];
  assert.equal(toast.dataset.state, 'visible');
  assert.deepEqual(harness.pendingTimers.map(({ delay }) => delay), [1200]);

  phases[0][1].cancel();
  await new Promise(setImmediate);
  assert.deepEqual(harness.pendingTimers.map(({ delay }) => delay), [1200]);
  phases[0][0].resolve();
  await new Promise(setImmediate);
  assert.deepEqual(harness.pendingTimers.map(({ delay }) => delay), [1]);

  harness.pendingTimers.shift().handler();
  assert.equal(toast.dataset.state, 'closing');
  assert.equal(toast.parentNode.children.length, 1);
  phases[1][0].resolve();
  await new Promise(setImmediate);
  assert.equal(toast.parentNode.children.length, 1);
  phases[1][1].resolve();
  await new Promise(setImmediate);
  assert.equal(toast.parentNode, null);
  assert.equal(harness.pendingTimers.length, 0);
});

test('stalled toast transitions recover without allowing stale completion to reverse state', async () => {
  const phases = [];
  const warnings = [];
  const harness = createToastHarness({
    logger: { warn: (...args) => warnings.push(args), warnOnce() {}, error() {} },
    animations(toast) {
      const transition = controlledToastTransition(toast, 'opacity');
      phases.push(transition);
      return [transition];
    },
  });
  harness.notify.toast('Message', { duration: 1 });
  const toast = harness.body.children[0].children[0];
  harness.pendingTimers.shift().handler();
  assert.deepEqual(harness.pendingTimers.map(({ delay }) => delay), [1]);
  harness.pendingTimers.shift().handler();
  assert.equal(toast.dataset.state, 'closing');
  await new Promise(setImmediate);
  assert.equal(toast.dataset.state, 'closing');
  harness.pendingTimers.shift().handler();
  await new Promise(setImmediate);
  assert.equal(toast.parentNode, null);
  assert.equal(warnings.length, 2);
});

test('a toast detached during entrance does not schedule its display timer', async () => {
  let transition;
  const harness = createToastHarness({
    animations(toast) {
      transition = controlledToastTransition(toast, 'opacity');
      return [transition];
    },
  });
  harness.notify.toast('Message');
  const container = harness.body.children[0];
  const toast = container.children[0];
  container.removeChild(toast);
  transition.resolve();
  await new Promise(setImmediate);
  assert.equal(harness.pendingTimers.length, 0);
  assert.equal(container.children.length, 0);
});

test('toast fallback preserves a resolved main message including interpolation', () => {
  const alerts = [];
  const notify = loadNotify({
    alertHandler(message) {
      alerts.push(message);
    },
    windowOverrides: {
      RendererI18n: {
        msgRenderer(key, params) {
          return `${key}: ${params.imported}`;
        },
      },
    },
  });

  notify.toast('renderer.reading_test.entry.import.import_summary', {
    params: { imported: 3 },
  });

  assert.deepEqual(alerts, ['renderer.reading_test.entry.import.import_summary: 3']);
});

test('toast fallback does not resolve an already resolved message again', () => {
  const alerts = [];
  const resolved = [];
  const notify = loadNotify({
    alertHandler(message) {
      alerts.push(message);
    },
    windowOverrides: {
      RendererI18n: {
        msgRenderer(key) {
          resolved.push(key);
          return 'renderer.already_resolved';
        },
      },
    },
  });

  notify.toast('renderer.source');

  assert.deepEqual(alerts, ['renderer.already_resolved']);
  assert.deepEqual(resolved, ['renderer.source']);
});

test('toast duration standards, valid exceptions and invalid inputs have defined timing', () => {
  const warnings = [];
  const harness = createToastHarness({ logger: { warn: (...args) => warnings.push(args), warnOnce() {}, error() {} } });
  for (const duration of ['long', 1234, 0, -1, Infinity, null, 'invalid', 2147483648]) {
    harness.notify.toast('Message', { duration });
  }
  assert.deepEqual(harness.pendingTimers.map(({ delay }) => delay), [9000, 1234, 4500, 4500, 4500, 4500, 4500, 4500]);
  assert.equal(harness.body.children.length, 1);
  assert.equal(harness.body.children[0].children.length, 8);
  assert.equal(warnings.length, 6);
});

test('toast stylesheet owns the modal-safe visual contract and the Arial font change', () => {
  const stylesheet = fs.readFileSync(path.resolve(__dirname, '../../../public/toasts.css'), 'utf8');

  assert.match(stylesheet, /--tot-toast-background:\s*#fff/);
  assert.match(stylesheet, /--tot-toast-color:\s*#2f2a20/);
  assert.match(stylesheet, /--tot-toast-border:\s*rgb\(0 0 0 \/ 0\.12\)/);
  assert.match(stylesheet, /--tot-toast-shadow:\s*0 6px 16px rgba\(0, 0, 0, 0\.18\)/);
  assert.match(stylesheet, /--tot-toast-font-family:\s*Arial, sans-serif/);
  assert.match(stylesheet, /--tot-toast-font-size:\s*13px/);
  assert.match(stylesheet, /--tot-toast-line-height:\s*1\.2/);
  assert.match(stylesheet, /--tot-toast-offset:\s*16px/);
  assert.match(stylesheet, /--tot-toast-gap:\s*8px/);
  assert.match(stylesheet, /--tot-toast-max-width:\s*320px/);
  assert.match(stylesheet, /--tot-toast-padding:\s*10px 12px/);
  assert.match(stylesheet, /--tot-toast-radius:\s*8px/);
  assert.match(stylesheet, /--tot-toast-transition:\s*0\.2s/);
  assert.match(stylesheet, /--tot-toast-translate-y:\s*6px/);
  assert.match(stylesheet, /z-index:\s*1111/);
  assert.doesNotMatch(stylesheet, /Segoe UI|Tahoma/);
  assert.match(stylesheet, /\.tot-toast\[data-state="visible"\]/);
  assert.match(stylesheet, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transform:\s*none;[\s\S]*transition:\s*opacity var\(--tot-toast-transition\) ease;/);
});

test('toast stylesheet loads only in the current toast-rendering windows', () => {
  const toastRenderingPages = [
    'index.html',
    'editor.html',
    'task_editor.html',
  ];
  const nonToastPages = [
    'editor_find.html',
    'preset_modal.html',
    'reading_test_questions.html',
  ];

  toastRenderingPages.forEach((page) => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../../public', page), 'utf8');
    assert.match(html, /<link rel="stylesheet" href="toasts\.css" \/>/);
  });
  nonToastPages.forEach((page) => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../../public', page), 'utf8');
    assert.doesNotMatch(html, /<link rel="stylesheet" href="toasts\.css" \/>/);
  });
});

test('localized reading-test import summaries separate the five results into lines', () => {
  const i18nDir = path.resolve(__dirname, '../../../i18n');
  const expected = ['imported', 'skippedDuplicates', 'failedValidation', 'failedArchiveEntries', 'failedWrites'].sort();
  let summaries = 0;

  for (const entry of fs.readdirSync(i18nDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(i18nDir, entry.name, 'renderer.json');
    if (!fs.existsSync(file)) continue;
    const bundle = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const summary = bundle.renderer?.reading_test?.entry?.import?.import_summary;
    if (typeof summary !== 'string') continue;
    const lines = summary.split('\n');
    assert.equal(lines.length, 6, entry.name);
    assert.doesNotMatch(lines[0], /\{[^}]+\}/, entry.name);
    const placeholders = lines.slice(1).map((line) => {
      const matches = [...line.matchAll(/\{([^}]+)\}/g)];
      assert.equal(matches.length, 1, entry.name);
      return matches[0][1];
    }).sort();
    assert.deepEqual(placeholders, expected, entry.name);
    summaries += 1;
  }

  assert.ok(summaries > 0);
  const stylesheet = fs.readFileSync(path.resolve(__dirname, '../../../public/toasts.css'), 'utf8');
  assert.match(stylesheet, /white-space:\s*pre-line/);
});

test('notify diagnoses a focus exception and tries another eligible target once', () => {
  const rendererLogger = createRendererLoggerHarness();
  const harness = createModalFocusHarness({ logger: rendererLogger.logger });
  const modal = harness.createElement('modal');
  const first = harness.createElement('first', { tabIndex: 0 });
  const second = harness.createElement('second', { tabIndex: 0 });
  const failure = new Error('focus failed');
  const calls = [];
  first.focus = (options) => { calls.push(options); throw failure; };
  modal.appendChild(first);
  modal.appendChild(second);
  harness.notify.activateModalFocus(modal, { initialFocus: first, fallbackFocus: modal });
  assert.equal(harness.document.activeElement, second);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].preventScroll, true);
  assert.equal(rendererLogger.warnings[0][2], failure);
  assert.equal(modal.getAttribute('data-notify-modal-top'), '');
  harness.notify.deactivateModalFocus(modal);
  assert.equal(modal.getAttribute('data-notify-modal-top'), null);
});

test('notify retains the modal when every focus attempt fails and releases it on close', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const first = harness.createElement('first', { tabIndex: 0 });
  modal.appendChild(first);
  opener.focus();
  first.focus = () => {};
  modal.focus = () => {};
  harness.notify.activateModalFocus(modal, { initialFocus: first, fallbackFocus: modal });
  assert.equal(harness.document.activeElement, opener);
  assert.equal(harness.notify.isTopModal(modal), true);
  assert.equal(modal.getAttribute('data-notify-modal-top'), '');
  assert.equal(harness.errors.length, 1);
  assert.equal(harness.dispatchTab().defaultPrevented, true);
  harness.notify.deactivateModalFocus(modal);
  assert.equal(harness.notify.isTopModal(modal), false);
  assert.equal(modal.getAttribute('data-notify-modal-top'), null);
});

test('notify contains opener focus failure after modal deactivation', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const target = harness.createElement('target', { tabIndex: 0 });
  modal.appendChild(target);
  opener.focus();
  harness.notify.activateModalFocus(modal, { initialFocus: target, fallbackFocus: modal });
  opener.focus = () => { throw new Error('restoration failed'); };
  assert.doesNotThrow(() => harness.notify.deactivateModalFocus(modal));
  assert.equal(harness.notify.isTopModal(modal), false);
  assert.equal(modal.getAttribute('data-notify-modal-top'), null);
});

test('notify restores a feature-selected replacement after deactivation', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const replacement = harness.createElement('replacement', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const target = harness.createElement('target', { tabIndex: 0 });
  modal.appendChild(target);
  opener.focus();
  harness.notify.activateModalFocus(modal, { initialFocus: target });
  opener.connected = false;
  const focus = replacement.focus;
  replacement.focus = function () {
    assert.equal(modal.getAttribute('data-notify-modal-top'), null);
    focus.call(this);
  };
  harness.notify.deactivateModalFocus(modal, { restorationTarget: replacement });
  assert.equal(harness.document.activeElement, replacement);
  assert.equal(replacement.scrollCalls.length, 0);
  assert.deepEqual(harness.warnings, []);
});

test('notify diagnoses unsuccessful focus of a feature-selected replacement', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const replacement = harness.createElement('replacement', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const target = harness.createElement('target', { tabIndex: 0 });
  modal.appendChild(target);
  opener.focus();
  harness.notify.activateModalFocus(modal, { initialFocus: target });
  opener.connected = false;
  replacement.focus = () => {};
  harness.notify.deactivateModalFocus(modal, { restorationTarget: replacement });
  assert.equal(harness.notify.isTopModal(modal), false);
  assert.equal(harness.warnings.length, 1);
});

test('notify does not restore a feature-selected target outside the active parent', () => {
  const harness = createModalFocusHarness();
  const parent = harness.createElement('parent');
  const parentTarget = harness.createElement('parentTarget', { tabIndex: 0 });
  const child = harness.createElement('child');
  const childTarget = harness.createElement('childTarget', { tabIndex: 0 });
  const outside = harness.createElement('outside', { tabIndex: 0 });
  parent.appendChild(parentTarget);
  child.appendChild(childTarget);
  harness.notify.activateModalFocus(parent, { initialFocus: parentTarget });
  harness.notify.activateModalFocus(child, { initialFocus: childTarget });
  harness.notify.deactivateModalFocus(child, { restorationTarget: outside });
  assert.equal(outside.focusCount, 0);
  assert.equal(harness.document.activeElement, parentTarget);
  assert.equal(harness.notify.isTopModal(parent), true);
});

test('parent recovery does not retry a failed child opener', () => {
  const harness = createModalFocusHarness();
  const parent = harness.createElement('parent');
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const next = harness.createElement('next', { tabIndex: 0 });
  const child = harness.createElement('child');
  const childTarget = harness.createElement('childTarget', { tabIndex: 0 });
  parent.appendChild(opener);
  parent.appendChild(next);
  child.appendChild(childTarget);
  harness.notify.activateModalFocus(parent, { initialFocus: opener });
  harness.notify.activateModalFocus(child, { initialFocus: childTarget });
  let attempts = 0;
  opener.focus = () => { attempts += 1; };
  harness.notify.deactivateModalFocus(child);
  assert.equal(attempts, 1);
  assert.equal(harness.document.activeElement, next);
  assert.equal(next.scrollCalls.length, 0);
  assert.equal(harness.notify.isTopModal(parent), true);
});

test('focus recovery stops when a focus handler activates a child modal', () => {
  const harness = createModalFocusHarness();
  const parent = harness.createElement('parent');
  const initial = harness.createElement('initial', { tabIndex: 0 });
  const child = harness.createElement('child');
  const childTarget = harness.createElement('childTarget', { tabIndex: 0 });
  parent.appendChild(initial);
  child.appendChild(childTarget);
  initial.focus = () => harness.notify.activateModalFocus(child, { initialFocus: childTarget, fallbackFocus: child });
  harness.notify.activateModalFocus(parent, { initialFocus: initial, fallbackFocus: parent });
  assert.equal(harness.document.activeElement, childTarget);
  assert.equal(harness.notify.isTopModal(child), true);
  assert.equal(parent.getAttribute('data-notify-modal-top'), null);
  assert.equal(child.getAttribute('data-notify-modal-top'), '');
  assert.deepEqual(harness.errors, []);
});

test('restoration does not diagnose failure when focusing opens another modal', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const first = harness.createElement('first');
  const firstTarget = harness.createElement('firstTarget', { tabIndex: 0 });
  const next = harness.createElement('next');
  const nextTarget = harness.createElement('nextTarget', { tabIndex: 0 });
  first.appendChild(firstTarget);
  next.appendChild(nextTarget);
  opener.focus();
  harness.notify.activateModalFocus(first, { initialFocus: firstTarget, fallbackFocus: first });
  opener.focus = () => harness.notify.activateModalFocus(next, { initialFocus: nextTarget, fallbackFocus: next });
  harness.notify.deactivateModalFocus(first);
  assert.equal(harness.notify.isTopModal(next), true);
  assert.equal(harness.document.activeElement, nextTarget);
  assert.deepEqual(harness.warnings, []);
});

test('notify modal focus wraps forward and backward and re-enters from outside', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const outside = harness.createElement('outside', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const first = harness.createElement('first', { tabIndex: 0 });
  const middle = harness.createElement('middle', { tabIndex: 0 });
  const last = harness.createElement('last', { tabIndex: 0 });
  modal.appendChild(first);
  modal.appendChild(middle);
  modal.appendChild(last);
  opener.focus();

  harness.notify.activateModalFocus(modal, { initialFocus: middle, fallbackFocus: modal });
  assert.equal(harness.document.activeElement, middle);
  assert.equal(middle.scrollCalls.length, 0);

  last.focus();
  assert.equal(harness.dispatchTab().defaultPrevented, true);
  assert.equal(harness.document.activeElement, first);
  assert.equal(first.scrollCalls.length, 1);
  assert.equal(first.scrollCalls[0].block, 'nearest');
  assert.equal(first.scrollCalls[0].inline, 'nearest');

  first.focus();
  assert.equal(harness.dispatchTab({ shiftKey: true }).defaultPrevented, true);
  assert.equal(harness.document.activeElement, last);
  assert.equal(last.scrollCalls.length, 1);

  outside.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, first);

  outside.focus();
  harness.dispatchTab({ shiftKey: true });
  assert.equal(harness.document.activeElement, last);
});

test('notify modal focus excludes unavailable targets and recomputes dynamic controls', () => {
  const harness = createModalFocusHarness();
  const modal = harness.createElement('modal');
  const first = harness.createElement('first', { tabIndex: 0 });
  const disabled = harness.createElement('disabled', { tabIndex: 0, disabled: true });
  const hiddenParent = harness.createElement('hidden-parent');
  hiddenParent.hidden = true;
  const hiddenChild = harness.createElement('hidden-child', { tabIndex: 0 });
  const inertParent = harness.createElement('inert-parent');
  inertParent.inert = true;
  const inertChild = harness.createElement('inert-child', { tabIndex: 0 });
  const nonSequential = harness.createElement('non-sequential', { tabIndex: -1 });
  const last = harness.createElement('last', { tabIndex: 0 });
  modal.appendChild(first);
  modal.appendChild(disabled);
  hiddenParent.appendChild(hiddenChild);
  modal.appendChild(hiddenParent);
  inertParent.appendChild(inertChild);
  modal.appendChild(inertParent);
  modal.appendChild(nonSequential);
  modal.appendChild(last);

  harness.notify.activateModalFocus(modal, { initialFocus: first, fallbackFocus: modal });
  last.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, first);

  const dynamic = harness.createElement('dynamic', { tabIndex: 0 });
  modal.appendChild(dynamic);
  last.focus();
  const normalTraversal = harness.dispatchTab();
  assert.equal(normalTraversal.defaultPrevented, false);

  dynamic.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, first);

  modal.removeChild(dynamic);
  last.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, first);
});

test('notify modal focus uses a programmatic fallback when no sequential target exists', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  opener.focus();

  harness.notify.activateModalFocus(modal, { fallbackFocus: modal });

  assert.equal(harness.document.activeElement, modal);
  assert.equal(modal.getAttribute('tabindex'), '-1');
  assert.equal(modal.scrollCalls.length, 0);
  const event = harness.dispatchTab();
  assert.equal(event.defaultPrevented, true);
  assert.equal(harness.document.activeElement, modal);
  assert.equal(modal.scrollCalls.length, 1);

  harness.notify.deactivateModalFocus(modal);
  assert.equal(modal.getAttribute('tabindex'), null);
  assert.equal(harness.document.activeElement, opener);
  assert.deepEqual(harness.errors, []);
});

test('keyboard wrapping reveals the current target when it is the only focusable control', () => {
  const harness = createModalFocusHarness();
  const modal = harness.createElement('modal');
  const only = harness.createElement('only', { tabIndex: 0 });
  modal.appendChild(only);
  harness.notify.activateModalFocus(modal, { initialFocus: only });
  assert.equal(only.scrollCalls.length, 0);
  harness.dispatchTab();
  harness.dispatchTab({ shiftKey: true });
  assert.equal(harness.document.activeElement, only);
  assert.equal(only.scrollCalls.length, 2);
});

test('keyboard recovery reveals the declared fallback after sequential attempts fail', () => {
  const harness = createModalFocusHarness();
  const modal = harness.createElement('modal');
  const first = harness.createElement('first', { tabIndex: 0 });
  const last = harness.createElement('last', { tabIndex: 0 });
  const fallback = harness.createElement('fallback');
  const outside = harness.createElement('outside', { tabIndex: 0 });
  modal.appendChild(first);
  modal.appendChild(last);
  modal.appendChild(fallback);
  harness.notify.activateModalFocus(modal, { initialFocus: first, fallbackFocus: fallback });
  first.focus = () => {};
  last.focus = () => {};
  outside.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, fallback);
  assert.equal(first.scrollCalls.length, 0);
  assert.equal(last.scrollCalls.length, 0);
  assert.equal(fallback.scrollCalls.length, 1);
});

test('keyboard recovery does not scroll a target after a child becomes the active modal', () => {
  const harness = createModalFocusHarness();
  const parent = harness.createElement('parent');
  const first = harness.createElement('first', { tabIndex: 0 });
  const last = harness.createElement('last', { tabIndex: 0 });
  const child = harness.createElement('child');
  const childTarget = harness.createElement('childTarget', { tabIndex: 0 });
  parent.appendChild(first);
  parent.appendChild(last);
  child.appendChild(childTarget);
  harness.notify.activateModalFocus(parent, { initialFocus: last });
  childTarget.focus = () => {};
  child.focus = () => {};
  first.focus = () => {
    harness.document.activeElement = first;
    harness.notify.activateModalFocus(child, { initialFocus: childTarget, fallbackFocus: child });
  };
  harness.dispatchTab();
  assert.equal(harness.notify.isTopModal(child), true);
  assert.equal(first.scrollCalls.length, 0);
});

test('notify modal focus gives nested children precedence and restores each per-open opener', () => {
  const harness = createModalFocusHarness();
  const topOpener = harness.createElement('top-opener', { tabIndex: 0 });
  const parent = harness.createElement('parent');
  const parentFirst = harness.createElement('parent-first', { tabIndex: 0 });
  const childOpener = harness.createElement('child-opener', { tabIndex: 0 });
  const parentLast = harness.createElement('parent-last', { tabIndex: 0 });
  const child = harness.createElement('child');
  const childFirst = harness.createElement('child-first', { tabIndex: 0 });
  const childLast = harness.createElement('child-last', { tabIndex: 0 });
  parent.appendChild(parentFirst);
  parent.appendChild(childOpener);
  parent.appendChild(parentLast);
  child.appendChild(childFirst);
  child.appendChild(childLast);
  parent.appendChild(child);
  child.setAttribute('aria-hidden', 'true');
  topOpener.focus();

  harness.notify.activateModalFocus(parent, { initialFocus: parentFirst, fallbackFocus: parent });
  assert.equal(harness.notify.isTopModal(parent), true);
  childOpener.focus();
  child.setAttribute('aria-hidden', 'false');
  harness.notify.activateModalFocus(child, { initialFocus: childFirst, fallbackFocus: child });
  assert.equal(harness.notify.isTopModal(parent), false);
  assert.equal(harness.notify.isTopModal(child), true);

  childLast.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, childFirst);

  child.setAttribute('aria-hidden', 'true');
  harness.notify.deactivateModalFocus(child);
  assert.equal(harness.notify.isTopModal(parent), true);
  assert.equal(harness.document.activeElement, childOpener);

  parentLast.focus();
  harness.dispatchTab();
  assert.equal(harness.document.activeElement, parentFirst);

  parent.setAttribute('aria-hidden', 'true');
  harness.notify.deactivateModalFocus(parent);
  assert.equal(harness.document.activeElement, topOpener);
});

test('notify claims Escape only for the active modal, regardless of listener order', () => {
  function runScenario(listenerOrder) {
    const harness = createModalFocusHarness();
    const parent = harness.createElement('parent');
    const parentFocus = harness.createElement('parent-focus', { tabIndex: 0 });
    const child = harness.createElement('child');
    const childFocus = harness.createElement('child-focus', { tabIndex: 0 });
    parent.appendChild(parentFocus);
    child.appendChild(childFocus);
    harness.notify.activateModalFocus(parent, { initialFocus: parentFocus, fallbackFocus: parent });
    harness.notify.activateModalFocus(child, { initialFocus: childFocus, fallbackFocus: child });

    const event = {
      key: 'Escape',
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    const claims = { parent: 0, child: 0 };
    const handlers = {
      parent() {
        if (harness.notify.claimModalEscape(event, parent)) claims.parent += 1;
      },
      child() {
        if (!harness.notify.claimModalEscape(event, child)) return;
        claims.child += 1;
        harness.notify.deactivateModalFocus(child);
      },
    };

    listenerOrder.forEach((name) => handlers[name]());
    return { claims, event };
  }

  [['parent', 'child'], ['child', 'parent']].forEach((listenerOrder) => {
    const { claims, event } = runScenario(listenerOrder);
    assert.deepEqual(claims, { parent: 0, child: 1 });
    assert.equal(event.defaultPrevented, true);
  });
});

test('notify modal focus activation is idempotent and does not duplicate handling', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  const only = harness.createElement('only', { tabIndex: 0 });
  modal.appendChild(only);
  opener.focus();

  harness.notify.activateModalFocus(modal, { initialFocus: only, fallbackFocus: modal });
  harness.notify.activateModalFocus(modal, { initialFocus: only, fallbackFocus: modal });
  assert.equal(harness.getKeydownListenerCount(), 1);

  const focusCountBeforeTab = only.focusCount;
  const event = harness.dispatchTab();
  assert.equal(event.defaultPrevented, true);
  assert.equal(only.focusCount, focusCountBeforeTab + 1);

  modal.setAttribute('aria-hidden', 'true');
  harness.notify.deactivateModalFocus(modal);
  harness.notify.deactivateModalFocus(modal);
  assert.equal(harness.getKeydownListenerCount(), 0);
  assert.equal(harness.document.activeElement, opener);
});

test('notify modal focus restores an eligible opener when its ancestor Document is hidden', () => {
  const harness = createModalFocusHarness();
  const opener = harness.createElement('opener', { tabIndex: 0 });
  const modal = harness.createElement('modal');
  opener.parentNode = harness.document;
  harness.document.hidden = true;
  opener.focus();

  harness.notify.activateModalFocus(modal, { fallbackFocus: modal });
  harness.notify.deactivateModalFocus(modal);

  assert.equal(harness.document.activeElement, opener);
  assert.equal(opener.focusCount, 2);
  assert.deepEqual(harness.warnings, []);
});
