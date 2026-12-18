'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const editorFindReplaceCore = require('../../../public/js/lib/editor_find_replace_core');

class FakeEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.bubbles = !!init.bubbles;
  }
}

function createVisibilityStyleRecorder() {
  const style = { history: [] };
  let visibility = '';

  Object.defineProperty(style, 'visibility', {
    enumerable: true,
    configurable: true,
    get() {
      return visibility;
    },
    set(value) {
      visibility = String(value);
      style.history.push(visibility);
    },
  });

  return style;
}

function createHarness({
  initialValue = '',
  smallUpdateThreshold = 10,
  maxTextChars = 1_000_000,
  execCommandBehavior = 'success',
  disableSetRangeText = false,
  setRangeTextThrows = false,
  autoEnabled = true,
  latestNonEditorRevisionSeen = 1,
  setCurrentTextImpl = null,
  toastImpl = null,
} = {}) {
  const execCalls = [];
  const setRangeTextCalls = [];
  const dispatchedEvents = [];
  const dispatchedSuppressStates = [];
  const notifyEditorCalls = [];
  const setCurrentTextCalls = [];
  const errorLogs = [];
  const syncCanonicalTextSyncControlCalls = [];
  const warnLogs = [];
  const warnOnceLogs = [];
  const style = createVisibilityStyleRecorder();

  const editor = {
    value: String(initialValue),
    selectionStart: String(initialValue).length,
    selectionEnd: String(initialValue).length,
    style,
    focusCount: 0,
    selectCount: 0,
    focus() {
      this.focusCount += 1;
      document.activeElement = editor;
    },
    select() {
      this.selectCount += 1;
      this.selectionStart = 0;
      this.selectionEnd = this.value.length;
    },
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    dispatchEvent(event) {
      dispatchedEvents.push(event && event.type ? event.type : 'unknown');
      dispatchedSuppressStates.push(state.suppressLocalUpdate);
      return true;
    },
  };

  if (!disableSetRangeText) {
    editor.setRangeText = function setRangeText(text, start, end, mode) {
      setRangeTextCalls.push({ text, start, end, mode });
      if (setRangeTextThrows) {
        throw new Error('setRangeText failed');
      }
      this.value = this.value.slice(0, start) + String(text) + this.value.slice(end);
      if (mode === 'end') {
        const nextPos = start + String(text).length;
        this.selectionStart = nextPos;
        this.selectionEnd = nextPos;
      }
    };
  }

  const previousActiveElement = {
    focusCount: 0,
    focus() {
      this.focusCount += 1;
      document.activeElement = previousActiveElement;
    },
  };

  const document = {
    activeElement: previousActiveElement,
    execCommand(command, _showUi, text) {
      execCalls.push({
        command,
        text: String(text),
        selectionStart: editor.selectionStart,
        selectionEnd: editor.selectionEnd,
      });

      if (command !== 'insertText') {
        return false;
      }

      if (execCommandBehavior === 'success-no-mutation') return true;
      if (execCommandBehavior !== 'success') return false;

      const start = typeof editor.selectionStart === 'number' ? editor.selectionStart : editor.value.length;
      const end = typeof editor.selectionEnd === 'number' ? editor.selectionEnd : start;
      editor.value = editor.value.slice(0, start) + String(text) + editor.value.slice(end);
      const nextPos = start + String(text).length;
      editor.selectionStart = nextPos;
      editor.selectionEnd = nextPos;
      return true;
    },
  };

  const sandbox = {
    window: {
      getLogger() {
        return {
          warn(...args) {
            warnLogs.push(args);
          },
          warnOnce(...args) {
            warnOnceLogs.push(args);
          },
          error(...args) {
            errorLogs.push(args);
          },
          debug() {},
        };
      },
      Notify: {
        toast(...args) {
          notifyEditorCalls.push(args);
          toastImpl?.(...args);
        },
      },
    },
    document,
    Event: FakeEvent,
    clearTimeout,
    setTimeout,
  };

  vm.createContext(sandbox);
  const engineSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/editor_engine.js'),
    'utf8'
  );
  vm.runInContext(engineSource, sandbox, { filename: 'public/js/editor_engine.js' });
  const state = {
    maxTextChars,
    suppressLocalUpdate: false,
    latestNonEditorRevisionSeen,
    debounceTimer: null,
    canonicalTextSyncIsolated: false,
  };

  const engine = sandbox.window.EditorEngine.createEditorEngine({
    editorAPI: {
      setCurrentText(payload) {
        if (typeof setCurrentTextImpl === 'function') {
          return setCurrentTextImpl(payload, setCurrentTextCalls);
        }
        setCurrentTextCalls.push(payload);
        return { ok: true };
      },
    },
    editorFindReplaceCore,
    dom: {
      editor,
      calcWhileTyping: { checked: autoEnabled },
    },
    state,
    SMALL_UPDATE_THRESHOLD: smallUpdateThreshold,
    PASTE_ALLOW_LIMIT: 10_000,
    ui: {
      restoreFocusToEditor() {},
      syncCanonicalTextSyncControls() {
        syncCanonicalTextSyncControlCalls.push(true);
      },
    },
  });

  return {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    setCurrentTextCalls,
    errorLogs,
    syncCanonicalTextSyncControlCalls,
    state,
    warnLogs,
    warnOnceLogs,
    dispatchedEvents,
    dispatchedSuppressStates,
    notifyEditorCalls,
    previousActiveElement,
    visibilityHistory: style.history,
  };
}

