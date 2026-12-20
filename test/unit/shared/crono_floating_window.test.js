'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { loadRendererCrono } = require('../../helpers/renderer_crono_test_harness');

function createFloatingToggle() {
  const attributes = {};
  return {
    checked: false,
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return attributes[name];
    },
  };
}

test('Floating Stopwatch keeps the toggle clear and preserves Main ownership of failed opens', async (t) => {
  const { crono, notifications } = loadRendererCrono(t);
  for (const [result, expected] of [
    [{ ok: false, code: 'TERMINAL_OWNER' }, []],
    [{ ok: false, code: 'SUPERSEDED' }, []],
    [{ ok: false, code: 'OPEN_FAILED' }, ['floating_open_failed']],
    [null, ['floating_open_unconfirmed']],
  ]) {
    const toggleVF = createFloatingToggle();
    toggleVF.checked = true;
    await crono.openFlotante({ electronAPI: { async openFlotanteWindow() { return result; } }, toggleVF });
    assert.equal(toggleVF.checked, false);
    assert.deepEqual(notifications.splice(0).map(([key, { duration }]) => [key, duration]),
      expected.map((key) => [`renderer.main.alerts.${key}`, 'long']));
  }
});

test('Floating Stopwatch open retains the main toggle after Main accepts the window', async (t) => {
  const { crono } = loadRendererCrono(t);
  const { openFlotante } = crono;
  const toggleVF = createFloatingToggle();

  await openFlotante({
    electronAPI: {
      async openFlotanteWindow() {
        return { ok: true };
      },
    },
    toggleVF,
  });

  assert.equal(toggleVF.checked, true);
});

test('Floating Stopwatch discloses close-request failures without making a claim about window closure', async (t) => {
  const { crono, notifications, logs } = loadRendererCrono(t);
  const toggleVF = createFloatingToggle();
  const cases = [
    [undefined, 'floating_window_unavailable'],
    [async () => ({ ok: true }), null],
    [async () => ({ ok: false, code: 'CLOSE_FAILED' }), 'floating_close_failed'],
    [async () => { throw new Error('lost response'); }, 'floating_close_unconfirmed'],
  ];
  for (const [closeFlotanteWindow, expected] of cases) {
    toggleVF.checked = true;
    await crono.closeFlotante({ electronAPI: { closeFlotanteWindow }, toggleVF });
    assert.equal(toggleVF.checked, false);
    assert.deepEqual(notifications.splice(0).map(([key, { duration }]) => [key, duration]),
      expected ? [[`renderer.main.alerts.${expected}`, 'long']] : []);
  }
  assert.ok(logs.some(({ level, args }) => level === 'error' && args[2]?.message === 'lost response'));
});

test('Floating Stopwatch uses the owning guard and leaves state acquisition to broadcasts', async (t) => {
  const { crono, notifications, logs } = loadRendererCrono(t);
  const toggleVF = createFloatingToggle();
  let denial;
  await crono.closeFlotante({
    electronAPI: { async closeFlotanteWindow() { return { ok: false, code: 'BLOCKED', reason: 'processing_mode' }; } },
    toggleVF,
    onWindowRequestBlocked(...args) { denial = args; return true; },
  });
  assert.equal(toggleVF.checked, false);
  assert.deepEqual(denial, ['flotante-close', 'processing_mode']);
  const logCount = logs.length;
  await crono.openFlotante({
    electronAPI: {
      async openFlotanteWindow() { return { ok: true }; },
    },
    toggleVF,
  });
  assert.equal(toggleVF.checked, true);
  assert.deepEqual(notifications, []);
  assert.equal(logs.length, logCount);
});
