'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
}

function createElement(id) {
  const listeners = new Map();
  const attributes = {};
  const classes = new Set();

  return {
    id,
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    focusCount: 0,
    selectCount: 0,
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) {
        listeners.set(type, []);
      }
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((candidate) => candidate !== handler));
    },
    dispatch(type, event = {}) {
      const handlers = listeners.get(type) || [];
      handlers.forEach((handler) => handler(event));
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    focus() {
      this.focusCount += 1;
    },
    blur() {
      this.dispatch('blur');
    },
    select() {
      this.selectCount += 1;
    },
  };
}

function createHarness({ missingElementIds = [] } = {}) {
  const registeredPromptNames = [];
  const notifiedKeys = [];
  const elements = {
    textExtractionApplyModal: createElement('textExtractionApplyModal'),
    textExtractionApplyModalBackdrop: createElement('textExtractionApplyModalBackdrop'),
    textExtractionApplyModalTitle: createElement('textExtractionApplyModalTitle'),
    textExtractionApplyModalMessage: createElement('textExtractionApplyModalMessage'),
    textExtractionApplyModalElapsed: createElement('textExtractionApplyModalElapsed'),
    textExtractionApplyModalSavedPdf: createElement('textExtractionApplyModalSavedPdf'),
    textExtractionApplyModalSavedPdfMessage: createElement('textExtractionApplyModalSavedPdfMessage'),
    textExtractionApplyModalSavedPdfFile: createElement('textExtractionApplyModalSavedPdfFile'),
    textExtractionApplyModalRevealSavedPdf: createElement('textExtractionApplyModalRevealSavedPdf'),
    textExtractionApplyModalRepeatLabel: createElement('textExtractionApplyModalRepeatLabel'),
    textExtractionApplyModalRepeatInput: createElement('textExtractionApplyModalRepeatInput'),
    textExtractionApplyModalOverwrite: createElement('textExtractionApplyModalOverwrite'),
    textExtractionApplyModalAppend: createElement('textExtractionApplyModalAppend'),
    textExtractionApplyModalCancel: createElement('textExtractionApplyModalCancel'),
    textExtractionApplyModalClose: createElement('textExtractionApplyModalClose'),
  };
  missingElementIds.forEach((id) => {
    delete elements[id];
  });

  const windowListeners = new Map();
  const translations = {
    'renderer.text_extraction.apply_modal.title': 'Apply extracted text',
    'renderer.text_extraction.apply_modal.message': 'Choose how to apply the extracted text.',
    'renderer.text_extraction.apply_modal.no_text_message': 'Extraction completed successfully, but no text was obtained to apply.',
    'renderer.text_extraction.apply_modal.elapsed': 'Elapsed: ',
    'renderer.text_extraction.apply_modal.repeat_label': 'Repeat count',
    'renderer.text_extraction.apply_modal.overwrite_button': 'Overwrite',
    'renderer.text_extraction.apply_modal.append_button': 'Append',
    'renderer.text_extraction.apply_modal.cancel_button': 'Cancel',
    'renderer.text_extraction.apply_modal.close_aria': 'Close apply modal',
    'renderer.text_extraction.apply_modal.saved_pdf_message': 'A generated PDF was retained.',
    'renderer.text_extraction.apply_modal.saved_pdf_label': 'Generated PDF: ',
    'renderer.text_extraction.apply_modal.reveal_saved_pdf_button': 'Reveal generated PDF',
    'renderer.text_extraction.alerts.generated_pdf_reveal_failed': 'Reveal failed',
  };

  const sandbox = {
    window: {
      Notify: {
        activateModalFocus(_modal, { initialFocus }) {
          initialFocus.focus();
        },
        deactivateModalFocus() {},
        toast(key, { duration }) {
          notifiedKeys.push([key, duration]);
        },
        registerCustomPrompt(name, handler) {
          registeredPromptNames.push(name);
          this[name] = handler;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return translations[key] || key;
        },
        renderLocalizedLabelWithInvariantValue(element, { labelText, valueText }) {
          element.textContent = `${labelText}${valueText}`;
        },
      },
      TextApplyCanonical: {
        normalizeRepeat(rawValue, { maxRepeat } = {}) {
          const numeric = Number(rawValue);
          if (!Number.isInteger(numeric) || numeric < 1) return 1;
          return Math.min(numeric, Number(maxRepeat) || 1);
        },
      },
      TextExtractionEntry: { isTerminationAttempt: () => false },
      getLogger() {
        return {
          debug() {},
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
        };
      },
      addEventListener(type, handler) {
        if (!windowListeners.has(type)) {
          windowListeners.set(type, []);
        }
        windowListeners.get(type).push(handler);
      },
      removeEventListener(type, handler) {
        if (!windowListeners.has(type)) return;
        windowListeners.set(type, windowListeners.get(type).filter((candidate) => candidate !== handler));
      },
    },
    document: {
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_apply_modal.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_apply_modal.js' });

  return {
    elements,
    notifiedKeys,
    translations,
    applyTranslations: sandbox.window.TextExtractionApplyModal.applyTranslations,
    getRegisteredPromptNames() {
      return registeredPromptNames.slice();
    },
    prompt: sandbox.window.Notify.promptTextExtractionApplyChoice,
  };
}

test('apply modal registers its public prompt through window.Notify.registerCustomPrompt', () => {
  const harness = createHarness();

  assert.deepEqual(harness.getRegisteredPromptNames(), [
    'promptTextExtractionApplyChoice',
  ]);
  assert.equal(typeof harness.prompt, 'function');
});

test('apply modal rejects when required DOM is unavailable', async () => {
  const harness = createHarness({
    missingElementIds: ['textExtractionApplyModalClose'],
  });

  await assert.rejects(harness.prompt(), /Apply modal DOM elements missing/);
});

test('apply modal renders retained PDF details, normalizes repeat count, and resolves overwrite choice', async () => {
  const harness = createHarness();
  let revealCount = 0;

  const promptPromise = harness.prompt({
    elapsedValueText: '00:42',
    defaultRepeat: 3,
    maxRepeat: 5,
    retainedGeneratedPdf: { fileName: 'output.pdf' },
    async onRevealGeneratedPdf() {
      revealCount += 1;
    },
  });

  assert.equal(harness.elements.textExtractionApplyModal.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionApplyModalTitle.textContent, 'Apply extracted text');
  assert.equal(harness.elements.textExtractionApplyModalElapsed.textContent, 'Elapsed: 00:42');
  assert.equal(harness.elements.textExtractionApplyModalSavedPdf.hidden, false);
  assert.equal(harness.elements.textExtractionApplyModalSavedPdfFile.textContent, 'Generated PDF: output.pdf');
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.hidden, false);
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.disabled, false);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.value, '3');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.focusCount, 0);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.selectCount, 0);
  assert.equal(harness.elements.textExtractionApplyModalOverwrite.focusCount, 1);

  harness.elements.textExtractionApplyModalRepeatInput.value = '9';
  harness.elements.textExtractionApplyModalRepeatInput.dispatch('input');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.classList.contains('is-invalid'), true);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.getAttribute('aria-invalid'), 'true');
  harness.elements.textExtractionApplyModalRepeatInput.dispatch('blur');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.value, '5');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.classList.contains('is-invalid'), false);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.getAttribute('aria-invalid'), 'false');

  let prevented = false;
  harness.elements.textExtractionApplyModalRepeatInput.value = '0';
  harness.elements.textExtractionApplyModalRepeatInput.dispatch('input');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.classList.contains('is-invalid'), true);
  harness.elements.textExtractionApplyModalRepeatInput.dispatch('keydown', {
    key: 'Enter',
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.value, '1');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.classList.contains('is-invalid'), false);

  harness.elements.textExtractionApplyModalRevealSavedPdf.dispatch('click');
  await flushMicrotasks();
  assert.equal(revealCount, 1);

  harness.elements.textExtractionApplyModalOverwrite.dispatch('click');
  const result = await promptPromise;

  assert.deepEqual(
    JSON.parse(JSON.stringify(result)),
    { mode: 'overwrite', repetitions: 1 }
  );
});

