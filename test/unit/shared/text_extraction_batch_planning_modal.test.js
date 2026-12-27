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
  if (element.title) {
    attributes.push(`title="${escapeHtml(element.title)}"`);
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
    selectionStart: null,
    selectionEnd: null,
    parentNode: null,
    _attributes: attributes,
    _children: children,
    _textContent: '',
    get children() {
      return children;
    },
    get firstElementChild() {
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
    removeAttribute(name) {
      delete attributes[name];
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
    querySelectorAll(selector) {
      if (selector !== '[data-action]') throw new Error(`Unsupported selector: ${selector}`);
      const result = [];
      const visit = (node) => {
        for (const child of node.children) {
          if (child.getAttribute('data-action') !== null) result.push(child);
          visit(child);
        }
      };
      visit(this);
      return result;
    },
    focus() {
      activeElementRef = this;
    },
    scrollIntoView() {},
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
  };
}

function createEventTarget(attributes, extra = {}) {
  return {
    closest() {
      return this;
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    ...extra,
  };
}

function findNodeByAttribute(node, attributeName, expectedValue) {
  if (!node) return null;
  if (typeof node.getAttribute === 'function' && node.getAttribute(attributeName) === expectedValue) {
    return node;
  }
  const children = Array.isArray(node._children) ? node._children : [];
  for (const child of children) {
    const match = findNodeByAttribute(child, attributeName, expectedValue);
    if (match) return match;
  }
  return null;
}

function findNodeByAttributes(node, expectedAttributes = {}) {
  if (!node) return null;
  if (typeof node.getAttribute === 'function') {
    const matches = Object.entries(expectedAttributes).every(([name, value]) => node.getAttribute(name) === value);
    if (matches) {
      return node;
    }
  }
  const children = Array.isArray(node._children) ? node._children : [];
  for (const child of children) {
    const match = findNodeByAttributes(child, expectedAttributes);
    if (match) return match;
  }
  return null;
}

function findNodesByAttributes(node, expectedAttributes = {}, matches = []) {
  if (!node) return matches;
  if (typeof node.getAttribute === 'function') {
    const isMatch = Object.entries(expectedAttributes).every(([name, value]) => node.getAttribute(name) === value);
    if (isMatch) {
      matches.push(node);
    }
  }
  const children = Array.isArray(node._children) ? node._children : [];
  children.forEach((child) => findNodesByAttributes(child, expectedAttributes, matches));
  return matches;
}

function createHarness({ missingElementIds = [], onComboboxScrollIntoView = null, onCreateElement = null } = {}) {
  activeElementRef = null;
  const registeredPromptNames = [];
  const loggerCalls = [];
  const modalOpeners = new Map();
  const modalFocusStack = [];
  const elements = {
    outsideLauncher: createElement('outsideLauncher'),
    textExtractionBatchPlanModal: createElement('textExtractionBatchPlanModal'),
    textExtractionBatchPlanModalBackdrop: createElement('textExtractionBatchPlanModalBackdrop'),
    textExtractionBatchPlanModalPanel: createElement('textExtractionBatchPlanModalPanel'),
    textExtractionBatchPlanModalTitle: createElement('textExtractionBatchPlanModalTitle'),
    textExtractionBatchPlanUnits: createElement('textExtractionBatchPlanUnits'),
    textExtractionBatchPlanPresetAll: createElement('textExtractionBatchPlanPresetAll'),
    textExtractionBatchPlanPresetSeparate: createElement('textExtractionBatchPlanPresetSeparate'),
    textExtractionBatchPlanFailureLegend: createElement('textExtractionBatchPlanFailureLegend'),
    textExtractionBatchPlanFailureDefault: createElement('textExtractionBatchPlanFailureDefault'),
    textExtractionBatchPlanFailureContinue: createElement('textExtractionBatchPlanFailureContinue'),
    textExtractionBatchPlanFailureDefaultLabel: createElement('textExtractionBatchPlanFailureDefaultLabel'),
    textExtractionBatchPlanFailureContinueLabel: createElement('textExtractionBatchPlanFailureContinueLabel'),
    textExtractionBatchPlanStart: createElement('textExtractionBatchPlanStart'),
    textExtractionBatchPlanCancel: createElement('textExtractionBatchPlanCancel'),
    textExtractionBatchPlanClose: createElement('textExtractionBatchPlanClose'),
  };
  elements.textExtractionBatchPlanModal.appendChild(elements.textExtractionBatchPlanModalPanel);
  elements.textExtractionBatchPlanModalPanel.appendChild(elements.textExtractionBatchPlanUnits);
  const header = createElement('plannerHeader');
  const actions = createElement('plannerActions');
  elements.textExtractionBatchPlanModalPanel.appendChild(header);
  elements.textExtractionBatchPlanModalPanel.appendChild(actions);
  header.appendChild(elements.textExtractionBatchPlanClose);
  actions.appendChild(elements.textExtractionBatchPlanCancel);
  missingElementIds.forEach((id) => {
    delete elements[id];
  });

  const windowListeners = new Map();
  const translations = {
    'renderer.text_extraction.batch_plan.title': 'Plan batch extraction',
    'renderer.text_extraction.batch_plan.single_file_title': 'Plan automatic PDF split',
    'renderer.text_extraction.batch_plan.preset_all': 'All together',
    'renderer.text_extraction.batch_plan.preset_separate': 'One file per unit',
    'renderer.text_extraction.batch_plan.failure_default': 'Close unit after last success',
    'renderer.text_extraction.batch_plan.failure_continue': 'Continue inside unit',
    'renderer.text_extraction.batch_plan.start_button': 'Start extraction',
    'renderer.text_extraction.batch_plan.cancel_button': 'Cancel',
    'renderer.text_extraction.batch_plan.close_aria': 'Close batch planning',
    'renderer.text_extraction.batch_plan.move_up': 'Move up',
    'renderer.text_extraction.batch_plan.move_down': 'Move down',
    'renderer.text_extraction.batch_plan.remove_input': 'Remove',
    'renderer.text_extraction.batch_plan.keep_generated_pdf': 'Keep generated PDF',
    'renderer.text_extraction.batch_plan.edit_tags': 'Tags',
    'renderer.text_extraction.batch_plan.new_unit_option': 'Create new unit',
    'renderer.text_extraction.batch_plan.unit_label': 'Unit {index}',
    'renderer.text_extraction.batch_plan.unit_counter': 'Unit {index}/{count}',
    'renderer.text_extraction.batch_plan.unit_name_placeholder': 'Optional unit name',
    'renderer.text_extraction.batch_plan.single_unit_no_snapshot': 'Single unit',
    'renderer.text_extraction.batch_plan.generated_inputs_preview': 'Planned generated PDFs',
    'renderer.text_extraction.batch_plan.failure_legend': 'Failure behavior',
    'renderer.text_extraction.batch_plan.pages_all': 'All pages',
    'renderer.text_extraction.pdf_options.all_pages_label': 'All pages',
    'renderer.text_extraction.pdf_options.range_label': 'Page range',
    'renderer.text_extraction.pdf_options.from_page_label': 'From page',
    'renderer.text_extraction.pdf_options.to_page_label': 'To page',
    'renderer.text_extraction.pdf_options.selected_page_count_label': 'Selected pages: ',
    'renderer.text_extraction.pdf_options.invalid_range': 'Enter a contiguous page range between 1 and {totalPages}.',
    'renderer.text_extraction.batch_plan.aria.route': 'Extraction route for {file}',
    'renderer.text_extraction.batch_plan.aria.unit_assignment': 'Unit assignment for {file}',
    'renderer.text_extraction.batch_plan.aria.unit_name': 'Optional name for unit {index}/{count}',
  };

  const sandbox = {
    window: {
      Notify: {
        isTopModal(modal) { return modalFocusStack[modalFocusStack.length - 1] === modal; },
        focusWithoutScroll(element) { if (!element) return false; element.focus({ preventScroll: true }); return activeElementRef === element; },
        activateModalFocus(modal, { initialFocus }) {
          modalOpeners.set(modal, activeElementRef);
          if (!modalFocusStack.includes(modal)) modalFocusStack.push(modal);
          initialFocus.focus();
        },
        deactivateModalFocus(modal) {
          const opener = modalOpeners.get(modal);
          modalOpeners.delete(modal);
          const modalIndex = modalFocusStack.indexOf(modal);
          if (modalIndex >= 0) modalFocusStack.splice(modalIndex);
          if (opener) opener.focus();
        },
        claimModalEscape(event, modal) {
          if (!event
            || event.key !== 'Escape'
            || event.defaultPrevented
            || modalFocusStack[modalFocusStack.length - 1] !== modal) {
            return false;
          }
          event.preventDefault();
          return true;
        },
        alert() {},
        registerCustomPrompt(name, handler) {
          registeredPromptNames.push(name);
          this[name] = handler;
        },
      },
      getLogger() {
        return {
          debug(...args) {
            loggerCalls.push({ level: 'debug', args });
          },
          info(...args) {
            loggerCalls.push({ level: 'info', args });
          },
          warn(...args) {
            loggerCalls.push({ level: 'warn', args });
          },
          warnOnce(...args) {
            loggerCalls.push({ level: 'warnOnce', args });
          },
          error(...args) {
            loggerCalls.push({ level: 'error', args });
          },
        };
      },
      AppConstants: {
        BATCH_UNIT_NAME_MAX: 25,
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
      RendererCombobox: {
        create(config) {
          const host = config.host;
          const trigger = createElement('', 'input');
          trigger.scrollIntoView = (options) => {
            if (onComboboxScrollIntoView) onComboboxScrollIntoView(options);
          };
          host.appendChild(trigger);
          let value = '';
          let options = [];
          let onChange = null;
          const combobox = {
            input: trigger,
            update(nextConfig = {}) {
              if (Object.prototype.hasOwnProperty.call(nextConfig, 'options')) {
                options = nextConfig.options.slice();
              }
              if (Object.prototype.hasOwnProperty.call(nextConfig, 'value')) {
                value = String(nextConfig.value || '');
                trigger.value = value;
              }
              if (Object.prototype.hasOwnProperty.call(nextConfig, 'onChange')) {
                onChange = nextConfig.onChange;
              }
              if (Object.prototype.hasOwnProperty.call(nextConfig, 'ariaLabel')) {
                trigger.setAttribute('aria-label', nextConfig.ariaLabel);
              }
              if (Object.prototype.hasOwnProperty.call(nextConfig, 'disabled')) {
                trigger.disabled = nextConfig.disabled === true;
              }
            },
            getValue() {
              return value;
            },
            open() {},
            close() {},
            focus() {
              trigger.focus();
            },
            destroy() {
              host.replaceChildren();
            },
          };
          combobox.update(config);
          trigger._comboboxOptions = () => options.slice();
          trigger.addEventListener('change', () => {
            value = trigger.value;
            const selected = options.find((option) => option.value === value) || null;
            if (onChange) onChange(value, selected);
          });
          return combobox;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return Object.prototype.hasOwnProperty.call(translations, key) ? translations[key] : key;
        },
        msgRenderer(key, params = {}) {
          return Object.entries(params).reduce(
            (text, [name, value]) => text.replace(`{${name}}`, String(value)),
            Object.prototype.hasOwnProperty.call(translations, key) ? translations[key] : key
          );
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
        const element = createElement('', tagName);
        if (onCreateElement) onCreateElement(element);
        return element;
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
    path.resolve(__dirname, '../../../public/js/text_extraction_batch_planning_modal.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_batch_planning_modal.js' });

  return {
    elements,
    translations,
    applyTranslations: sandbox.window.TextExtractionBatchPlanningModal.applyTranslations,
    getRegisteredPromptNames() {
      return registeredPromptNames.slice();
    },
    getLoggerCalls() {
      return loggerCalls.slice();
    },
    getActiveElement() {
      return activeElementRef;
    },
    notify: sandbox.window.Notify,
    addWindowKeydownListener(handler) {
      sandbox.window.addEventListener('keydown', handler);
    },
    dispatchWindowKeydown(event = {}) {
      const safeEvent = {
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...event,
      };
      (windowListeners.get('keydown') || []).slice().forEach((handler) => handler(safeEvent));
      return safeEvent;
    },
    dispatchTermination() {
      (windowListeners.get('text-extraction-termination-attempt') || []).slice().forEach((handler) => handler());
    },
    prompt: sandbox.window.Notify.promptTextExtractionBatchPlan,
  };
}

function deferredOperation() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function admissionModel() {
  return {
    flowKind: 'batch', failurePolicy: 'finish_unit_after_last_success', startDisabled: false, unitCount: 1,
    units: [{
      unitKey: 'unit-1', canConfigureTags: true, tagsSummary: '',
      inputs: [{
        inputId: 'input-1', fileName: 'one.pdf', activeRoute: 'native',
        routeOptions: ['native', 'ocr'], groupKey: 'unit-1',
        groupOptions: [{ unitKey: 'unit-1', label: 'Unit 1' }],
      }],
    }],
  };
}

test('pending tag edit reserves admission, preserves its invoker, and cancellation isolates the next prompt', async () => {
  const harness = createHarness();
  const edit = deferredOperation();
  let edits = 0;
  let canContinue;
  const actions = [];
  const controller = {
    getViewModel: admissionModel,
    applyAction: (action) => actions.push(action),
    editUnitTags(_unit, check) { edits += 1; canContinue = check; return edit.promise; },
    validateStart() { throw new Error('unexpected validation'); },
  };
  const first = harness.prompt({ controller });
  const body = harness.elements.textExtractionBatchPlanUnits;
  const button = findNodeByAttributes(body, { 'data-action': 'edit-tags' });
  button.focus();
  body.dispatch('click', { target: button });
  body.dispatch('click', { target: button });
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  assert.equal(button.disabled, false);
  assert.equal(button.getAttribute('aria-disabled'), null);
  assert.equal(button.parentNode.getAttribute('aria-disabled'), 'true');
  assert.equal(harness.getActiveElement(), button);
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, true);
  assert.equal(harness.elements.textExtractionBatchPlanPresetAll.disabled, true);
  assert.equal(harness.elements.textExtractionBatchPlanCancel.disabled, false);
  await Promise.resolve();
  assert.equal(edits, 1);
  assert.deepEqual(actions, []);
  assert.equal(canContinue(), true);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await first, null);
  assert.equal(canContinue(), false);
  const second = harness.prompt({ controller });
  const secondBody = body.innerHTML;
  edit.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(body.innerHTML, secondBody);
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, false);
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'false');
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await second;
});

test('start validation excludes edits and plan changes, restores controls on denial, and ignores late success', async () => {
  const harness = createHarness();
  const validations = [];
  const actions = [];
  const model = admissionModel();
  model.units[0].canMoveDown = true;
  model.units[0].inputs[0].canMoveDown = true;
  let edits = 0;
  let check;
  const controller = {
    getViewModel: () => model,
    applyAction: (action) => actions.push(action),
    editUnitTags() { edits += 1; },
    validateStart(predicate) { check = predicate; const operation = deferredOperation(); validations.push(operation); return operation.promise; },
  };
  const prompt = harness.prompt({ controller });
  const body = harness.elements.textExtractionBatchPlanUnits;
  const editButton = findNodeByAttributes(body, { 'data-action': 'edit-tags' });
  const route = findNodeByAttributes(body, { 'data-action': 'set-input-route' });
  const moveUp = findNodeByAttributes(body, { 'data-action': 'move-input-up' });
  const moveDown = findNodeByAttributes(body, { 'data-action': 'move-input-down' });
  assert.equal(moveUp.disabled, true);
  assert.equal(moveDown.disabled, false);
  harness.elements.textExtractionBatchPlanStart.focus();
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchPlanCancel);
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  body.dispatch('click', { target: editButton });
  body.dispatch('input', { target: findNodeByAttributes(body, { 'data-action': 'rename-unit' }) });
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  if (route) { route.value = 'ocr'; route.dispatch('change'); }
  assert.equal(validations.length, 1);
  assert.equal(editButton.disabled, true);
  assert.equal(route.disabled, true);
  assert.equal(moveDown.disabled, true);
  assert.equal(harness.elements.textExtractionBatchPlanCancel.disabled, false);
  assert.equal(edits, 0);
  assert.deepEqual(actions, []);
  validations[0].resolve(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(editButton.disabled, false);
  assert.equal(route.disabled, false);
  assert.equal(moveUp.disabled, true);
  assert.equal(moveDown.disabled, false);
  assert.equal(findNodeByAttributes(body, { 'data-action': 'edit-tags' }), editButton);
  assert.equal(findNodeByAttributes(body, { 'data-action': 'set-input-route' }), route);
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, false);
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  assert.equal(validations.length, 2);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await prompt, null);
  assert.equal(check(), false);
  const next = harness.prompt({ controller });
  validations[1].resolve(true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, false);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await next;
});

