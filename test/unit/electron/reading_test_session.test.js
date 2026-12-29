'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const {
  installElectronModuleMock,
} = require('../../helpers/electron_module_mock');

function createIpcMainDouble() {
  const handlers = new Map();

  return {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
    async invoke(channel, event, ...args) {
      if (!handlers.has(channel)) {
        throw new Error(`No ipcMain.handle registered for ${channel}`);
      }
      return handlers.get(channel)(event, ...args);
    },
  };
}

function flushAsyncWork() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createReadingTestPoolMock({
  entries,
  initialShowBundledEntries = true,
  resetPoolUsageStateImpl = null,
  listPoolEntriesImpl = null,
} = {}) {
  let showBundledEntries = initialShowBundledEntries;
  const poolEntries = entries.map((entry) => ({
    ...entry,
    tags: Object.fromEntries(
      Object.entries(entry.tags || {}).map(([category, values]) => [
        category,
        values.slice(),
      ])
    ),
  }));

  function serializePoolEntryMeta(entry) {
    return {
      snapshotRelPath: entry.snapshotRelPath,
      fileName: entry.fileName,
      hasValidQuestions: !!entry.hasValidQuestions,
      tags: Object.fromEntries(
        Object.entries(entry.tags || {}).map(([category, values]) => [category, values.slice()])
      ),
      used: entry.used === true,
    };
  }

  function getVisiblePoolEntries(list, nextShowBundledEntries) {
    if (nextShowBundledEntries !== false) {
      return list.slice();
    }
    return list.filter((entry) => entry.isBundled !== true);
  }

  function hasHiddenBundledUnusedEntries(list, nextShowBundledEntries) {
    if (nextShowBundledEntries !== false) return false;
    return list.some((entry) => entry.isBundled === true && entry.used === false);
  }

  return {
    POOL_DIR_NAME: 'reading_speed_test_pool',
    listPoolEntries() {
      if (listPoolEntriesImpl) return listPoolEntriesImpl();
      return { ok: true, entries: poolEntries.slice(), showBundledEntries };
    },
    setShowBundledEntries(nextValue) {
      if (typeof nextValue !== 'boolean') {
        return { ok: false, code: 'INVALID_SHOW_BUNDLED_ENTRIES' };
      }
      showBundledEntries = nextValue;
      return { ok: true, showBundledEntries };
    },
    getVisiblePoolEntries,
    hasHiddenBundledUnusedEntries,
    serializePoolEntryMeta,
    resetPoolUsageState() {
      if (typeof resetPoolUsageStateImpl === 'function') {
        return resetPoolUsageStateImpl(poolEntries);
      }
      for (const entry of poolEntries) {
        entry.used = false;
      }
      return { ok: true, updated: poolEntries.length, failed: 0 };
    },
    markPoolEntryUsed() {
      return { ok: true };
    },
  };
}

function loadReadingTestSessionWithMocks(readingTestPoolMock, senderWin, {
  sessionWindowsMock = null,
  settingsStateMock = null,
} = {}) {
  const poolModulePath = require.resolve('../../../electron/reading_test_pool');
  const sessionModulePath = require.resolve('../../../electron/reading_test_session');
  const sessionWindowsModulePath = require.resolve('../../../electron/reading_test_session_windows');
  const settingsModulePath = require.resolve('../../../electron/settings');
  const originalPoolModule = require.cache[poolModulePath];
  const originalSessionWindowsModule = require.cache[sessionWindowsModulePath];
  const originalSettingsModule = require.cache[settingsModulePath];
  const restoreElectronModule = installElectronModuleMock({
    BrowserWindow: {
      fromWebContents(webContents) {
        return webContents === senderWin.webContents ? senderWin : null;
      },
    },
  });

  require.cache[poolModulePath] = {
    id: poolModulePath,
    filename: poolModulePath,
    loaded: true,
    exports: readingTestPoolMock,
  };
  if (sessionWindowsMock) {
    require.cache[sessionWindowsModulePath] = {
      id: sessionWindowsModulePath,
      filename: sessionWindowsModulePath,
      loaded: true,
      exports: sessionWindowsMock,
    };
  }
  if (settingsStateMock) {
    require.cache[settingsModulePath] = {
      id: settingsModulePath,
      filename: settingsModulePath,
      loaded: true,
      exports: settingsStateMock,
    };
  }

  delete require.cache[sessionModulePath];
  const readingTestSession = require(sessionModulePath);

  function restore() {
    delete require.cache[sessionModulePath];
    if (originalPoolModule) {
      require.cache[poolModulePath] = originalPoolModule;
    } else {
      delete require.cache[poolModulePath];
    }
    if (originalSessionWindowsModule) {
      require.cache[sessionWindowsModulePath] = originalSessionWindowsModule;
    } else {
      delete require.cache[sessionWindowsModulePath];
    }
    if (originalSettingsModule) {
      require.cache[settingsModulePath] = originalSettingsModule;
    } else {
      delete require.cache[settingsModulePath];
    }
    restoreElectronModule();
  }

  return { readingTestSession, restore };
}