test('initial seeds apply empty and truncated documents without native editing', async () => {
  for (const [text, expected, truncated] of [['', '', false], ['abcdef', 'abcd', true]]) {
    const harness = createHarness({ initialValue: 'old', maxTextChars: 4 });
    const applied = await harness.engine.applyInitialText({ text });

    assert.equal(applied, true);
    assert.equal(harness.editor.value, expected);
    assert.equal(harness.editor.focusCount, 0);
    assert.equal(harness.editor.selectCount, 0);
    assert.deepEqual(harness.execCalls, []);
    assert.deepEqual(harness.dispatchedEvents, ['input']);
    assert.deepEqual(harness.dispatchedSuppressStates, [true]);
    assert.equal(harness.notifyEditorCalls.length, truncated ? 1 : 0);
  }
});

test('a failed defensive truncation notice leaves an applied initial seed successful', async () => {
  const failure = new Error('toast message could not be resolved');
  const harness = createHarness({
    initialValue: 'old',
    maxTextChars: 4,
    toastImpl() { throw failure; },
  });

  assert.equal(await harness.engine.applyInitialText({ text: 'abcdef' }), true);
  assert.equal(harness.editor.value, 'abcd');
  assert.equal(harness.state.suppressLocalUpdate, false);
  assert.deepEqual(harness.errorLogs, [[
    'Editor text truncation notice failed:', 'renderer.editor.alerts.text_truncated', failure,
  ]]);
});

test('live startup updates seed the current document without native editing and retain truncation and sync suppression', async () => {
  for (const action of ['overwrite', 'append_newline']) {
    const harness = createHarness({ initialValue: 'old', maxTextChars: 4 });
    const result = await harness.engine.applyExternalUpdate({
      text: 'old plus',
      meta: { source: 'main-window', action },
    }, { duringStartup: true });

    assert.equal(harness.editor.value, 'old ');
    assert.equal(result.canonicalTextSyncIsolationLatched, false);
    assert.equal(harness.editor.focusCount, 0);
    assert.equal(harness.editor.selectCount, 0);
    assert.equal(harness.previousActiveElement.focusCount, 0);
    assert.deepEqual(harness.execCalls, []);
    assert.deepEqual(harness.setRangeTextCalls, []);
    assert.deepEqual(harness.dispatchedEvents, ['input']);
    assert.deepEqual(harness.dispatchedSuppressStates, [true]);
    assert.equal(harness.state.suppressLocalUpdate, false);
    assert.equal(harness.notifyEditorCalls.length, 1);
  }
});

