'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../../../public/js/lib/editor_maximized_layout_core');

function createHarness(stageWidth = 1600) {
  const listeners = new Map();
  const saved = [];
  let preferredWidth = 960;
  let focused = '';
  const element = (id) => ({
    id,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = String(value); },
    focus() { focused = id; },
  });
  const right = element('right');
  const left = element('left');
  const editor = element('editor');
  const description = element('description');
  const layout = { clientWidth: stageWidth };
  const column = {
    get clientWidth() { return Math.min(preferredWidth, Math.max(0, layout.clientWidth - 80)); },
  };
  const state = {
    editorWindowMaximized: true,
    maximizedTextWidthPx: 960,
    editorMarginDrag: null,
    readProgressFramePending: false,
  };
  const windowStub = {
    getLogger: () => ({ warn() {}, warnOnce() {}, error() {} }),
    addEventListener(type, callback) { listeners.set(type, callback); },
    removeEventListener(type, callback) { if (listeners.get(type) === callback) listeners.delete(type); },
    requestAnimationFrame(callback) { callback(); },
  };
  const sandbox = {
    window: windowStub,
    document: {
      body: { classList: { toggle() {}, add() {}, remove() {} } },
      documentElement: { style: { setProperty(_name, value) { preferredWidth = parseInt(value, 10); } } },
    },
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/editor_ui.js'), 'utf8'), sandbox);
  const ui = windowStub.EditorUI.createEditorUI({
    editorAPI: { async setMaximizedTextWidthPx(value) { saved.push(value); return { ok: true }; } },
    DEFAULT_LANG: 'en',
    EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: 960,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: 480,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: 1600,
    EDITOR_MAXIMIZED_GUTTER_MIN_PX: 40,
    editorMaximizedLayoutCore: core,
    rendererI18n: {
      tRenderer: (key) => key,
      resolveUserTextDirection: () => 'ltr',
      getLocaleTag: () => 'en',
    },
    dom: { editorWrap: element('wrap'), editorLayout: layout, editorTextColumn: column,
      editorLeftGutter: left, editorRightGutter: right, editorWidthDescription: description, editor },
    state,
  });
  const key = (keyName, shiftKey = false) => {
    let prevented = false;
    ui.handleEditorMarginKeyDown({ key: keyName, shiftKey, preventDefault() { prevented = true; } });
    return prevented;
  };
  const pointer = (type, clientX) => {
    const callback = listeners.get(type);
    assert.ok(callback, 'pointer handler is registered');
    callback({ pointerId: 1, clientX, type });
  };
  ui.syncEditorMaximizedLayout();
  return { ui, state, right, description, layout, column, saved, key, pointer,
    focused: () => focused, focusEditor: () => editor.focus() };
}

test('keyboard resizing uses visible width, fine steps, limits and reset', async () => {
  const h = createHarness();
  assert.equal(h.right.tabIndex, 0);
  assert.deepEqual(h.right.attributes, { 'aria-valuemin': '480', 'aria-valuemax': '1520', 'aria-valuenow': '960' });
  assert.equal(h.key('ArrowRight'), true);
  h.key('ArrowRight');
  h.key('ArrowLeft', true);
  assert.equal(h.column.clientWidth, 979);
  assert.equal(h.right.attributes['aria-valuenow'], '979');
  h.key('Enter');
  assert.equal(h.column.clientWidth, 960);
  assert.deepEqual(h.saved, [970, 980, 979, 960]);
  h.ui.setLocalEditorWindowMaximized(false);
  assert.equal(h.right.tabIndex, -1);
  assert.equal(h.key('ArrowRight'), false);
  await h.ui.applyEditorTranslations('en');
  assert.equal(h.right.attributes['aria-label'], 'renderer.editor.column_width_name');
  assert.equal(h.description.textContent, 'renderer.editor.column_width_instructions');
});

test('narrow viewport exposes effective visible range and respects its boundaries', () => {
  const h = createHarness(600);
  assert.equal(h.column.clientWidth, 520);
  assert.equal(h.right.attributes['aria-valuemin'], '480');
  assert.equal(h.right.attributes['aria-valuemax'], '520');
  assert.equal(h.right.attributes['aria-valuenow'], '520');
  h.key('ArrowRight');
  assert.deepEqual(h.saved, []);
  h.key('ArrowLeft');
  assert.equal(h.column.clientWidth, 510);
  assert.equal(h.right.attributes['aria-valuenow'], '510');
  h.layout.clientWidth = 500;
  h.ui.syncEditorMaximizedLayout();
  assert.equal(h.right.attributes['aria-valuemin'], '420');
  assert.equal(h.right.attributes['aria-valuemax'], '420');
  assert.equal(h.right.attributes['aria-valuenow'], '420');
  h.key('ArrowLeft');
  assert.deepEqual(h.saved, [510]);
});

test('both pointer gutters focus the same separator and retain drag and cancel behavior', () => {
  const h = createHarness();
  h.focusEditor();
  h.ui.handleEditorMarginPointerDown({ pointerId: 1, clientX: 0, preventDefault() {} }, 'left');
  assert.equal(h.focused(), 'right');
  h.pointer('pointermove', -20);
  assert.equal(h.column.clientWidth, 1000);
  h.pointer('pointerup', -20);
  assert.deepEqual(h.saved, [1000]);
  assert.equal(h.focused(), 'right');
  h.ui.handleEditorMarginPointerDown({ pointerId: 1, clientX: 0, preventDefault() {} }, 'right');
  h.pointer('pointermove', -20);
  assert.equal(h.column.clientWidth, 960);
  h.pointer('pointercancel', -20);
  assert.equal(h.column.clientWidth, 1000);
  assert.equal(h.focused(), 'right');
  assert.deepEqual(h.saved, [1000]);
});