test('apply modal presents retained PDF details when no reveal action is supplied', async () => {
  const harness = createHarness();

  const promptPromise = harness.prompt({
    retainedGeneratedPdf: { fileName: 'output.pdf' },
  });

  assert.equal(harness.elements.textExtractionApplyModalSavedPdf.hidden, false);
  assert.equal(harness.elements.textExtractionApplyModalSavedPdfMessage.textContent, 'A generated PDF was retained.');
  assert.equal(harness.elements.textExtractionApplyModalSavedPdfFile.textContent, 'Generated PDF: output.pdf');
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.hidden, true);
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.disabled, true);

  harness.elements.textExtractionApplyModalCancel.dispatch('click');
  assert.equal(await promptPromise, null);
});

test('apply modal keeps the retained PDF reveal action available and reports its failures', async () => {
  const harness = createHarness();

  const promptPromise = harness.prompt({
    retainedGeneratedPdf: { fileName: 'output.pdf' },
    async onRevealGeneratedPdf() {
      throw new Error('reveal failed');
    },
  });

  assert.equal(harness.elements.textExtractionApplyModalSavedPdf.hidden, false);
  assert.equal(harness.elements.textExtractionApplyModalSavedPdfFile.textContent, 'Generated PDF: output.pdf');
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.hidden, false);
  assert.equal(harness.elements.textExtractionApplyModalRevealSavedPdf.disabled, false);

  harness.elements.textExtractionApplyModalRevealSavedPdf.dispatch('click');
  await flushMicrotasks();

  assert.deepEqual(harness.notifiedKeys, [
    ['renderer.text_extraction.alerts.generated_pdf_reveal_failed', 'long'],
  ]);

  harness.elements.textExtractionApplyModalCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('apply modal renders no-text state without allowing application and restores applicable controls', async () => {
  const harness = createHarness();
  let revealCount = 0;

  const noTextPrompt = harness.prompt({
    textApplicability: 'no_text',
    retainedGeneratedPdf: { fileName: 'output.pdf' },
    async onRevealGeneratedPdf() {
      revealCount += 1;
    },
  });

  assert.equal(harness.elements.textExtractionApplyModalMessage.textContent, 'Extraction completed successfully, but no text was obtained to apply.');
  assert.equal(harness.elements.textExtractionApplyModalMessage.classList.contains('text-extraction-apply-modal-message--no-text'), true);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.disabled, true);
  assert.equal(harness.elements.textExtractionApplyModalOverwrite.disabled, true);
  assert.equal(harness.elements.textExtractionApplyModalAppend.disabled, true);
  assert.equal(harness.elements.textExtractionApplyModalClose.focusCount, 1);

  harness.elements.textExtractionApplyModalOverwrite.dispatch('click');
  assert.equal(harness.elements.textExtractionApplyModal.getAttribute('aria-hidden'), 'false');
  harness.elements.textExtractionApplyModalRevealSavedPdf.dispatch('click');
  await flushMicrotasks();
  assert.equal(revealCount, 1);

  harness.elements.textExtractionApplyModalClose.dispatch('click');
  assert.equal(await noTextPrompt, null);

  const applicablePrompt = harness.prompt();
  assert.equal(harness.elements.textExtractionApplyModalMessage.classList.contains('text-extraction-apply-modal-message--no-text'), false);
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.disabled, false);
  assert.equal(harness.elements.textExtractionApplyModalOverwrite.disabled, false);
  assert.equal(harness.elements.textExtractionApplyModalAppend.disabled, false);
  harness.elements.textExtractionApplyModalCancel.dispatch('click');
  assert.equal(await applicablePrompt, null);
});

test('apply modal refreshes active copy through its canonical render path without resetting prompt state', async () => {
  const harness = createHarness();
  const promptPromise = harness.prompt({
    elapsedValueText: '00:42',
    defaultRepeat: 3,
    maxRepeat: 5,
  });

  harness.elements.textExtractionApplyModalRepeatInput.value = '4';
  harness.translations['renderer.text_extraction.apply_modal.title'] = 'Aplicar texto extraído';
  harness.translations['renderer.text_extraction.apply_modal.repeat_label'] = 'Repeticiones';
  harness.applyTranslations();

  assert.equal(harness.elements.textExtractionApplyModalTitle.textContent, 'Aplicar texto extraído');
  assert.equal(harness.elements.textExtractionApplyModalRepeatLabel.textContent, 'Repeticiones');
  assert.equal(harness.elements.textExtractionApplyModalElapsed.textContent, 'Elapsed: 00:42');
  assert.equal(harness.elements.textExtractionApplyModalRepeatInput.value, '4');

  harness.elements.textExtractionApplyModalCancel.dispatch('click');
  assert.equal(await promptPromise, null);
});