function createControllerHarness({
  entries,
  showBundledEntries = true,
  currentText = '',
  preconditionContext = null,
  resetPoolUsageStateImpl = null,
  sessionWindowsMock = null,
  listPoolEntriesImpl = null,
  elapsed = 0,
  applyCurrentText = () => ({ ok: true }),
} = {}) {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {
      send() {},
    },
  };
  const readingTestPoolMock = createReadingTestPoolMock({
    entries,
    initialShowBundledEntries: showBundledEntries,
    resetPoolUsageStateImpl,
    listPoolEntriesImpl,
  });
  const { readingTestSession, restore } = loadReadingTestSessionWithMocks(
    readingTestPoolMock,
    senderWin,
    { sessionWindowsMock }
  );
  const ipcMain = createIpcMainDouble();
  let ensureEditorWindowCalls = 0;
  const controller = readingTestSession.createController({
    resolveMainWindow: () => senderWin,
    getPreconditionContext: () => (preconditionContext || {
      openSecondaryWindows: [],
      stopwatchRunning: false,
    }),
    isProcessingModeActive: () => false,
    ensureEditorWindow: async () => {
      ensureEditorWindowCalls += 1;
      return senderWin;
    },
    showEditorWindow() {},
    ensureFlotanteWindow: async () => senderWin,
    closeEditorWindow() {},
    closeFlotanteWindow() {},
    startCrono() {},
    resetCrono() {},
    stopCrono() {},
    getCronoState: () => ({ elapsed }),
    getCurrentText: () => currentText,
    applyCurrentText,
    openPresetWindow: () => null,
  });

  controller.registerIpc(ipcMain);

  return {
    ipcMain,
    senderEvent: { sender: senderWin.webContents },
    getEnsureEditorWindowCalls: () => ensureEditorWindowCalls,
    restore,
  };
}

test('reading-test entry data reports hidden bundled unused entries as a distinct empty state', async () => {
  const harness = createControllerHarness({
    showBundledEntries: false,
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/bundled.json',
        fileName: 'bundled.json',
        text: 'Bundled text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: true,
      },
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: true,
        isBundled: false,
      },
    ],
  });

  try {
    const result = await harness.ipcMain.invoke('reading-test-get-entry-data', harness.senderEvent);
    assert.equal(result.ok, true);
    assert.equal(result.canOpen, true);
    assert.equal(result.showBundledEntries, false);
    assert.equal(result.poolExhausted, false);
    assert.equal(result.entryEmptyState, 'visible_empty_bundled_hidden');
    assert.equal(result.entries.length, 1);
    assert.equal(result.entries[0].fileName, 'imported.json');
  } finally {
    harness.restore();
  }
});

test('reading-test entry data keeps poolExhausted semantic for full-pool exhaustion', async () => {
  const harness = createControllerHarness({
    showBundledEntries: false,
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/bundled.json',
        fileName: 'bundled.json',
        text: 'Bundled text.',
        tags: { language: ['en'] },
        used: true,
        isBundled: true,
      },
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: true,
        isBundled: false,
      },
    ],
  });

  try {
    const result = await harness.ipcMain.invoke('reading-test-get-entry-data', harness.senderEvent);
    assert.equal(result.ok, true);
    assert.equal(result.poolExhausted, true);
    assert.equal(result.entryEmptyState, 'pool_exhausted');
  } finally {
    harness.restore();
  }
});

