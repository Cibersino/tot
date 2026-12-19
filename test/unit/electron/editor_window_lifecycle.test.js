'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Log = require('../../../electron/log');
const editorWindowLifecycle = require('../../../electron/editor_window_lifecycle');

const originalLogLevel = Log.getLevel();
Log.setLevel('silent');
test.after(() => Log.setLevel(originalLogLevel));

function createEditorWindowDouble({
  visible = false,
  maximized = false,
  minimized = false,
  savedMaximized = false,
  focusFailureMode = 'never',
} = {}) {
  const calls = [];
  let focusFailuresConsumed = 0;

  const editorWin = {
    __totSavedMaximized: savedMaximized,
    destroyed: false,
    visible,
    maximized,
    minimized,
    webContents: {
      destroyed: false,
      focus() {
        calls.push('webContents.focus');
      },
      isDestroyed() {
        return this.destroyed;
      },
    },
    isDestroyed() {
      return this.destroyed;
    },
    isVisible() {
      return this.visible;
    },
    isMaximized() {
      return this.maximized;
    },
    isMinimized() {
      return this.minimized;
    },
    restore() {
      calls.push('restore');
      this.minimized = false;
    },
    maximize() {
      calls.push('maximize');
      this.maximized = true;
    },
    show() {
      calls.push('show');
      this.visible = true;
    },
    focus() {
      calls.push('focus');
      if (focusFailureMode === 'always') {
        throw new Error('FOCUS_FAILED');
      }
      if (focusFailureMode === 'once' && focusFailuresConsumed === 0) {
        focusFailuresConsumed += 1;
        throw new Error('FOCUS_FAILED');
      }
    },
    destroy() {
      calls.push('destroy');
      this.destroyed = true;
      this.visible = false;
      this.webContents.destroyed = true;
    },
    close() {
      calls.push('close');
      this.destroyed = true;
      this.visible = false;
      this.webContents.destroyed = true;
    },
  };

  return { editorWin, calls };
}

function createMainWindowDouble() {
  const sends = [];
  const mainWin = {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    webContents: {
      destroyed: false,
      send(channel, payload) {
        sends.push({ channel, payload });
      },
      isDestroyed() {
        return this.destroyed;
      },
    },
  };

  return { mainWin, sends };
}

function createController({ showStartupFailureDisclosure = null } = {}) {
  const notifyEditorStateCalls = [];
  const controller = editorWindowLifecycle.createController({
    editorState: {
      notifyEditorState(win, source) {
        notifyEditorStateCalls.push({ win, source });
      },
    },
    showStartupFailureDisclosure,
  });

  return { controller, notifyEditorStateCalls };
}

function createFreshOrdinaryStartup(controller, mainWin, editorWin, options = {}) {
  const createArgs = [];
  const result = controller.ensureEditorWindowOpen({
    editorWin: null,
    mainWin,
    createEditorWindow(createOptions) {
      createArgs.push(createOptions);
      return editorWin;
    },
    options: {
      deferShow: true,
      waitForBasePresentationReady: true,
      startupOwner: 'ordinary',
      initialPresentationMode: options.initialPresentationMode || 'reduced',
      startupState: options.startupState || null,
    },
    logContext: 'test.ensureEditorWindowOpen',
  });

  if (result && result.baseReadyPromise && typeof result.baseReadyPromise.catch === 'function') {
    result.baseReadyPromise.catch(() => {});
  }

  return {
    result,
    createArgs,
    firstShowGeneration: createArgs[0] ? createArgs[0].firstShowGeneration : null,
  };
}

test('Editor startup disclosure maps lifecycle causes before calling the native presenter', () => {
  const calls = [];
  const parent = {};
  const show = editorWindowLifecycle.createStartupFailureDisclosure({
    getSelectedLanguage: () => 'en',
    resolveMainWindow: () => parent,
    showNativeFailureDisclosure: (options) => calls.push(options),
  });
  show({ cause: 'EDITOR_STARTUP_TIMEOUT' });
  show({ cause: 'EDITOR_BOOTSTRAP_FAILED' });
  assert.equal(calls[0].messageKey, 'editor_startup_timeout_message');
  assert.equal(calls[1].messageKey, 'editor_startup_failed_message');
  assert.equal(calls[0].titleKey, 'text_editor_problem_title');
  assert.equal(calls[0].language, 'en');
  assert.equal(calls[0].getSourceWindow(), parent);
  assert.deepEqual(calls[0].details, { cause: 'EDITOR_STARTUP_TIMEOUT' });
});