test('termination latches invalidation and waits for an owned tag edit', async () => {
  const harness = createHarness();
  const edit = deferredOperation();
  let canContinue;
  let settled = false;
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    editUnitTags(_unit, check) { canContinue = check; return edit.promise; },
  };
  const prompt = harness.prompt({ controller }).then((result) => { settled = true; return result; });
  const body = harness.elements.textExtractionBatchPlanUnits;
  body.dispatch('click', { target: findNodeByAttributes(body, { 'data-action': 'edit-tags' }) });
  await Promise.resolve();
  harness.dispatchTermination();
  assert.equal(harness.elements.textExtractionBatchPlanCancel.parentNode.getAttribute('aria-disabled'), 'true');
  assert.equal(harness.elements.textExtractionBatchPlanClose.getAttribute('aria-disabled'), null);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  harness.dispatchWindowKeydown({ key: 'Escape' });
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(canContinue(), false);
  edit.resolve();
  assert.equal(await prompt, null);
  assert.equal(harness.elements.textExtractionBatchPlanCancel.parentNode.getAttribute('aria-disabled'), null);
});

test('closing the planner during browser activation hides it and discards the late validation result', async () => {
  const harness = createHarness();
  const activation = deferredOperation();
  let canPresent;
  let settled = false;
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    validateStart(_isCurrent, { runOcrRecovery }) {
      return runOcrRecovery((check) => { canPresent = check; return activation.promise; });
    },
  };
  const prompt = harness.prompt({ controller }).then((result) => { settled = true; return result; });
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  await Promise.resolve();
  assert.equal(canPresent(), true);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'true');
  assert.equal(canPresent(), false);
  assert.equal(settled, false);
  activation.resolve(true);
  assert.equal(await prompt, null);
});

