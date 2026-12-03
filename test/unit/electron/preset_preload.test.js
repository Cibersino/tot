'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

function loadPresetPreload() {
  const ipcRenderer = new EventEmitter();
  const errors = [];
  let exposedApi;
  const sandbox = {
    require(request) {
      if (request !== 'electron') throw new Error(`Unexpected dependency: ${request}`);
      return {
        ipcRenderer,
        contextBridge: { exposeInMainWorld(name, api) { exposedApi = { name, api }; } },
      };
    },
    console: { error(...args) { errors.push(args); } },
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync(path.resolve(__dirname, '../../../electron/preset_preload.js'), 'utf8');
  vm.runInContext(source, sandbox, { filename: 'electron/preset_preload.js' });
  return { ipcRenderer, exposedApi, errors };
}

test('preset init replays latest early data synchronously after arming live delivery', async () => {
  const { ipcRenderer, exposedApi } = loadPresetPreload();
  const received = [];
  const first = { mode: 'new', wpm: 200 };
  const latest = { mode: 'new', wpm: 250 };
  const next = { mode: 'edit', preset: { name: 'Example' } };
  ipcRenderer.emit('preset-init', {}, first);
  ipcRenderer.emit('preset-init', {}, latest);
  const unsubscribe = exposedApi.api.onInit((payload) => {
    received.push(payload);
    if (payload === latest) ipcRenderer.emit('preset-init', {}, next);
  });
  assert.equal(exposedApi.name, 'presetAPI');
  assert.deepEqual(received, [latest, next]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received, [latest, next]);
  unsubscribe();
  ipcRenderer.emit('preset-init', {}, first);
  assert.deepEqual(received, [latest, next]);
});

test('preset init subscriptions with the same callback have independent removal', () => {
  const { ipcRenderer, exposedApi } = loadPresetPreload();
  const received = [];
  const callback = (payload) => received.push(payload);
  const stopFirst = exposedApi.api.onInit(callback);
  const stopSecond = exposedApi.api.onInit(callback);
  const payload = { wpm: 250 };
  ipcRenderer.emit('preset-init', {}, payload);
  stopFirst();
  ipcRenderer.emit('preset-init', {}, payload);
  stopSecond();
  ipcRenderer.emit('preset-init', {}, payload);
  assert.deepEqual(received, [payload, payload, payload]);
});

test('preset listeners isolate callback errors and reject invalid init callbacks', () => {
  const { ipcRenderer, exposedApi, errors } = loadPresetPreload();
  const failure = new Error('callback failed');
  const payload = { wpm: 250 };
  ipcRenderer.emit('preset-init', {}, payload);
  const noop = exposedApi.api.onInit(null);
  assert.equal(typeof noop, 'function');
  noop();
  const stopInit = exposedApi.api.onInit(() => { throw failure; });
  const stopSettings = exposedApi.api.onSettingsChanged(() => { throw failure; });
  ipcRenderer.emit('preset-init', {}, payload);
  ipcRenderer.emit('settings-updated', {}, { language: 'en' });
  assert.deepEqual(errors.map(([message]) => message), [
    'presetAPI.onInit called with non-function callback:',
    'preset-init replay callback error:',
    'preset-init callback error:',
    'settings callback error:',
  ]);
  stopInit();
  stopSettings();
});

test('preset init listener registration errors propagate before cached delivery', () => {
  const { ipcRenderer, exposedApi } = loadPresetPreload();
  const failure = new Error('registration failed');
  ipcRenderer.emit('preset-init', {}, { wpm: 250 });
  ipcRenderer.on = () => { throw failure; };
  let calls = 0;
  assert.throws(() => exposedApi.api.onInit(() => { calls += 1; }), (error) => error === failure);
  assert.equal(calls, 0);
});

test('preset settings listener forwards updates and stops after unsubscribe', () => {
  const { ipcRenderer, exposedApi } = loadPresetPreload();
  const received = [];
  const stop = exposedApi.api.onSettingsChanged((settings) => received.push(settings));
  const settings = { language: 'en' };
  ipcRenderer.emit('settings-updated', {}, settings);
  stop();
  ipcRenderer.emit('settings-updated', {}, { language: 'es' });
  assert.deepEqual(received, [settings]);
});

test('preset unsubscribe errors are isolated and diagnosed', () => {
  const { ipcRenderer, exposedApi, errors } = loadPresetPreload();
  const stop = exposedApi.api.onInit(() => {});
  const failure = new Error('remove failed');
  ipcRenderer.removeListener = () => { throw failure; };
  assert.doesNotThrow(stop);
  assert.equal(errors[0][0], 'preset-init unsubscribe failed (ignored):');
  assert.equal(errors[0][1], failure);
});