test('reading-test start returns hidden-bundled guidance when no visible unused entries remain', async () => {
  const harness = createControllerHarness({
    showBundledEntries: false,
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/bundled.json',
        fileName: 'bundled.json',
        text: 'Bundled text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: true,
      },
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: true,
        isBundled: false,
      },
    ],
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-start',
      harness.senderEvent,
      { sourceMode: 'pool', selection: {} }
    );
    assert.deepEqual(result, {
      ok: false,
      guidanceKey: 'renderer.reading_test.alerts.visible_empty_bundled_hidden',
      code: 'VISIBLE_EMPTY_BUNDLED_HIDDEN',
    });
  } finally {
    harness.restore();
  }
});

test('reading-test start rejects an absent or unknown source mode before replacing current text', async (t) => {
  const applyCurrentText = t.mock.fn(() => ({ ok: true }));
  const harness = createControllerHarness({
    currentText: 'Current text to keep.',
    entries: [{
      snapshotRelPath: '/reading_speed_test_pool/eligible.json',
      fileName: 'eligible.json',
      text: 'Eligible pool text.',
      used: false,
    }],
    applyCurrentText,
    sessionWindowsMock: { async openReadingSessionWindows() { return new Promise(() => {}); } },
  });
  t.after(harness.restore);

  for (const payload of [undefined, { sourceMode: 'unknown' }]) {
    const result = await harness.ipcMain.invoke('reading-test-start', harness.senderEvent, payload);
    assert.deepEqual(result, { ok: false, code: 'INVALID_SOURCE_MODE' });
  }
  assert.equal(applyCurrentText.mock.callCount(), 0);
  const state = await harness.ipcMain.invoke('reading-test-get-state', harness.senderEvent);
  assert.equal(state.active, false);
});

test('reading-test start keeps no-matching guidance for ordinary filter mismatch', async () => {
  const harness = createControllerHarness({
    showBundledEntries: false,
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'], type: ['fiction'] },
        used: false,
        isBundled: false,
      },
    ],
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-start',
      harness.senderEvent,
      { sourceMode: 'pool', selection: { language: ['es'] } }
    );
    assert.deepEqual(result, {
      ok: false,
      guidanceKey: 'renderer.reading_test.alerts.no_matching_files',
      code: 'NO_MATCHING_FILES',
    });
  } finally {
    harness.restore();
  }
});

test('reading-test start matches all entry tag values with OR within and AND between categories', async () => {
  const sessionWindowsMock = {
    async openReadingSessionWindows() {
      return {
        editorWin: { isDestroyed() { return false; } },
        flotanteWin: { isDestroyed() { return false; } },
      };
    },
    setEditorPrestartVisible() {},
    async waitForWindowVisible() {},
  };
  const harness = createControllerHarness({
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/multi-tagged.json',
        fileName: 'multi-tagged.json',
        text: 'Multi-tagged text.',
        tags: {
          language: ['es', 'fr'],
          type: ['fiction', 'non_fiction'],
        },
        used: false,
        isBundled: false,
      },
    ],
    sessionWindowsMock,
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-start',
      harness.senderEvent,
      {
        sourceMode: 'pool',
        selection: {
          language: ['fr'],
          type: ['non_fiction'],
        },
      }
    );
    assert.deepEqual(result, { ok: true });
    await flushAsyncWork();
  } finally {
    harness.restore();
  }
});

test('reading-test bundled visibility response is independent of the subsequent entry read', async () => {
  const harness = createControllerHarness({
    showBundledEntries: true,
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/bundled.json',
        fileName: 'bundled.json',
        text: 'Bundled text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: true,
      },
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: false,
      },
    ],
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-set-show-bundled-entries',
      harness.senderEvent,
      false
    );
    assert.deepEqual(result, { ok: true, showBundledEntries: false });
    const entry = await harness.ipcMain.invoke('reading-test-get-entry-data', harness.senderEvent);
    assert.equal(entry.showBundledEntries, false);
    assert.equal(entry.entries.length, 1);
    assert.equal(entry.entries[0].fileName, 'imported.json');
    assert.equal(entry.entryEmptyState, 'none');
  } finally {
    harness.restore();
  }
});

