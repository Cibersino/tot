'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const snapshotTagCatalog = require('../../../public/js/lib/snapshot_tag_catalog');

function loadSnapshotsModule({
  promptResult,
  promptSnapshotSaveImpl = null,
  getCurrentWpm = null,
  saveResult = { ok: true },
  loadResult = { ok: true },
  realToast = false,
  toastImpl = null,
} = {}) {
  const saveCalls = [];
  const toastCalls = [];
  const alertCalls = [];
  const logCalls = [];
  const timers = [];
  const elements = new Map();
  function createElement() {
    return {
      children: [], dataset: {}, parentNode: null,
      getAnimations() { return []; },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        if (child.id) elements.set(child.id, child);
      },
      removeChild(child) {
        this.children.splice(this.children.indexOf(child), 1);
        child.parentNode = null;
      },
    };
  }
  const body = createElement();
  const sandbox = {
    window: {
      getLogger() {
        return {
          debug(...args) {
            logCalls.push({ level: 'debug', args });
          },
          warn(...args) {
            logCalls.push({ level: 'warn', args });
          },
          warnOnce() {},
          error(...args) {
            logCalls.push({ level: 'error', args });
          },
        };
      },
      SnapshotTagCatalog: snapshotTagCatalog,
      Notify: {
        async promptSnapshotSave() {
          if (typeof promptSnapshotSaveImpl === 'function') {
            return promptSnapshotSaveImpl();
          }
          return promptResult;
        },
        alert(key) { alertCalls.push(key); },
        toast(key, options) {
          toastCalls.push({ key, options });
          toastImpl?.(key, options);
        },
      },
      electronAPI: {
        async saveCurrentTextSnapshot(payload) {
          saveCalls.push(payload);
          return saveResult;
        },
        async loadCurrentTextSnapshot() {
          return loadResult;
        },
      },
    },
    document: { body, createElement, getElementById: (id) => elements.get(id) || null },
    setTimeout(handler, delay) { timers.push({ handler, delay }); },
    alert() {},
    confirm() { return true; },
    console,
  };

  vm.createContext(sandbox);
  if (realToast) {
    const prompt = sandbox.window.Notify.promptSnapshotSave;
    sandbox.window.RendererI18n = { msgRenderer: (key) => key };
    sandbox.window.getComputedStyle = () => ({ getPropertyValue: () => '0' });
    const notifySource = fs.readFileSync(path.resolve(__dirname, '../../../public/js/notify.js'), 'utf8');
    vm.runInContext(notifySource, sandbox, { filename: 'public/js/notify.js' });
    sandbox.window.Notify.registerCustomPrompt('promptSnapshotSave', prompt);
  }
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/current_text_snapshots.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/current_text_snapshots.js' });

  const snapshots = sandbox.window.CurrentTextSnapshots;
  if (typeof getCurrentWpm === 'function') {
    snapshots.configure({ getCurrentWpm });
  }
  return { snapshots, saveCalls, toastCalls, alertCalls, logCalls, body, timers };
}

test('truncated snapshot load presents only one long notice', async () => {
  const { snapshots, body, timers } = loadSnapshotsModule({ realToast: true, loadResult: { ok: true, truncated: true } });
  await snapshots.loadSnapshot();
  const container = body.children[0];
  assert.deepEqual(container.children.map((toast) => toast.textContent), [
    'renderer.main.alerts.apply_truncated',
  ]);
  assert.deepEqual(timers.map(({ delay }) => delay), [9000]);
  assert.deepEqual(container.children.map((toast) => toast.dataset.state), ['visible']);
  timers.forEach(({ handler }) => handler());
  assert.equal(container.children.length, 0);
});

test('snapshot load preserves its result and only reports success when not truncated', async () => {
  const loadResult = { ok: true, truncated: false, snapshotRelPath: '/snapshot.json' };
  const { snapshots, toastCalls } = loadSnapshotsModule({ loadResult });
  assert.equal(await snapshots.loadSnapshot(), loadResult);
  assert.deepEqual(toastCalls.map(({ key }) => key), ['renderer.snapshots.alerts.load_success']);
});

