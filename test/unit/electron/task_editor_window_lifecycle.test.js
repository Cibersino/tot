'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const lifecycle = require('../../../electron/task_editor_window_lifecycle');
const menuBuilder = require('../../../electron/menu_builder');

function createWindowDouble() {
  const sends = [];
  const calls = [];
  const webContents = {
    send(channel, payload) {
      sends.push({ channel, payload });
    },
  };
  const win = {
    destroyed: false,
    webContents,
    isDestroyed() {
      return this.destroyed;
    },
    close() {
      calls.push('close');
      if (typeof this.beforeClose === 'function') {
        this.beforeClose();
      }
      this.destroyed = true;
    },
  };
  return { calls, sends, webContents, win };
}

function createDialogDouble({ responses = [], fail = false } = {}) {
  const calls = [];
  return {
    calls,
    async showMessageBox(owner, options) {
      calls.push({ owner, options });
      if (fail) throw new Error('DIALOG_FAILED');
      return { response: responses.length ? responses.shift() : 1 };
    },
  };
}

function createDeferredDialogDouble() {
  const calls = [];
  let resolvePending = null;
  return {
    calls,
    showMessageBox(owner, options) {
      calls.push({ owner, options });
      return new Promise((resolve) => {
        resolvePending = resolve;
      });
    },
    resolve(response) {
      assert.ok(resolvePending, 'expected a pending native dialog');
      const resolve = resolvePending;
      resolvePending = null;
      resolve({ response });
    },
  };
}

function createQueuedDeferredDialogDouble() {
  const calls = [];
  const resolvers = [];
  return {
    calls,
    showMessageBox(owner, options) {
      calls.push({ owner, options });
      return new Promise((resolve) => {
        resolvers.push(resolve);
      });
    },
    resolveNext(response) {
      const resolve = resolvers.shift();
      assert.ok(resolve, 'expected a pending native dialog');
      resolve({ response });
    },
  };
}

function createController(t, dialog, getDialogTexts) {
  t.mock.method(menuBuilder, 'getDialogTexts', getDialogTexts || (() => ({
    ok: 'OK',
    task_terminal_title: 'Task unavailable',
    task_terminal_startup_message: 'Startup failure',
    task_terminal_clean_message: 'No changes',
    task_terminal_dirty_message: 'May have changes',
    task_discard_and_close: 'Discard and close',
    task_keep_open: 'Keep open',
    task_discard_changes_title: 'Discard task changes',
    task_discard_changes_confirm: 'Discard current task changes?',
  })));
  return lifecycle.createController({
    dialog,
    getSelectedLanguage: () => 'es',
  });
}

function issueInitialization(controller, win, payload = {}) {
  const result = controller.prepareInitialization(win, payload);
  assert.equal(result.ok, true);
  assert.equal(controller.acceptInitializationIssued(win, result.payload.initId), true);
  return result.payload;
}

test('Task lifecycle resets after destruction so a recreated window starts independently', (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const first = createWindowDouble();
  controller.attachWindow(first.win);
  const firstInit = issueInitialization(controller, first.win);
  controller.acceptDirtyState(
    { sender: first.webContents },
    { dirty: true, initId: firstInit.initId }
  );

  first.win.close();
  controller.handleWindowClosed(first.win);

  const second = createWindowDouble();
  controller.attachWindow(second.win);
  const secondInit = issueInitialization(controller, second.win);

  assert.equal(secondInit.initId, 1);
  assert.equal(
    controller.handleCloseResponse({ sender: first.webContents }, { kind: 'normal', allow: true }),
    false
  );
  assert.equal(
    controller.handleCloseResponse({ sender: second.webContents }, { kind: 'normal', allow: true }),
    true
  );
  assert.deepEqual(second.calls, ['close']);
});

test('Task lifecycle accepts dirty evidence only for the latest issued initialization', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { webContents, win } = createWindowDouble();
  controller.attachWindow(win);

  const first = issueInitialization(controller, win);
  assert.equal(controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: first.initId }), true);
  const second = issueInitialization(controller, win);

  assert.equal(controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: first.initId }), false);
  assert.equal(controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: second.initId }), true);
  assert.deepEqual(await controller.confirmReplacement(win), { ok: true });
  assert.equal(dialog.calls.length, 0);
});

