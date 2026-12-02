'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id) {
  let textContent = '';

  return {
    id,
    hidden: false,
    disabled: false,
    title: '',
    tabIndex: 0,
    attributes: {},
    textContentWriteCount: 0,
    get textContent() {
      return textContent;
    },
    set textContent(value) {
      textContent = String(value);
      this.textContentWriteCount += 1;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
  };
}

function createHarness({ semanticReady = true } = {}) {
  let nowMs = 0;
  let nextIntervalId = 1;
  let elapsedLabelRenderCount = 0;
  const intervals = new Map();

  const elements = {
    selectorControlsNormal: createElement('selectorControlsNormal'),
    selectorControlsProcessing: createElement('selectorControlsProcessing'),
    textExtractionProcessingLabel: createElement('textExtractionProcessingLabel'),
    textExtractionProcessingFilenameSeparator: createElement('textExtractionProcessingFilenameSeparator'),
    textExtractionProcessingFilename: createElement('textExtractionProcessingFilename'),
    textExtractionProcessingElapsed: createElement('textExtractionProcessingElapsed'),
    btnTextExtractionAbort: createElement('btnTextExtractionAbort'),
  };

  const translations = {
    'renderer.main.processing.text_extraction_placeholder': 'Extracting text...',
    'renderer.main.processing.text_extraction_preparing': 'Preparing extraction route...',
    'renderer.main.processing.text_extraction_cancellation_pending': 'Cancellation requested. Please wait...',
    'renderer.main.processing.text_extraction_waiting_native': 'Extracting text from file...',
    'renderer.main.processing.text_extraction_waiting_ocr': 'Running OCR extraction...',
    'renderer.main.processing.text_extraction_unit_progress': 'Unit {index}/{count}',
    'renderer.main.processing.text_extraction_input_progress': 'File {index}/{count}',
    'renderer.main.processing.text_extraction_route_native': 'Native',
    'renderer.main.processing.text_extraction_route_ocr': 'OCR',
    'renderer.main.processing.current_text_waiting': 'Updating current text...',
    'renderer.main.processing.current_text_recount_waiting': 'Recalculating current-text results...',
    'renderer.main.processing.text_extraction_elapsed': 'Elapsed: ',
    'renderer.main.names.text_extraction_abort': 'Abort extraction',
  };
  const warningEntries = [];

  const sandbox = {
    window: {
      getLogger() {
        return {
          debug() { },
          info() { },
          warn(...args) {
            warningEntries.push({ args });
          },
          warnOnce() { },
          error() { },
        };
      },
      RendererI18n: {
        tRenderer(key) {
          return translations[key] ?? key;
        },
        renderLocalizedLabelWithInvariantValue(container, { labelText, valueText }) {
          elapsedLabelRenderCount += 1;
          container.textContent = `${labelText}${valueText}`;
        },
      },
      setInterval(callback, delayMs) {
        const intervalId = nextIntervalId;
        nextIntervalId += 1;
        intervals.set(intervalId, {
          callback,
          delayMs,
        });
        return intervalId;
      },
      clearInterval(intervalId) {
        intervals.delete(intervalId);
      },
    },
    document: {
      getElementById(id) {
        return elements[id] || null;
      },
    },
    Date: {
      now() {
        return nowMs;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_status_ui.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_status_ui.js' });

  const api = sandbox.window.TextExtractionStatusUi;
  if (!api) {
    throw new Error('TextExtractionStatusUi unavailable in test harness');
  }

  if (semanticReady) api.applyTranslations();

  return {
    api,
    elements,
    setNowMs(value) {
      nowMs = value;
    },
    tickElapsedTimer() {
      const activeIntervals = Array.from(intervals.values());
      assert.equal(activeIntervals.length, 1);
      activeIntervals[0].callback();
    },
    getElapsedTimerCount() {
      return intervals.size;
    },
    getElapsedLabelRenderCount() {
      return elapsedLabelRenderCount;
    },
    getWarningEntries() {
      return [...warningEntries];
    },
    setTranslation(key, value) {
      translations[key] = value;
    },
  };
}

test('abort button applies blank names and later updates', () => {
  const harness = createHarness();
  const button = harness.elements.btnTextExtractionAbort;
  for (const label of ['', '  ', 'Abort']) {
    harness.setTranslation('renderer.main.names.text_extraction_abort', label);
    harness.api.applyTranslations();
    assert.equal(button.getAttribute('aria-label'), label);
    assert.equal(button.getAttribute('data-tot-tooltip'), label);
  }
});

test('translation updates apply the abort control name and visual tooltip explicitly', () => {
  const harness = createHarness();

  harness.api.applyTranslations();

  assert.equal(
    harness.elements.btnTextExtractionAbort.getAttribute('aria-label'),
    'Abort extraction'
  );
  assert.equal(
    harness.elements.btnTextExtractionAbort.getAttribute('data-tot-tooltip'),
    'Abort extraction'
  );
  assert.equal(harness.elements.btnTextExtractionAbort.title, '');
});

test('authoritative processing state is retained before semantics and published after translation establishment', () => {
  const harness = createHarness({ semanticReady: false });

  harness.api.beginPrepare({ filePath: 'C:\\docs\\queued.pdf' });
  assert.equal(harness.elements.textExtractionProcessingLabel.textContent, '');

  harness.api.applyTranslations();
  assert.equal(harness.elements.selectorControlsProcessing.hidden, false);
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, 'queued.pdf');
});

test('terminal unavailability retains later authoritative state while fencing status publication and elapsed work', () => {
  const harness = createHarness();
  harness.setNowMs(1000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 1,
    sinceEpochMs: 1000,
    selectedRoute: 'native',
  }, { source: 'before_terminal' });
  const labelBeforeTerminal = harness.elements.textExtractionProcessingLabel.textContent;

  harness.api.setTerminalUnavailable();
  harness.api.applyProcessingModeState({
    active: false,
    lockId: 1,
    sinceEpochMs: null,
  }, { source: 'after_terminal' });

  assert.equal(harness.api.isProcessingModeActive(), false);
  assert.equal(harness.elements.textExtractionProcessingLabel.textContent, labelBeforeTerminal);
  assert.throws(() => harness.tickElapsedTimer(), /0 !== 1/);
});

test('prepare state shows row 1 status plus filename and hides elapsed row', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\quarterly report.pdf',
  });

  assert.equal(harness.elements.selectorControlsNormal.hidden, true);
  assert.equal(harness.elements.selectorControlsProcessing.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'Preparing extraction route...'
  );
  assert.equal(harness.elements.textExtractionProcessingFilenameSeparator.hidden, false);
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingFilename.textContent,
    'quarterly report.pdf'
  );
  assert.equal(
    harness.elements.textExtractionProcessingFilename.getAttribute('data-tot-tooltip'),
    'quarterly report.pdf'
  );
  assert.equal(harness.elements.textExtractionProcessingElapsed.hidden, true);
  assert.equal(harness.elements.btnTextExtractionAbort.hidden, true);
});