test('reading-test reset reports pool_error when pool usage persistence fails', async () => {
  const harness = createControllerHarness({
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: true,
        isBundled: false,
      },
    ],
    resetPoolUsageStateImpl() {
      return { ok: false, code: 'WRITE_FAILED' };
    },
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-reset-pool',
      harness.senderEvent
    );
    assert.deepEqual(result, {
      ok: false,
      code: 'WRITE_FAILED',
      guidanceKey: 'renderer.reading_test.alerts.pool_error',
    });
  } finally {
    harness.restore();
  }
});

test('pool mutation results stay confirmed when the entry data cannot be read', async () => {
  let reads = 0;
  const harness = createControllerHarness({
    entries: [],
    currentText: 'Text that can be used without the pool.',
    listPoolEntriesImpl() { reads += 1; return { ok: false, code: 'POOL_STATE_UNAVAILABLE' }; },
    sessionWindowsMock: { async openReadingSessionWindows() { return new Promise(() => {}); } },
  });
  try {
    assert.deepEqual(await harness.ipcMain.invoke('reading-test-reset-pool', harness.senderEvent), { ok: true, updated: 0, failed: 0 });
    assert.deepEqual(await harness.ipcMain.invoke('reading-test-set-show-bundled-entries', harness.senderEvent, false), {
      ok: true, showBundledEntries: false,
    });
    assert.equal(reads, 0);
    assert.deepEqual(await harness.ipcMain.invoke('reading-test-get-entry-data', harness.senderEvent), {
      ok: false, code: 'POOL_STATE_UNAVAILABLE', guidanceKey: 'renderer.reading_test.alerts.pool_error', currentTextAvailable: true,
    });
    const random = await harness.ipcMain.invoke('reading-test-start', harness.senderEvent, { sourceMode: 'pool' });
    assert.equal(random.code, 'POOL_STATE_UNAVAILABLE');
    assert.equal(random.poolUnavailable, true);
    const current = await harness.ipcMain.invoke('reading-test-start', harness.senderEvent, { sourceMode: 'current_text' });
    assert.deepEqual(current, { ok: true });
    assert.equal(reads, 2);
  } finally {
    harness.restore();
  }
});

test('reading-test requires a stopped stopwatch at zero even with all secondary windows closed', async () => {
  const harness = createControllerHarness({ entries: [], elapsed: 1000, currentText: 'Current text.' });
  try {
    const result = await harness.ipcMain.invoke('reading-test-start', harness.senderEvent, { sourceMode: 'current_text' });
    assert.deepEqual(result, {
      ok: false, code: 'STOPWATCH_NOT_READY', guidanceKey: 'renderer.reading_test.alerts.stopwatch_not_reset',
    });
    assert.equal(harness.getEnsureEditorWindowCalls(), 0);
  } finally {
    harness.restore();
  }
});

test('reading-test start stays on the existing blocked path when the editor window is already open', async () => {
  const harness = createControllerHarness({
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: false,
      },
    ],
    preconditionContext: {
      openSecondaryWindows: [{ id: 'editor', label: 'editor', isOpen: true }],
      stopwatchRunning: false,
    },
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-start',
      harness.senderEvent,
      { sourceMode: 'pool', selection: {} }
    );
    assert.deepEqual(result, {
      ok: false,
      code: 'PRECONDITION_BLOCKED',
      guidanceKey: 'renderer.reading_test.alerts.secondary_windows_open',
    });
    assert.equal(harness.getEnsureEditorWindowCalls(), 0);
  } finally {
    harness.restore();
  }
});

test('reading-test start stays blocked when the text time calculator window is already open', async () => {
  const harness = createControllerHarness({
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/imported.json',
        fileName: 'imported.json',
        text: 'Imported text.',
        tags: { language: ['en'] },
        used: false,
        isBundled: false,
      },
    ],
    preconditionContext: {
      openSecondaryWindows: [{ id: 'text_time_calculator', label: 'text_time_calculator', isOpen: true }],
      stopwatchRunning: false,
    },
  });

  try {
    const result = await harness.ipcMain.invoke(
      'reading-test-start',
      harness.senderEvent,
      { sourceMode: 'pool', selection: {} }
    );
    assert.deepEqual(result, {
      ok: false,
      code: 'PRECONDITION_BLOCKED',
      guidanceKey: 'renderer.reading_test.alerts.secondary_windows_open',
    });
    assert.equal(harness.getEnsureEditorWindowCalls(), 0);
  } finally {
    harness.restore();
  }
});