test('termination lets the OCR disclosure leave the focus stack before closing its planner', async () => {
  const harness = createHarness();
  const child = createElement('ocrDisclosure');
  const childClose = createElement('ocrDisclosureClose', 'button');
  const disclosure = deferredOperation();
  let settled = false;
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    validateStart(isCurrent, { runOcrRecovery }) {
      return runOcrRecovery(async (canPresent) => {
        assert.equal(canPresent(), true);
        harness.notify.activateModalFocus(child, { initialFocus: childClose });
        await disclosure.promise;
        harness.notify.deactivateModalFocus(child);
        assert.equal(isCurrent(), false);
        return false;
      });
    },
  };
  const prompt = harness.prompt({ controller }).then((result) => { settled = true; return result; });
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  await Promise.resolve();
  harness.dispatchTermination();
  assert.equal(settled, false);
  assert.equal(harness.notify.isTopModal(child), true);
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'false');
  disclosure.resolve();
  assert.equal(await prompt, null);
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'true');
});

test('translation reconstruction reapplies availability during validation', async () => {
  const harness = createHarness();
  const validation = deferredOperation();
  const model = admissionModel();
  model.units[0].canMoveDown = true;
  const controller = {
    getViewModel: () => model,
    applyAction() {},
    validateStart: () => validation.promise,
  };
  const prompt = harness.prompt({ controller });
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  harness.applyTranslations();
  const body = harness.elements.textExtractionBatchPlanUnits;
  const editButton = findNodeByAttributes(body, { 'data-action': 'edit-tags' });
  const moveDown = findNodeByAttributes(body, { 'data-action': 'move-unit-down' });
  const route = findNodeByAttributes(body, { 'data-action': 'set-input-route' });
  assert.equal(editButton.disabled, true);
  assert.equal(moveDown.disabled, true);
  assert.equal(route.disabled, true);
  validation.resolve(false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(editButton.disabled, false);
  assert.equal(moveDown.disabled, false);
  assert.equal(route.disabled, false);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await prompt, null);
});

test('translation during an admitted tag child keeps child focus and disables reconstructed planner controls', async () => {
  const harness = createHarness();
  const child = createElement('child');
  const childClose = createElement('childClose', 'button');
  const settlement = deferredOperation();
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    async editUnitTags() {
      harness.notify.activateModalFocus(child, { initialFocus: childClose });
      await settlement.promise;
      harness.notify.deactivateModalFocus(child);
    },
  };
  const prompt = harness.prompt({ controller });
  const body = harness.elements.textExtractionBatchPlanUnits;
  const opener = findNodeByAttributes(body, { 'data-action': 'edit-tags' });
  opener.focus();
  body.dispatch('click', { target: opener });
  await Promise.resolve();
  harness.applyTranslations();
  assert.equal(harness.notify.isTopModal(child), true);
  assert.equal(harness.getActiveElement(), childClose);
  assert.notEqual(findNodeByAttributes(body, { 'data-action': 'edit-tags' }), opener);
  assert.equal(findNodeByAttributes(body, { 'data-action': 'edit-tags' }).disabled, true);
  assert.equal(findNodeByAttributes(body, { 'data-action': 'set-input-route' }).disabled, true);
  settlement.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await prompt, null);
});

test('validation moves focus from a planner combobox before disabling it', async () => {
  const harness = createHarness();
  const validation = deferredOperation();
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    validateStart: () => validation.promise,
  };
  const prompt = harness.prompt({ controller });
  const route = findNodeByAttributes(harness.elements.textExtractionBatchPlanUnits, { 'data-action': 'set-input-route' });
  route.focus();
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchPlanCancel);
  assert.equal(route.disabled, true);
  validation.resolve(false);
  await new Promise((resolve) => setImmediate(resolve));
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await prompt, null);
});