test('prepared payload filename refreshes the displayed basename and missing filename hides separator', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\draft-name.pdf',
  });

  assert.equal(
    harness.elements.textExtractionProcessingFilename.textContent,
    'draft-name.pdf'
  );

  harness.api.setPendingExecutionContext({
    routePreference: 'native',
    preparation: {
      preparedPayload: {
        fileInfo: {
          fileName: 'C:\\docs\\report-final.pdf',
        },
      },
    },
  });

  assert.equal(harness.elements.textExtractionProcessingFilenameSeparator.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingFilename.textContent,
    'report-final.pdf'
  );

  harness.api.endPrepare();
  harness.api.clearPendingExecutionContext();
  harness.api.beginPrepare({});

  assert.equal(harness.elements.textExtractionProcessingFilenameSeparator.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, '');
});

test('execution state shows route-aware row 1 and elapsed-only row 2', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\scan.png',
  });
  harness.api.endPrepare();
  harness.api.setPendingExecutionContext({
    routePreference: 'ocr',
    fileName: 'scan.png',
  });
  harness.setNowMs(1000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 7,
    sinceEpochMs: 1000,
  }, { source: 'test' });

  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'Running OCR extraction...'
  );
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, 'scan.png');
  assert.equal(harness.elements.textExtractionProcessingElapsed.hidden, false);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:00');
  assert.equal(harness.elements.btnTextExtractionAbort.hidden, false);
  assert.equal(harness.elements.btnTextExtractionAbort.disabled, false);
});

