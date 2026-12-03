'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

function loadTaskEditorPreload() {
  const invoked = [];
  const sent = [];
  let exposedApi = null;

  const errors = [];
  const ipcRenderer = new EventEmitter();
  ipcRenderer.invoke = (channel, payload) => {
    invoked.push({ channel, payload });
  };
  ipcRenderer.send = (channel, payload) => {
    sent.push({ channel, payload });
  };

  const sandbox = {
    require(request) {
      if (request === 'electron') {
        return {
          contextBridge: {
            exposeInMainWorld(name, api) {
              exposedApi = { name, api };
            },
          },
          ipcRenderer,
        };
      }
      return require(request);
    },
    module: { exports: {} },
    exports: {},
    console: { error: (...args) => errors.push(args) },
    setTimeout,
    clearTimeout,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../electron/task_editor_preload.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'electron/task_editor_preload.js' });

  return {
    exposedApi,
    invoked,
    sent,
    ipcRenderer,
    errors,
  };
}

test('task editor init delivers the latest early payload synchronously and then live updates', async () => {
  const { exposedApi, ipcRenderer } = loadTaskEditorPreload();
  const received = [];
  const first = { mode: 'new', initId: 1 };
  const latest = { mode: 'load', initId: 2 };
  const next = { mode: 'new', initId: 3 };
  ipcRenderer.emit('task-editor-init', {}, first);
  ipcRenderer.emit('task-editor-init', {}, latest);

  const unsubscribe = exposedApi.api.onInit((payload) => received.push(payload));
  assert.deepEqual(received, [latest]);
  ipcRenderer.emit('task-editor-init', {}, next);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received, [latest, next]);
  unsubscribe();
  ipcRenderer.emit('task-editor-init', {}, first);
  assert.deepEqual(received, [latest, next]);
});

test('task editor live settings and close subscriptions forward their contracts and unsubscribe', () => {
  const { exposedApi, ipcRenderer } = loadTaskEditorPreload();
  const received = [];
  const stopSettings = exposedApi.api.onSettingsChanged((...args) => received.push(args));
  const stopClose = exposedApi.api.onRequestClose((...args) => received.push(args));
  const settings = { language: 'en' };
  ipcRenderer.emit('settings-updated', {}, settings);
  ipcRenderer.emit('task-editor-request-close', {}, 'ignored');
  stopSettings();
  stopClose();
  ipcRenderer.emit('settings-updated', {}, settings);
  ipcRenderer.emit('task-editor-request-close', {});
  assert.deepEqual(received, [[settings], []]);
});

test('task editor init registrations have independent teardown even with the same callback', () => {
  const { exposedApi, ipcRenderer } = loadTaskEditorPreload();
  const received = [];
  const callback = (payload) => received.push(payload);
  const unsubscribeFirst = exposedApi.api.onInit(callback);
  const unsubscribeSecond = exposedApi.api.onInit(callback);
  const payload = { initId: 1 };
  ipcRenderer.emit('task-editor-init', {}, payload);
  assert.deepEqual(received, [payload, payload]);
  unsubscribeFirst();
  ipcRenderer.emit('task-editor-init', {}, payload);
  assert.deepEqual(received, [payload, payload, payload]);
  unsubscribeSecond();
});

test('task editor listener callbacks isolate errors and preserve callback arguments', () => {
  const { exposedApi, ipcRenderer, errors } = loadTaskEditorPreload();
  const failure = new Error('callback failed');
  const init = { initId: 1 };
  const settings = { language: 'en' };
  ipcRenderer.emit('task-editor-init', {}, init);
  exposedApi.api.onInit(() => { throw failure; });
  exposedApi.api.onSettingsChanged(() => { throw failure; });
  let closeArguments;
  exposedApi.api.onRequestClose((...args) => { closeArguments = args; });
  ipcRenderer.emit('task-editor-init', {}, init);
  ipcRenderer.emit('settings-updated', {}, settings);
  ipcRenderer.emit('task-editor-request-close', {}, { ignored: true });
  assert.deepEqual(closeArguments, []);
  assert.deepEqual(errors.map(([message]) => message), [
    'task-editor-init replay callback error:',
    'task-editor-init callback error:',
    'task editor settings callback error:',
  ]);
  assert.ok(errors.every(([, error]) => error === failure));
});