test('an admitted child owns dismissal and returns focus to the tag invoker before the planner unlocks', async () => {
  const harness = createHarness();
  const child = createElement('child');
  const childClose = createElement('childClose', 'button');
  const settlement = deferredOperation();
  let applied = false;
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    async editUnitTags(_unit, canContinue) {
      harness.notify.activateModalFocus(child, { initialFocus: childClose });
      await settlement.promise;
      harness.notify.deactivateModalFocus(child);
      assert.equal(harness.getActiveElement().getAttribute('data-action'), 'edit-tags');
      if (canContinue()) applied = true;
    },
  };
  const prompt = harness.prompt({ controller });
  const body = harness.elements.textExtractionBatchPlanUnits;
  const button = findNodeByAttributes(body, { 'data-action': 'edit-tags' });
  button.focus();
  body.dispatch('click', { target: button });
  await Promise.resolve();
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'false');
  settlement.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(applied, true);
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, false);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  assert.equal(await prompt, null);
});

test('termination waits for an admitted child to settle and discards its result', async () => {
  const harness = createHarness();
  const child = createElement('child');
  const childClose = createElement('childClose', 'button');
  const pendingWrite = deferredOperation();
  let applied = false;
  let settled = false;
  const controller = {
    getViewModel: admissionModel,
    applyAction() {},
    async editUnitTags(_unit, canContinue) {
      harness.notify.activateModalFocus(child, { initialFocus: childClose });
      await pendingWrite.promise;
      harness.notify.deactivateModalFocus(child);
      if (canContinue()) applied = true;
    },
  };
  const prompt = harness.prompt({ controller }).then((result) => { settled = true; return result; });
  const body = harness.elements.textExtractionBatchPlanUnits;
  body.dispatch('click', { target: findNodeByAttributes(body, { 'data-action': 'edit-tags' }) });
  await Promise.resolve();
  harness.dispatchTermination();
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(harness.notify.isTopModal(child), true);
  pendingWrite.resolve();
  assert.equal(await prompt, null);
  assert.equal(applied, false);
});

test('batch planning modal registers its public prompt through window.Notify.registerCustomPrompt', () => {
  const harness = createHarness();

  assert.deepEqual(harness.getRegisteredPromptNames(), [
    'promptTextExtractionBatchPlan',
  ]);
  assert.equal(typeof harness.prompt, 'function');
});

test('batch planning modal rejects unavailable DOM and an incomplete controller', async () => {
  const missingDomHarness = createHarness({
    missingElementIds: ['textExtractionBatchPlanClose'],
  });
  await assert.rejects(
    missingDomHarness.prompt({ controller: {} }),
    /Batch planning modal DOM elements missing/
  );

  const incompleteControllerHarness = createHarness();
  await assert.rejects(
    incompleteControllerHarness.prompt({ controller: {} }),
    /Batch planning modal controller missing/
  );
});

test('batch planning displays and retranslates the localized preparation failure', async () => {
  const harness = createHarness();
  const key = 'renderer.text_extraction.failure_descriptions.unreadable_or_corrupt';
  harness.translations[key] = 'unreadable or corrupt file';
  const controller = {
    getViewModel() {
      return {
        flowKind: 'batch',
        failurePolicy: 'finish_unit_after_last_success',
        startDisabled: false,
        unitCount: 1,
        units: [{
          unitKey: 'unit-1',
          inputs: [{
            inputId: 'input-1',
            fileName: 'broken.pdf',
            failureDescriptionKey: key,
            routeOptions: [],
            groupOptions: [{ unitKey: 'unit-1', label: 'Unit 1' }],
            groupKey: 'unit-1',
          }],
        }],
      };
    },
    applyAction() {},
  };
  const promptPromise = harness.prompt({ controller });
  assert.match(harness.elements.textExtractionBatchPlanUnits.textContent, /broken\.pdf\(unreadable or corrupt file\)/);
  harness.translations[key] = 'archivo ilegible o corrupto';
  harness.applyTranslations();
  assert.match(harness.elements.textExtractionBatchPlanUnits.textContent, /broken\.pdf\(archivo ilegible o corrupto\)/);
  assert.doesNotMatch(harness.elements.textExtractionBatchPlanUnits.textContent, /unreadable_or_corrupt/);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await promptPromise;
});

test('batch planning Escape leaves the prompt open while a nested modal claims it', async () => {
  const harness = createHarness();
  const controller = {
    getViewModel() {
      return {
        flowKind: 'batch',
        failurePolicy: 'finish_unit_after_last_success',
        startDisabled: false,
        unitCount: 1,
        units: [],
      };
    },
    applyAction() {},
  };

  const promptPromise = harness.prompt({ controller });
  const nestedModal = createElement('nestedModal');
  const nestedClose = createElement('nestedClose', 'button');
  harness.notify.activateModalFocus(nestedModal, { initialFocus: nestedClose });
  let nestedCloseCount = 0;
  harness.addWindowKeydownListener((event) => {
    if (!harness.notify.claimModalEscape(event, nestedModal)) return;
    nestedCloseCount += 1;
    harness.notify.deactivateModalFocus(nestedModal);
  });

  const nestedEscape = harness.dispatchWindowKeydown({ key: 'Escape' });
  await Promise.resolve();

  assert.equal(nestedEscape.defaultPrevented, true);
  assert.equal(nestedCloseCount, 1);
  assert.equal(harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'), 'false');

  const plannerEscape = harness.dispatchWindowKeydown({ key: 'Escape' });
  assert.equal(plannerEscape.defaultPrevented, true);
  assert.equal(await promptPromise, null);
});

test('batch planning does not restore focus outside the active modal during rerender', async () => {
  const harness = createHarness();
  const controller = {
    getViewModel: () => ({ flowKind: 'batch', failurePolicy: 'finish_unit_after_last_success', startDisabled: false, unitCount: 1, units: [] }),
    applyAction() {},
  };
  const prompt = harness.prompt({ controller });
  let focusCalls = 0;
  harness.elements.outsideLauncher.focus = () => { focusCalls += 1; activeElementRef = harness.elements.outsideLauncher; };
  harness.elements.outsideLauncher.focus();
  focusCalls = 0;
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  assert.equal(focusCalls, 0);
  assert.equal(harness.getActiveElement(), harness.elements.outsideLauncher);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await prompt;
});

test('batch planning retains restored in-modal focus when selection restoration fails', async () => {
  const harness = createHarness({ onCreateElement(element) {
    if (element.tagName === 'input') element.setSelectionRange = () => { throw new Error('selection failed'); };
  } });
  const controller = {
    getViewModel: () => ({ flowKind: 'batch', failurePolicy: 'finish_unit_after_last_success', startDisabled: false, unitCount: 1, units: [{ unitKey: 'unit-1', inputs: [] }] }),
    applyAction() {},
  };
  const prompt = harness.prompt({ controller });
  const input = findNodesByAttributes(harness.elements.textExtractionBatchPlanUnits, { 'data-action': 'rename-unit' })[0];
  input.selectionStart = 1;
  input.selectionEnd = 2;
  input.focus();
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  const restored = findNodesByAttributes(harness.elements.textExtractionBatchPlanUnits, { 'data-action': 'rename-unit' })[0];
  assert.notEqual(restored, input);
  assert.equal(harness.getActiveElement(), restored);
  assert.ok(harness.getLoggerCalls().some((call) => String(call.args[0]).includes('selection restoration failed')));
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await prompt;
});

test('batch planning falls back when reconstructed control does not receive focus', async () => {
  const harness = createHarness();
  const controller = {
    getViewModel: () => ({ flowKind: 'batch', failurePolicy: 'finish_unit_after_last_success', startDisabled: false, unitCount: 1, units: [{ unitKey: 'unit-1', inputs: [] }] }),
    applyAction() {},
  };
  const prompt = harness.prompt({ controller });
  const input = findNodesByAttributes(harness.elements.textExtractionBatchPlanUnits, { 'data-action': 'rename-unit' })[0];
  input.focus();
  const originalFocus = harness.notify.focusWithoutScroll;
  harness.notify.focusWithoutScroll = (element) => element.getAttribute('data-action') === 'rename-unit' ? false : originalFocus(element);
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchPlanClose);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await prompt;
});

