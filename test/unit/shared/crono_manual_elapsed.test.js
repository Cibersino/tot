'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRendererCrono } = require('../../helpers/renderer_crono_test_harness');

function createDisplay() {
  const listeners = new Map();
  return {
    value: '00:00:00',
    classList: { toggle() {} },
    setAttribute() {},
    addEventListener(type, handler) { listeners.set(type, handler); },
    dispatch(type) { listeners.get(type)(); },
  };
}

function createHarness(t, setCronoElapsed) {
  const { crono, notifications } = loadRendererCrono(t);
  const display = createDisplay();
  const wpm = { textContent: '', innerHTML: '' };
  let formats = 0;
  const controller = crono.createController({
    elements: { cronoDisplay: display, realWpmDisplay: wpm },
    electronAPI: setCronoElapsed ? { setCronoElapsed } : {},
    getCurrentCount: () => ({ stats: { palabras: 60 }, inputVersion: 1 }),
    obtenerSeparadoresDeNumeros: () => ({ separadorMiles: ',', separadorDecimal: '.' }),
    formatearNumero(value) { formats += 1; return String(value); },
  });
  controller.bind();
  return { controller, display, wpm, notifications, getFormats: () => formats };
}

async function settle() { await new Promise((resolve) => setImmediate(resolve)); }

test('submitted time waits for authoritative publication before changing display and WPM', async (t) => {
  let resolveRequest;
  const requests = [];
  const harness = createHarness(t, (ms) => {
    requests.push(ms);
    return new Promise((resolve) => { resolveRequest = resolve; });
  });
  harness.controller.handleState({ elapsed: 30000, running: false, display: '00:00:30' });
  await settle();
  const beforeFormats = harness.getFormats();
  const beforeWpm = harness.wpm.textContent;
  harness.display.dispatch('focus');
  harness.display.value = '00:01:00';
  harness.display.dispatch('blur');
  assert.deepEqual(requests, [60000]);
  assert.equal(harness.display.value, '00:00:30');
  assert.equal(harness.wpm.textContent, beforeWpm);
  assert.equal(harness.getFormats(), beforeFormats);
  resolveRequest({ status: 'accepted' });
  await settle();
  assert.equal(harness.display.value, '00:00:30');
  harness.controller.handleState({ elapsed: 60000, running: false, display: '00:01:00' });
  await settle();
  assert.equal(harness.display.value, '00:01:00');
  assert.equal(harness.wpm.textContent, '60 WPM');
});

test('unchanged edit preserves the latest state received during editing', async (t) => {
  let requests = 0;
  const harness = createHarness(t, () => { requests += 1; });
  harness.controller.handleState({ elapsed: 30500, running: false, display: '00:00:30' });
  harness.display.dispatch('focus');
  harness.controller.handleState({ elapsed: 45500, running: false, display: '00:00:45' });
  assert.equal(harness.display.value, '00:00:30');
  harness.display.dispatch('blur');
  assert.equal(harness.display.value, '00:00:45');
  assert.equal(harness.controller.getState().elapsed, 45500);
  assert.equal(requests, 0);
  await settle();
});

test('a late rejection does not overwrite a subsequent edit in progress', async (t) => {
  let resolveRequest;
  const harness = createHarness(t, () => new Promise((resolve) => { resolveRequest = resolve; }));
  harness.controller.handleState({ elapsed: 30000, running: false, display: '00:00:30' });
  harness.display.dispatch('focus');
  harness.display.value = '00:01:00';
  harness.display.dispatch('blur');
  harness.display.dispatch('focus');
  harness.display.value = '00:02:00';
  resolveRequest({ status: 'rejected' });
  await settle();
  assert.equal(harness.display.value, '00:02:00');
  assert.match(harness.notifications[0][0], /crono_edit_rejected/);
});

test('rejected and indeterminate requests disclose distinct outcomes without changing the displayed state', async (t) => {
  for (const [request, key] of [
    [() => Promise.resolve({ status: 'rejected' }), 'crono_edit_rejected'],
    [() => Promise.resolve({ status: 'indeterminate' }), 'crono_edit_indeterminate'],
    [() => Promise.reject(new Error('IPC failed')), 'crono_edit_indeterminate'],
    [null, 'crono_edit_unavailable'],
  ]) {
    const harness = createHarness(t, request);
    harness.controller.handleState({ elapsed: 30000, running: false, display: '00:00:30' });
    harness.display.dispatch('focus');
    harness.display.value = '00:01:00';
    harness.display.dispatch('blur');
    await settle();
    assert.equal(harness.display.value, '00:00:30');
    assert.equal(harness.notifications[0][0], 'renderer.main.alerts.' + key);
    assert.equal(harness.notifications[0][1]?.duration || 'short', key === 'crono_edit_rejected' ? 'short' : 'long');
  }
});

test('invalid manual input is restored without dispatch', (t) => {
  let requests = 0;
  const harness = createHarness(t, () => { requests += 1; });
  for (const value of ['2501922841124:19:55', `${'1'.repeat(309)}:00:00`]) {
    harness.display.dispatch('focus');
    harness.display.value = value;
    harness.display.dispatch('blur');
    assert.equal(harness.display.value, '00:00:00');
  }
  assert.equal(requests, 0);
});
