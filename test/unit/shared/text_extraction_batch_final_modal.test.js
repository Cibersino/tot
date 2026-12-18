'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let activeElementRef = null;

function escapeHtml(rawValue) {
  return String(rawValue || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function matchesAttributeSelector(element, selector) {
  const match = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(selector);
  if (!match) return false;
  const [, attributeName, expectedValue] = match;
  const actualValue = element.getAttribute(attributeName);
  if (actualValue === null) return false;
  return expectedValue === undefined || actualValue === expectedValue;
}

function serializeAttributes(element) {
  const attributes = [];
  if (element.id) {
    attributes.push(`id="${escapeHtml(element.id)}"`);
  }
  if (element.className) {
    attributes.push(`class="${escapeHtml(element.className)}"`);
  }
  if (element.type) {
    attributes.push(`type="${escapeHtml(element.type)}"`);
  }
  if (element.name) {
    attributes.push(`name="${escapeHtml(element.name)}"`);
  }
  if (element.value !== '') {
    attributes.push(`value="${escapeHtml(element.value)}"`);
  }
  if (element.checked) {
    attributes.push('checked');
  }
  if (element.selected) {
    attributes.push('selected');
  }
  if (element.disabled) {
    attributes.push('disabled');
  }
  if (element.hidden) {
    attributes.push('hidden');
  }
  Object.entries(element._attributes).forEach(([name, value]) => {
    if (name === 'id' || name === 'class') return;
    attributes.push(`${name}="${escapeHtml(value)}"`);
  });
  return attributes.length ? ` ${attributes.join(' ')}` : '';
}

function serializeNode(element) {
  const tagName = String(element.tagName || 'div').toLowerCase();
  const attributes = serializeAttributes(element);
  const childrenHtml = element._children.map((child) => serializeNode(child)).join('');
  const textHtml = childrenHtml ? '' : escapeHtml(element._textContent);
  if (tagName === 'input') {
    return `<input${attributes}>`;
  }
  return `<${tagName}${attributes}>${childrenHtml || textHtml}</${tagName}>`;
}

function createElement(id, tagName = 'div') {
  let textContent = '';
  let manualInnerHtml = null;
  const listeners = new Map();
  const attributes = {};
  const children = [];

  return {
    id,
    tagName,
    hidden: false,
    disabled: false,
    checked: false,
    selected: false,
    value: '',
    title: '',
    type: '',
    name: '',
    className: '',
    scrollTop: 0,
    parentNode: null,
    _attributes: attributes,
    _children: children,
    _textContent: '',
    get firstChild() {
      return children[0] || null;
    },
    get textContent() {
      if (children.length) {
        return children.map((child) => child.textContent).join('');
      }
      return textContent;
    },
    set textContent(value) {
      textContent = String(value);
      manualInnerHtml = null;
      children.splice(0, children.length);
      this._textContent = textContent;
    },
    get innerHTML() {
      if (manualInnerHtml !== null) {
        return manualInnerHtml;
      }
      if (children.length) {
        return children.map((child) => serializeNode(child)).join('');
      }
      return escapeHtml(textContent);
    },
    set innerHTML(value) {
      manualInnerHtml = String(value);
      textContent = '';
      this._textContent = '';
      children.splice(0, children.length);
    },
    appendChild(child) {
      if (!child) return child;
      manualInnerHtml = null;
      textContent = '';
      this._textContent = '';
      child.parentNode = this;
      children.push(child);
      return child;
    },
    replaceChildren(...nextChildren) {
      manualInnerHtml = null;
      textContent = '';
      this._textContent = '';
      children.splice(0, children.length);
      nextChildren.forEach((child) => {
        if (!child) return;
        child.parentNode = this;
        children.push(child);
      });
    },
    removeChild(child) {
      const index = children.indexOf(child);
      if (index >= 0) {
        children.splice(index, 1);
        child.parentNode = null;
      }
      return child;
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
      return handlers.map((handler) => handler(event));
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
      if (name === 'id') {
        this.id = String(value);
      }
      if (name === 'class') {
        this.className = String(value);
      }
    },
    getAttribute(name) {
      if (name === 'id' && this.id) return this.id;
      if (name === 'class' && this.className) return this.className;
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    closest(selector) {
      let current = this;
      while (current) {
        if (matchesAttributeSelector(current, selector)) {
          return current;
        }
        current = current.parentNode;
      }
      return null;
    },
    contains(node) {
      let current = node;
      while (current) {
        if (current === this) return true;
        current = current.parentNode;
      }
      return false;
    },
    focus() {
      activeElementRef = this;
    },
  };
}

function findDescendantByAttribute(root, attributeName, attributeValue) {
  if (!root || !Array.isArray(root._children)) return null;
  for (const child of root._children) {
    if (child.getAttribute(attributeName) === attributeValue) {
      return child;
    }
    const nested = findDescendantByAttribute(child, attributeName, attributeValue);
    if (nested) return nested;
  }
  return null;
}

function createHarness({ writeClipboard, onToast } = {}) {
  activeElementRef = null;
  const registeredPromptNames = [];
  const modalOpeners = new Map();
  const elements = {
    outsideLauncher: createElement('outsideLauncher', 'button'),
    textExtractionBatchFinalModal: createElement('textExtractionBatchFinalModal'),
    textExtractionBatchFinalModalBackdrop: createElement('textExtractionBatchFinalModalBackdrop'),
    textExtractionBatchFinalModalPanel: createElement('textExtractionBatchFinalModalPanel'),
    textExtractionBatchFinalModalTitle: createElement('textExtractionBatchFinalModalTitle'),
    textExtractionBatchFinalModalSummary: createElement('textExtractionBatchFinalModalSummary'),
    textExtractionBatchFinalModalElapsed: createElement('textExtractionBatchFinalModalElapsed'),
    textExtractionBatchFinalModalBody: createElement('textExtractionBatchFinalModalBody'),
    textExtractionBatchFinalModalCopy: createElement('textExtractionBatchFinalModalCopy', 'button'),
    textExtractionBatchFinalModalOpenSnapshots: createElement('textExtractionBatchFinalModalOpenSnapshots', 'button'),
    textExtractionBatchFinalModalOk: createElement('textExtractionBatchFinalModalOk', 'button'),
    textExtractionBatchFinalModalClose: createElement('textExtractionBatchFinalModalClose', 'button'),
  };

  const windowListeners = new Map();
  const clipboardWrites = [];
  const toasts = [];
  let terminating = false;
  const translations = {
    'renderer.text_extraction.batch_report.title': 'Batch extraction complete',
    'renderer.text_extraction.batch_report.single_file_title': 'Automatic PDF split complete',
    'renderer.text_extraction.batch_report.current_text_has_output': 'Current text was updated.',
    'renderer.text_extraction.batch_report.current_text_unchanged': 'Current text was not changed.',
    'renderer.text_extraction.batch_report.snapshot_load_guidance': 'Created text snapshots can be loaded from the main window with the Load text snapshot button.',
    'renderer.text_extraction.batch_report.elapsed': 'Execution time: ',
    'renderer.text_extraction.batch_report.copy_report': 'Copy report',
    'renderer.text_extraction.batch_report.open_snapshots_folder': 'Open snapshots folder',
    'renderer.text_extraction.batch_report.ok_button': 'OK',
    'renderer.text_extraction.batch_report.close_aria': 'Close final report',
    'renderer.text_extraction.batch_report.reveal_generated_pdf': 'Reveal generated PDF',
    'renderer.text_extraction.batch_report.failed_fallback': 'FAILED',
    'renderer.text_extraction.batch_report.cancelled_fallback': 'cancelled',
    'renderer.text_extraction.batch_report.omitted': 'Omitted',
    'renderer.text_extraction.batch_report.snapshot_not_created': 'Snapshot not created',
    'renderer.text_extraction.batch_report.failed_with_description': 'failed: {description}',
    'renderer.text_extraction.failure_descriptions.native_execution_error': 'native extraction error',
    'renderer.text_extraction.failure_descriptions.ocr_pdf_too_large': 'PDF too large for OCR',
    'renderer.text_extraction.failure_descriptions.ocr_execution_error': 'OCR extraction error',
    'renderer.text_extraction.failure_descriptions.execution_error': 'execution error',
    'renderer.text_extraction.batch_report.snapshot_failed': '(text snapshot creation failed)',
    'renderer.text_extraction.alerts.cleanup_local_warning': 'Local temporary files may remain.',
    'renderer.text_extraction.alerts.cleanup_remote_warning': 'Remote temporary documents may remain.',
    'renderer.text_extraction.batch_report.no_text': 'No text',
    'renderer.text_extraction.batch_report.applied_truncated': 'applied with truncation',
    'renderer.text_extraction.batch_report.payload_too_large': 'too large to apply',
    'renderer.text_extraction.batch_report.text_limit': 'text limit reached',
    'renderer.text_extraction.single_file_heavy.source_file_label': 'Source file:',
    'renderer.text_extraction.alerts.generated_pdf_reveal_failed': 'Reveal failed',
  };

  const sandbox = {
    window: {
      Notify: {
        activateModalFocus(modal, { initialFocus }) {
          modalOpeners.set(modal, activeElementRef);
          initialFocus.focus();
        },
        deactivateModalFocus(modal) {
          const opener = modalOpeners.get(modal);
          modalOpeners.delete(modal);
          if (opener) opener.focus();
        },
        toast(key, { duration = 'short' } = {}) {
          toasts.push([key, duration]);
          onToast?.(key);
        },
        registerCustomPrompt(name, handler) {
          registeredPromptNames.push(name);
          this[name] = handler;
        },
      },
      TextExtractionEntry: { isTerminationAttempt: () => terminating },
      getLogger() {
        return {
          debug() {},
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
        };
      },
      RendererIcons: {
        createIconButton({ iconName, className = '', size = 'md', ariaLabel = '', type = 'button' } = {}) {
          const button = createElement('', 'button');
          button.type = type;
          button.className = className;
          if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
          if (iconName) button.setAttribute('data-tot-icon', iconName);
          if (size) button.setAttribute('data-tot-icon-size', size);
          return button;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return translations[key] ?? key;
        },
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
      get activeElement() {
        return activeElementRef;
      },
      getElementById(id) {
        return elements[id] || null;
      },
      createElement(tagName) {
        return createElement('', tagName);
      },
    },
    navigator: {
      clipboard: {
        async writeText(text) {
          clipboardWrites.push(String(text));
          await writeClipboard?.(text);
        },
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_batch_final_modal.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_batch_final_modal.js' });

  return {
    elements,
    clipboardWrites,
    toasts,
    setTerminating(value) { terminating = value; },
    translations,
    applyTranslations: sandbox.window.TextExtractionBatchFinalModal.applyTranslations,
    getRegisteredPromptNames() {
      return registeredPromptNames.slice();
    },
    getActiveElement() {
      return activeElementRef;
    },
    prompt: sandbox.window.Notify.promptTextExtractionBatchFinalReport,
  };
}

test('batch final modal registers its public prompt through window.Notify.registerCustomPrompt', () => {
  const harness = createHarness();

  assert.deepEqual(harness.getRegisteredPromptNames(), [
    'promptTextExtractionBatchFinalReport',
  ]);
  assert.equal(typeof harness.prompt, 'function');
});

test('batch report preserves an explicitly blank status but omits ordinary success status', async () => {
  const harness = createHarness();
  harness.translations['renderer.text_extraction.batch_report.failed_fallback'] = '';
  const pending = harness.prompt({ report: {
    flowKind: 'batch', hadOutput: false,
    units: [{ unitTitle: 'unit', snapshotResult: { state: 'not_created', text: 'None' }, inputs: [
      { fileName: 'failed.pdf', state: 'failed' },
      { fileName: 'good.pdf', state: 'success' },
    ] }],
  } });
  assert.match(harness.elements.textExtractionBatchFinalModalBody.textContent, /failed\.pdf \(\)/);
  assert.doesNotMatch(harness.elements.textExtractionBatchFinalModalBody.textContent, /good\.pdf \(\)/);
  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.match(harness.clipboardWrites[0], /- failed\.pdf \(\)/);
  assert.doesNotMatch(harness.clipboardWrites[0], /- good\.pdf \(\)/);
  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await pending;
});

test('batch final translation refresh updates copied report text, retains scroll, and falls back from replaced report focus', async () => {
  const harness = createHarness();
  const promptPromise = harness.prompt({
    report: {
      flowKind: 'batch',
      hadOutput: false,
      units: [
        {
          unitTitle: 'unit_1',
          snapshotResult: { state: 'not_created', text: 'Snapshot not created' },
          inputs: [{
            fileName: 'source.pdf',
            state: 'success',
            generatedPdfArtifact: { retainedArtifactPath: 'C:\\tmp\\source.pdf' },
          }],
        },
      ],
    },
  });
  const reportRow = findDescendantByAttribute(
    harness.elements.textExtractionBatchFinalModalBody,
    'data-action',
    'reveal-generated-pdf'
  );
  const unit = harness.elements.textExtractionBatchFinalModalBody._children
    .find((element) => element.className === 'text-extraction-batch-final-unit');
  assert.equal(unit._children[0].tagName, 'h2');
  assert.equal(unit._children[0].textContent, 'unit_1');
  assert.ok(reportRow);
  reportRow.focus();
  harness.elements.textExtractionBatchFinalModalPanel.scrollTop = 146;
  harness.translations['renderer.text_extraction.batch_report.title'] = 'Informe de extracción por lotes';

  harness.applyTranslations();

  assert.equal(harness.elements.textExtractionBatchFinalModalTitle.textContent, 'Informe de extracción por lotes');
  assert.equal(harness.elements.textExtractionBatchFinalModalPanel.scrollTop, 146);
  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchFinalModalClose);
  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.match(harness.clipboardWrites.at(-1), /Informe de extracción por lotes/u);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders report rows with explicit DOM and exposes reveal/copy actions', async () => {
  const harness = createHarness();
  const revealedPaths = [];
  let snapshotsOpened = 0;

  const report = {
    flowKind: 'batch',
    hadOutput: true,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'saved',
          text: '{"unit":"unit_1"}',
        },
        inputs: [
          {
            fileName: 'source_pages_1_4.pdf',
            state: 'success',
            generatedPdfArtifact: {
              retainedArtifactPath: 'C:\\tmp\\source_pages_1_4.pdf',
            },
          },
          {
            fileName: 'heavy.pdf',
            state: 'failed',
            generatedInputs: [
              {
                fileName: 'heavy_pages_1_2.pdf',
                state: 'failed',
                code: 'ocr_input_too_large',
                failureDescriptionKey: 'renderer.text_extraction.failure_descriptions.ocr_pdf_too_large',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\heavy_pages_1_2.pdf',
                },
              },
            ],
          },
        ],
      },
    ],
  };

  harness.elements.outsideLauncher.focus();
  harness.elements.textExtractionBatchFinalModalPanel.scrollTop = 210;
  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
    async onRevealGeneratedPdf(artifactPath) {
      revealedPaths.push(artifactPath);
      return { ok: true };
    },
    async onOpenSnapshotsFolder() {
      snapshotsOpened += 1;
      return { ok: true };
    },
  });

  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchFinalModalClose);
  assert.equal(harness.elements.textExtractionBatchFinalModalPanel.scrollTop, 0);
  assert.match(harness.elements.textExtractionBatchFinalModalBody.innerHTML, /unit_1/);
  assert.match(harness.elements.textExtractionBatchFinalModalSummary.textContent, /Current text was updated\./);
  assert.match(harness.elements.textExtractionBatchFinalModalSummary.textContent, /Load text snapshot button/);
  assert.equal(harness.elements.textExtractionBatchFinalModalElapsed.textContent, 'Execution time: 00:42');
  assert.equal(harness.elements.textExtractionBatchFinalModalElapsed.hidden, false);
  assert.match(harness.elements.textExtractionBatchFinalModalBody.innerHTML, /source_pages_1_4\.pdf/);
  assert.match(harness.elements.textExtractionBatchFinalModalBody.innerHTML, /heavy\.pdf/);
  assert.match(
    harness.elements.textExtractionBatchFinalModalBody.textContent,
    /heavy_pages_1_2\.pdf \(failed: PDF too large for OCR\)/
  );
  assert.ok(
    harness.elements.textExtractionBatchFinalModalBody.innerHTML.indexOf('heavy.pdf')
      < harness.elements.textExtractionBatchFinalModalBody.innerHTML.indexOf('heavy_pages_1_2.pdf')
  );
  const sourceRevealButton = findDescendantByAttribute(
    harness.elements.textExtractionBatchFinalModalBody,
    'data-artifact-path',
    'C:\\tmp\\source_pages_1_4.pdf'
  );
  const heavyChildRevealButton = findDescendantByAttribute(
    harness.elements.textExtractionBatchFinalModalBody,
    'data-artifact-path',
    'C:\\tmp\\heavy_pages_1_2.pdf'
  );
  assert.ok(sourceRevealButton);
  assert.ok(heavyChildRevealButton);
  assert.equal(sourceRevealButton.getAttribute('data-tot-icon'), 'open-target');
  assert.equal(sourceRevealButton.getAttribute('aria-label'), 'Reveal generated PDF');
  assert.equal(sourceRevealButton.getAttribute('data-tot-tooltip'), 'Reveal generated PDF');
  assert.equal(sourceRevealButton.title, '');
  assert.match(sourceRevealButton.className, /btn-standard--square-half/);
  assert.equal(
    findDescendantByAttribute(
      harness.elements.textExtractionBatchFinalModalBody,
      'data-artifact-path',
      'C:\\tmp\\heavy.pdf'
    ),
    null
  );
  harness.elements.textExtractionBatchFinalModalBody.dispatch('click', { target: sourceRevealButton });
  harness.elements.textExtractionBatchFinalModalBody.dispatch('click', { target: heavyChildRevealButton });
  await Promise.resolve();
  assert.deepEqual(revealedPaths, ['C:\\tmp\\source_pages_1_4.pdf', 'C:\\tmp\\heavy_pages_1_2.pdf']);

  await Promise.all(harness.elements.textExtractionBatchFinalModalCopy.dispatch('click'));
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /Batch extraction complete/);
  assert.match(harness.clipboardWrites[0], /Execution time: 00:42/);
  assert.match(harness.clipboardWrites[0], /- heavy\.pdf \(FAILED\)/);
  assert.match(harness.clipboardWrites[0], /  - heavy_pages_1_2\.pdf \(failed: PDF too large for OCR\)/);
  assert.doesNotMatch(harness.clipboardWrites[0], /\n- heavy_pages_1_2\.pdf/);
  assert.match(harness.clipboardWrites[0], /heavy_pages_1_2\.pdf \(failed: PDF too large for OCR\)/);

  harness.elements.textExtractionBatchFinalModalOpenSnapshots.dispatch('click');
  await Promise.resolve();
  assert.equal(snapshotsOpened, 1);
  assert.deepEqual(harness.toasts, [['renderer.text_extraction.alerts.batch_report_copied', 'short']]);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
  assert.equal(harness.getActiveElement(), harness.elements.outsideLauncher);
});