test('batch planning rerender does not steal focus while a child modal is active', async () => {
  const harness = createHarness();
  const controller = {
    getViewModel: () => ({ flowKind: 'batch', failurePolicy: 'finish_unit_after_last_success', startDisabled: false, unitCount: 1, units: [{ unitKey: 'unit-1', inputs: [] }] }),
    applyAction() {},
  };
  const prompt = harness.prompt({ controller });
  const input = findNodesByAttributes(harness.elements.textExtractionBatchPlanUnits, { 'data-action': 'rename-unit' })[0];
  input.focus();
  const child = createElement('child');
  const childTarget = createElement('childTarget');
  childTarget.focus = () => {};
  harness.notify.activateModalFocus(child, { initialFocus: childTarget });
  let attempts = 0;
  harness.notify.focusWithoutScroll = () => { attempts += 1; return false; };
  harness.elements.textExtractionBatchPlanPresetAll.dispatch('click');
  assert.equal(attempts, 0);
  assert.equal(harness.notify.isTopModal(child), true);
  harness.notify.deactivateModalFocus(child);
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await prompt;
});

test('batch planning modal keeps each heavy preview under its groupable source input in a mixed unit', async () => {
  const harness = createHarness();
  const groupOptions = [{ unitKey: 'unit-1', label: 'Unit 1' }];
  const createInput = ({ inputId, fileName, heavySplitActive, generatedInputsPreview = [] }) => ({
    inputId,
    fileName,
    failureDescriptionKey: '',
    activeRoute: heavySplitActive ? 'ocr' : 'native',
    routeOptions: heavySplitActive ? ['native', 'ocr'] : ['native'],
    pagesSummary: heavySplitActive ? 'All pages' : '',
    canEditPages: false,
    pdfPageSelection: heavySplitActive
      ? { mode: 'all', fromPage: 1, toPage: 12, selectedPageCount: 12, totalPages: 12 }
      : null,
    pdfTotalPages: heavySplitActive ? 12 : 1,
    canToggleKeep: heavySplitActive,
    keepGeneratedPdf: false,
    groupKey: 'unit-1',
    canMoveUp: false,
    canMoveDown: false,
    groupOptions,
    heavySplitActive,
    generatedInputsPreview,
  });
  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 1,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        displayLabel: 'Unit 1',
        customName: '',
        tagsSummary: 'No tags',
        canConfigureTags: false,
        canMoveUp: false,
        canMoveDown: false,
        inputs: [
          createInput({ inputId: 'ordinary', fileName: 'ordinary.docx', heavySplitActive: false }),
          createInput({
            inputId: 'heavy-a',
            fileName: 'heavy-a.pdf',
            heavySplitActive: true,
            generatedInputsPreview: [
              { processingInputFileName: 'heavy-a_pages_01_06.pdf' },
              { processingInputFileName: 'heavy-a_pages_07_12.pdf' },
            ],
          }),
          createInput({
            inputId: 'heavy-b',
            fileName: 'heavy-b.pdf',
            heavySplitActive: true,
            generatedInputsPreview: [
              { processingInputFileName: 'heavy-b_pages_01_12.pdf' },
            ],
          }),
        ],
      },
    ],
  };
  const controller = {
    getViewModel() {
      return model;
    },
    applyAction() {},
    async validateStart() {
      return true;
    },
  };

  const promptPromise = harness.prompt({ controller });
  const body = harness.elements.textExtractionBatchPlanUnits;
  const ordinaryRow = findNodeByAttributes(body, { 'data-input-id': 'ordinary' });
  const heavyARow = findNodeByAttributes(body, { 'data-input-id': 'heavy-a' });
  const heavyBRow = findNodeByAttributes(body, { 'data-input-id': 'heavy-b' });

  assert.ok(ordinaryRow);
  assert.ok(heavyARow);
  assert.ok(heavyBRow);
  assert.doesNotMatch(ordinaryRow.innerHTML, /text-extraction-batch-plan-heavy-preview/);
  assert.match(heavyARow.innerHTML, /heavy-a_pages_01_06\.pdf/);
  assert.match(heavyARow.innerHTML, /heavy-a_pages_07_12\.pdf/);
  assert.doesNotMatch(heavyARow.innerHTML, /heavy-b_pages_01_12\.pdf/);
  assert.match(heavyBRow.innerHTML, /heavy-b_pages_01_12\.pdf/);
  assert.doesNotMatch(heavyBRow.innerHTML, /heavy-a_pages_01_06\.pdf/);
  assert.equal(findNodesByAttributes(heavyARow, { 'data-action': 'assign-input-group' }).length, 1);
  const routeTrigger = findNodeByAttributes(heavyARow, {
    'data-action': 'set-input-route',
    'data-input-id': 'heavy-a',
  });
  const unitTrigger = findNodeByAttributes(heavyARow, {
    'data-action': 'assign-input-group',
    'data-input-id': 'heavy-a',
  });
  const unitNameInput = findNodeByAttributes(body, {
    'data-action': 'rename-unit',
    'data-unit-key': 'unit-1',
  });
  assert.equal(
    routeTrigger.getAttribute('aria-label'),
    'Extraction route for \u2068heavy-a.pdf\u2069'
  );
  assert.equal(
    unitTrigger.getAttribute('aria-label'),
    'Unit assignment for \u2068heavy-a.pdf\u2069'
  );
  assert.equal(unitNameInput.getAttribute('aria-label'), 'Optional name for unit 1/1');
  assert.equal(findNodesByAttributes(heavyBRow, { 'data-action': 'assign-input-group' }).length, 1);
  assert.equal(findNodesByAttributes(heavyARow, { 'data-input-id': 'heavy-a_pages_01_06.pdf' }).length, 0);

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  await promptPromise;
});