test('Task lifecycle treats unknown current dirty evidence as a replacement discard decision', async (t) => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = createController(t, dialog);
  const { win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);

  assert.deepEqual(await controller.confirmReplacement(win), { ok: false, code: 'CONFIRM_DENIED' });
  assert.equal(dialog.calls.length, 1);
  assert.deepEqual(dialog.calls[0].options.buttons, ['Discard and close', 'Keep open']);
  assert.equal(dialog.calls[0].options.defaultId, 1);
  assert.equal(dialog.calls[0].options.cancelId, 1);
});

test('Task replacement requires explicit discard even when resolved dialog text is blank', async (t) => {
  const dialog = createDialogDouble({ responses: [1, 0] });
  const controller = createController(t, dialog, () => ({
    task_discard_changes_title: '', task_discard_changes_confirm: ' ',
    task_discard_and_close: '', task_keep_open: 'Keep open',
  }));
  const { win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);
  assert.deepEqual(await controller.confirmReplacement(win), { ok: false, code: 'CONFIRM_DENIED' });
  assert.equal(dialog.calls[0].options.title, '');
  assert.equal(dialog.calls[0].options.message, ' ');
  assert.deepEqual(dialog.calls[0].options.buttons, ['', 'Keep open']);
  assert.deepEqual(await controller.confirmReplacement(win), { ok: true });
});

test('Task replacement acquires dialog copy from the selected production language', async () => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = lifecycle.createController({ dialog, getSelectedLanguage: () => 'es' });
  const { win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);
  assert.deepEqual(await controller.confirmReplacement(win), { ok: false, code: 'CONFIRM_DENIED' });
  const texts = menuBuilder.getDialogTexts('es');
  assert.equal(dialog.calls[0].options.message, texts.task_discard_changes_confirm);
  assert.deepEqual(dialog.calls[0].options.buttons, [texts.task_discard_and_close, texts.task_keep_open]);
});

test('Task replacement remains blocked when selected-language acquisition fails', async () => {
  const dialog = createDialogDouble();
  const controller = lifecycle.createController({
    dialog,
    getSelectedLanguage: () => { throw new Error('LANGUAGE_UNAVAILABLE'); },
  });
  const { win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);
  assert.deepEqual(await controller.confirmReplacement(win), { ok: false, code: 'UNAVAILABLE' });
  assert.equal(dialog.calls.length, 0);
});

test('Task dirty terminal decision uses canonical missing-key output and requires a response', async (t) => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = createController(t, dialog, () => ({}));
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });
  controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration', phase: 'initialized', initId: init.initId, dirty: true,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(dialog.calls[0].options.message, 'task_terminal_dirty_message');
  assert.deepEqual(calls, []);
  assert.equal(controller.isForceCloseAuthorized(), false);
});

test('Task terminal closure requires both current false evidence values to be definitely clean', async (t) => {
  const dialog = createDialogDouble({ responses: [0] });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  }), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.equal(controller.isForceCloseAuthorized(), true);
  assert.equal(dialog.calls[0].options.message, 'No changes');
});

test('Task terminal dirty evidence keeps the window open by default and permits a later explicit discard', async (t) => {
  const dialog = createDialogDouble({ responses: [1, 0] });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });

  controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, []);
  assert.equal(controller.isForceCloseAuthorized(), false);

  assert.equal(await controller.requestNativeClose(win), true);
  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls[1].options.message, 'May have changes');
});

test('Task terminal renderer dirtiness overrides current Main clean evidence', async (t) => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: true,
  }), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, []);
  assert.equal(dialog.calls[0].options.message, 'May have changes');
  assert.equal(controller.isForceCloseAuthorized(), false);
});

test('Task no-draft terminal disposition closes even when its disclosure fails', async (t) => {
  const dialog = createDialogDouble({ fail: true });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);

  controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'bootstrap-contract',
    phase: 'no-draft',
    initId: null,
    dirty: null,
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.equal(controller.isForceCloseAuthorized(), true);
});

test('Task no-draft terminal disposition closes when native-copy acquisition fails', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog, () => { throw new Error('COPY_PROVIDER_FAILED'); });
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);

  controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'bootstrap-contract',
    phase: 'no-draft',
    initId: null,
    dirty: null,
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.deepEqual(dialog.calls, []);
  assert.equal(controller.isForceCloseAuthorized(), true);
});