test('a live startup update that cannot set the document isolates synchronization', async () => {
  const harness = createHarness({ initialValue: 'old' });
  Object.defineProperty(harness.editor, 'value', {
    get() { return 'old'; },
    set() {},
  });

  const result = await harness.engine.applyExternalUpdate({
    text: 'new',
    meta: { source: 'main-window', action: 'overwrite' },
  }, { duringStartup: true });

  assert.equal(result.canonicalTextSyncIsolationLatched, true);
  assert.equal(harness.state.canonicalTextSyncIsolated, true);
  assert.deepEqual(harness.execCalls, []);
});

test('replace-all uses the direct hidden whole-text commit path when the final text is above the threshold', () => {
  const {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    visibilityHistory,
  } = createHarness({
    initialValue: 'aaaaaa',
    smallUpdateThreshold: 5,
  });

  const result = engine.handleReplaceRequest({
    operation: 'replace-all',
    requestId: 1,
    query: 'a',
    replacement: 'b',
    matchCase: false,
  });

  assert.equal(result.status, 'replaced');
  assert.equal(result.replacements, 6);
  assert.equal(editor.value, 'bbbbbb');
  assert.equal(execCalls.length, 0);
  assert.equal(setRangeTextCalls.length, 0);
  assert.deepEqual(visibilityHistory, ['hidden', '']);
});

test('replace-all uses the native whole-text commit path when the final text stays within the threshold', () => {
  const {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    visibilityHistory,
  } = createHarness({
    initialValue: 'aaaaa',
    smallUpdateThreshold: 10,
  });

  const result = engine.handleReplaceRequest({
    operation: 'replace-all',
    requestId: 2,
    query: 'a',
    replacement: 'b',
    matchCase: false,
  });

  assert.equal(result.status, 'replaced');
  assert.equal(result.replacements, 5);
  assert.equal(editor.value, 'bbbbb');
  assert.equal(execCalls.length, 1);
  assert.equal(execCalls[0].text, 'bbbbb');
  assert.equal(setRangeTextCalls.length, 0);
  assert.deepEqual(visibilityHistory, []);
});