test('Editor disclosure attributes resolution and presentation diagnostics to its lifecycle', (t) => {
  const warnings = [];
  const errors = [];
  t.mock.method(console, 'warn', (...args) => warnings.push(args));
  t.mock.method(console, 'error', (...args) => errors.push(args));
  const previousLevel = Log.getLevel();
  Log.setLevel('warn');
  try {
    const presenter = require('../../../electron/native_failure_disclosure').create({
      dialog: { showMessageBoxSync: () => { throw new Error('DIALOG_FAILED'); } },
      menuBuilder: {
        getDialogTexts: () => ({ text_editor_problem_title: 'Editor', ok: 'OK' }),
        resolveDialogText: require('../../../electron/menu_builder').resolveDialogText,
      },
      getSelectedLanguage: () => 'en',
      isAliveWindow: () => true,
    });
    const show = editorWindowLifecycle.createStartupFailureDisclosure({
      getSelectedLanguage: () => 'en',
      resolveMainWindow: () => null,
      showNativeFailureDisclosure: presenter,
    });
    show({ cause: 'EDITOR_STARTUP_TIMEOUT' });
    assert.equal(warnings[0][0], '[WARN][editor-window-lifecycle]');
    assert.equal(warnings[0][2], 'editor_startup_timeout_message');
    assert.equal(errors[0][0], '[ERROR][editor-window-lifecycle]');
    assert.match(errors[0][1], /Text Editor startup failure native dialog failed/);
    assert.deepEqual(errors[0][2], { cause: 'EDITOR_STARTUP_TIMEOUT' });
  } finally {
    Log.setLevel(previousLevel);
  }
});

test('Editor startup disclosure propagates selected-language failure before presentation', () => {
  const languageError = new Error('LANGUAGE_UNAVAILABLE');
  let presented = false;
  const show = editorWindowLifecycle.createStartupFailureDisclosure({
    getSelectedLanguage: () => { throw languageError; },
    resolveMainWindow: () => null,
    showNativeFailureDisclosure: () => { presented = true; },
  });
  assert.throws(() => show({ cause: 'EDITOR_BOOTSTRAP_FAILED' }), languageError);
  assert.equal(presented, false);
});

test('showEditorWindow restores, shows, focuses, and reports editor state for a live editor window', () => {
  const { controller, notifyEditorStateCalls } = createController();
  const { editorWin, calls } = createEditorWindowDouble({
    visible: false,
    maximized: false,
    minimized: true,
    savedMaximized: true,
  });

  const result = controller.showEditorWindow(editorWin);

  assert.equal(result, editorWin);
  assert.deepEqual(calls, ['restore', 'maximize', 'show', 'focus', 'webContents.focus']);
  assert.equal(notifyEditorStateCalls.length, 1);
  assert.equal(notifyEditorStateCalls[0].source, 'showEditorWindow');
});

test('ordinary Editor creation failure is disclosed by the startup cycle, while preparation failure escapes', async () => {
  const disclosures = [];
  const { controller } = createController({ showStartupFailureDisclosure: (details) => disclosures.push(details) });
  const { mainWin } = createMainWindowDouble();
  const options = {
    editorWin: null,
    mainWin,
    createEditorWindow() { throw new Error('create failed'); },
    logContext: 'test.handleOpenEditor',
  };

  assert.deepEqual(controller.handleOpenEditor(options), {
    ok: false,
    code: 'TERMINAL_OWNER',
    cause: 'EDITOR_STARTUP_CREATE_FAILED',
  });
  const preparationError = new Error('startup state unavailable');
  assert.throws(() => controller.handleOpenEditor({
    ...options,
    getStartupState() { throw preparationError; },
  }), preparationError);
  await new Promise(setImmediate);
  assert.deepEqual(disclosures.map(({ cause }) => cause), ['EDITOR_STARTUP_CREATE_FAILED']);
});

