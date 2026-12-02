'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id) {
  const listeners = new Map();
  const attributes = {};

  return {
    id,
    hidden: false,
    disabled: false,
    checked: false,
    value: '',
    textContent: '',
    title: '',
    focusCount: 0,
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
    removeAttribute(name) {
      delete attributes[name];
    },
    focus() {
      this.focusCount += 1;
    },
  };
}

function createHarness({ missingElementIds = [] } = {}) {
  const registeredPromptNames = [];
  const elements = {
    textExtractionPdfOptionsModal: createElement('textExtractionPdfOptionsModal'),
    textExtractionPdfOptionsModalBackdrop: createElement('textExtractionPdfOptionsModalBackdrop'),
    textExtractionPdfOptionsModalTitle: createElement('textExtractionPdfOptionsModalTitle'),
    textExtractionPdfOptionsModalMessage: createElement('textExtractionPdfOptionsModalMessage'),
    textExtractionPdfOptionsModalFileLabel: createElement('textExtractionPdfOptionsModalFileLabel'),
    textExtractionPdfOptionsModalFileName: createElement('textExtractionPdfOptionsModalFileName'),
    textExtractionPdfOptionsModalTotalPages: createElement('textExtractionPdfOptionsModalTotalPages'),
    textExtractionPdfOptionsModalSelectionLegend: createElement('textExtractionPdfOptionsModalSelectionLegend'),
    textExtractionPdfOptionsModalAllPages: createElement('textExtractionPdfOptionsModalAllPages'),
    textExtractionPdfOptionsModalAllPagesLabel: createElement('textExtractionPdfOptionsModalAllPagesLabel'),
    textExtractionPdfOptionsModalRange: createElement('textExtractionPdfOptionsModalRange'),
    textExtractionPdfOptionsModalRangeLabel: createElement('textExtractionPdfOptionsModalRangeLabel'),
    textExtractionPdfOptionsModalRangeFields: createElement('textExtractionPdfOptionsModalRangeFields'),
    textExtractionPdfOptionsModalFromLabel: createElement('textExtractionPdfOptionsModalFromLabel'),
    textExtractionPdfOptionsModalFromInput: createElement('textExtractionPdfOptionsModalFromInput'),
    textExtractionPdfOptionsModalToLabel: createElement('textExtractionPdfOptionsModalToLabel'),
    textExtractionPdfOptionsModalToInput: createElement('textExtractionPdfOptionsModalToInput'),
    textExtractionPdfOptionsModalSelectedCount: createElement('textExtractionPdfOptionsModalSelectedCount'),
    textExtractionPdfOptionsModalKeepWrap: createElement('textExtractionPdfOptionsModalKeepWrap'),
    textExtractionPdfOptionsModalKeepGeneratedPdf: createElement('textExtractionPdfOptionsModalKeepGeneratedPdf'),
    textExtractionPdfOptionsModalKeepLabel: createElement('textExtractionPdfOptionsModalKeepLabel'),
    textExtractionPdfOptionsModalValidation: createElement('textExtractionPdfOptionsModalValidation'),
    textExtractionPdfOptionsModalContinue: createElement('textExtractionPdfOptionsModalContinue'),
    textExtractionPdfOptionsModalCancel: createElement('textExtractionPdfOptionsModalCancel'),
    textExtractionPdfOptionsModalClose: createElement('textExtractionPdfOptionsModalClose'),
  };
  missingElementIds.forEach((id) => {
    delete elements[id];
  });

  const windowListeners = new Map();
  const translations = {
    'renderer.text_extraction.pdf_options.title': 'PDF options',
    'renderer.text_extraction.pdf_options.message': 'Choose the pages to process.',
    'renderer.text_extraction.pdf_options.file_label': 'File',
    'renderer.text_extraction.pdf_options.total_pages_label': 'Total pages: ',
    'renderer.text_extraction.pdf_options.selection_legend': 'Selection',
    'renderer.text_extraction.pdf_options.all_pages_label': 'All pages',
    'renderer.text_extraction.pdf_options.range_label': 'Page range',
    'renderer.text_extraction.pdf_options.from_page_label': 'From',
    'renderer.text_extraction.pdf_options.to_page_label': 'To',
    'renderer.text_extraction.pdf_options.keep_generated_pdf_label': 'Keep generated PDF',
    'renderer.text_extraction.pdf_options.continue_button': 'Continue',
    'renderer.text_extraction.pdf_options.cancel_button': 'Cancel',
    'renderer.text_extraction.pdf_options.close_aria': 'Close PDF options',
    'renderer.text_extraction.pdf_options.selected_page_count_label': 'Selected pages: ',
    'renderer.text_extraction.pdf_options.invalid_range': 'Enter a valid page range.',
  };

  const sandbox = {
    window: {
      Notify: {
        activateModalFocus(_modal, { initialFocus }) {
          initialFocus.focus();
        },
        deactivateModalFocus() {},
        registerCustomPrompt(name, handler) {
          registeredPromptNames.push(name);
          this[name] = handler;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return Object.prototype.hasOwnProperty.call(translations, key) ? translations[key] : key;
        },
        msgRenderer(key, params = {}) {
          const template = Object.prototype.hasOwnProperty.call(translations, key) ? translations[key] : key;
          return Object.entries(params).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), template);
        },
        renderLocalizedLabelWithInvariantValue(element, { labelText, valueText }) {
          element.textContent = `${labelText}${valueText}`;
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
  const pageSelectionSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_pdf_page_selection_ui_model.js'),
    'utf8'
  );
  vm.runInContext(pageSelectionSource, sandbox, { filename: 'public/js/text_extraction_pdf_page_selection_ui_model.js' });
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_pdf_options_modal.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_pdf_options_modal.js' });

  return {
    elements,
    translations,
    applyTranslations: sandbox.window.TextExtractionPdfOptionsModal.applyTranslations,
    getRegisteredPromptNames() {
      return registeredPromptNames.slice();
    },
    prompt: sandbox.window.Notify.promptTextExtractionPdfOptions,
  };
}

test('PDF options modal registers its public prompt through window.Notify.registerCustomPrompt', () => {
  const harness = createHarness();

  assert.deepEqual(harness.getRegisteredPromptNames(), [
    'promptTextExtractionPdfOptions',
  ]);
  assert.equal(typeof harness.prompt, 'function');
});

test('PDF options modal rejects unavailable DOM and invalid inspection input', async () => {
  const missingDomHarness = createHarness({
    missingElementIds: ['textExtractionPdfOptionsModalClose'],
  });
  await assert.rejects(
    missingDomHarness.prompt({ inspection: { totalPages: 12 } }),
    /PDF options modal DOM elements missing/
  );

  const invalidInspectionHarness = createHarness();
  await assert.rejects(
    invalidInspectionHarness.prompt({ inspection: { totalPages: 0 } }),
    /PDF options modal received invalid totalPages/
  );
});

test('invalid page selection remains exposed when its translated message is empty', async () => {
  const harness = createHarness();
  harness.translations['renderer.text_extraction.pdf_options.invalid_range'] = '';
  const pending = harness.prompt({ inspection: { totalPages: 12 } });
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.hidden, true);
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.getAttribute('aria-hidden'), 'true');
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.hidden, true);
  harness.elements.textExtractionPdfOptionsModalRange.checked = true;
  harness.elements.textExtractionPdfOptionsModalRange.dispatch('change');
  harness.elements.textExtractionPdfOptionsModalFromInput.value = '0';
  harness.elements.textExtractionPdfOptionsModalFromInput.dispatch('input');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.hidden, false);
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.textContent, '');
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.disabled, true);
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.hidden, true);
  harness.elements.textExtractionPdfOptionsModalContinue.dispatch('click');
  assert.equal(harness.elements.textExtractionPdfOptionsModalFromInput.focusCount, 1);
  harness.translations['renderer.text_extraction.pdf_options.invalid_range'] = '   ';
  harness.applyTranslations();
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.hidden, false);
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.textContent, '');
  assert.equal(harness.elements.textExtractionPdfOptionsModalFromInput.value, '0');
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.disabled, true);
  harness.elements.textExtractionPdfOptionsModalRange.checked = false;
  harness.elements.textExtractionPdfOptionsModalAllPages.checked = true;
  harness.elements.textExtractionPdfOptionsModalAllPages.dispatch('change');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.hidden, true);
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.getAttribute('aria-hidden'), 'true');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.textContent, '');
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.disabled, false);
  harness.elements.textExtractionPdfOptionsModalCancel.dispatch('click');
  await pending;
});