test('overwrite-like external updates use the direct hidden whole-text commit path above the threshold', async () => {
  const {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    visibilityHistory,
  } = createHarness({
    initialValue: 'old',
    smallUpdateThreshold: 5,
  });

  await engine.applyExternalUpdate({
    text: '123456',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(editor.value, '123456');
  assert.equal(execCalls.length, 0);
  assert.equal(setRangeTextCalls.length, 0);
  assert.deepEqual(visibilityHistory, ['hidden', '']);
});

test('overwrite-like external updates use the native whole-text commit path within the threshold', async () => {
  const {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    visibilityHistory,
  } = createHarness({
    initialValue: 'old',
    smallUpdateThreshold: 10,
  });

  await engine.applyExternalUpdate({
    text: 'tiny',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(editor.value, 'tiny');
  assert.equal(execCalls.length, 1);
  assert.equal(execCalls[0].text, 'tiny');
  assert.equal(setRangeTextCalls.length, 0);
  assert.deepEqual(visibilityHistory, []);
});

test('a live overwrite that reports native success without changing the textarea isolates synchronization', async () => {
  const {
    engine,
    editor,
    errorLogs,
    setCurrentTextCalls,
    state,
    syncCanonicalTextSyncControlCalls,
  } = createHarness({
    initialValue: 'old',
    smallUpdateThreshold: 100,
    execCommandBehavior: 'success-no-mutation',
  });
  state.debounceTimer = setTimeout(() => {}, 1_000);

  const result = await engine.applyExternalUpdate({
    text: 'canonical text',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(result.canonicalTextSyncIsolationLatched, true);
  assert.equal(editor.value, 'old');
  assert.equal(state.canonicalTextSyncIsolated, true);
  assert.equal(state.debounceTimer, null);
  assert.deepEqual(syncCanonicalTextSyncControlCalls, [true]);
  assert.equal(engine.sendCurrentTextToMain('overwrite'), false);
  assert.deepEqual(setCurrentTextCalls, []);
  assert.equal(errorLogs.at(-1)[0], 'Canonical text synchronization isolated after external update mismatch.');

  await engine.applyExternalUpdate({
    text: 'later canonical text',
    meta: { source: 'main-window', action: 'overwrite' },
  });
  assert.equal(editor.value, 'old');
});

test('a small append mismatch isolates synchronization after the append path reports success', async () => {
  const { engine, editor, state } = createHarness({
    initialValue: 'alpha',
    execCommandBehavior: 'success-no-mutation',
  });

  const result = await engine.applyExternalUpdate({
    text: 'alpha\nbeta',
    meta: { source: 'main-window', action: 'append_newline' },
  });

  assert.equal(result.canonicalTextSyncIsolationLatched, true);
  assert.equal(editor.value, 'alpha');
  assert.equal(state.canonicalTextSyncIsolated, true);
});

test('a matching final textarea value keeps synchronization available after a native helper failure', async () => {
  const { engine, editor, state, setCurrentTextCalls } = createHarness({
    initialValue: 'old',
    execCommandBehavior: 'fail',
    setRangeTextThrows: true,
  });

  const result = await engine.applyExternalUpdate({
    text: 'canonical text',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(result.canonicalTextSyncIsolationLatched, false);
  assert.equal(editor.value, 'canonical text');
  assert.equal(state.canonicalTextSyncIsolated, false);
  assert.equal(engine.sendCurrentTextToMain('overwrite'), true);
  assert.equal(setCurrentTextCalls.length, 1);
});

test('external text verification compares the capped effective value', async () => {
  const { engine, editor, state } = createHarness({
    initialValue: 'old',
    maxTextChars: 3,
  });

  const result = await engine.applyExternalUpdate({
    text: 'abcdef',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(result.canonicalTextSyncIsolationLatched, false);
  assert.equal(editor.value, 'abc');
  assert.equal(state.canonicalTextSyncIsolated, false);
});

test('append_newline keeps its suffix fast path for small suffixes', async () => {
  const {
    engine,
    editor,
    execCalls,
    setRangeTextCalls,
    visibilityHistory,
  } = createHarness({
    initialValue: 'alpha',
    smallUpdateThreshold: 10,
  });

  await engine.applyExternalUpdate({
    text: 'alpha\n\nbeta',
    meta: { source: 'main-window', action: 'append_newline' },
  });

  assert.equal(editor.value, 'alpha\n\nbeta');
  assert.equal(execCalls.length, 1);
  assert.equal(execCalls[0].text, '\n\nbeta');
  assert.equal(setRangeTextCalls.length, 0);
  assert.deepEqual(visibilityHistory, []);
});

test('insert fallback via setRangeText dispatches input after text mutation', () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'abc',
    execCommandBehavior: 'fail',
  });

  engine.handleTextTransferInsert(
    {
      preventDefault() {},
      stopPropagation() {},
    },
    {
      getText: () => 'Z',
      insertOptions: { action: 'drop' },
    }
  );

  assert.equal(editor.value, 'abcZ');
  assert.deepEqual(dispatchedEvents, ['input']);
});

test('insert fallback reports each failed native insert operation', () => {
  const { engine, warnLogs, warnOnceLogs } = createHarness({
    initialValue: 'abc',
    execCommandBehavior: 'fail',
    autoEnabled: false,
  });
  const transferEvent = {
    preventDefault() {},
    stopPropagation() {},
  };
  const transferConfig = {
    getText: () => 'Z',
    insertOptions: { action: 'paste' },
  };

  engine.handleTextTransferInsert(transferEvent, transferConfig);
  engine.handleTextTransferInsert(transferEvent, transferConfig);

  assert.equal(
    warnLogs.filter(([message]) => message === "document.execCommand('insertText') unavailable or failed; using Text Editor insert fallback.").length,
    2
  );
  assert.equal(warnOnceLogs.length, 0);
});

test('insert direct-splice fallback dispatches input after text mutation', () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'abc',
    execCommandBehavior: 'fail',
    disableSetRangeText: true,
  });

  engine.handleTextTransferInsert(
    {
      preventDefault() {},
      stopPropagation() {},
    },
    {
      getText: () => 'Z',
      insertOptions: { action: 'paste' },
    }
  );

  assert.equal(editor.value, 'abcZ');
  assert.deepEqual(dispatchedEvents, ['input']);
});

test('paste transfer commits through setCurrentText only when auto is on', () => {
  const { engine, editor, setCurrentTextCalls } = createHarness({
    initialValue: 'abc',
    autoEnabled: true,
  });

  engine.handleTextTransferInsert(
    {
      preventDefault() {},
      stopPropagation() {},
    },
    {
      getText: () => 'Z',
      insertOptions: { action: 'paste' },
    }
  );

  assert.equal(editor.value, 'abcZ');
  assert.equal(setCurrentTextCalls.length, 1);
  assert.equal(setCurrentTextCalls[0].meta.action, 'paste');
  assert.equal(setCurrentTextCalls[0].text, 'abcZ');
});

test('a failed paste truncation notice does not prevent synchronization of the inserted text', () => {
  const harness = createHarness({
    initialValue: 'abc',
    maxTextChars: 4,
    toastImpl() { throw new Error('toast message could not be resolved'); },
  });
  harness.engine.handleTextTransferInsert(
    { preventDefault() {}, stopPropagation() {} },
    { getText: () => 'XY', insertOptions: { action: 'paste' } },
  );

  assert.equal(harness.editor.value, 'abcX');
  assert.equal(harness.setCurrentTextCalls[0].text, 'abcX');
  assert.equal(harness.notifyEditorCalls[0][0], 'renderer.editor.alerts.paste_truncated');
  assert.match(harness.errorLogs[0][0], /truncation notice failed/);
});

test('drop transfer stays local when auto is off', () => {
  const { engine, editor, setCurrentTextCalls } = createHarness({
    initialValue: 'abc',
    autoEnabled: false,
  });

  engine.handleTextTransferInsert(
    {
      preventDefault() {},
      stopPropagation() {},
    },
    {
      getText: () => 'Z',
      insertOptions: { action: 'drop' },
    }
  );

  assert.equal(editor.value, 'abcZ');
  assert.equal(setCurrentTextCalls.length, 0);
});

test('failed transfer insertion does not synchronize unchanged text', () => {
  const { engine, editor, setCurrentTextCalls } = createHarness({
    initialValue: 'abc',
    execCommandBehavior: 'fail',
    setRangeTextThrows: true,
    autoEnabled: true,
  });

  engine.handleTextTransferInsert(
    {
      preventDefault() {},
      stopPropagation() {},
    },
    {
      getText: () => 'Z',
      insertOptions: { action: 'paste' },
    }
  );

  assert.equal(editor.value, 'abc');
  assert.deepEqual(setCurrentTextCalls, []);
});

test('set-current-text sync does not fallback to legacy string payloads after synchronous bridge failures', () => {
  const {
    engine,
    setCurrentTextCalls,
    warnLogs,
    warnOnceLogs,
  } = createHarness({
    setCurrentTextImpl(payload, calls) {
      calls.push(payload);
      throw new Error('bridge unavailable');
    },
  });

  const didSend = engine.sendCurrentTextToMain('overwrite', {
    text: 'abc',
  });
  const didSendAgain = engine.sendCurrentTextToMain('overwrite', {
    text: 'def',
  });

  assert.equal(didSend, false);
  assert.equal(didSendAgain, false);
  assert.equal(setCurrentTextCalls.length, 2);
  assert.equal(setCurrentTextCalls[0].text, 'abc');
  assert.equal(setCurrentTextCalls[0].meta.source, 'editor');
  assert.equal(setCurrentTextCalls[0].meta.action, 'overwrite');
  assert.equal(setCurrentTextCalls[0].baseNonEditorRevision, 1);
  assert.equal(setCurrentTextCalls[1].text, 'def');
  assert.equal(warnLogs.length, 2);
  assert.equal(warnOnceLogs.length, 0);
});

test('set-current-text non-ok results use the caller-owned failure path', async () => {
  const { engine, setCurrentTextCalls } = createHarness({
    setCurrentTextImpl(payload, calls) {
      calls.push(payload);
      return Promise.resolve({ ok: false, error: 'main rejected the update' });
    },
  });
  const failures = [];

  const didSend = engine.sendCurrentTextToMain('overwrite', {
    text: 'abc',
    onError(error) {
      failures.push(error);
    },
  });

  assert.equal(didSend, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(failures, ['main rejected the update']);
  assert.equal(setCurrentTextCalls.length, 1);
});

test('set-current-text stale Editor results are intentionally discarded without caller failure handling', async () => {
  const { engine, editor, setCurrentTextCalls } = createHarness({
    initialValue: 'editor text',
    setCurrentTextImpl(payload, calls) {
      calls.push(payload);
      return Promise.resolve({ ok: false, code: 'STALE_EDITOR_WRITE' });
    },
  });
  const failures = [];

  const didSend = engine.sendCurrentTextToMain('overwrite', {
    text: editor.value,
    onError(error) {
      failures.push(error);
    },
  });

  assert.equal(didSend, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(failures, []);
  assert.equal(editor.value, 'editor text');
  assert.equal(setCurrentTextCalls.length, 1);
  assert.equal(setCurrentTextCalls[0].baseNonEditorRevision, 1);
});

test('set-current-text uses the current non-Editor revision state in its payload', () => {
  const { engine, setCurrentTextCalls } = createHarness({
    latestNonEditorRevisionSeen: 7,
  });

  const didSend = engine.sendCurrentTextToMain('typing', { text: 'editor text' });

  assert.equal(didSend, true);
  assert.equal(setCurrentTextCalls.length, 1);
  assert.equal(setCurrentTextCalls[0].baseNonEditorRevision, 7);
});

test('replace-current setRangeText fallback dispatches input after text mutation', () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'alpha',
    execCommandBehavior: 'fail',
  });

  const result = engine.handleReplaceRequest({
    operation: 'replace-current',
    requestId: 3,
    query: 'alpha',
    replacement: 'beta',
    activeMatchOrdinal: 1,
    matchCase: false,
  });

  assert.equal(result.status, 'replaced');
  assert.equal(editor.value, 'beta');
  assert.deepEqual(dispatchedEvents, ['input']);
});

test('replace-current rejects an over-cap projection before mutating editor text', () => {
  const { engine, editor } = createHarness({
    initialValue: 'abcd',
    maxTextChars: 4,
  });

  const result = engine.handleReplaceRequest({
    operation: 'replace-current',
    requestId: 4,
    query: 'a',
    replacement: 'xy',
    activeMatchOrdinal: 1,
    matchCase: false,
  });

  assert.equal(result.requestId, 4);
  assert.equal(result.operation, 'replace-current');
  assert.equal(result.ok, false);
  assert.equal(result.status, 'max-text-exceeded');
  assert.equal(result.replacements, 0);
  assert.equal(result.finalTextLength, 4);
  assert.equal(result.error, 'replace-current projected text exceeds max text chars');
  assert.equal(editor.value, 'abcd');
});

test('replace-current can target a later literal match without relying on the live selection', () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'uno alpha dos alpha tres',
    execCommandBehavior: 'fail',
  });
  editor.selectionStart = 0;
  editor.selectionEnd = 3;

  const result = engine.handleReplaceRequest({
    operation: 'replace-current',
    requestId: 4,
    query: 'alpha',
    replacement: 'beta',
    activeMatchOrdinal: 2,
    matchCase: false,
  });

  assert.equal(result.status, 'replaced');
  assert.equal(editor.value, 'uno alpha dos beta tres');
  assert.deepEqual(dispatchedEvents, ['input']);
});

test('overwrite whole-value direct fallback dispatches input after text mutation', async () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'old',
    smallUpdateThreshold: 10,
    execCommandBehavior: 'fail',
    disableSetRangeText: true,
  });

  await engine.applyExternalUpdate({
    text: 'tiny',
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(editor.value, 'tiny');
  assert.deepEqual(dispatchedEvents, ['input']);
});

test('append_newline setRangeText fallback dispatches input after text mutation', async () => {
  const { engine, editor, dispatchedEvents } = createHarness({
    initialValue: 'alpha',
    smallUpdateThreshold: 10,
    execCommandBehavior: 'fail',
  });

  await engine.applyExternalUpdate({
    text: 'alpha\nbeta',
    meta: { source: 'main-window', action: 'append_newline' },
  });

  assert.equal(editor.value, 'alpha\nbeta');
  assert.deepEqual(dispatchedEvents, ['input']);
});