test('Task definitely-clean terminal disposition closes when native-copy acquisition fails', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog, () => { throw new Error('COPY_PROVIDER_FAILED'); });
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.deepEqual(dialog.calls, []);
  assert.equal(controller.isForceCloseAuthorized(), true);
});

test('Task lifecycle accepts a current no-draft terminal report after initial payload application fails', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'task-payload-application',
    phase: 'no-draft',
    initId: init.initId,
    dirty: null,
  }), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls[0].options.message, 'Startup failure');
});

for (const dirty of [false, true]) {
  test(`Task lifecycle rejects an uncorrelated no-draft report after current dirty evidence ${dirty}`, (t) => {
    const dialog = createDialogDouble();
    const controller = createController(t, dialog);
    const { calls, webContents, win } = createWindowDouble();
    controller.attachWindow(win);
    const init = issueInitialization(controller, win);
    assert.equal(controller.acceptDirtyState({ sender: webContents }, { dirty, initId: init.initId }), true);

    assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
      kind: 'startup', phase: 'no-draft', initId: null, dirty: null,
    }), false);
    assert.deepEqual(calls, []);
    assert.equal(dialog.calls.length, 0);
  });
}

test('Task lifecycle accepts an uncorrelated no-draft report before the renderer can consume a replayed initialization', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'bootstrap-renderer-icons',
    phase: 'no-draft',
    initId: null,
    dirty: null,
  }), true);
  assert.equal(controller.isInitialPresentationAllowed(win), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls[0].options.message, 'Startup failure');
});

test('Task lifecycle handles the verified initial preload failure as no-draft and blocks presentation', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);

  assert.equal(controller.handleInitialPreloadFailure({
    taskEditorWin: win,
    preloadPath: 'task_editor_preload.js',
    error: new Error('PRELOAD_FAILED'),
    logContext: 'test.initialPreload',
  }), true);
  assert.equal(controller.isInitialPresentationAllowed(win), false);

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls.length, 1);
  assert.equal(dialog.calls[0].options.message, 'Startup failure');
});

test('Task lifecycle handles an initial document failure as no-draft after init issuance but before draft admission', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);

  assert.equal(controller.handleInitialDocumentLoadFailure({
    taskEditorWin: win,
    error: new Error('ERR_FILE_NOT_FOUND'),
    logContext: 'test.initialDocumentLoad',
  }), true);
  assert.equal(controller.isInitialPresentationAllowed(win), false);

  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls.length, 1);
  assert.equal(dialog.calls[0].options.message, 'Startup failure');
});

test('Task lifecycle deduplicates overlapping initial preload and document failure signals', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { calls, win } = createWindowDouble();
  controller.attachWindow(win);

  assert.equal(controller.handleInitialPreloadFailure({
    taskEditorWin: win,
    preloadPath: 'task_editor_preload.js',
    error: new Error('PRELOAD_FAILED'),
    logContext: 'test.initialPreload',
  }), true);
  assert.equal(controller.handleInitialDocumentLoadFailure({
    taskEditorWin: win,
    error: new Error('ERR_FILE_NOT_FOUND'),
    logContext: 'test.initialDocumentLoad',
  }), false);
  assert.equal(dialog.calls.length, 1);

  dialog.resolve(0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['close']);
});

test('Task lifecycle leaves an authorized close distinct from an initial document failure', (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  let loadFailureResult = null;
  win.beforeClose = () => {
    loadFailureResult = controller.handleInitialDocumentLoadFailure({
      taskEditorWin: win,
      error: new Error('LOAD_ABORTED_BY_CLOSE'),
      logContext: 'test.authorizedClose',
    });
  };

  assert.equal(controller.handleCloseResponse(
    { sender: webContents },
    { kind: 'normal', allow: true }
  ), true);
  assert.equal(loadFailureResult, false);
  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls.length, 0);
});

