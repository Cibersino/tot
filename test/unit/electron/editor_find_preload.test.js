'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

function loadFindPreload() {
  const ipcRenderer = new EventEmitter();
  const errors = [];
  const timers = [];
  let exposedApi;
  const sandbox = {
    require(name) {
      assert.equal(name, 'electron');
      return {
        ipcRenderer,
        contextBridge: { exposeInMainWorld: (name, api) => { exposedApi = { name, api }; } },
      };
    },
    console: { error: (...args) => errors.push(args) },
    setTimeout: (callback) => { timers.push(callback); },
  };
  const source = fs.readFileSync(path.resolve(__dirname, '../../../electron/editor_find_preload.js'), 'utf8');
  vm.runInNewContext(source, sandbox, { filename: 'electron/editor_find_preload.js' });
  return { api: exposedApi.api, name: exposedApi.name, ipcRenderer, errors, timers };
}

for (const [method, channel] of [
  ['onInit', 'editor-find-init'],
  ['onState', 'editor-find-state'],
]) {
  test(`${method} delivers live snapshots without replaying earlier snapshots`, () => {
    const { api, name, ipcRenderer, timers } = loadFindPreload();
    assert.equal(name, 'editorFindAPI');
    const early = { query: 'before' };
    const live = { query: 'after' };
    const received = [];

    ipcRenderer.emit(channel, {}, early);
    const unsubscribe = api[method]((payload) => received.push(payload));
    for (const callback of timers) callback();
    assert.deepEqual(received, []);

    ipcRenderer.emit(channel, {}, live);
    assert.deepEqual(received, [live]);
    unsubscribe();
    ipcRenderer.emit(channel, {}, { query: 'after unsubscribe' });
    assert.deepEqual(received, [live]);
  });

  test(`${method} isolates callback errors and gives repeated subscriptions independent teardown`, () => {
    const { api, ipcRenderer, errors } = loadFindPreload();
    const failure = new Error('listener failure');
    const received = [];
    api[method](() => { throw failure; });
    const callback = (payload) => received.push(payload);
    const unsubscribe = api[method](callback);
    const unsubscribeSecond = api[method](callback);
    const payload = { query: 'live' };

    ipcRenderer.emit(channel, {}, payload);
    assert.deepEqual(received, [payload, payload]);
    assert.equal(errors.length, 1);
    assert.equal(errors[0][1], failure);
    unsubscribe();
    ipcRenderer.emit(channel, {}, payload);
    assert.deepEqual(received, [payload, payload, payload]);
    unsubscribeSecond();
    ipcRenderer.emit(channel, {}, payload);
    assert.deepEqual(received, [payload, payload, payload]);
  });
}

for (const [method, channel] of [
  ['onInit', 'editor-find-init'],
  ['onState', 'editor-find-state'],
  ['onFocusTarget', 'editor-find-focus-target'],
  ['onSettingsChanged', 'settings-updated'],
]) {
  test(`${method} rejects invalid callbacks and delivers only to active subscriptions`, () => {
    const { api, ipcRenderer, errors } = loadFindPreload();
    const unsubscribeInvalid = api[method](null);
    assert.equal(typeof unsubscribeInvalid, 'function');
    unsubscribeInvalid();
    assert.equal(errors.length, 1);
    assert.equal(ipcRenderer.listenerCount(channel), 0);

    const received = [];
    const unsubscribe = api[method]((payload) => received.push(payload));
    const payload = { value: 'live' };
    ipcRenderer.emit(channel, {}, payload);
    unsubscribe();
    ipcRenderer.emit(channel, {}, { value: 'after' });
    assert.deepEqual(received, [payload]);
  });
}

test('focus-target listener forwards falsy payloads unchanged', () => {
  const { api, ipcRenderer } = loadFindPreload();
  const received = [];
  const payloads = [null, undefined, false, 0, ''];
  api.onFocusTarget((payload) => { received.push(payload); });
  for (const payload of payloads) ipcRenderer.emit('editor-find-focus-target', {}, payload);
  assert.deepEqual(received, payloads);
});

test('init and state registration failures reach the subscribing renderer', () => {
  for (const method of ['onInit', 'onState']) {
    const { api, ipcRenderer } = loadFindPreload();
    const failure = new Error('IPC subscription failed');
    ipcRenderer.on = () => { throw failure; };
    assert.throws(() => api[method](() => {}), (error) => error === failure);
  }
});