test('batch report gives one notice for each failed action and leaves the report open', async () => {
  const harness = createHarness({ writeClipboard() { throw new Error('clipboard unavailable'); } });
  const prompt = harness.prompt({ report: { units: [] } });
  await Promise.all(harness.elements.textExtractionBatchFinalModalCopy.dispatch('click'));
  await Promise.all(harness.elements.textExtractionBatchFinalModalOpenSnapshots.dispatch('click'));
  assert.deepEqual(harness.toasts, [
    ['renderer.text_extraction.alerts.batch_report_copy_failed', 'long'],
    ['renderer.text_extraction.alerts.batch_snapshot_folder_failed', 'long'],
  ]);
  assert.equal(harness.elements.textExtractionBatchFinalModal.getAttribute('aria-hidden'), 'false');
  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await prompt;
});

test('late report resource failure checks current termination after ordinary dismissal', async () => {
  for (const terminatingAtResponse of [true, false]) {
    const harness = createHarness();
    let finishRequest;
    const prompt = harness.prompt({
      report: { units: [] },
      onOpenSnapshotsFolder: () => new Promise((resolve) => { finishRequest = resolve; }),
    });
    const [request] = harness.elements.textExtractionBatchFinalModalOpenSnapshots.dispatch('click');
    harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
    await prompt;

    harness.setTerminating(true);
    if (!terminatingAtResponse) harness.setTerminating(false);
    finishRequest({ ok: false, code: 'READ_FAILED' });
    await request;
    assert.deepEqual(harness.toasts, terminatingAtResponse
      ? [] : [['renderer.text_extraction.alerts.batch_snapshot_folder_failed', 'long']]);
  }
});