test('retained route waiting status warns only for visible active processing without route/progress metadata', () => {
  const ordinaryHarness = createHarness();
  ordinaryHarness.api.beginPrepare();
  ordinaryHarness.api.setPendingExecutionContext({ routePreference: 'ocr' });

  assert.deepEqual(ordinaryHarness.getWarningEntries(), []);

  ordinaryHarness.api.endPrepare();
  ordinaryHarness.setNowMs(1000);
  ordinaryHarness.api.applyProcessingModeState({
    active: true,
    lockId: 3,
    sinceEpochMs: 1000,
    selectedRoute: 'ocr',
  }, { source: 'test' });

  assert.deepEqual(ordinaryHarness.getWarningEntries(), []);

  const retainedMessageHarness = createHarness();
  retainedMessageHarness.api.setPendingExecutionContext({ routePreference: 'ocr' });

  assert.deepEqual(retainedMessageHarness.getWarningEntries(), []);

  retainedMessageHarness.setNowMs(1000);
  retainedMessageHarness.api.applyProcessingModeState({
    active: true,
    lockId: 4,
    sinceEpochMs: 1000,
  }, { source: 'test' });

  const [warningEntry] = retainedMessageHarness.getWarningEntries();
  assert.equal(
    warningEntry.args[0],
    'Active text extraction is using a retained route-specific waiting message because no usable route/progress label is available:'
  );
  assert.equal(warningEntry.args[1].pendingRoute, 'ocr');
  assert.equal(warningEntry.args[1].lockId, 4);
  assert.equal(warningEntry.args[1].selectedRoute, '');
  assert.equal(
    Object.keys(warningEntry.args[1]).sort().join(','),
    'lockId,pendingRoute,selectedRoute'
  );
});

test('batch execution state shows unit and input progress plus processing filename from controller state', () => {
  const harness = createHarness();

  harness.setNowMs(1000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 11,
    sinceEpochMs: 1000,
    unitIndex: 1,
    unitCount: 3,
    inputIndex: 2,
    inputCount: 4,
    selectedRoute: 'ocr',
    processingInputFileName: 'source_pages_01_03.pdf',
    processingInputSource: 'generated_pdf_subset',
  }, { source: 'test_batch' });

  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'Unit 1/3 · File 2/4 · OCR'
  );
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingFilename.textContent,
    'source_pages_01_03.pdf'
  );
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:00');
});

test('explicit fileName path-like input is constrained to basename before display', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    fileName: '  /tmp/nested/folder/mixed-name.docx  ',
  });

  assert.equal(
    harness.elements.textExtractionProcessingFilename.textContent,
    'mixed-name.docx'
  );
  assert.equal(
    harness.elements.textExtractionProcessingFilename.getAttribute('data-tot-tooltip'),
    'mixed-name.docx'
  );
});

test('elapsed rendering skips equivalent content and refreshes changed translations', () => {
  const harness = createHarness();
  harness.setNowMs(1000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 1,
    sinceEpochMs: 1000,
  }, { source: 'test' });

  assert.equal(harness.getElapsedLabelRenderCount(), 1);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:00');

  harness.setNowMs(1250);
  harness.tickElapsedTimer();

  assert.equal(harness.getElapsedLabelRenderCount(), 1);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:00');

  harness.setNowMs(2000);
  harness.tickElapsedTimer();

  assert.equal(harness.getElapsedLabelRenderCount(), 2);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:01');

  harness.setTranslation('renderer.main.processing.text_extraction_elapsed', 'Time: ');
  harness.api.applyTranslations();

  assert.equal(harness.getElapsedLabelRenderCount(), 3);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Time: 00:01');
});

test('abort finalization keeps the processing shell visible with frozen elapsed time', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\cancel-me.pdf',
  });
  harness.api.endPrepare();
  harness.api.setPendingExecutionContext({
    routePreference: 'ocr',
    fileName: 'cancel-me.pdf',
  });
  harness.setNowMs(5000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 2,
    sinceEpochMs: 2000,
    processingInputFileName: 'cancel-me.pdf',
  }, { source: 'test' });
  harness.api.beginAbortFinalization();
  harness.api.applyProcessingModeState({
    active: false,
    lockId: 2,
    sinceEpochMs: null,
  }, { source: 'test_abort' });

  assert.equal(harness.api.isAbortFinalizationActive(), true);
  assert.equal(harness.elements.selectorControlsProcessing.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'Cancellation requested. Please wait...'
  );
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, false);
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, 'cancel-me.pdf');
  assert.equal(harness.elements.textExtractionProcessingElapsed.hidden, false);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, 'Elapsed: 00:03');
  assert.equal(harness.elements.btnTextExtractionAbort.hidden, true);
  assert.equal(harness.elements.btnTextExtractionAbort.disabled, true);

  harness.api.endAbortFinalization();

  assert.equal(harness.api.isAbortFinalizationActive(), false);
  assert.equal(harness.elements.selectorControlsProcessing.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, true);
});