test('live Questions and Result windows remain settings targets until their actual closed events', async (t) => {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {
      send() {},
    },
  };
  const editorWin = { isDestroyed() { return false; } };
  const flotanteWin = { isDestroyed() { return false; } };
  const resultWin = { isDestroyed() { return false; } };
  const questionsWin = { isDestroyed() { return false; } };
  const lifecycle = {};
  const sessionWindowsMock = {
    async openReadingSessionWindows() {
      return { editorWin, flotanteWin };
    },
    async openResultWindow(_resultInfo, { onWindowCreated, onWindowClosed }) {
      onWindowCreated(resultWin);
      lifecycle.closeResult = () => onWindowClosed(resultWin);
      return { ok: false, code: 'RESULT_WINDOW_LOAD_FAILED' };
    },
    async openQuestionsWindow(_questions, { onWindowCreated, onWindowClosed }) {
      onWindowCreated(questionsWin);
      lifecycle.closeQuestions = () => onWindowClosed(questionsWin);
      return { ok: false, code: 'QUESTIONS_WINDOW_LOAD_FAILED' };
    },
    setEditorPrestartVisible() {},
    async waitForWindowVisible() {},
  };
  const settingsStateMock = {
    getPreferenceScope() {
      return 'en';
    },
    getSettings() {
      return {
        language: 'en',
        modeConteo: 'preciso',
        presetsByScope: {},
      };
    },
  };
  const readingTestPoolMock = createReadingTestPoolMock({
    entries: [
      {
        snapshotRelPath: '/reading_speed_test_pool/questions.json',
        fileName: 'questions.json',
        text: 'word '.repeat(200),
        tags: { language: ['en'] },
        used: false,
        hasValidQuestions: true,
        questions: [{ id: 'q1' }],
      },
    ],
  });
  const { readingTestSession, restore } = loadReadingTestSessionWithMocks(
    readingTestPoolMock,
    senderWin,
    { sessionWindowsMock, settingsStateMock }
  );
  t.after(restore);

  const ipcMain = createIpcMainDouble();
  let elapsed = 0;
  let currentText = '';
  const controller = readingTestSession.createController({
    resolveMainWindow: () => senderWin,
    getPreconditionContext: () => ({ openSecondaryWindows: [], stopwatchRunning: false }),
    isProcessingModeActive: () => false,
    ensureEditorWindow: async () => editorWin,
    showEditorWindow() {},
    ensureFlotanteWindow: async () => flotanteWin,
    closeEditorWindow() {},
    closeFlotanteWindow() {},
    startCrono() {
      elapsed = 60000;
    },
    resetCrono() {},
    stopCrono() {},
    getCronoState: () => ({ elapsed }),
    getCurrentText: () => currentText,
    applyCurrentText(text) {
      currentText = text;
      return { ok: true };
    },
    openPresetWindow: () => null,
  });
  controller.registerIpc(ipcMain);

  const startResult = await ipcMain.invoke(
    'reading-test-start',
    { sender: senderWin.webContents },
    { sourceMode: 'pool', selection: {} }
  );
  assert.deepEqual(startResult, { ok: true });
  await flushAsyncWork();
  assert.equal(controller.getState().stage, 'arming');

  controller.handleFlotanteCommand({ cmd: 'toggle' });
  assert.equal(controller.getState().stage, 'running');
  controller.handleFlotanteCommand({ cmd: 'toggle' });
  await flushAsyncWork();
  await flushAsyncWork();

  assert.equal(controller.getState().stage, 'idle');
  assert.deepEqual(controller.getSettingsWindows(), {
    readingTestQuestionsWin: questionsWin,
    readingTestResultWin: resultWin,
  });

  lifecycle.closeResult();
  assert.deepEqual(controller.getSettingsWindows(), {
    readingTestQuestionsWin: questionsWin,
    readingTestResultWin: null,
  });
  lifecycle.closeQuestions();
  assert.deepEqual(controller.getSettingsWindows(), {
    readingTestQuestionsWin: null,
    readingTestResultWin: null,
  });
});