test('batch planning modal exposes direct all-pages and range controls for ordinary PDFs', async () => {
  const harness = createHarness();
  const applyActionCalls = [];

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 1,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        tagsSummary: 'No tags',
        canConfigureTags: false,
        canMoveUp: false,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              {
                unitKey: 'unit-1',
                label: 'unit_1',
              },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      applyActionCalls.push(action);
      if (action.type !== 'set_pdf_page_selection') return;
      const input = model.units[0].inputs[0];
      if (action.pdfPageSelection.mode === 'all') {
        input.pdfPageSelection = {
          mode: 'all',
          fromPage: 1,
          toPage: 12,
          selectedPageCount: 12,
          totalPages: 12,
        };
        input.canToggleKeep = false;
        return;
      }
      input.pdfPageSelection = {
        mode: 'range',
        fromPage: action.pdfPageSelection.fromPage,
        toPage: action.pdfPageSelection.toPage,
        selectedPageCount: (action.pdfPageSelection.toPage - action.pdfPageSelection.fromPage) + 1,
        totalPages: 12,
      };
      input.canToggleKeep = true;
    },
  };

  const promptPromise = harness.prompt({ controller });
  const initialCount = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-count');
  const initialValidation = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-validation');
  assert.equal(initialCount.hidden, true);
  assert.equal(initialValidation.hidden, true);

  assert.doesNotMatch(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /edit-pages/
  );
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /data-action="set-page-mode"/
  );
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /All pages/
  );
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Page range/
  );
  assert.doesNotMatch(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Keep generated PDF/
  );
  assert.equal(
    harness.elements.textExtractionBatchPlanFailureLegend.textContent,
    'Failure behavior'
  );

  harness.elements.textExtractionBatchPlanUnits.dispatch('change', {
    target: createEventTarget(
      {
        'data-action': 'set-page-mode',
        'data-input-id': 'input-1',
      },
      { value: 'range' }
    ),
  });

  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /data-action="set-page-from"/
  );
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /data-action="set-page-to"/
  );
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Keep generated PDF/
  );

  harness.elements.textExtractionBatchPlanUnits.dispatch('input', {
    target: createEventTarget(
      {
        'data-action': 'set-page-from',
        'data-input-id': 'input-1',
      },
      { value: '4' }
    ),
  });
  harness.elements.textExtractionBatchPlanUnits.dispatch('input', {
    target: createEventTarget(
      {
        'data-action': 'set-page-to',
        'data-input-id': 'input-1',
      },
      { value: '6' }
    ),
  });

  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Selected pages:\s*3/
  );

  const pageSelectionActions = applyActionCalls.filter((action) => action.type === 'set_pdf_page_selection');
  assert.deepEqual(
    JSON.parse(JSON.stringify(pageSelectionActions[pageSelectionActions.length - 1])),
    {
      type: 'set_pdf_page_selection',
      inputId: 'input-1',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 4,
        toPage: 6,
        selectedPageCount: 3,
        totalPages: 12,
      },
    }
  );

  harness.elements.textExtractionBatchPlanUnits.dispatch('change', {
    target: createEventTarget(
      {
        'data-action': 'set-page-mode',
        'data-input-id': 'input-1',
      },
      { value: 'all' }
    ),
  });
  assert.doesNotMatch(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Keep generated PDF/
  );

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('batch planning modal shows keep control when page inputs auto-promote selection to range', async () => {
  const harness = createHarness();
  const applyActionCalls = [];

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 1,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        tagsSummary: 'No tags',
        canConfigureTags: false,
        canMoveUp: false,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              {
                unitKey: 'unit-1',
                label: 'unit_1',
              },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      applyActionCalls.push(action);
      if (action.type !== 'set_pdf_page_selection') return;
      const input = model.units[0].inputs[0];
      if (action.pdfPageSelection.mode === 'all') {
        input.pdfPageSelection = {
          mode: 'all',
          fromPage: 1,
          toPage: 12,
          selectedPageCount: 12,
          totalPages: 12,
        };
        input.canToggleKeep = false;
        return;
      }
      input.pdfPageSelection = {
        mode: 'range',
        fromPage: action.pdfPageSelection.fromPage,
        toPage: action.pdfPageSelection.toPage,
        selectedPageCount: (action.pdfPageSelection.toPage - action.pdfPageSelection.fromPage) + 1,
        totalPages: 12,
      };
      input.canToggleKeep = true;
    },
  };

  const promptPromise = harness.prompt({ controller });

  assert.doesNotMatch(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Keep generated PDF/
  );

  harness.elements.textExtractionBatchPlanUnits.dispatch('input', {
    target: createEventTarget(
      {
        'data-action': 'set-page-from',
        'data-input-id': 'input-1',
      },
      { value: '4' }
    ),
  });

  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Keep generated PDF/
  );

  const pageSelectionActions = applyActionCalls.filter((action) => action.type === 'set_pdf_page_selection');
  assert.deepEqual(
    JSON.parse(JSON.stringify(pageSelectionActions[pageSelectionActions.length - 1])),
    {
      type: 'set_pdf_page_selection',
      inputId: 'input-1',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 4,
        toPage: 12,
        selectedPageCount: 9,
        totalPages: 12,
      },
    }
  );

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('batch planning modal preserves typed invalid to-page drafts while editing', async () => {
  const harness = createHarness();
  const applyActionCalls = [];

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 1,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        tagsSummary: 'No tags',
        canConfigureTags: false,
        canMoveUp: false,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'range',
              fromPage: 10,
              toPage: 12,
              selectedPageCount: 3,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: true,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              {
                unitKey: 'unit-1',
                label: 'unit_1',
              },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      applyActionCalls.push(action);
      if (action.type !== 'set_pdf_page_selection') return;
      const input = model.units[0].inputs[0];
      input.pdfPageSelection = {
        mode: 'range',
        fromPage: action.pdfPageSelection.fromPage,
        toPage: action.pdfPageSelection.toPage,
        selectedPageCount: (action.pdfPageSelection.toPage - action.pdfPageSelection.fromPage) + 1,
        totalPages: 12,
      };
      input.canToggleKeep = true;
    },
  };

  const promptPromise = harness.prompt({ controller });

  const toInput = findNodeByAttribute(
    harness.elements.textExtractionBatchPlanUnits,
    'data-action',
    'set-page-to'
  );
  assert.ok(toInput);
  toInput.value = '';
  harness.elements.textExtractionBatchPlanUnits.dispatch('input', { target: toInput });
  assert.equal(toInput.value, '');
  assert.match(
    harness.elements.textExtractionBatchPlanUnits.innerHTML,
    /Enter a contiguous page range between 1 and 12\./
  );

  const pageSelectionActions = applyActionCalls.filter((action) => action.type === 'set_pdf_page_selection');
  assert.equal(pageSelectionActions.length, 0);

  harness.elements.textExtractionBatchPlanModalPanel.scrollTop = 89;
  toInput.focus();
  harness.translations['renderer.text_extraction.batch_plan.title'] = 'Planificar extracción por lotes';
  harness.applyTranslations();

  const refreshedToInput = findNodeByAttribute(
    harness.elements.textExtractionBatchPlanUnits,
    'data-action',
    'set-page-to'
  );
  assert.equal(harness.elements.textExtractionBatchPlanModalTitle.textContent, 'Planificar extracción por lotes');
  assert.equal(harness.elements.textExtractionBatchPlanModalPanel.scrollTop, 89);
  assert.ok(refreshedToInput);
  assert.equal(refreshedToInput.value, '');
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, true);
  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchPlanClose);

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('batch planning modal blocks start while a visible page-range draft is invalid', async () => {
  const harness = createHarness();
  harness.translations['renderer.text_extraction.pdf_options.invalid_range'] = '';
  const applyActionCalls = [];

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 1,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        tagsSummary: 'No tags',
        canConfigureTags: false,
        canMoveUp: false,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'range',
              fromPage: 10,
              toPage: 12,
              selectedPageCount: 3,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: true,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              {
                unitKey: 'unit-1',
                label: 'unit_1',
              },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      applyActionCalls.push(action);
      if (action.type !== 'set_pdf_page_selection') return;
      const input = model.units[0].inputs[0];
      input.pdfPageSelection = {
        mode: 'range',
        fromPage: action.pdfPageSelection.fromPage,
        toPage: action.pdfPageSelection.toPage,
        selectedPageCount: (action.pdfPageSelection.toPage - action.pdfPageSelection.fromPage) + 1,
        totalPages: 12,
      };
      input.canToggleKeep = true;
    },
  };

  const promptPromise = harness.prompt({ controller });

  let toInput = findNodeByAttribute(
    harness.elements.textExtractionBatchPlanUnits,
    'data-action',
    'set-page-to'
  );
  assert.ok(toInput);
  let count = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-count');
  let validation = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-validation');
  assert.equal(count.hidden, false);
  assert.equal(validation.hidden, true);

  toInput.value = '';
  harness.elements.textExtractionBatchPlanUnits.dispatch('input', { target: toInput });

  assert.equal(validation.hidden, false);
  assert.equal(validation.textContent, '');
  assert.equal(count.hidden, true);
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, true);
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  assert.equal(harness.getActiveElement(), toInput);
  assert.equal(
    harness.elements.textExtractionBatchPlanModal.getAttribute('aria-hidden'),
    'false'
  );

  harness.translations['renderer.text_extraction.pdf_options.invalid_range'] = '   ';
  harness.applyTranslations();
  toInput = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'data-action', 'set-page-to');
  count = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-count');
  validation = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-validation');
  assert.equal(validation.hidden, false);
  assert.equal(validation.textContent, '   ');
  assert.equal(toInput.value, '');
  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, true);

  toInput.value = '11';
  harness.elements.textExtractionBatchPlanUnits.dispatch('input', { target: toInput });

  assert.equal(harness.elements.textExtractionBatchPlanStart.disabled, false);
  assert.equal(validation.hidden, true);
  assert.equal(validation.textContent, '');
  assert.equal(count.hidden, false);
  assert.equal(count.textContent, 'Selected pages: 2');
  harness.translations['renderer.text_extraction.pdf_options.selected_page_count_label'] = '';
  harness.applyTranslations();
  count = findNodeByAttribute(harness.elements.textExtractionBatchPlanUnits, 'class', 'text-extraction-batch-plan-page-scope-count');
  assert.equal(count.textContent, '2');
  assert.equal(count.hidden, false);
  harness.elements.textExtractionBatchPlanStart.dispatch('click');
  const result = await promptPromise;
  assert.deepEqual(
    JSON.parse(JSON.stringify(result)),
    { action: 'start' }
  );

  const pageSelectionActions = applyActionCalls.filter((action) => action.type === 'set_pdf_page_selection');
  assert.deepEqual(
    JSON.parse(JSON.stringify(pageSelectionActions[pageSelectionActions.length - 1])),
    {
      type: 'set_pdf_page_selection',
      inputId: 'input-1',
      pdfPageSelection: {
        mode: 'range',
        fromPage: 10,
        toPage: 11,
        selectedPageCount: 2,
        totalPages: 12,
      },
    }
  );
});