test('Task lifecycle does not override established renderer draft evidence with an initial document failure', (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  assert.equal(controller.handleInitialDocumentLoadFailure({
    taskEditorWin: win,
    error: new Error('UNEXPECTED_LOAD_FAILURE'),
    logContext: 'test.afterDraftAdmission',
  }), false);
  assert.equal(controller.isInitialPresentationAllowed(win), true);
  assert.deepEqual(calls, []);
  assert.equal(dialog.calls.length, 0);
});

test('Task lifecycle accepts normal close authorization only from the current renderer sender', (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);

  assert.equal(controller.handleCloseResponse({ sender: {} }, { kind: 'normal', allow: true }), false);
  assert.deepEqual(calls, []);
  assert.equal(controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: true }), true);
  assert.deepEqual(calls, ['close']);
});

test('Task close-response transport failure never force-closes an initialized draft without discard authorization', async (t) => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  win.webContents.send = () => { throw new Error('SEND_FAILED'); };
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  assert.equal(await controller.requestNativeClose(win), false);
  assert.deepEqual(calls, []);
  assert.equal(controller.isForceCloseAuthorized(), false);
  assert.equal(dialog.calls[0].options.message, 'May have changes');
});

test('Task close-request transport failure does not infer a no-draft startup outcome', async (t) => {
  const dialog = createDialogDouble({ fail: true });
  const controller = createController(t, dialog);
  const { calls, win } = createWindowDouble();
  win.webContents.send = () => { throw new Error('SEND_FAILED'); };
  controller.attachWindow(win);

  assert.equal(await controller.requestNativeClose(win), false);
  assert.deepEqual(calls, []);
  assert.deepEqual(dialog.calls, []);
});

test('Task terminal outcome treats a prior draft as potentially dirty when its latest initialization never applied', async (t) => {
  const dialog = createDialogDouble({ responses: [1] });
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const first = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: first.initId });
  issueInitialization(controller, win);

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'task-payload-application',
    phase: 'initialized',
    initId: null,
    dirty: null,
  }), true);
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(calls, []);
  assert.equal(dialog.calls[0].options.message, 'May have changes');
});

test('Task accepts a stale initialized terminal snapshot as unknown and coalesces pending native close', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { calls, sends, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const first = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: first.initId });
  issueInitialization(controller, win);

  const firstClose = controller.requestNativeClose(win);
  assert.deepEqual(sends, [{ channel: 'task-editor-request-close', payload: undefined }]);
  assert.equal(controller.handleCloseResponse({ sender: webContents }, {
    kind: 'terminal',
    phase: 'initialized',
    initId: first.initId,
    dirty: false,
  }), true);
  assert.equal(dialog.calls.length, 1);
  assert.equal(dialog.calls[0].options.message, 'May have changes');

  const laterClose = controller.requestNativeClose(win);
  assert.equal(dialog.calls.length, 1);

  dialog.resolve(1);
  assert.equal(await firstClose, false);
  assert.equal(await laterClose, false);
  assert.deepEqual(calls, []);
  assert.equal(controller.isForceCloseAuthorized(), false);
});

test('Task typed terminal close response resolves an existing native close request conservatively', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, sends, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  const request = controller.requestNativeClose(win);
  assert.deepEqual(sends, [{ channel: 'task-editor-request-close', payload: undefined }]);
  assert.equal(controller.handleCloseResponse({ sender: webContents }, {
    kind: 'terminal',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  }), true);

  assert.equal(await request, true);
  assert.deepEqual(calls, ['close']);
  assert.equal(dialog.calls[0].options.message, 'No changes');
});

test('Task native close requests coalesce until one current renderer response settles them', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, sends, webContents, win } = createWindowDouble();
  controller.attachWindow(win);

  const firstRequest = controller.requestNativeClose(win);
  const secondRequest = controller.requestNativeClose(win);
  assert.deepEqual(sends, [{ channel: 'task-editor-request-close', payload: undefined }]);
  assert.equal(controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: true }), true);

  assert.equal(await firstRequest, true);
  assert.equal(await secondRequest, true);
  assert.deepEqual(calls, ['close']);
});

