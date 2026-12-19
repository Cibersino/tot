'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../../../electron/updater.js'), 'utf8');

function createUpdater({
  version = '1.0.0',
  tag = 'v1.0.0',
  statusCode = 200,
  getDialogTexts = () => ({}),
  showDialog = async () => ({ response: 1 }),
  openPage = async () => undefined,
} = {}) {
  const window = { destroyed: false, isDestroyed() { return this.destroyed; } };
  let main = window;
  const dialogCalls = [];
  const opens = [];
  const logs = [];
  const module = { exports: {} };
  const modules = {
    electron: {
      app: { getVersion: () => version },
      dialog: {
        showMessageBox(parent, options) {
          dialogCalls.push({ parent, ...options });
          return showDialog(options);
        },
      },
      shell: {
        openExternal(url) {
          opens.push(url);
          return openPage();
        },
      },
    },
    https: {
      get(_url, _options, onResponse) {
        queueMicrotask(() => {
          const response = Object.assign(new EventEmitter(), { statusCode, resume() {} });
          onResponse(response);
          response.emit('data', JSON.stringify({ tag_name: tag }));
          response.emit('end');
        });
        return new EventEmitter();
      },
    },
    './log': { get: () => ({ warn() {}, error: (...args) => logs.push(args) }) },
    './menu_builder': {
      getDialogTexts,
      resolveDialogText(_texts, key) {
        return {
          update_up_to_date_message: 'Current: {local}',
          update_message: 'Available: {remote}, current: {local}',
        }[key] || key;
      },
    },
    './constants_main': { DEFAULT_LANG: 'es' },
  };
  vm.runInNewContext(source, { module, require: (name) => modules[name] }, { filename: 'electron/updater.js' });
  let handler;
  module.exports.registerIpc({ handle(channel, callback) {
    assert.equal(channel, 'check-for-updates');
    handler = callback;
  } }, { mainWinRef: () => main, currentLanguageRef: () => 'en' });
  return {
    dialogCalls,
    opens,
    logs,
    window,
    replaceMain() { main = { isDestroyed: () => false }; },
    async check(manual = true) { return (await handler({}, { manual })).disposition; },
  };
}

test('Updater owns manual results and stays silent for automatic failures and no update', async () => {
  for (const [options, message] of [
    [{}, 'Current: 1.0.0'],
    [{ version: 'invalid' }, 'update_failed_message'],
    [{ tag: 'vbroken' }, 'update_failed_message'],
    [{ statusCode: 503 }, 'update_failed_message'],
  ]) {
    const updater = createUpdater(options);
    assert.equal(await updater.check(false), 'suppressed');
    assert.equal(updater.dialogCalls.length, 0);
    assert.equal(await updater.check(), 'native-owner');
    assert.deepEqual(updater.dialogCalls.map((call) => [call.parent, call.message]), [[updater.window, message]]);
    assert.deepEqual(updater.opens, []);
  }
});

test('Updater distinguishes failure before a native result from failure to present it', async () => {
  const error = new Error('unavailable');
  const preparation = createUpdater({ getDialogTexts() { throw error; } });
  assert.equal(await preparation.check(), 'request-failed');
  assert.equal(preparation.dialogCalls.length, 0);
  assert.equal(preparation.logs[0][1], error);

  const presentation = createUpdater({
    tag: 'v2.0.0',
    async showDialog() { throw error; },
  });
  assert.equal(await presentation.check(), 'native-owner');
  assert.equal(presentation.dialogCalls.length, 1);
  assert.deepEqual(presentation.opens, []);
  assert.deepEqual(presentation.logs, [['Update dialog presentation failed:', 'update_message', error]]);
});

test('Updater asks about newer versions on automatic checks and opens only for explicit download approval', async () => {
  for (const response of [undefined, 1, 0]) {
    const updater = createUpdater({ tag: 'v2.0.0', showDialog: async () => ({ response }) });
    assert.equal(await updater.check(false), 'native-owner');
    assert.equal(updater.dialogCalls.length, 1);
    assert.equal(updater.dialogCalls[0].message, 'Available: 2.0.0, current: 1.0.0');
    assert.equal(updater.dialogCalls[0].cancelId, 1);
    assert.deepEqual(updater.opens, response === 0 ? ['https://github.com/Cibersino/tot/releases/latest'] : []);
  }
});

test('Updater waits for the download request and discloses failure only in the originating live Main', async () => {
  const error = new Error('external open failed');
  for (const loseOrigin of [null, (updater) => { updater.window.destroyed = true; }, (updater) => updater.replaceMain()]) {
    let rejectOpen;
    const updater = createUpdater({
      tag: 'v2.0.0',
      showDialog: async () => ({ response: 0 }),
      openPage: () => new Promise((_, reject) => { rejectOpen = reject; }),
    });
    let settled = false;
    const result = updater.check().then((disposition) => { settled = true; return disposition; });
    await new Promise(setImmediate);
    assert.equal(updater.opens.length, 1);
    assert.equal(settled, false);
    loseOrigin?.(updater);
    rejectOpen(error);
    assert.equal(await result, 'native-owner');
    assert.equal(updater.dialogCalls.length, loseOrigin ? 1 : 2);
    if (!loseOrigin) {
      assert.equal(updater.dialogCalls[1].parent, updater.window);
      assert.equal(updater.dialogCalls[1].message, 'update_download_open_failed_message');
    }
    assert.deepEqual(updater.logs, [['Update download page open request failed:', error]]);
  }
});