test('snapshot result notice failure leaves completed save and load results intact', async () => {
  const saveResult = { ok: true, snapshotRelPath: 'saved.json' };
  const loadResult = { ok: true, truncated: true };
  const failure = new Error('toast message could not be resolved');
  const { snapshots, saveCalls, alertCalls, logCalls } = loadSnapshotsModule({
    promptResult: { tags: {} },
    saveResult,
    loadResult,
    toastImpl() { throw failure; },
  });

  assert.equal(await snapshots.saveSnapshot(), saveResult);
  assert.equal(await snapshots.loadSnapshot(), loadResult);
  assert.equal(saveCalls.length, 1);
  assert.deepEqual(alertCalls, []);
  assert.deepEqual(logCalls.filter(({ level }) => level === 'error').map(({ args }) => args), [
    ['Snapshot save notice failed:', 'renderer.snapshots.alerts.save_success', failure],
    ['Snapshot load notice failed:', 'renderer.main.alerts.apply_truncated', failure],
  ]);
});

test('a blocked snapshot prompt reports busy without saving or reporting cancellation', async () => {
  const { snapshots, saveCalls, toastCalls } = loadSnapshotsModule({
    promptResult: { modalAdmissionBlocked: true },
  });
  const result = await snapshots.saveSnapshot();
  assert.equal(result.code, 'MODAL_BUSY');
  assert.equal(saveCalls.length, 0);
  assert.equal(toastCalls[0].key, 'renderer.main.alerts.modal_action_blocked');
});

test('manual snapshot save forwards selected count and reading metadata with active WPM', async () => {
  const { snapshots, saveCalls } = loadSnapshotsModule({
    promptResult: {
      tags: { language: ['es'] },
      includeCount: true,
      includeReading: true,
    },
    getCurrentWpm: () => 240,
  });

  const result = await snapshots.saveSnapshot();

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(saveCalls)), [{
    includeCount: true,
    includeReading: true,
    tags: { language: ['es'] },
    wpm: 240,
  }]);
});

test('manual snapshot prompt failure reports save failure instead of cancellation', async () => {
  const { snapshots, saveCalls, alertCalls, logCalls } = loadSnapshotsModule({
    promptSnapshotSaveImpl() {
      throw new Error('Snapshot prompt DOM elements missing.');
    },
  });

  const result = await snapshots.saveSnapshot();

  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    ok: false,
    code: 'WRITE_FAILED',
    error: 'Error: Snapshot prompt DOM elements missing.',
  });
  assert.deepEqual(saveCalls, []);
  assert.deepEqual(alertCalls, ['renderer.snapshots.alerts.save_error']);
  assert.equal(logCalls.filter(({ level }) => level === 'error').length, 1);
});

test('manual snapshot save forwards an intentional no-metrics selection without WPM', async () => {
  const { snapshots, saveCalls } = loadSnapshotsModule({
    promptResult: {
      tags: {},
      includeCount: false,
      includeReading: false,
    },
  });

  const result = await snapshots.saveSnapshot();

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(saveCalls)), [{
    includeCount: false,
    includeReading: false,
    tags: {},
  }]);
});

test('manual snapshot save forwards optional snapshot name and source comment', async () => {
  const { snapshots, saveCalls } = loadSnapshotsModule({
    promptResult: {
      name: 'Reading',
      sourceComment: 'chapter-1.pdf, Unit 1',
      tags: {},
      includeCount: false,
      includeReading: false,
    },
  });

  const result = await snapshots.saveSnapshot();

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(saveCalls)), [{
    name: 'Reading',
    sourceComment: 'chapter-1.pdf, Unit 1',
    includeCount: false,
    includeReading: false,
    tags: {},
  }]);
});

test('manual snapshot save logs an invalid falsey IPC result while preserving the error response', async () => {
  const { snapshots, alertCalls, logCalls } = loadSnapshotsModule({
    promptResult: {
      tags: {},
      includeCount: false,
      includeReading: false,
    },
    saveResult: null,
  });

  const result = await snapshots.saveSnapshot();

  assert.equal(result, null);
  assert.deepEqual(alertCalls, ['renderer.snapshots.alerts.save_error']);
  assert.deepEqual(logCalls.filter(({ level }) => level === 'error'), [{
    level: 'error',
    args: ['Snapshot save IPC returned an invalid result:', null],
  }]);
});