test('batch planning modal preserves panel scroll and control focus across rerenders', async () => {
  let scrollOptions;
  let scrollPositionBeforeReveal;
  const harness = createHarness({
    onComboboxScrollIntoView(options) {
      scrollOptions = options;
      scrollPositionBeforeReveal = harness.elements.textExtractionBatchPlanModalPanel.scrollTop;
      harness.elements.textExtractionBatchPlanModalPanel.scrollTop = 180;
    },
  });

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 2,
    units: [
      {
        unitKey: 'unit-1',
        title: 'unit_1',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: false,
        canMoveDown: true,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample-a.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'unit_1' },
              { unitKey: 'unit-2', label: 'unit_2' },
            ],
            heavySplitActive: false,
          },
        ],
      },
      {
        unitKey: 'unit-2',
        title: 'unit_2',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: true,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-2',
            fileName: 'sample-b.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 8,
              selectedPageCount: 8,
              totalPages: 8,
            },
            pdfTotalPages: 8,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-2',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'unit_1' },
              { unitKey: 'unit-2', label: 'unit_2' },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      if (action.type !== 'assign_input_group') return;
      model.units[0].inputs[0].groupKey = 'unit-2';
      model.units[1].inputs.push(model.units[0].inputs[0]);
      model.units[0].inputs = [];
      model.unitCount = 1;
      model.units = [
        {
          ...model.units[1],
          unitKey: 'unit-2',
          title: 'unit_2',
          canMoveUp: false,
          canMoveDown: false,
        },
      ];
      model.units[0].inputs[0].groupOptions = [
        { unitKey: 'unit-2', label: 'unit_2' },
      ];
      model.units[0].inputs[1].groupOptions = [
        { unitKey: 'unit-2', label: 'unit_2' },
      ];
    },
  };

  const promptPromise = harness.prompt({ controller });
  harness.elements.textExtractionBatchPlanModalPanel.scrollTop = 135;

  const unitSelect = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'assign-input-group',
      'data-input-id': 'input-1',
    }
  );
  assert.ok(unitSelect);
  unitSelect.focus();
  unitSelect.value = '__new__';
  unitSelect.dispatch('change');

  const scrollTop = harness.elements.textExtractionBatchPlanModalPanel.scrollTop;
  const activeElement = harness.getActiveElement();
  const rebuiltUnitSelect = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'assign-input-group',
      'data-input-id': 'input-1',
    }
  );
  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(scrollPositionBeforeReveal, 135);
  assert.equal(scrollTop, 180);
  assert.equal(scrollOptions.block, 'nearest');
  assert.equal(scrollOptions.inline, 'nearest');
  assert.equal(scrollOptions.container, 'nearest');
  assert.ok(rebuiltUnitSelect);
  assert.notEqual(rebuiltUnitSelect, unitSelect);
  assert.ok(activeElement === rebuiltUnitSelect, 'focus must move to the rebuilt trigger');
  assert.equal(result, null);
});

test('batch planning modal focuses the top Close button and restores prior focus on close', async () => {
  const harness = createHarness();
  const controller = {
    getViewModel() {
      return {
        flowKind: 'batch',
        failurePolicy: 'finish_unit_after_last_success',
        startDisabled: false,
        unitCount: 1,
        units: [],
      };
    },
    applyAction() {},
  };

  harness.elements.outsideLauncher.focus();
  harness.elements.textExtractionBatchPlanModalPanel.scrollTop = 155;

  const promptPromise = harness.prompt({ controller });

  assert.equal(harness.getActiveElement(), harness.elements.textExtractionBatchPlanClose);
  assert.equal(harness.elements.textExtractionBatchPlanModalPanel.scrollTop, 0);

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
  assert.equal(harness.getActiveElement(), harness.elements.outsideLauncher);
});