test('task editor preload exposes selectTaskFiles through taskEditorAPI', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();

  exposedApi.api.selectTaskFiles();

  assert.deepEqual(invoked, [
    {
      channel: 'task-files-select',
      payload: undefined,
    },
  ]);
});

test('task editor preload exposes selectTaskFile through taskEditorAPI', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();

  exposedApi.api.selectTaskFile();

  assert.deepEqual(invoked, [
    {
      channel: 'task-file-select',
      payload: undefined,
    },
  ]);
});

test('task editor preload sends the selected task-row snapshot path for inspection', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();

  exposedApi.api.inspectTaskRowSnapshot('/reading.json');

  assert.deepEqual(JSON.parse(JSON.stringify(invoked)), [
    {
      channel: 'current-text-snapshot-inspect',
      payload: { snapshotRelPath: '/reading.json' },
    },
  ]);
});

test('task editor preload sends the selected task-row snapshot path for loading', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();

  exposedApi.api.loadTaskRowSnapshot('/reading.json');

  assert.deepEqual(JSON.parse(JSON.stringify(invoked)), [
    {
      channel: 'current-text-snapshot-load',
      payload: { snapshotRelPath: '/reading.json' },
    },
  ]);
});

test('task editor preload sends an exact library-entry payload', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();
  const entry = {
    texto: 'Read chapter 1',
    tiempoSeconds: 120,
    enlace: 'https://example.com/read',
  };

  exposedApi.api.saveLibraryEntry(entry);

  assert.deepEqual(JSON.parse(JSON.stringify(invoked)), [
    {
      channel: 'task-library-save',
      payload: { entry },
    },
  ]);
  assert.equal('saveLibraryRow' in exposedApi.api, false);
});

test('task editor preload forwards the complete column layout record', () => {
  const { exposedApi, invoked } = loadTaskEditorPreload();
  const record = {
    widths: {
      comentario: 82,
      tiempo: 88,
      percent: 63,
      falta: 65,
      enlace: 250,
      acciones: 124,
    },
  };

  exposedApi.api.getColumnLayout();
  exposedApi.api.saveColumnLayout(record);

  assert.equal(invoked[0].channel, 'task-columns-load');
  assert.equal(invoked[0].payload, undefined);
  assert.equal(invoked[1].channel, 'task-columns-save');
  assert.deepEqual(
    JSON.parse(JSON.stringify(invoked[1].payload)),
    { record }
  );
  assert.equal('getColumnWidths' in exposedApi.api, false);
  assert.equal('saveColumnWidths' in exposedApi.api, false);
});

test('task editor preload forwards correlated dirty state and typed terminal/close responses', () => {
  const { exposedApi, sent } = loadTaskEditorPreload();

  exposedApi.api.setDirtyState({ dirty: true, initId: 4 });
  exposedApi.api.reportTerminalState({ kind: 'startup', phase: 'no-draft', initId: null, dirty: null });
  exposedApi.api.respondToClose({ kind: 'normal', allow: true });
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [
    {
      channel: 'task-editor-dirty-state',
      payload: { dirty: true, initId: 4 },
    },
    {
      channel: 'task-editor-terminal',
      payload: { kind: 'startup', phase: 'no-draft', initId: null, dirty: null },
    },
    {
      channel: 'task-editor-close-response',
      payload: { kind: 'normal', allow: true },
    },
  ]);

  assert.throws(
    () => exposedApi.api.setDirtyState({ dirty: true }),
    /setDirtyState requires dirty and initId/
  );
  assert.equal(sent.length, 3);
});