test('handleOpenEditor admits startup state only for a fresh Editor creation', () => {
  const { controller } = createController();
  const { mainWin } = createMainWindowDouble();
  const { editorWin } = createEditorWindowDouble({ visible: false, maximized: false });
  let startupStateReads = 0;
  let receivedCreateOptions = null;

  const result = controller.handleOpenEditor({
    editorWin: null,
    mainWin,
    createEditorWindow(options) {
      receivedCreateOptions = options;
      return editorWin;
    },
    getStartupState() {
      startupStateReads += 1;
      return { maximized: true };
    },
    logContext: 'test.handleOpenEditor.fresh',
  });

  assert.equal(result.ok, true);
  assert.equal(startupStateReads, 1);
  assert.deepEqual(receivedCreateOptions.startupState, { maximized: true });
  assert.equal(receivedCreateOptions.initialPresentationMode, 'maximized');
  controller.handleEditorWindowClosed({
    editorWin,
    mainWin,
    logContext: 'test.handleOpenEditor.fresh.cleanup',
  });
});

test('handleOpenEditor does not reacquire startup state when it reuses a live Editor', () => {
  const { controller } = createController();
  const { editorWin } = createEditorWindowDouble({ visible: true });
  let startupStateReads = 0;

  const result = controller.handleOpenEditor({
    editorWin,
    mainWin: null,
    createEditorWindow() {
      throw new Error('SHOULD_NOT_CREATE');
    },
    getStartupState() {
      startupStateReads += 1;
      return { maximized: true };
    },
    logContext: 'test.handleOpenEditor.reused',
  });

  assert.equal(result.ok, true);
  assert.equal(startupStateReads, 0);
});

test('handleOpenEditor returns reused-visible when the editor is already open and visible', () => {
  const { controller } = createController();
  const { editorWin, calls } = createEditorWindowDouble({ visible: true });

  const result = controller.handleOpenEditor({
    editorWin,
    mainWin: null,
    createEditorWindow() {
      throw new Error('SHOULD_NOT_CREATE');
    },
    startupState: { maximized: false },
    logContext: 'test.handleOpenEditor',
  });

  assert.deepEqual(result, {
    ok: true,
    launchDisposition: 'reused-visible',
  });
  assert.deepEqual(calls, ['focus', 'webContents.focus']);
});

test('fresh ordinary open starts a hidden startup cycle and passes startup query options into window creation', () => {
  const { controller } = createController();
  const { mainWin } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: false });

  const { result, createArgs, firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin, {
    initialPresentationMode: 'maximized',
  });

  assert.equal(result.ok, true);
  assert.equal(typeof result.baseReadyPromise.then, 'function');
  assert.equal(firstShowGeneration, 1);
  assert.deepEqual(createArgs, [
    {
      deferShow: true,
      waitForBasePresentationReady: true,
      startupOwner: 'ordinary',
      initialPresentationMode: 'maximized',
      startupState: null,
      firstShowGeneration: 1,
    },
  ]);
  assert.deepEqual(calls, []);
  controller.handleEditorWindowClosed({
    mainWin,
    logContext: 'test.cleanup.freshOrdinaryOpen',
  });
});

test('repeated ordinary open during the same unresolved hidden startup reuses the existing generation', () => {
  const { controller } = createController();
  const { mainWin } = createMainWindowDouble();
  const { editorWin } = createEditorWindowDouble({ visible: false });

  const { createArgs, firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);
  const secondResult = controller.ensureEditorWindowOpen({
    editorWin,
    mainWin,
    createEditorWindow() {
      throw new Error('SHOULD_NOT_CREATE_AGAIN');
    },
    options: {
      deferShow: true,
      waitForBasePresentationReady: true,
      startupOwner: 'ordinary',
      initialPresentationMode: 'reduced',
    },
    logContext: 'test.ensureEditorWindowOpen.second',
  });

  assert.equal(createArgs.length, 1);
  assert.equal(firstShowGeneration, 1);
  assert.equal(typeof secondResult.baseReadyPromise.then, 'function');
  controller.handleEditorWindowClosed({
    mainWin,
    logContext: 'test.cleanup.repeatedOrdinaryOpen',
  });
});

