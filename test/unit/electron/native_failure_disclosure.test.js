'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const nativeFailureDisclosure = require('../../../electron/native_failure_disclosure');
const { resolveDialogText } = require('../../../electron/menu_builder');

function createHarness({ texts = {}, getSelectedLanguage = () => 'en', showMessageBoxSync } = {}) {
  const calls = [];
  const errors = [];
  const warnings = [];
  const languages = [];
  const log = {
    error: (...args) => errors.push(args),
    warn: (...args) => warnings.push(args),
  };
  const show = nativeFailureDisclosure.create({
    dialog: { showMessageBoxSync: showMessageBoxSync || ((...args) => calls.push(args)) },
    menuBuilder: {
      getDialogTexts(language) { languages.push(language); return texts; },
      resolveDialogText,
    },
    getSelectedLanguage,
    isAliveWindow: (win) => !!win && !win.isDestroyed(),
  });
  return { show, log, calls, errors, warnings, languages };
}

test('failure disclosure resolves copy and presents synchronously on its requested parent', () => {
  const events = [];
  const calls = [];
  const harness = createHarness({
    texts: { title: '', ok: ' ' },
    showMessageBoxSync: (...args) => { events.push('dialog'); calls.push(args); },
  });
  const parent = { isDestroyed: () => false };
  events.push('before');
  harness.show({ log: harness.log, titleKey: 'title', messageKey: 'missing', sourceWindow: parent, logContext: 'Fixture' });
  events.push('after');
  assert.deepEqual(events, ['before', 'dialog', 'after']);
  assert.deepEqual(harness.languages, ['en']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], parent);
  assert.deepEqual(calls[0][1], {
    type: 'error', title: '', message: 'missing', buttons: [' '], defaultId: 0, noLink: true,
  });
  assert.deepEqual(harness.warnings, [['Missing dialog translation key (using key path):', 'missing']]);
});

test('failure disclosure preserves required, optional and unparented Electron overloads', () => {
  const harness = createHarness({ texts: { title: 'Title', message: 'Message', ok: 'OK' } });
  const deadWindow = { isDestroyed: () => true };
  const parent = { isDestroyed: () => false };
  const options = { log: harness.log, titleKey: 'title', messageKey: 'message', logContext: 'Fixture' };
  harness.show({ ...options, sourceWindow: deadWindow });
  harness.show({ ...options, sourceWindow: deadWindow, parentMode: 'optional' });
  harness.show({ ...options, sourceWindow: parent, parentMode: 'optional' });
  harness.show({ ...options, sourceWindow: parent, parentMode: 'none', language: ' es ' });
  assert.equal(harness.calls[0][0], deadWindow);
  assert.equal(harness.calls[0].length, 2);
  assert.equal(harness.calls[1].length, 1);
  assert.equal(harness.calls[2][0], parent);
  assert.equal(harness.calls[3].length, 1);
  assert.deepEqual(harness.languages, ['en', 'en', 'en', 'es']);
});

test('acquisition and native-dialog failures are diagnosed without masking resolution errors', () => {
  const acquisitionError = new Error('LANGUAGE_UNAVAILABLE');
  const unavailable = createHarness({ getSelectedLanguage: () => { throw acquisitionError; } });
  unavailable.show({ log: unavailable.log, titleKey: 'title', messageKey: 'message', logContext: 'Fixture' });
  assert.equal(unavailable.calls.length, 0);
  assert.equal(unavailable.errors[0][1], acquisitionError);
  assert.match(unavailable.errors[1][0], /copy unavailable/);

  const dialogError = new Error('DIALOG_FAILED');
  const failed = createHarness({
    texts: { title: 'Title', message: 'Message', ok: 'OK' },
    showMessageBoxSync: () => { throw dialogError; },
  });
  const details = { cause: 'failure' };
  failed.show({ log: failed.log, titleKey: 'title', messageKey: 'message', logContext: 'Fixture', details });
  assert.deepEqual(failed.errors, [['Fixture native dialog failed:', details, dialogError]]);

  const resolutionError = new Error('RESOLUTION_FAILED');
  const badTexts = { get title() { throw resolutionError; } };
  const resolution = createHarness({ texts: badTexts });
  assert.throws(() => resolution.show({ log: resolution.log, titleKey: 'title', messageKey: 'message', logContext: 'Fixture' }), resolutionError);
  assert.equal(resolution.calls.length, 0);
});

test('each disclosure uses its requesting logger for resolution and presentation failures', () => {
  const error = new Error('DIALOG_FAILED');
  const harness = createHarness({
    texts: { title: 'Title', ok: 'OK' },
    showMessageBoxSync: () => { throw error; },
  });
  const otherWarnings = [];
  const otherErrors = [];
  const otherLog = {
    warn: (...args) => otherWarnings.push(args),
    error: (...args) => otherErrors.push(args),
  };
  const options = { titleKey: 'title', messageKey: 'missing', logContext: 'Fixture' };
  harness.show({ ...options, log: harness.log });
  harness.show({ ...options, log: otherLog });
  assert.deepEqual(harness.warnings, [['Missing dialog translation key (using key path):', 'missing']]);
  assert.deepEqual(otherWarnings, harness.warnings);
  assert.deepEqual(harness.errors, [['Fixture native dialog failed:', error]]);
  assert.deepEqual(otherErrors, harness.errors);
});