test('batch planning modal updates unit assignment dropdown labels immediately after renaming a unit', async () => {
  const harness = createHarness();

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 2,
    units: [
      {
        unitKey: 'unit-1',
        title: 'Unit 1',
        customName: '',
        displayLabel: 'Unit 1',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: false,
        canMoveDown: true,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample-a.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
              { unitKey: 'unit-2', label: 'Unit 2' },
            ],
            heavySplitActive: false,
          },
        ],
      },
      {
        unitKey: 'unit-2',
        title: 'Unit 2',
        customName: '',
        displayLabel: 'Unit 2',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: true,
        canMoveDown: false,
        inputs: [
          {
            inputId: 'input-2',
            fileName: 'sample-b.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 8,
              selectedPageCount: 8,
              totalPages: 8,
            },
            pdfTotalPages: 8,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-2',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
              { unitKey: 'unit-2', label: 'Unit 2' },
            ],
            heavySplitActive: false,
          },
        ],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      if (action.type !== 'rename_unit') return;
      model.units[0].customName = action.name;
      model.units[0].title = action.name ? `Unit 1 - ${action.name}` : 'Unit 1';
      model.units[0].inputs[0].groupOptions = [
        { unitKey: 'unit-1', label: action.name ? `Unit 1 - ${action.name}` : 'Unit 1' },
        { unitKey: 'unit-2', label: 'Unit 2' },
      ];
      model.units[1].inputs[0].groupOptions = [
        { unitKey: 'unit-1', label: action.name ? `Unit 1 - ${action.name}` : 'Unit 1' },
        { unitKey: 'unit-2', label: 'Unit 2' },
      ];
    },
  };

  const promptPromise = harness.prompt({ controller });

  const renameInput = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'rename-unit',
      'data-unit-key': 'unit-1',
    }
  );
  assert.ok(renameInput);
  renameInput.value = 'Essays';
  harness.elements.textExtractionBatchPlanUnits.dispatch('input', { target: renameInput });

  const unitComboboxTrigger = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'assign-input-group',
      'data-input-id': 'input-1',
    }
  );
  assert.ok(unitComboboxTrigger);
  assert.equal(
    unitComboboxTrigger._comboboxOptions().some((option) => option.label === 'Unit 1 - Essays'),
    true
  );
  assert.equal(renameInput.maxLength, 25);

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('batch planning modal uses icon buttons for move/remove actions and normal size for tags', async () => {
  const harness = createHarness();

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 2,
    units: [
      {
        unitKey: 'unit-1',
        title: 'Unit 1',
        customName: '',
        displayLabel: 'Unit 1',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: false,
        canMoveDown: true,
        inputs: [
          {
            inputId: 'input-1',
            fileName: 'sample-a.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: true,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
              { unitKey: 'unit-2', label: 'Unit 2' },
            ],
            heavySplitActive: false,
          },
          {
            inputId: 'input-2',
            fileName: 'sample-b.pdf',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: true,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 8,
              selectedPageCount: 8,
              totalPages: 8,
            },
            pdfTotalPages: 8,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: true,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
              { unitKey: 'unit-2', label: 'Unit 2' },
            ],
            heavySplitActive: false,
          },
        ],
      },
      {
        unitKey: 'unit-2',
        title: 'Unit 2',
        customName: '',
        displayLabel: 'Unit 2',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: true,
        canMoveDown: false,
        inputs: [],
      },
    ],
  };

  const controller = {
    getViewModel() {
      return model;
    },
    applyAction() {},
  };

  const promptPromise = harness.prompt({ controller });

  const moveUpButton = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'move-input-up',
      'data-input-id': 'input-2',
    }
  );
  assert.ok(moveUpButton);
  assert.equal(moveUpButton.getAttribute('data-tot-icon'), 'arrow-up-strong');
  assert.equal(moveUpButton.getAttribute('aria-label'), 'Move up');
  assert.equal(moveUpButton.getAttribute('data-tot-tooltip'), 'Move up');
  assert.equal(moveUpButton.title, '');
  assert.match(moveUpButton.className, /btn-standard--square/);

  const removeButton = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'remove-input',
      'data-input-id': 'input-1',
    }
  );
  assert.ok(removeButton);
  assert.equal(removeButton.getAttribute('data-tot-icon'), 'trash');
  assert.equal(removeButton.getAttribute('aria-label'), 'Remove');
  assert.equal(removeButton.getAttribute('data-tot-tooltip'), 'Remove');
  assert.equal(removeButton.title, '');
  assert.match(removeButton.className, /btn-standard--square/);

  const tagsButton = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'edit-tags',
      'data-unit-key': 'unit-1',
    }
  );
  assert.ok(tagsButton);
  assert.equal(tagsButton.textContent, 'Tags');
  assert.equal(tagsButton.getAttribute('aria-label'), null);
  assert.equal(tagsButton.getAttribute('data-tot-tooltip'), null);
  assert.equal(tagsButton.title, '');
  assert.doesNotMatch(tagsButton.className, /btn-standard--square/);

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});

test('batch planning modal hides the non-editable pages summary for non-PDF inputs', async () => {
  const harness = createHarness();

  const model = {
    flowKind: 'batch',
    failurePolicy: 'finish_unit_after_last_success',
    startDisabled: false,
    unitCount: 2,
    units: [
      {
        unitKey: 'unit-1',
        title: 'Unit 1',
        customName: '',
        displayLabel: 'Unit 1',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: false,
        canMoveDown: true,
        inputs: [
          {
            inputId: 'input-pdf',
            fileName: 'heavy.pdf',
            failureDescriptionKey: '',
            activeRoute: 'ocr',
            routeOptions: ['native', 'ocr'],
            pagesSummary: 'All pages',
            canEditPages: false,
            pdfPageSelection: {
              mode: 'all',
              fromPage: 1,
              toPage: 12,
              selectedPageCount: 12,
              totalPages: 12,
            },
            pdfTotalPages: 12,
            canToggleKeep: true,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
            ],
            heavySplitActive: true,
          },
          {
            inputId: 'input-text',
            fileName: 'notes.txt',
            failureDescriptionKey: '',
            activeRoute: 'native',
            routeOptions: ['native'],
            pagesSummary: '',
            canEditPages: false,
            pdfPageSelection: null,
            pdfTotalPages: 1,
            canToggleKeep: false,
            keepGeneratedPdf: false,
            groupKey: 'unit-1',
            canMoveUp: false,
            canMoveDown: false,
            groupOptions: [
              { unitKey: 'unit-1', label: 'Unit 1' },
            ],
            heavySplitActive: false,
          },
        ],
      },
      {
        unitKey: 'unit-2',
        title: 'Unit 2',
        customName: '',
        displayLabel: 'Unit 2',
        tagsSummary: 'No tags',
        canConfigureTags: true,
        canMoveUp: true,
        canMoveDown: false,
        inputs: [],
      },
    ],
  };

  const appliedActions = [];
  const controller = {
    getViewModel() {
      return model;
    },
    applyAction(action) {
      appliedActions.push(action);
      if (action.type === 'set_input_route') {
        model.units[0].inputs[0].activeRoute = action.route;
      }
    },
  };

  const promptPromise = harness.prompt({ controller });

  const heavyRemoveButton = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'remove-input',
      'data-input-id': 'input-pdf',
    }
  );
  const textRemoveButton = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'remove-input',
      'data-input-id': 'input-text',
    }
  );
  assert.ok(heavyRemoveButton);
  assert.ok(textRemoveButton);

  const heavyRow = heavyRemoveButton.parentNode.parentNode.parentNode.parentNode;
  const textRow = textRemoveButton.parentNode.parentNode.parentNode.parentNode;

  assert.match(heavyRow.innerHTML, /All pages/);
  assert.doesNotMatch(textRow.innerHTML, /All pages/);

  const routeComboboxTrigger = findNodeByAttributes(
    harness.elements.textExtractionBatchPlanUnits,
    {
      'data-action': 'set-input-route',
      'data-input-id': 'input-pdf',
    }
  );
  assert.ok(routeComboboxTrigger);
  routeComboboxTrigger.value = 'native';
  routeComboboxTrigger.dispatch('change');
  assert.equal(appliedActions.at(-1).type, 'set_input_route');
  assert.equal(appliedActions.at(-1).inputId, 'input-pdf');
  assert.equal(appliedActions.at(-1).route, 'native');

  harness.elements.textExtractionBatchPlanCancel.dispatch('click');
  const result = await promptPromise;
  assert.equal(result, null);
});
