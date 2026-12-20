'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createHarness({
  activationResult = null,
  isTerminationAttempt = () => false,
} = {}) {
  const notifications = [];
  const toasts = [];
  let activationCallCount = 0;

  const sandbox = {
    window: {
      Notify: {
        alert(key) {
          notifications.push(key);
        },
        toast(key, { duration } = {}) {
          toasts.push([key, duration]);
        },
      },
      getLogger() {
        return {
          debug() {},
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
        };
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_ocr_activation.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_ocr_activation.js' });

  const activation = sandbox.window.TextExtractionOcrActivation;
  activation.configure({
    isTerminationAttempt,
    canPresentDisclosure: () => true,
    ocrConnectionFlow: {
      async startActivationFlow() {
        activationCallCount += 1;
        return activationResult || {
          ok: true,
          state: 'success',
        };
      },
    },
  });

  return {
    activation,
    notifications,
    toasts,
    getActivationCallCount() {
      return activationCallCount;
    },
  };
}

test('Preferences OCR reports a busy modal separately from cancellation', async () => {
  const harness = createHarness({
    activationResult: { ok: false, state: 'unavailable', code: 'modal_busy' },
  });
  const result = await harness.activation.startFromPreferencesMenu();
  assert.equal(result.code, 'modal_busy');
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.toasts, [['renderer.main.alerts.modal_action_blocked', 'long']]);
});

test('Preferences-menu OCR activation notifies success after the shared flow succeeds', async () => {
  const harness = createHarness();

  const result = await harness.activation.startFromPreferencesMenu();

  assert.equal(result.ok, true);
  assert.deepEqual(harness.notifications, [
    'renderer.text_extraction.alerts.ocr.enable_success',
  ]);
  assert.equal(harness.getActivationCallCount(), 1);
});

test('Preferences OCR feedback is suppressed during termination and restored afterward', async () => {
  let terminating = true;
  const harness = createHarness({
    activationResult: { ok: false, state: 'failure', code: 'credentials_missing' },
    isTerminationAttempt: () => terminating,
  });
  await harness.activation.startFromPreferencesMenu();
  assert.deepEqual(harness.notifications, []);
  assert.deepEqual(harness.toasts, []);
  terminating = false;
  await harness.activation.startFromPreferencesMenu();
  assert.deepEqual(harness.toasts, [['renderer.text_extraction.alerts.ocr.setup_missing_credentials', 'long']]);
});

test('Preferences-menu OCR activation stays silent when the disclosure is declined', async () => {
  const harness = createHarness({
    activationResult: {
      ok: false,
      state: 'cancelled',
      code: 'ocr_activation_disclosure_declined',
    },
  });

  const result = await harness.activation.startFromPreferencesMenu();

  assert.equal(result.ok, false);
  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.getActivationCallCount(), 1);
});

test('Preferences-menu OCR activation forwards activation failure alerts from the shared flow', async () => {
  const harness = createHarness({
    activationResult: {
      ok: false,
      state: 'cancelled',
      code: 'ocr_activation_cancelled',
    },
  });

  const result = await harness.activation.startFromPreferencesMenu();

  assert.equal(result.ok, false);
  assert.deepEqual(harness.notifications, [
    'renderer.text_extraction.alerts.ocr.enable_cancelled',
  ]);
  assert.equal(harness.getActivationCallCount(), 1);
});

test('Preferences-menu OCR activation uses setup-specific long toasts for credential failures', async () => {
  for (const reason of ['missing', 'invalid']) {
    const harness = createHarness({
      activationResult: { ok: false, state: 'failure', code: `credentials_${reason}` },
    });
    const result = await harness.activation.startFromPreferencesMenu();
    assert.equal(result.ok, false);
    assert.deepEqual(harness.notifications, []);
    assert.deepEqual(harness.toasts, [[`renderer.text_extraction.alerts.ocr.setup_${reason}_credentials`, 'long']]);
    assert.equal(harness.getActivationCallCount(), 1);
  }
});