test('manual snapshot load logs an invalid falsey IPC result while preserving the error response', async () => {
  const { snapshots, alertCalls, logCalls } = loadSnapshotsModule({ loadResult: null });

  const result = await snapshots.loadSnapshot();

  assert.equal(result, null);
  assert.deepEqual(alertCalls, ['renderer.snapshots.alerts.load_error']);
  assert.deepEqual(logCalls.filter(({ level }) => level === 'error'), [{
    level: 'error',
    args: ['Snapshot load IPC returned an invalid result:', null],
  }]);
});

test('manual snapshot operations reject malformed responses with operation-specific error feedback', async () => {
  const promptResult = {
    tags: {},
    includeCount: false,
    includeReading: false,
  };
  const saveHarness = loadSnapshotsModule({
    promptResult,
    saveResult: { code: 'CANCELLED' },
  });
  const loadHarness = loadSnapshotsModule({
    loadResult: { code: 'CONFIRM_DENIED' },
  });

  const saveResult = await saveHarness.snapshots.saveSnapshot();
  const loadResult = await loadHarness.snapshots.loadSnapshot();

  assert.deepEqual(saveResult, { code: 'CANCELLED' });
  assert.deepEqual(loadResult, { code: 'CONFIRM_DENIED' });
  assert.deepEqual(saveHarness.alertCalls, ['renderer.snapshots.alerts.save_error']);
  assert.deepEqual(loadHarness.alertCalls, ['renderer.snapshots.alerts.load_error']);
  assert.deepEqual(JSON.parse(JSON.stringify(saveHarness.logCalls.filter(({ level }) => level === 'error'))), [{
    level: 'error',
    args: ['Snapshot save IPC returned an invalid result:', { code: 'CANCELLED' }],
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(loadHarness.logCalls.filter(({ level }) => level === 'error'))), [{
    level: 'error',
    args: ['Snapshot load IPC returned an invalid result:', { code: 'CONFIRM_DENIED' }],
  }]);
});

test('manual snapshot operations log malformed failure envelopes while using generic error feedback', async () => {
  const promptResult = {
    tags: {},
    includeCount: false,
    includeReading: false,
  };
  const saveHarness = loadSnapshotsModule({
    promptResult,
    saveResult: { ok: false },
  });
  const loadHarness = loadSnapshotsModule({
    loadResult: { ok: false, code: 123 },
  });

  const saveResult = await saveHarness.snapshots.saveSnapshot();
  const loadResult = await loadHarness.snapshots.loadSnapshot();

  assert.deepEqual(saveResult, { ok: false });
  assert.deepEqual(loadResult, { ok: false, code: 123 });
  assert.deepEqual(saveHarness.alertCalls, ['renderer.snapshots.alerts.save_error']);
  assert.deepEqual(loadHarness.alertCalls, ['renderer.snapshots.alerts.load_error']);
  assert.deepEqual(JSON.parse(JSON.stringify(saveHarness.logCalls.filter(({ level }) => level === 'error'))), [{
    level: 'error',
    args: ['Snapshot save IPC returned an invalid result:', { ok: false }],
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(loadHarness.logCalls.filter(({ level }) => level === 'error'))), [{
    level: 'error',
    args: ['Snapshot load IPC returned an invalid result:', { ok: false, code: 123 }],
  }]);
});

test('manual snapshot operations preserve valid caller-specific cancellation responses', async () => {
  const promptResult = {
    tags: {},
    includeCount: false,
    includeReading: false,
  };
  const saveHarness = loadSnapshotsModule({
    promptResult,
    saveResult: { ok: false, code: 'CANCELLED' },
  });
  const loadHarness = loadSnapshotsModule({
    loadResult: { ok: false, code: 'CONFIRM_DENIED' },
  });

  await saveHarness.snapshots.saveSnapshot();
  await loadHarness.snapshots.loadSnapshot();

  assert.deepEqual(saveHarness.toastCalls, []);
  assert.deepEqual(loadHarness.toastCalls, []);
});
