'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id) {
  const listeners = new Map();
  const attributes = new Map();

  return {
    id,
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    dispatch(type) {
      const listener = listeners.get(type);
      if (listener) return listener();
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
  };
}

test('logo names and tooltips apply empty content and later valid content', () => {
  const harness = loadMainLogoLinksHarness();
  const dev = harness.controls.get('devLogoLink');
  for (const label of ['First', '', '  ', 'Next']) {
    harness.api.applyTranslations({ tRenderer: () => label });
    assert.equal(dev.getAttribute('aria-label'), label.trim());
    assert.equal(dev.getAttribute('data-tot-tooltip'), label.trim());
  }
});

function loadMainLogoLinksHarness() {
  const notifications = [];
  const controls = new Map([
    ['devLogoLink', createElement('devLogoLink')],
    ['kofiLogoLink', createElement('kofiLogoLink')],
  ]);
  const sandbox = {
    window: {
      Notify: { notifyMain(key) { notifications.push(key); } },
      getLogger() {
        return {
          debug() {},
          error() {},
          warn() {},
          warnOnce() {},
        };
      },
    },
    document: {
      getElementById(id) {
        return controls.get(id) || null;
      },
    },
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/main_logo_links.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/main_logo_links.js' });

  return {
    api: sandbox.window.MainLogoLinks,
    controls,
    notifications,
    window: sandbox.window,
  };
}

test('main logo links open their normal external URLs while action admission is allowed', async () => {
  const harness = loadMainLogoLinksHarness();
  const openedUrls = [];

  harness.window.electronAPI = {
    openExternalUrl(url) {
      openedUrls.push(url);
      return Promise.resolve({ ok: true });
    },
  };
  harness.api.bindBrandLinks({
    canAcceptBrandLinkAction() {
      return true;
    },
  });

  harness.controls.get('devLogoLink').dispatch('click');
  harness.controls.get('kofiLogoLink').dispatch('click');
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(openedUrls, [
    'https://totapp.org/',
    'https://ko-fi.com/cibersino/',
  ]);
  assert.deepEqual(harness.notifications, []);
});

test('main logo links do not admit external actions when the owner denies admission', () => {
  const harness = loadMainLogoLinksHarness();
  const openedUrls = [];

  harness.window.electronAPI = {
    openExternalUrl(url) {
      openedUrls.push(url);
      return Promise.resolve({ ok: true });
    },
  };
  harness.api.bindBrandLinks({
    canAcceptBrandLinkAction() {
      return false;
    },
  });

  harness.controls.get('devLogoLink').dispatch('click');
  harness.controls.get('kofiLogoLink').dispatch('click');

  assert.deepEqual(openedUrls, []);
  assert.deepEqual(harness.notifications, []);
});

test('main logo actions acquire the current preload provider when activated', async () => {
  const harness = loadMainLogoLinksHarness();
  const openedUrls = [];
  harness.api.bindBrandLinks();

  const provider = {
    openExternalUrl(url) {
      assert.equal(this, provider);
      openedUrls.push(url);
      return Promise.resolve({ ok: true });
    },
  };
  harness.window.electronAPI = provider;
  await harness.controls.get('devLogoLink').dispatch('click');
  harness.window.electronAPI = {
    openExternalUrl(url) { openedUrls.push(url); return Promise.resolve({ ok: true }); },
  };
  await harness.controls.get('kofiLogoLink').dispatch('click');
  assert.deepEqual(openedUrls, ['https://totapp.org/', 'https://ko-fi.com/cibersino/']);
  assert.deepEqual(harness.notifications, []);
});

test('main logo binding retains a present control when its sibling is missing', async () => {
  const harness = loadMainLogoLinksHarness();
  const openedUrls = [];
  harness.controls.delete('devLogoLink');
  harness.window.electronAPI = {
    openExternalUrl(url) { openedUrls.push(url); return Promise.resolve({ ok: true }); },
  };

  harness.api.bindBrandLinks();
  await harness.controls.get('kofiLogoLink').dispatch('click');

  assert.deepEqual(openedUrls, ['https://ko-fi.com/cibersino/']);
  assert.deepEqual(harness.notifications, []);
});

for (const scenario of [
  { name: 'missing provider', provider: undefined, expected: 'renderer.info.external.error' },
  { name: 'missing method', provider: {}, expected: 'renderer.info.external.error' },
  { name: 'blocked URL', provider: { openExternalUrl: async () => ({ ok: false, reason: 'blocked' }) }, expected: 'renderer.info.external.blocked' },
  { name: 'shell failure', provider: { openExternalUrl: async () => ({ ok: false, reason: 'error' }) }, expected: 'renderer.info.external.error' },
  { name: 'invalid result', provider: { openExternalUrl: async () => null }, expected: 'renderer.info.external.error' },
  { name: 'rejected invocation', provider: { openExternalUrl: async () => { throw new Error('IPC rejected'); } }, expected: 'renderer.info.external.error' },
  { name: 'synchronous invocation failure', provider: { openExternalUrl() { throw new Error('IPC failed'); } }, expected: 'renderer.info.external.error' },
]) {
  test(`main logo action reports ${scenario.name}`, async () => {
    const harness = loadMainLogoLinksHarness();
    harness.api.bindBrandLinks();
    harness.window.electronAPI = scenario.provider;

    await harness.controls.get('devLogoLink').dispatch('click');

    assert.deepEqual(harness.notifications, [scenario.expected]);
  });
}
