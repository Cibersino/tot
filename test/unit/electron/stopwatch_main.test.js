'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createController } = require('../../../electron/stopwatch_main');
const { createStopwatchTimeUtils } = require('../../../public/js/lib/stopwatch_time_core');

test('stopwatch state, broadcasts and timer follow the production controller lifecycle', (t) => {
  let now = 10000;
  let tick;
  const interval = {};
  let cleared = 0;
  t.mock.method(Date, 'now', () => now);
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