for (const { hasQuestions, presetUnavailable } of [
  { hasQuestions: false, presetUnavailable: false },
  { hasQuestions: true, presetUnavailable: false },
  { hasQuestions: false, presetUnavailable: true },
]) {
  test(`reading-test completion ${presetUnavailable ? 'with unavailable preset' : hasQuestions ? 'with questions' : 'without questions'} does not apply WPM to Main`, async (t) => {
    const messages = [];
    const mainState = { wpm: 200, preset: 'default' };
    const senderWin = {
      isDestroyed: () => false,
      webContents: {
        send(channel, payload) {
          messages.push({ channel, payload });
          if (channel === 'reading-test-apply-wpm') {
            mainState.wpm = payload.wpm;
            mainState.preset = null;
          }
        },
      },
    };
    const editorWin = { isDestroyed: () => false };
    const flotanteWin = { isDestroyed: () => false };
    const presetWin = new EventEmitter();
    presetWin.isDestroyed = () => false;
    const stages = [];
    let presetPayload;
    let resultPayload;
    const sessionWindowsMock = {
      async openReadingSessionWindows() { return { editorWin, flotanteWin }; },
      async openResultWindow(payload) { stages.push('result'); resultPayload = payload; return { ok: true }; },
      async openQuestionsWindow() { stages.push('questions'); return { ok: true }; },
      setEditorPrestartVisible() {},
      async waitForWindowVisible() {},
    };
    const settingsStateMock = {
      getPreferenceScope: () => 'en',
      getSettings: () => ({ language: 'en', modeConteo: 'simple', presetsByScope: {} }),
    };
    const pool = createReadingTestPoolMock({ entries: [{
      snapshotRelPath: '/reading_speed_test_pool/sample.json',
      fileName: 'sample.json',
      text: 'word '.repeat(800),
      tags: { language: ['en'] },
      used: false,
      hasValidQuestions: hasQuestions,
      questions: hasQuestions ? [{ id: 'q1' }] : [],
    }] });
    const { readingTestSession, restore } = loadReadingTestSessionWithMocks(pool, senderWin, {
      sessionWindowsMock,
      settingsStateMock,
    });
    t.after(restore);
    let currentText = '';
    let elapsed = 0;
    const controller = readingTestSession.createController({
      resolveMainWindow: () => senderWin,
      getPreconditionContext: () => ({ openSecondaryWindows: [], stopwatchRunning: false }),
      isProcessingModeActive: () => false,
      ensureEditorWindow: async () => editorWin,
      showEditorWindow() {},
      ensureFlotanteWindow: async () => flotanteWin,
      closeEditorWindow() {},
      closeFlotanteWindow() {},
      startCrono() { elapsed = 60000; },
      resetCrono() {},
      stopCrono() {},
      getCronoState: () => ({ elapsed }),
      getCurrentText: () => currentText,
      applyCurrentText(text) { currentText = text; return { ok: true }; },
      openPresetWindow(payload) {
        stages.push('preset');
        presetPayload = payload;
        return presetUnavailable ? null : presetWin;
      },
    });
    const ipcMain = createIpcMainDouble();
    controller.registerIpc(ipcMain);
    assert.deepEqual(await ipcMain.invoke('reading-test-start', { sender: senderWin.webContents }, {
      sourceMode: 'pool', selection: {},
    }), { ok: true });
    await flushAsyncWork();
    assert.equal(controller.getState().stage, 'arming');
    controller.handleFlotanteCommand({ cmd: 'toggle' });
    controller.handleFlotanteCommand({ cmd: 'toggle' });
    await flushAsyncWork();
    await flushAsyncWork();

    assert.deepEqual(stages, hasQuestions ? ['result', 'questions', 'preset'] : ['result', 'preset']);
    assert.deepEqual(resultPayload, { measuredWpm: 800, elapsedMs: 60000, wordCount: 800, adjustedPresetWpm: 700 });
    assert.equal(presetPayload.wpm, 700);
    assert.equal(presetPayload.readingTestMeasuredWpm, 800);
    assert.deepEqual(mainState, { wpm: 200, preset: 'default' });
    assert.equal(messages.some(({ channel }) => channel === 'reading-test-apply-wpm'), false);
    if (presetUnavailable) {
      assert.ok(messages.some(({ channel, payload }) => channel === 'reading-test-notice'
        && payload.key === 'renderer.reading_test.alerts.preset_unavailable'));
    } else {
      assert.equal(controller.getState().stage, 'preset');
      assert.equal(controller.isInteractionLocked(), true);
      presetWin.emit('closed');
    }
    assert.equal(controller.isInteractionLocked(), false);
    assert.deepEqual(mainState, { wpm: 200, preset: 'default' });
  });
}