test('Task replacement is blocked during a pending close and allowed after denial', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  const { payload: nextInit } = controller.prepareInitialization(win, { mode: 'load' });
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });

  const replacement = controller.confirmReplacement(win);
  const closeRequest = controller.requestNativeClose(win);
  const blockedReplacement = controller.confirmReplacement(win);
  assert.equal(dialog.calls.length, 1);
  const closing = { ok: false, code: 'TASK_EDITOR_CLOSING' };
  assert.deepEqual(await blockedReplacement, closing);

  dialog.resolve(0);
  assert.deepEqual(await replacement, closing);
  assert.deepEqual(controller.prepareInitialization(win, { mode: 'load' }), closing);
  assert.equal(controller.acceptInitializationIssued(win, nextInit.initId), false);

  controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: false });
  assert.equal(await closeRequest, false);
  const freshReplacement = controller.confirmReplacement(win);
  dialog.resolve(0);
  assert.deepEqual(await freshReplacement, { ok: true });
  assert.equal(issueInitialization(controller, win, { mode: 'load' }).initId, init.initId + 1);
});

test('Task replacement cancellation stays distinct if a close began during the discard dialog', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  issueInitialization(controller, win);

  const replacement = controller.confirmReplacement(win);
  const closeRequest = controller.requestNativeClose(win);
  dialog.resolve(1);
  assert.deepEqual(await replacement, { ok: false, code: 'CONFIRM_DENIED' });

  controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: false });
  assert.equal(await closeRequest, false);
});

test('Task initialization stays blocked after close approval until the window is disposed', async (t) => {
  const dialog = createDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  win.close = () => { calls.push('close'); };
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: false, initId: init.initId });

  const closeRequest = controller.requestNativeClose(win);
  assert.equal(controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: true }), true);
  assert.equal(await closeRequest, true);
  assert.deepEqual(calls, ['close']);
  assert.equal(win.isDestroyed(), false);
  const closing = { ok: false, code: 'TASK_EDITOR_CLOSING' };
  assert.deepEqual(await controller.confirmReplacement(win), closing);
  assert.deepEqual(controller.prepareInitialization(win, { mode: 'new' }), closing);

  win.destroyed = true;
  controller.handleWindowClosed(win);
  const nextWindow = createWindowDouble().win;
  assert.deepEqual(await controller.confirmReplacement(nextWindow), { ok: true });
  controller.attachWindow(nextWindow);
  assert.equal(issueInitialization(controller, nextWindow, { mode: 'new' }).initId, 1);
});

test('Task terminal resolution coalesces a later native close while its discard decision is pending', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  }), true);
  assert.equal(dialog.calls.length, 1);

  const laterClose = controller.requestNativeClose(win);
  assert.equal(dialog.calls.length, 1);

  dialog.resolve(1);
  assert.equal(await laterClose, false);
  assert.deepEqual(calls, []);
});

test('Task terminal resolution fences late normal authorization and replacement initialization', async (t) => {
  const dialog = createDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  }), true);
  assert.equal(dialog.calls.length, 1);

  assert.equal(
    controller.handleCloseResponse({ sender: webContents }, { kind: 'normal', allow: true }),
    false
  );
  assert.deepEqual(controller.prepareInitialization(win, { mode: 'new' }), { ok: false, code: 'UNAVAILABLE' });
  assert.deepEqual(calls, []);

  dialog.resolve(1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, []);
});

test('Task replacement approval cannot admit work after terminalization while its native decision awaited', async (t) => {
  const dialog = createQueuedDeferredDialogDouble();
  const controller = createController(t, dialog);
  const { calls, webContents, win } = createWindowDouble();
  controller.attachWindow(win);
  const init = issueInitialization(controller, win);
  controller.acceptDirtyState({ sender: webContents }, { dirty: true, initId: init.initId });

  const replacement = controller.confirmReplacement(win);
  assert.equal(dialog.calls.length, 1);

  assert.equal(controller.acceptTerminalOutcome({ sender: webContents }, {
    kind: 'transition-restoration',
    phase: 'initialized',
    initId: init.initId,
    dirty: false,
  }), true);
  assert.equal(dialog.calls.length, 2);

  dialog.resolveNext(0);
  assert.deepEqual(await replacement, { ok: false, code: 'UNAVAILABLE' });
  assert.deepEqual(controller.prepareInitialization(win, { mode: 'new' }), { ok: false, code: 'UNAVAILABLE' });
  assert.deepEqual(calls, []);

  dialog.resolveNext(1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, []);
});
