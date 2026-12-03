'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadPreload(relativePath, apiName) {
  const listeners = new Map();
  const errors = [];
  let exposedApi = null;
  const ipcRenderer = {
    invoke() {},
    on(channel, listener) {
      if (!listeners.has(channel)) listeners.set(channel, new Set());
      listeners.get(channel).add(listener);
    },
    removeListener(channel, listener) {
      const channelListeners = listeners.get(channel);
      if (channelListeners) channelListeners.delete(listener);
    },
  };
  const sandbox = {
    console: { error(...args) { errors.push(args); } },
    require(request) {
      if (request === 'electron') {
        return {
          contextBridge: {
            exposeInMainWorld(name, api) {
              assert.equal(name, apiName);
              exposedApi = api;
            },
          },
          ipcRenderer,
        };
      }
      throw new Error(`Unexpected preload dependency: ${request}`);
    },
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync(path.resolve(__dirname, '../../../', relativePath), 'utf8');
  vm.runInContext(source, sandbox, { filename: relativePath });
  return {
    api: exposedApi,
    errors,
    emit(channel, payload) {
      const channelListeners = listeners.get(channel) || new Set();
      for (const listener of channelListeners) listener({}, payload);
    },
  };
}

test('result subscriptions isolate callback errors and reject invalid callbacks', () => {
  const harness = loadPreload('electron/reading_test_result_preload.js', 'readingTestResultAPI');
  for (const [key, channel] of [['onInitData', 'reading-test-result-init'], ['onSettingsChanged', 'settings-updated']]) {
    const callbackError = new Error(`${key} failed`);
    const received = [];
    const invalidUnsubscribe = harness.api[key](null);
    assert.equal(typeof invalidUnsubscribe, 'function');
    invalidUnsubscribe();
    const unsubscribeThrowing = harness.api[key](() => { throw callbackError; });
    const unsubscribeReceiving = harness.api[key]((payload) => received.push(payload));
    harness.emit(channel, { value: key });
    assert.deepEqual(received, [{ value: key }]);
    assert.ok(harness.errors.some((entry) => entry[1] === callbackError));
    unsubscribeThrowing();
    unsubscribeReceiving();
  }
});

test('result init is live-only and subscriptions are independently removable', () => {
  const harness = loadPreload('electron/reading_test_result_preload.js', 'readingTestResultAPI');
  const received = [];
  const callback = (payload) => received.push(payload);
  harness.emit('reading-test-result-init', { measuredWpm: 100 });
  const unsubscribeFirst = harness.api.onInitData(callback);
  const unsubscribeSecond = harness.api.onInitData(callback);
  assert.deepEqual(received, []);
  harness.emit('reading-test-result-init', { measuredWpm: 200 });
  assert.deepEqual(received, [{ measuredWpm: 200 }, { measuredWpm: 200 }]);
  unsubscribeFirst();
  harness.emit('reading-test-result-init', { measuredWpm: 250 });
  assert.deepEqual(received, [{ measuredWpm: 200 }, { measuredWpm: 200 }, { measuredWpm: 250 }]);
  unsubscribeSecond();
  harness.emit('reading-test-result-init', { measuredWpm: 300 });
  assert.equal(received.length, 3);
});

test('questions init is live-only and subscriptions are independently removable', () => {
  const harness = loadPreload('electron/reading_test_questions_preload.js', 'readingTestQuestionsAPI');
  const received = [];
  const callback = (payload) => received.push(payload);
  harness.emit('reading-test-questions-init', { questions: ['early'] });
  const unsubscribeFirst = harness.api.onInitData(callback);
  const unsubscribeSecond = harness.api.onInitData(callback);
  assert.deepEqual(received, []);
  harness.emit('reading-test-questions-init', { questions: ['live'] });
  assert.deepEqual(received, [{ questions: ['live'] }, { questions: ['live'] }]);
  unsubscribeFirst();
  harness.emit('reading-test-questions-init', { questions: ['next'] });
  assert.deepEqual(received, [{ questions: ['live'] }, { questions: ['live'] }, { questions: ['next'] }]);
  unsubscribeSecond();
  harness.emit('reading-test-questions-init', { questions: ['late'] });
  assert.equal(received.length, 3);
});

test('questions subscriptions isolate callback errors and reject invalid callbacks', () => {
  const harness = loadPreload('electron/reading_test_questions_preload.js', 'readingTestQuestionsAPI');
  for (const [key, channel] of [['onInitData', 'reading-test-questions-init'], ['onSettingsChanged', 'settings-updated']]) {
    const callbackError = new Error(`${key} failed`);
    const received = [];
    const invalidUnsubscribe = harness.api[key](null);
    assert.equal(typeof invalidUnsubscribe, 'function');
    invalidUnsubscribe();
    const unsubscribeThrowing = harness.api[key](() => { throw callbackError; });
    const unsubscribeReceiving = harness.api[key]((payload) => received.push(payload));
    harness.emit(channel, { value: key });
    assert.deepEqual(received, [{ value: key }]);
    assert.ok(harness.errors.some((entry) => entry[1] === callbackError));
    unsubscribeThrowing();
    unsubscribeReceiving();
  }
});

for (const [relativePath, apiName] of [
  ['electron/reading_test_questions_preload.js', 'readingTestQuestionsAPI'],
  ['electron/reading_test_result_preload.js', 'readingTestResultAPI'],
]) {
  test(`${apiName} forwards settings-updated as a removable recurrent listener`, () => {
    const harness = loadPreload(relativePath, apiName);
    const received = [];
    const unsubscribe = harness.api.onSettingsChanged((settings) => received.push(settings));

    harness.emit('settings-updated', { language: 'en', modeConteo: 'preciso' });
    assert.deepEqual(received, [{ language: 'en', modeConteo: 'preciso' }]);

    unsubscribe();
    harness.emit('settings-updated', { language: 'es' });
    assert.deepEqual(received, [{ language: 'en', modeConteo: 'preciso' }]);
  });
}
