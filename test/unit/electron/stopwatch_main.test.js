'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const Log = require('../../../electron/log');
const { createController } = require('../../../electron/stopwatch_main');
const { createStopwatchTimeUtils } = require('../../../public/js/lib/stopwatch_time_core');

test('stopwatch state, broadcasts and timer follow the production controller lifecycle', (t) => {
  let now = 10000;
  let tick;
  const interval = {};
  let cleared = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(global, 'setInterval', (callback, delay) => {
    assert.equal(delay, 1000);
    tick = callback;
    return interval;
  });
  t.mock.method(global, 'clearInterval', (value) => {
    assert.equal(value, interval);
    cleared += 1;
  });

  const broadcasts = [];
  const controller = createController({
    formatStopwatchMs: createStopwatchTimeUtils().formatStopwatchMs,
    onStateChanged: () => broadcasts.push(controller.getState()),
  });

  controller.start();
  controller.start();
  assert.equal(broadcasts.length, 1);
  assert.equal(controller.isRunning(), true);

  now += 1500;
  tick();
  assert.deepEqual(broadcasts[1], { elapsed: 1500, running: true, display: '00:00:01' });

  controller.stop();
  assert.deepEqual(broadcasts[2], { elapsed: 1500, running: false, display: '00:00:01' });
  assert.equal(cleared, 1);

  controller.setElapsed(2900);
  assert.deepEqual(controller.getState(), { elapsed: 2000, running: false, display: '00:00:02' });
  controller.reset();
  assert.deepEqual(controller.getState(), { elapsed: 0, running: false, display: '00:00:00' });
  assert.equal(broadcasts.length, 5);

  controller.start();
  controller.clearBroadcastInterval();
  assert.equal(cleared, 2);
  assert.equal(controller.isRunning(), true);
});

test('elapsed snapshots and stopping read the clock only while running', (t) => {
  let now = 10000;
  let clockReads = 0;
  t.mock.method(performance, 'now', () => { clockReads += 1; return now; });
  t.mock.method(global, 'setInterval', () => ({}));
  t.mock.method(global, 'clearInterval', () => {});
  const controller = createController({ formatStopwatchMs: (ms) => ms, onStateChanged() {} });

  assert.equal(controller.getState().elapsed, 0);
  assert.equal(clockReads, 0);
  controller.start();
  now += 1500;
  assert.equal(controller.getState().elapsed, 1500);
  assert.equal(clockReads, 2);
  now += 500;
  controller.stop();
  assert.equal(clockReads, 3);
  assert.equal(controller.getState().elapsed, 2000);
  assert.equal(clockReads, 3);
});

test('elapsed time uses integer monotonic readings despite wall-clock changes and delayed ticks', (t) => {
  let monotonicNow = 100.8;
  let wallClock = 100000;
  t.mock.method(performance, 'now', () => monotonicNow);
  t.mock.method(Date, 'now', () => wallClock);
  t.mock.method(global, 'setInterval', () => ({}));
  t.mock.method(global, 'clearInterval', () => {});
  const controller = createController({ formatStopwatchMs: (ms) => ms, onStateChanged() {} });

  controller.start();
  wallClock -= 60000;
  monotonicNow = 2600.2;
  assert.equal(controller.getState().elapsed, 2500);
  wallClock += 120000;
  monotonicNow = 3100.9;
  controller.stop();
  assert.equal(controller.getState().elapsed, 3000);

  monotonicNow = 9000.4;
  controller.start();
  monotonicNow = 10000.1;
  controller.stop();
  assert.equal(controller.getState().elapsed, 4000);
});