test('standalone full refresh pending reuses the current-text processing shell without an elapsed row', () => {
  const harness = createHarness();

  harness.setNowMs(5000);
  harness.api.applyStandaloneFullRefreshPendingState({
    active: true,
    ownerSequence: 3,
    sinceEpochMs: 2000,
    reason: 'mode toggle',
  }, { source: 'test' });

  assert.equal(harness.api.isCurrentTextAreaPendingActive(), true);
  assert.equal(harness.elements.selectorControlsNormal.hidden, true);
  assert.equal(harness.elements.selectorControlsProcessing.hidden, false);
  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'Recalculating current-text results...'
  );
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingElapsed.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingElapsed.textContent, '');
  assert.equal(harness.elements.btnTextExtractionAbort.hidden, true);

  harness.api.applyStandaloneFullRefreshPendingState({
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
  }, { source: 'test_complete' });

  assert.equal(harness.api.isCurrentTextAreaPendingActive(), false);
  assert.equal(harness.elements.selectorControlsProcessing.hidden, true);
});

test('only extraction processing owns the periodic elapsed timer', () => {
  const harness = createHarness();
  harness.setNowMs(5000);

  harness.api.applyCurrentTextProcessingState({
    active: true,
    requestId: 3,
    sinceEpochMs: 2000,
    source: 'main-window',
    action: 'overwrite',
  }, { source: 'test_current_text' });
  assert.equal(harness.getElapsedTimerCount(), 0);

  harness.api.applyStandaloneFullRefreshPendingState({
    active: true,
    ownerSequence: 4,
    sinceEpochMs: 2000,
    reason: 'mode toggle',
  }, { source: 'test_standalone' });
  assert.equal(harness.getElapsedTimerCount(), 0);

  harness.api.applyProcessingModeState({
    active: true,
    lockId: 5,
    sinceEpochMs: 2000,
    selectedRoute: 'ocr',
  }, { source: 'test_extraction' });
  assert.equal(harness.getElapsedTimerCount(), 1);

  harness.api.applyCurrentTextProcessingState({
    active: false,
    requestId: 0,
    sinceEpochMs: null,
  }, { source: 'test_current_text_complete' });
  harness.api.applyStandaloneFullRefreshPendingState({
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
  }, { source: 'test_standalone_complete' });
  assert.equal(harness.getElapsedTimerCount(), 1);

  harness.api.applyProcessingModeState({
    active: false,
    lockId: 5,
    sinceEpochMs: null,
  }, { source: 'test_extraction_complete' });
  assert.equal(harness.getElapsedTimerCount(), 0);
});

test('broader processing owner stays visible while standalone full refresh pending is also active', () => {
  const harness = createHarness();

  harness.setNowMs(1000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 9,
    sinceEpochMs: 1000,
    selectedRoute: 'ocr',
  }, { source: 'test_processing' });
  harness.api.applyStandaloneFullRefreshPendingState({
    active: true,
    ownerSequence: 4,
    sinceEpochMs: 1000,
    reason: 'mode toggle',
  }, { source: 'test_pending' });

  assert.equal(
    harness.elements.textExtractionProcessingLabel.textContent,
    'OCR'
  );
  assert.equal(harness.elements.btnTextExtractionAbort.hidden, false);
});

test('terminal states clear filename context and hide the bar', () => {
  const harness = createHarness();

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\failure.pdf',
  });
  harness.api.endPrepare();
  harness.api.clearPendingExecutionContext();

  assert.equal(harness.elements.selectorControlsProcessing.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, '');

  harness.api.beginPrepare({
    filePath: 'C:\\docs\\success.pdf',
  });
  harness.api.endPrepare();
  harness.api.setPendingExecutionContext({
    routePreference: 'native',
    fileName: 'success.pdf',
  });
  harness.setNowMs(5000);
  harness.api.applyProcessingModeState({
    active: true,
    lockId: 9,
    sinceEpochMs: 2000,
  }, { source: 'test' });
  harness.api.applyProcessingModeState({
    active: false,
    lockId: 9,
    sinceEpochMs: null,
  }, { source: 'test_complete' });

  assert.equal(harness.elements.selectorControlsProcessing.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.hidden, true);
  assert.equal(harness.elements.textExtractionProcessingFilename.textContent, '');
  assert.equal(harness.elements.textExtractionProcessingElapsed.hidden, true);
});