test('ordinary open shows an existing hidden editor window immediately when no startup cycle is active', () => {
  const { controller } = createController();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false });

  const result = controller.handleOpenEditor({
    editorWin,
    mainWin: null,
    createEditorWindow() {
      throw new Error('SHOULD_NOT_CREATE');
    },
    startupState: { maximized: false },
    logContext: 'test.handleOpenEditor.hiddenExisting',
  });

  assert.deepEqual(result, {
    ok: true,
    launchDisposition: 'reused-visible',
  });
  assert.deepEqual(calls, ['show', 'focus', 'webContents.focus']);
});

test('handleEditorWindowReady keeps hidden startup windows hidden until base readiness is accepted', () => {
  const { controller } = createController();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: true });

  const result = controller.handleEditorWindowReady({
    editorWin,
    deferShow: true,
    waitForBasePresentationReady: true,
  });

  assert.equal(result, editorWin);
  assert.deepEqual(calls, []);
});

test('accepted ordinary base readiness shows the window and emits editor-first-show-state ready', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: false });

  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin, {
    initialPresentationMode: 'maximized',
  });

  const accepted = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'ready',
    },
    logContext: 'test.handleBasePresentationStateReport',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['maximize', 'show', 'focus', 'webContents.focus']);
  assert.deepEqual(sends, [
    {
      channel: 'editor-first-show-state',
      payload: {
        generation: 1,
        state: 'ready',
      },
    },
  ]);
});

test('ordinary base readiness ignores unauthorized and stale reports', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false });

  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const unauthorized = controller.handleBasePresentationStateReport({
    event: { sender: {} },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'ready',
    },
    logContext: 'test.handleBasePresentationStateReport.unauthorized',
  });

  const stale = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: 99,
      status: 'ready',
    },
    logContext: 'test.handleBasePresentationStateReport.stale',
  });

  assert.equal(unauthorized, false);
  assert.equal(stale, false);
  assert.deepEqual(calls, []);
  assert.deepEqual(sends, []);
  controller.handleEditorWindowClosed({
    mainWin,
    logContext: 'test.cleanup.ignoreUnauthorizedAndStale',
  });
});

test('ordinary bootstrap failure emits failed/bootstrap-failed and disposes the hidden editor', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false });

  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const accepted = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'failed',
      reason: 'bootstrap-failed',
    },
    logContext: 'test.handleBasePresentationStateReport.failed',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['destroy']);
  assert.deepEqual(sends, [
    {
      channel: 'editor-first-show-state',
      payload: {
        generation: 1,
        state: 'failed',
        reason: 'bootstrap-failed',
      },
    },
  ]);
});

test('lifecycle observes a reportable startup rejection immediately and owns native disclosure metadata', async () => {
  const disclosures = [];
  const { controller } = createController({
    showStartupFailureDisclosure(details) {
      disclosures.push(details);
    },
  });
  const { mainWin } = createMainWindowDouble();
  const { editorWin } = createEditorWindowDouble({ visible: false });
  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'failed',
    },
    logContext: 'test.lifecycleDisclosure',
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(disclosures, [{
    cause: 'EDITOR_BOOTSTRAP_FAILED',
    disclosure: 'main-native',
  }]);
});

