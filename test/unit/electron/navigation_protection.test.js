'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

function createHarness() {
  const app = new EventEmitter();
  let exits = 0;
  app.exit = () => { exits += 1; };
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../../electron/navigation_protection.js'), 'utf8');
  const log = { error() {} };
  const require = (id) => {
    assert.equal(id, './log');
    return { get: () => log };
  };
  vm.runInNewContext(source, { module, require });
  module.exports.install({ app });
  return { app, protection: module.exports, getExits: () => exits };
}

test('window creation requires all guards and contains partial installation failures', () => {
  const { app, protection } = createHarness();
  class Window {
    constructor(options) {
      this.destroyed = false;
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = (handler) => {
        if (options.fail) throw new Error('handler installation failed');
        this.openHandler = handler;
      };
      app.emit('browser-window-created', {}, this);
      Window.last = this;
    }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; }
    show() { this.shown = true; }
  }
  const win = protection.createWindow(Window, {});
  assert.equal(win.shown, true);
  for (const eventName of ['will-frame-navigate', 'will-redirect']) {
    let denied = false;
    win.webContents.emit(eventName, { preventDefault() { denied = true; } });
    assert.equal(denied, true);
  }
  assert.equal(win.openHandler().action, 'deny');
  assert.throws(() => protection.createWindow(Window, { fail: true }), /handler installation failed/);
  assert.equal(Window.last.isDestroyed(), true);
  assert.equal(protection.createWindow(Window, {}).isDestroyed(), false);
});

test('missing establishment is rejected and failed containment terminates further construction', () => {
  const { app, protection, getExits } = createHarness();
  const disposalStates = [];
  app.on('window-all-closed', () => disposalStates.push(protection.isDisposingFailedWindow()));
  class Window {
    constructor({ emit, failDestroy }) {
      this.destroyed = false;
      this.failDestroy = failDestroy;
      this.webContents = { on() { throw new Error('installation failed'); } };
      if (emit) app.emit('browser-window-created', {}, this);
      Window.last = this;
    }
    isDestroyed() { return this.destroyed; }
    destroy() {
      if (this.failDestroy) throw new Error('destroy failed');
      this.destroyed = true;
      app.emit('window-all-closed');
    }
  }
  assert.throws(() => protection.createWindow(Window, { emit: false }), /not established/);
  assert.equal(Window.last.destroyed, true);
  assert.deepEqual(disposalStates, [true]);
  assert.equal(protection.isDisposingFailedWindow(), false);
  assert.throws(() => protection.createWindow(Window, { emit: true, failDestroy: true }), /installation failed/);
  assert.ok(getExits() >= 1);
  assert.throws(() => protection.createWindow(Window, {}), /protection unavailable/);
});