test('interval cleanup preserves a restart during stop notification', (t) => {
  const interval = {};
  let intervalStarts = 0;
  let intervalClears = 0;
  let restartOnStop = false;
  t.mock.method(performance, 'now', () => 10000);
  t.mock.method(global, 'setInterval', () => { intervalStarts += 1; return interval; });
  t.mock.method(global, 'clearInterval', (value) => {
    assert.equal(value, interval);
    intervalClears += 1;
  });
  const controller = createController({
    formatStopwatchMs: (ms) => ms,
    onStateChanged() {
      if (restartOnStop && !controller.isRunning()) controller.start();
    },
  });

  controller.reset();
  assert.equal(intervalClears, 0);
  controller.start();
  restartOnStop = true;
  controller.stop();
  assert.equal(controller.isRunning(), true);
  assert.equal(intervalStarts, 1);
  assert.equal(intervalClears, 0);
  controller.clearBroadcastInterval();
  assert.equal(intervalClears, 1);
  assert.equal(controller.isRunning(), true);
});

test('periodic notification failures are logged each time and still propagate', (t) => {
  const originalLevel = Log.getLevel();
  Log.setLevel('error');
  t.after(() => Log.setLevel(originalLevel));
  const diagnostics = [];
  t.mock.method(console, 'error', (...args) => diagnostics.push(args));
  t.mock.method(performance, 'now', () => 10000);
  let tick;
  t.mock.method(global, 'setInterval', (callback) => { tick = callback; return {}; });
  t.mock.method(global, 'clearInterval', () => {});
  const failure = new Error('notification failed');
  let fail = false;
  const controller = createController({
    formatStopwatchMs: (ms) => ms,
    onStateChanged() { if (fail) throw failure; },
  });
  controller.start();
  fail = true;
  assert.throws(() => tick(), (error) => error === failure);
  assert.throws(() => tick(), (error) => error === failure);
  assert.equal(controller.isRunning(), true);
  assert.equal(diagnostics.length, 2);
  for (const args of diagnostics) {
    assert.equal(args[0], '[ERROR][stopwatch-main]');
    assert.equal(args[1], 'Periodic stopwatch state notification failed:');
    assert.equal(args[2], failure);
  }
  controller.clearBroadcastInterval();
});

test('stopped transitions keep their state when notification throws and defer interval cleanup', (t) => {
  let now = 10000;
  let tick;
  let intervalClears = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(global, 'setInterval', (callback) => { tick = callback; return {}; });
  t.mock.method(global, 'clearInterval', () => { intervalClears += 1; });

  for (const operation of ['stop', 'reset', 'setElapsed', 'setZero']) {
    const failure = new Error('notification failed');
    let rejectNotification = false;
    const controller = createController({
      formatStopwatchMs: (ms) => ms,
      onStateChanged() { if (rejectNotification) throw failure; },
    });
    if (operation === 'setElapsed' || operation === 'setZero') controller.ensureInterval();
    else controller.start();
    now += 1000;
    rejectNotification = true;
    const clearsBefore = intervalClears;

    assert.throws(() => {
      if (operation === 'setElapsed') controller.setElapsed(2900);
      else if (operation === 'setZero') controller.setElapsed(0);
      else controller[operation]();
    }, (error) => error === failure);
    assert.equal(controller.isRunning(), false, operation);
    assert.equal(controller.getState().elapsed, operation === 'stop' ? 1000 : operation === 'setElapsed' ? 2000 : 0);
    assert.equal(intervalClears, clearsBefore, operation);
    tick();
    assert.equal(intervalClears, clearsBefore + 1, operation);
  }
});

test('setElapsed preserves a synchronous start during input conversion', (t) => {
  let intervalClears = 0;
  t.mock.method(performance, 'now', () => 10000);
  t.mock.method(global, 'setInterval', () => ({}));
  t.mock.method(global, 'clearInterval', () => { intervalClears += 1; });
  const states = [];
  const controller = createController({
    formatStopwatchMs: (ms) => ms,
    onStateChanged: () => states.push(controller.getState()),
  });
  controller.setElapsed({ valueOf() { controller.start(); return 2900; } });

  assert.deepEqual(states, [
    { elapsed: 0, running: true, display: 0 },
    { elapsed: 2000, running: false, display: 2000 },
  ]);
  assert.equal(intervalClears, 1);
});