test('ordinary initial document load failure settles the matching startup cycle without the timeout', async () => {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  let timeoutCallback = null;
  const clearedTimeouts = [];

  global.setTimeout = (callback) => {
    timeoutCallback = callback;
    return 1;
  };
  global.clearTimeout = (timeoutId) => {
    clearedTimeouts.push(timeoutId);
  };

  try {
    const disclosures = [];
    const { controller } = createController({
      showStartupFailureDisclosure(details) {
        disclosures.push(details);
      },
    });
    const { mainWin, sends } = createMainWindowDouble();
    const { editorWin, calls } = createEditorWindowDouble({ visible: false });
    const { result, firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);
    const loadError = new Error("ERR_FILE_NOT_FOUND (-6) loading 'file:///editor.html'");

    const accepted = controller.handleInitialDocumentLoadFailure({
      editorWin,
      mainWin,
      firstShowGeneration,
      error: loadError,
      logContext: 'test.initialDocumentLoad.ordinary',
    });

    assert.equal(accepted, true);
    assert.deepEqual(calls, ['destroy']);
    assert.deepEqual(sends, [
      {
        channel: 'editor-first-show-state',
        payload: {
          generation: 1,
          state: 'failed',
          reason: 'initial-document-load-failed',
        },
      },
    ]);
    assert.deepEqual(clearedTimeouts, [1]);
    timeoutCallback();
    assert.deepEqual(calls, ['destroy']);
    assert.deepEqual(sends, [
      {
        channel: 'editor-first-show-state',
        payload: {
          generation: 1,
          state: 'failed',
          reason: 'initial-document-load-failed',
        },
      },
    ]);
    await assert.rejects(result.baseReadyPromise, (err) => {
      assert.equal(err.code, 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED');
      assert.deepEqual(err.editorStartupLifecycle, {
        cause: 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED',
        disclosure: 'main-native',
      });
      return true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(disclosures, [{
      cause: 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED',
      disclosure: 'main-native',
    }]);
    assert.equal(controller.handleEditorWindowClosed({
      editorWin,
      mainWin,
      logContext: 'test.initialDocumentLoad.ordinary.closed',
    }), true);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
});

test('initial document load failure does not settle another startup generation', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false });
  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const accepted = controller.handleInitialDocumentLoadFailure({
    editorWin,
    mainWin,
    firstShowGeneration: firstShowGeneration + 1,
    error: new Error('STALE_DOCUMENT_LOAD_FAILURE'),
    logContext: 'test.initialDocumentLoad.stale',
  });

  assert.equal(accepted, false);
  assert.deepEqual(calls, []);
  assert.deepEqual(sends, []);
  controller.handleEditorWindowClosed({
    editorWin,
    mainWin,
    logContext: 'test.initialDocumentLoad.stale.cleanup',
  });
});

test('Reading Test initial document load failure remains lifecycle-owned through disposal', async () => {
  const disclosures = [];
  const { controller } = createController({
    showStartupFailureDisclosure(details) {
      disclosures.push(details);
    },
  });
  const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: false });
  const result = controller.ensureEditorWindowOpen({
    editorWin: null,
    mainWin: null,
    createEditorWindow() {
      return editorWin;
    },
    options: {
      deferShow: true,
      waitForBasePresentationReady: true,
      startupOwner: 'reading-test',
      initialPresentationMode: 'maximized',
    },
    logContext: 'test.initialDocumentLoad.readingTest',
  });

  const accepted = controller.handleInitialDocumentLoadFailure({
    editorWin,
    mainWin: null,
    firstShowGeneration: 1,
    error: new Error('EDITOR_DOCUMENT_LOAD_FAILED'),
    logContext: 'test.initialDocumentLoad.readingTest',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['destroy']);
  await assert.rejects(result.baseReadyPromise, (err) => {
    assert.equal(err.code, 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED');
    assert.deepEqual(err.editorStartupLifecycle, {
      cause: 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED',
      disclosure: 'main-native',
    });
    return true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(disclosures, [{
    cause: 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED',
    disclosure: 'main-native',
  }]);
  assert.equal(controller.handleEditorWindowClosed({
    editorWin,
    mainWin: null,
    logContext: 'test.initialDocumentLoad.readingTest.closed',
  }), true);
});

test('reading-test bootstrap failure marks the later hidden editor close as lifecycle-owned', () => {
  const { controller } = createController();
  const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: false });

  const result = controller.ensureEditorWindowOpen({
    editorWin: null,
    mainWin: null,
    createEditorWindow() {
      return editorWin;
    },
    options: {
      deferShow: true,
      waitForBasePresentationReady: true,
      startupOwner: 'reading-test',
      initialPresentationMode: 'maximized',
    },
    logContext: 'test.ensureEditorWindowOpen.readingTestFailure',
  });

  result.baseReadyPromise.catch(() => {});

  const accepted = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin: null,
    payload: {
      generation: 1,
      status: 'failed',
      reason: 'bootstrap-failed',
    },
    logContext: 'test.handleBasePresentationStateReport.readingTestFailed',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['destroy']);
  assert.equal(controller.handleEditorWindowClosed({
    editorWin,
    mainWin: null,
    logContext: 'test.handleEditorWindowClosed.readingTestFailure',
  }), true);
});