test('PDF options modal returns range selection and keep intent through the public prompt', async () => {
  const harness = createHarness();

  const promptPromise = harness.prompt({
    inspection: {
      totalPages: 12,
      fileInfo: {
        fileName: 'book.pdf',
      },
    },
  });

  assert.equal(harness.elements.textExtractionPdfOptionsModal.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionPdfOptionsModalTitle.textContent, 'PDF options');
  assert.equal(harness.elements.textExtractionPdfOptionsModalFileName.textContent, 'book.pdf');
  assert.equal(
    harness.elements.textExtractionPdfOptionsModalFileName.getAttribute('data-tot-tooltip'),
    'book.pdf'
  );
  assert.equal(harness.elements.textExtractionPdfOptionsModalFileName.title, '');
  assert.equal(harness.elements.textExtractionPdfOptionsModalTotalPages.textContent, 'Total pages: 12');
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.focusCount, 1);

  harness.elements.textExtractionPdfOptionsModalRange.checked = true;
  harness.elements.textExtractionPdfOptionsModalRange.dispatch('change');
  harness.elements.textExtractionPdfOptionsModalFromInput.value = '3';
  harness.elements.textExtractionPdfOptionsModalFromInput.dispatch('input');
  harness.elements.textExtractionPdfOptionsModalToInput.value = '5';
  harness.elements.textExtractionPdfOptionsModalToInput.dispatch('input');
  harness.elements.textExtractionPdfOptionsModalKeepGeneratedPdf.checked = true;

  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.textContent, 'Selected pages: 3');
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.hidden, false);
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.textContent, '');
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.hidden, true);
  assert.equal(harness.elements.textExtractionPdfOptionsModalValidation.getAttribute('aria-hidden'), 'true');
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.disabled, false);

  harness.translations['renderer.text_extraction.pdf_options.title'] = 'Opciones de PDF';
  harness.translations['renderer.text_extraction.pdf_options.range_label'] = 'Rango de páginas';
  harness.translations['renderer.text_extraction.pdf_options.selected_page_count_label'] = 'Páginas seleccionadas: ';
  harness.applyTranslations();

  assert.equal(harness.elements.textExtractionPdfOptionsModal.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionPdfOptionsModalTitle.textContent, 'Opciones de PDF');
  assert.equal(harness.elements.textExtractionPdfOptionsModalRangeLabel.textContent, 'Rango de páginas');
  assert.equal(harness.elements.textExtractionPdfOptionsModalFromInput.value, '3');
  assert.equal(harness.elements.textExtractionPdfOptionsModalToInput.value, '5');
  assert.equal(harness.elements.textExtractionPdfOptionsModalKeepGeneratedPdf.checked, true);
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.textContent, 'Páginas seleccionadas: 3');
  harness.translations['renderer.text_extraction.pdf_options.selected_page_count_label'] = '';
  harness.applyTranslations();
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.textContent, '3');
  assert.equal(harness.elements.textExtractionPdfOptionsModalSelectedCount.hidden, false);
  assert.equal(harness.elements.textExtractionPdfOptionsModalContinue.focusCount, 1);

  harness.elements.textExtractionPdfOptionsModalContinue.dispatch('click');
  const result = await promptPromise;

  assert.deepEqual(
    JSON.parse(JSON.stringify(result)),
    {
      pdfPageSelection: {
        mode: 'range',
        fromPage: 3,
        toPage: 5,
        selectedPageCount: 3,
        totalPages: 12,
      },
      generatedPdfArtifactPolicy: {
        mode: 'keep',
      },
    }
  );
});

test('PDF filename tooltip distinguishes missing filenames from supplied strings', async () => {
  const harness = createHarness();
  const fileName = harness.elements.textExtractionPdfOptionsModalFileName;
  for (const [fileInfo, expected] of [
    [{ fileName: 'book.pdf' }, 'book.pdf'],
    [undefined, null],
    [{ fileName: 7 }, null],
    [{ fileName: '' }, ''],
    [{ fileName: '   ' }, '   '],
  ]) {
    const pending = harness.prompt({ inspection: { totalPages: 12, fileInfo } });
    assert.equal(fileName.textContent, expected ?? '');
    assert.equal(fileName.getAttribute('data-tot-tooltip'), expected);
    harness.applyTranslations();
    assert.equal(fileName.getAttribute('data-tot-tooltip'), expected);
    harness.elements.textExtractionPdfOptionsModalCancel.dispatch('click');
    await pending;
  }
});

test('PDF options markup makes the ellipsized technical filename keyboard reachable', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');

  assert.match(
    markup,
    /id="textExtractionPdfOptionsModalFileName"[^>]*tabindex="0"/
  );
});