for (const stage of ['arming', 'running', 'result', 'questions', 'preset']) {
  test(`application termination at ${stage} preserves the Reading Test text contract`, async (t) => {
    const senderWin = { isDestroyed: () => false, webContents: { send() {} } };
    const editorWin = { isDestroyed: () => false };
    const flotanteWin = { isDestroyed: () => false };
    const windows = {};
    const opened = [];
    const modal = (kind, callbacks) => new Promise((resolve) => {
      let destroyed = false;
      const win = new EventEmitter();
      win.isDestroyed = () => destroyed;
      win.close = () => {
        if (destroyed) return;
        destroyed = true;
        callbacks.onWindowClosed(win);
        win.emit('closed');
        resolve({ ok: true });
      };
      windows[kind] = win;
      opened.push(kind);
      callbacks.onWindowCreated(win);
    });
    const sessionWindowsMock = {
      async openReadingSessionWindows() { return { editorWin, flotanteWin }; },
      openResultWindow(_info, callbacks) { return modal('result', callbacks); },
      openQuestionsWindow(_questions, callbacks) { return modal('questions', callbacks); },
      setEditorPrestartVisible() {},
      async waitForWindowVisible() {},
    };
    const pool = createReadingTestPoolMock({ entries: [{
      snapshotRelPath: '/reading_speed_test_pool/sample.json', fileName: 'sample.json',
      text: 'word '.repeat(800), tags: { language: ['en'] }, used: false,
      hasValidQuestions: true, questions: [{ id: 'q1' }],
    }] });
    const { readingTestSession, restore } = loadReadingTestSessionWithMocks(pool, senderWin, {
      sessionWindowsMock,
      settingsStateMock: {
        getPreferenceScope: () => 'en',
        getSettings: () => ({ language: 'en', modeConteo: 'simple', presetsByScope: {} }),
      },
    });
    t.after(restore);
    let currentText = '';
    let elapsed = 0;
    let resetCount = 0;
    const controller = readingTestSession.createController({
      resolveMainWindow: () => senderWin,
      getPreconditionContext: () => ({ openSecondaryWindows: [], stopwatchRunning: false }),
      isProcessingModeActive: () => false,
      ensureEditorWindow: async () => editorWin,
      showEditorWindow() {},
      ensureFlotanteWindow: async () => flotanteWin,
      closeEditorWindow() {}, closeFlotanteWindow() {},
      startCrono() { elapsed = 60000; },
      resetCrono() { resetCount += 1; },
      stopCrono() {},
      getCronoState: () => ({ elapsed }),
      getCurrentText: () => currentText,
      applyCurrentText(text) { currentText = text; return { ok: true }; },
      openPresetWindow() {
        opened.push('preset');
        const win = new EventEmitter();
        win.isDestroyed = () => false;
        return win;
      },
    });
    const ipc = createIpcMainDouble();
    controller.registerIpc(ipc);
    assert.deepEqual(await ipc.invoke('reading-test-start', { sender: senderWin.webContents }, {
      sourceMode: 'pool', selection: {},
    }), { ok: true });
    await flushAsyncWork();
    if (stage !== 'arming') controller.handleFlotanteCommand({ cmd: 'toggle' });
    if (!['arming', 'running'].includes(stage)) controller.handleFlotanteCommand({ cmd: 'toggle' });
    if (['questions', 'preset'].includes(stage)) {
      windows.result.close();
      await flushAsyncWork();
    }
    if (stage === 'preset') {
      windows.questions.close();
      await flushAsyncWork();
    }
    assert.equal(controller.getState().stage, stage);
    const openedBefore = opened.slice();
    controller.terminateForApplication();
    await flushAsyncWork();
    assert.equal(controller.getState().stage, 'idle');
    assert.equal(currentText, ['arming', 'running'].includes(stage) ? '' : 'word '.repeat(800));
    assert.equal(resetCount, ['arming', 'running'].includes(stage) ? 1 : 0);
    assert.deepEqual(opened, openedBefore);
  });
}