test('ordinary hidden close before base readiness emits closed/window-closed-before-base-ready', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin } = createEditorWindowDouble({ visible: false });

  createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const handled = controller.handleEditorWindowClosed({
    mainWin,
    logContext: 'test.handleEditorWindowClosed',
  });

  assert.equal(handled, true);
  assert.deepEqual(sends, [
    {
      channel: 'editor-first-show-state',
      payload: {
        generation: 1,
        state: 'closed',
        reason: 'window-closed-before-base-ready',
      },
    },
  ]);
});

test('ordinary late finalization fallback emits ready with fallback true', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({
    visible: false,
    focusFailureMode: 'once',
  });

  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const accepted = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'ready',
    },
    logContext: 'test.handleBasePresentationStateReport.readyWithFallback',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['show', 'focus', 'focus', 'webContents.focus']);
  assert.deepEqual(sends, [
    {
      channel: 'editor-first-show-state',
      payload: {
        generation: 1,
        state: 'ready',
        fallback: true,
        reason: 'late-finalization-fallback',
      },
    },
  ]);
});

test('ordinary late finalization failure emits failed/late-finalization-failed', () => {
  const { controller } = createController();
  const { mainWin, sends } = createMainWindowDouble();
  const { editorWin, calls } = createEditorWindowDouble({
    visible: false,
    focusFailureMode: 'always',
  });

  const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);

  const accepted = controller.handleBasePresentationStateReport({
    event: { sender: editorWin.webContents },
    editorWin,
    mainWin,
    payload: {
      generation: firstShowGeneration,
      status: 'ready',
    },
    logContext: 'test.handleBasePresentationStateReport.readyFallbackFailure',
  });

  assert.equal(accepted, true);
  assert.deepEqual(calls, ['show', 'focus', 'focus']);
  assert.deepEqual(sends, [
    {
      channel: 'editor-first-show-state',
      payload: {
        generation: 1,
        state: 'failed',
        reason: 'late-finalization-failed',
      },
    },
  ]);
});

test('ordinary startup timeout emits failed/startup-timeout, destroys the hidden editor, and ignores late readiness', async () => {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  let timeoutCallback = null;

  global.setTimeout = (callback) => {
    timeoutCallback = callback;
    return 1;
  };
  global.clearTimeout = () => {};

  try {
    const { controller } = createController();
    const { mainWin, sends } = createMainWindowDouble();
    const { editorWin, calls } = createEditorWindowDouble({ visible: false });

    const { firstShowGeneration } = createFreshOrdinaryStartup(controller, mainWin, editorWin);
    assert.equal(typeof timeoutCallback, 'function');

    timeoutCallback();

    assert.deepEqual(calls, ['destroy']);
    assert.deepEqual(sends, [
      {
        channel: 'editor-first-show-state',
        payload: {
          generation: 1,
          state: 'failed',
          reason: 'startup-timeout',
        },
      },
    ]);
    const lateReportAccepted = controller.handleBasePresentationStateReport({
      event: { sender: editorWin.webContents },
      editorWin,
      mainWin,
      payload: {
        generation: firstShowGeneration,
        status: 'ready',
      },
      logContext: 'test.handleBasePresentationStateReport.late',
    });

    assert.equal(lateReportAccepted, false);
    assert.equal(sends.length, 1);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
});

test('reading-test startup timeout marks the later hidden editor close as lifecycle-owned', () => {
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  let timeoutCallback = null;

  global.setTimeout = (callback) => {
    timeoutCallback = callback;
    return 1;
  };
  global.clearTimeout = () => {};

  try {
    const { controller } = createController();
    const { editorWin, calls } = createEditorWindowDouble({ visible: false, maximized: false });

    const result = controller.ensureEditorWindowOpen({
      editorWin: null,
      mainWin: null,
      createEditorWindow() {
        return editorWin;
      },
      options: {
        deferShow: true,
        waitForBasePresentationReady: true,
        startupOwner: 'reading-test',
        initialPresentationMode: 'maximized',
      },
      logContext: 'test.ensureEditorWindowOpen.readingTestTimeout',
    });

    result.baseReadyPromise.catch(() => {});
    assert.equal(typeof timeoutCallback, 'function');

    timeoutCallback();

    assert.deepEqual(calls, ['destroy']);
    assert.equal(controller.handleEditorWindowClosed({
      editorWin,
      mainWin: null,
      logContext: 'test.handleEditorWindowClosed.readingTestTimeout',
    }), true);
  } finally {
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
});