test('a report resource notice failure does not trigger another notice or another request', async () => {
  const harness = createHarness({ onToast() { throw new Error('message resolution failed'); } });
  let requests = 0;
  const prompt = harness.prompt({
    report: { units: [] },
    onOpenSnapshotsFolder() {
      requests += 1;
      throw new Error('open failed');
    },
  });
  const [request] = harness.elements.textExtractionBatchFinalModalOpenSnapshots.dispatch('click');
  await assert.rejects(request, /message resolution failed/);
  assert.equal(requests, 1);
  assert.deepEqual(harness.toasts, [['renderer.text_extraction.alerts.batch_snapshot_folder_failed', 'long']]);
  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await prompt;
});

test('batch final modal renders ordinary selected-page PDF rows with the range suffix in UI and copied text', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'batch',
    hadOutput: true,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'source.pdf',
            displayName: 'source.pdf (\u206612-18\u2069)',
            state: 'success',
            generatedPdfArtifact: {
              retainedArtifactPath: 'C:\\tmp\\source_pages_12_18.pdf',
            },
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  assert.match(
    harness.elements.textExtractionBatchFinalModalBody.textContent,
    /source\.pdf \(\u206612-18\u2069\)/
  );

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- source\.pdf \(\u206612-18\u2069\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders ordinary failed, cancelled, and omitted rows consistently in UI and copied text', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'batch',
    hadOutput: false,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'failed.pdf',
            state: 'failed',
            code: 'native_extraction_failed',
            failureDescriptionKey: 'renderer.text_extraction.failure_descriptions.native_execution_error',
          },
          {
            fileName: 'cancelled.pdf',
            state: 'cancelled',
            code: 'aborted_by_user',
          },
          {
            fileName: 'omitted.pdf',
            state: 'omitted',
            code: 'omitted',
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedBody = harness.elements.textExtractionBatchFinalModalBody;
  const renderedHtml = renderedBody.innerHTML;
  assert.match(renderedBody.textContent, /failed\.pdf \(failed: native extraction error\)/);
  assert.match(renderedBody.textContent, /cancelled\.pdf \(cancelled\)/);
  assert.match(renderedBody.textContent, /omitted\.pdf \(Omitted\)/);
  assert.match(renderedHtml, /text-extraction-batch-final-status--failed/);
  assert.match(renderedHtml, /text-extraction-batch-final-status--cancelled/);
  assert.match(renderedHtml, /text-extraction-batch-final-status--omitted/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- failed\.pdf \(failed: native extraction error\)/);
  assert.match(harness.clipboardWrites[0], /- cancelled\.pdf \(cancelled\)/);
  assert.match(harness.clipboardWrites[0], /- omitted\.pdf \(Omitted\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch report shows child and original failures and cancellation without exposing diagnostics', async () => {
  const harness = createHarness();
  const report = {
    flowKind: 'single_file_split',
    hadOutput: false,
    units: [{
      unitTitle: 'unit_1',
      snapshotResult: { state: 'failed', text: 'old snapshot failure: WRITE_FAILED' },
      inputs: [
        {
          fileName: 'child-caused.pdf', state: 'failed', code: 'ocr_conversion_failed',
          generatedInputs: [{
            fileName: 'failed-part.pdf', state: 'failed', code: 'ocr_conversion_failed',
            failureDescriptionKey: 'renderer.text_extraction.failure_descriptions.ocr_execution_error',
          }],
        },
        {
          fileName: 'original-failure.pdf', state: 'failed', code: 'heavy_split_plan_invalid',
          failureDescriptionKey: 'renderer.text_extraction.failure_descriptions.execution_error',
          generatedInputs: [{ fileName: 'other-part.pdf', state: 'omitted', code: 'omitted' }],
        },
        {
          fileName: 'cancelled.pdf', state: 'cancelled', code: 'aborted_by_user',
          generatedInputs: [
            { fileName: 'earlier.pdf', state: 'failed', code: 'ocr_conversion_failed', failureDescriptionKey: 'renderer.text_extraction.failure_descriptions.ocr_execution_error' },
            { fileName: 'interrupted.pdf', state: 'cancelled', code: 'aborted_by_user' },
            { fileName: 'later.pdf', state: 'omitted', code: 'omitted' },
          ],
        },
      ],
    }],
  };
  const promptPromise = harness.prompt({ report });
  const rendered = harness.elements.textExtractionBatchFinalModalBody.textContent;
  assert.match(rendered, /child-caused\.pdf \(FAILED\)/);
  assert.match(rendered, /failed-part\.pdf \(failed: OCR extraction error\)/);
  assert.match(rendered, /original-failure\.pdf \(failed: execution error\)/);
  assert.match(rendered, /cancelled\.pdf \(cancelled\)/);
  assert.match(rendered, /earlier\.pdf \(failed: OCR extraction error\)/);
  assert.match(rendered, /interrupted\.pdf \(cancelled\)/);
  assert.match(rendered, /later\.pdf \(Omitted\)/);
  assert.match(rendered, /\(text snapshot creation failed\)/);
  assert.doesNotMatch(rendered, /ocr_conversion_failed|heavy_split_plan_invalid|aborted_by_user|WRITE_FAILED/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  const copied = harness.clipboardWrites[0];
  assert.match(copied, /- child-caused\.pdf \(FAILED\)/);
  assert.match(copied, /  - failed-part\.pdf \(failed: OCR extraction error\)/);
  assert.match(copied, /- original-failure\.pdf \(failed: execution error\)/);
  assert.match(copied, /- cancelled\.pdf \(cancelled\)/);
  assert.match(copied, /  - earlier\.pdf \(failed: OCR extraction error\)/);
  assert.match(copied, /  - interrupted\.pdf \(cancelled\)/);
  assert.match(copied, /  - later\.pdf \(Omitted\)/);
  assert.match(copied, /\(text snapshot creation failed\)/);
  assert.doesNotMatch(copied, /ocr_conversion_failed|heavy_split_plan_invalid|aborted_by_user|WRITE_FAILED/);
  harness.translations['renderer.text_extraction.batch_report.failed_with_description'] = 'falló: {description}';
  harness.translations['renderer.text_extraction.failure_descriptions.ocr_execution_error'] = 'error de extracción OCR';
  harness.translations['renderer.text_extraction.batch_report.snapshot_failed'] = '(falló la creación del snapshot de texto)';
  harness.applyTranslations();
  assert.match(harness.elements.textExtractionBatchFinalModalBody.textContent, /failed-part\.pdf \(falló: error de extracción OCR\)/);
  assert.match(harness.elements.textExtractionBatchFinalModalBody.textContent, /\(falló la creación del snapshot de texto\)/);
  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.match(harness.clipboardWrites[1], /failed-part\.pdf \(falló: error de extracción OCR\)/);
  assert.match(harness.clipboardWrites[1], /\(falló la creación del snapshot de texto\)/);
  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch report shows each cleanup origin once after units in visual and copied reports', async () => {
  const cases = [
    { origins: [], expected: [] },
    { origins: ['local'], expected: ['Local temporary files may remain.'] },
    { origins: ['remote'], expected: ['Remote temporary documents may remain.'] },
    { origins: ['remote', 'local', 'remote', 'local'], expected: ['Local temporary files may remain.', 'Remote temporary documents may remain.'] },
  ];
  for (const { origins, expected } of cases) {
    const harness = createHarness();
    const report = {
      flowKind: 'batch', hadOutput: false, cleanupWarnings: origins,
      units: [{ unitTitle: 'unit_1', inputs: [{ fileName: 'file.pdf', state: 'success' }],
        snapshotResult: { state: 'not_created', text: 'Snapshot not created' } }],
    };
    const promptPromise = harness.prompt({ report });
    const rendered = harness.elements.textExtractionBatchFinalModalBody.textContent;
    const html = harness.elements.textExtractionBatchFinalModalBody.innerHTML;
    const warningLists = harness.elements.textExtractionBatchFinalModalBody._children.filter((node) => node.tagName === 'ul');
    assert.equal(warningLists.length, expected.length ? 1 : 0);
    if (warningLists.length) {
      assert.deepEqual(warningLists[0]._children.map((node) => node.textContent), expected);
    }
    assert.equal(html.includes('text-extraction-batch-final-warnings'), expected.length > 0);
    for (const warning of ['Local temporary files may remain.', 'Remote temporary documents may remain.']) {
      assert.equal(rendered.split(warning).length - 1, expected.includes(warning) ? 1 : 0);
    }
    for (const warning of expected) {
      assert.ok(rendered.indexOf(warning) > rendered.indexOf('Snapshot not created'));
    }
    harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
    await Promise.resolve();
    const copied = harness.clipboardWrites[0];
    const copiedLines = copied.split('\n');
    const snapshotIndex = copiedLines.indexOf('Snapshot not created');
    const finalStatementIndex = copiedLines.indexOf('Current text was not changed.');
    assert.ok(snapshotIndex >= 0 && finalStatementIndex > snapshotIndex);
    assert.deepEqual(copiedLines.slice(snapshotIndex + 1, finalStatementIndex).filter(Boolean), expected.map((warning) => `- ${warning}`));
    for (const warning of ['Local temporary files may remain.', 'Remote temporary documents may remain.']) {
      assert.equal(copied.split(warning).length - 1, expected.includes(warning) ? 1 : 0);
    }
    for (const warning of expected) {
      assert.ok(copied.indexOf(warning) > copied.indexOf('Snapshot not created'));
      assert.ok(copied.indexOf(warning) < copied.indexOf('Current text was not changed.'));
    }
    if (expected.length === 2) {
      harness.translations['renderer.text_extraction.alerts.cleanup_local_warning'] = 'Aviso local.';
      harness.translations['renderer.text_extraction.alerts.cleanup_remote_warning'] = 'Aviso remoto.';
      harness.applyTranslations();
      assert.match(harness.elements.textExtractionBatchFinalModalBody.textContent, /Aviso local\..*Aviso remoto\./);
      harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
      await Promise.resolve();
      assert.match(harness.clipboardWrites[1], /Aviso local\.[\s\S]*Aviso remoto\./);
    }
    harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
    await promptPromise;
  }
});

test('batch final modal renders no-text statuses consistently for ordinary and heavy records', async () => {
  const harness = createHarness();
  const report = {
    flowKind: 'batch',
    hadOutput: false,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'empty.txt',
            state: 'success',
            textApplicability: 'no_text',
          },
          {
            fileName: 'heavy.pdf',
            state: 'success',
            textApplicability: 'no_text',
            generatedInputs: [
              {
                fileName: 'heavy_page_01.pdf',
                state: 'success',
                textApplicability: 'no_text',
              },
            ],
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedBody = harness.elements.textExtractionBatchFinalModalBody;
  assert.match(renderedBody.textContent, /empty\.txt \(No text\)/);
  assert.match(renderedBody.textContent, /heavy\.pdf \(No text\)/);
  assert.match(renderedBody.textContent, /heavy_page_01\.pdf \(No text\)/);
  assert.match(renderedBody.innerHTML, /text-extraction-batch-final-status--no-text/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- empty\.txt \(No text\)/);
  assert.match(harness.clipboardWrites[0], /- heavy\.pdf \(No text\)/);
  assert.match(harness.clipboardWrites[0], /  - heavy_page_01\.pdf \(No text\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders direct labels for payload-too-large and text-limit failures', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'batch',
    hadOutput: false,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'too-large.pdf',
            state: 'failed',
            code: 'PAYLOAD_TOO_LARGE',
          },
          {
            fileName: 'limit.pdf',
            state: 'failed',
            code: 'text_limit',
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedText = harness.elements.textExtractionBatchFinalModalBody.textContent;
  assert.match(renderedText, /too-large\.pdf \(too large to apply\)/);
  assert.match(renderedText, /limit\.pdf \(text limit reached\)/);
  assert.doesNotMatch(renderedText, /failed: too large to apply/);
  assert.doesNotMatch(renderedText, /failed: text limit reached/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- too-large\.pdf \(too large to apply\)/);
  assert.match(harness.clipboardWrites[0], /- limit\.pdf \(text limit reached\)/);
  assert.doesNotMatch(harness.clipboardWrites[0], /failed: too large to apply/);
  assert.doesNotMatch(harness.clipboardWrites[0], /failed: text limit reached/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders truncation labels for successful ordinary rows', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'batch',
    hadOutput: true,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'truncated.pdf',
            state: 'success',
            applyTruncated: true,
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedBody = harness.elements.textExtractionBatchFinalModalBody;
  assert.match(renderedBody.textContent, /truncated\.pdf \(applied with truncation\)/);
  assert.match(renderedBody.innerHTML, /text-extraction-batch-final-status--truncated/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- truncated\.pdf \(applied with truncation\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders a heavy source row with nested generated children under a normal unit title', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'single_file_split',
    hadOutput: true,
    units: [
      {
        unitTitle: 'Chapter 3 OCR',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'book.pdf',
            displayName: 'book.pdf',
            state: 'success',
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'success',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf',
                },
              },
              {
                fileName: 'book_pages_021_040.pdf',
                state: 'success',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\book_pages_021_040.pdf',
                },
              },
            ],
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedHtml = harness.elements.textExtractionBatchFinalModalBody.innerHTML;
  assert.match(renderedHtml, /Chapter 3 OCR/);
  assert.match(renderedHtml, /book\.pdf/);
  assert.ok(renderedHtml.indexOf('book.pdf') < renderedHtml.indexOf('book_pages_001_020.pdf'));
  assert.ok(renderedHtml.indexOf('book_pages_001_020.pdf') < renderedHtml.indexOf('book_pages_021_040.pdf'));
  assert.match(renderedHtml, /text-extraction-batch-final-generated-list/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /Chapter 3 OCR/);
  assert.match(harness.clipboardWrites[0], /- book\.pdf/);
  assert.match(harness.clipboardWrites[0], /  - book_pages_001_020\.pdf/);
  assert.doesNotMatch(harness.clipboardWrites[0], /\n- book_pages_001_020\.pdf/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal distinguishes cancelled heavy parent and generated child statuses', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'single_file_split',
    hadOutput: false,
    units: [
      {
        unitTitle: 'unit_1',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'book.pdf',
            state: 'cancelled',
            code: 'aborted_by_user',
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'cancelled',
                code: 'aborted_by_user',
              },
              {
                fileName: 'book_pages_021_040.pdf',
                state: 'omitted',
              },
            ],
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedBody = harness.elements.textExtractionBatchFinalModalBody;
  assert.match(renderedBody.textContent, /book\.pdf \(cancelled\)/);
  assert.match(renderedBody.textContent, /book_pages_001_020\.pdf \(cancelled\)/);
  assert.match(renderedBody.textContent, /book_pages_021_040\.pdf \(Omitted\)/);
  assert.match(renderedBody.innerHTML, /text-extraction-batch-final-status--cancelled/);
  assert.match(renderedBody.innerHTML, /text-extraction-batch-final-status--omitted/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- book\.pdf \(cancelled\)/);
  assert.match(harness.clipboardWrites[0], /  - book_pages_001_020\.pdf \(cancelled\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});

test('batch final modal renders heavy split truncation on the source input row', async () => {
  const harness = createHarness();

  const report = {
    flowKind: 'single_file_split',
    hadOutput: true,
    units: [
      {
        unitTitle: 'Chapter 3 OCR',
        snapshotResult: {
          state: 'not_created',
          text: 'Snapshot not created',
        },
        inputs: [
          {
            fileName: 'book.pdf',
            state: 'success',
            applyTruncated: true,
            generatedInputs: [
              {
                fileName: 'book_pages_001_020.pdf',
                state: 'success',
                generatedPdfArtifact: {
                  retainedArtifactPath: 'C:\\tmp\\book_pages_001_020.pdf',
                },
              },
            ],
          },
        ],
      },
    ],
  };

  const promptPromise = harness.prompt({
    report,
    elapsedValueText: '00:42',
  });

  const renderedBody = harness.elements.textExtractionBatchFinalModalBody;
  assert.match(renderedBody.textContent, /book\.pdf \(applied with truncation\)/);
  assert.match(renderedBody.innerHTML, /text-extraction-batch-final-status--truncated/);

  harness.elements.textExtractionBatchFinalModalCopy.dispatch('click');
  await Promise.resolve();
  assert.equal(harness.clipboardWrites.length, 1);
  assert.match(harness.clipboardWrites[0], /- book\.pdf \(applied with truncation\)/);

  harness.elements.textExtractionBatchFinalModalOk.dispatch('click');
  await promptPromise;
});
