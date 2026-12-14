'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createClassList(element) {
  const values = new Set();
  return {
    add(...names) {
      names.forEach((name) => values.add(name));
      element.className = [...values].join(' ');
    },
    remove(...names) {
      names.forEach((name) => values.delete(name));
      element.className = [...values].join(' ');
    },
    contains(name) {
      return values.has(name);
    },
  };
}

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener(type, listener) {
      const entries = listeners.get(type) || [];
      listeners.set(type, entries.filter((entry) => entry !== listener));
    },
    dispatch(type, event = {}) {
      const safeEvent = {
        target: this,
        defaultPrevented: false,
        propagationStopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this.propagationStopped = true; },
        ...event,
      };
      (listeners.get(type) || []).slice().forEach((listener) => listener(safeEvent));
      return safeEvent;
    },
  };
}

function createElement(tagName = 'div') {
  const element = createEventTarget();
  const attributes = {};
  const children = [];
  Object.assign(element, {
    tagName,
    id: '',
    className: '',
    dataset: {},
    value: '',
    textContent: '',
    hidden: false,
    disabled: false,
    readOnly: false,
    parentNode: null,
    children,
    appendChild(child) {
      child.parentNode = this;
      children.push(child);
      return child;
    },
    replaceChildren(...nextChildren) {
      children.splice(0, children.length);
      nextChildren.forEach((child) => this.appendChild(child));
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
    contains(node) {
      let current = node;
      while (current) {
        if (current === this) return true;
        current = current.parentNode;
      }
      return false;
    },
    focus(options) {
      this.focused = true;
      this.focusOptions = options;
      this.focusCount = (this.focusCount || 0) + 1;
    },
    select() {
      this.selected = true;
    },
    scrollIntoView(options) {
      this.scrollOptions = options;
    },
  });
  element.classList = createClassList(element);
  return element;
}

function createHarness() {
  const document = createEventTarget();
  document.body = createElement('body');
  document.createElement = (tagName) => createElement(tagName);
  const window = Object.assign(createEventTarget(), {
    setTimeout,
    clearTimeout,
  });
  const sandbox = { window, document, console };
  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/combobox.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/combobox.js' });
  return { document, window, create: window.RendererCombobox.create };
}

test('select mode renders ARIA state, skips disabled options, and commits through keyboard', () => {
  const harness = createHarness();
  const host = createElement();
  const changes = [];
  const controller = harness.create({
    host,
    mode: 'select',
    options: [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta', disabled: true },
      { value: 'c', label: 'Charlie' },
    ],
    value: 'a',
    ariaLabel: 'Choice',
    onChange(value, option) {
      changes.push([value, option.label]);
    },
  });
  const [input, popup] = host.children;
  const [listbox] = popup.children;

  assert.equal(input.type, 'button');
  assert.equal(input.getAttribute('dir'), 'auto');
  assert.equal(input.autocomplete, undefined);
  assert.equal(input.placeholder, undefined);
  assert.equal(input.value, 'Alpha');
  assert.equal(input.getAttribute('role'), 'combobox');
  assert.equal(input.getAttribute('aria-label'), 'Choice');
  assert.equal(input.getAttribute('aria-expanded'), 'false');

  input.dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(input.getAttribute('aria-expanded'), 'true');
  assert.equal(listbox.hidden, false);
  input.dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-2'), true);
  input.dispatch('keydown', { key: 'Enter' });

  assert.equal(controller.getValue(), 'c');
  assert.equal(input.value, 'Charlie');
  assert.equal(input.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(changes, [['c', 'Charlie']]);
});

test('combobox distinguishes omitted and explicitly empty names', () => {
  const { create } = createHarness();
  const host = createElement();
  const controller = create({ host, mode: 'select', ariaLabel: 'Choice' });
  const [input] = host.children;
  controller.update({ disabled: false });
  assert.equal(input.getAttribute('aria-label'), 'Choice');
  controller.update({ ariaLabel: '' });
  assert.equal(input.getAttribute('aria-label'), '');
  controller.update({ ariaLabelledBy: 'label-id', ariaLabel: 'ignored' });
  assert.equal(input.getAttribute('aria-labelledby'), 'label-id');
  assert.equal(input.getAttribute('aria-label'), null);
});

test('option hover moves active state without committing and ignores disabled options', () => {
  const harness = createHarness();
  const host = createElement();
  const changes = [];
  const actions = [];
  const controller = harness.create({
    host,
    mode: 'editable',
    options: [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta', disabled: true },
      { action: 'create', label: 'Create option' },
      { value: 'c', label: 'Charlie' },
    ],
    value: 'a',
    onChange(value) { changes.push(value); },
    onAction(option) { actions.push(option.action); },
  });
  const [input, popup] = host.children;
  const [listbox] = popup.children;

  controller.open();
  listbox.children[3].dispatch('mouseenter');
  assert.equal(listbox.children[0].classList.contains('is-active'), false);
  assert.equal(listbox.children[3].classList.contains('is-active'), true);
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-3'), true);
  assert.equal(controller.getValue(), 'a');
  assert.deepEqual(changes, []);

  listbox.children[1].dispatch('mouseenter');
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-3'), true);
  input.dispatch('keydown', { key: 'Enter' });
  assert.equal(controller.getValue(), 'c');
  assert.deepEqual(changes, ['c']);

  controller.open();
  listbox.children[2].dispatch('mouseenter');
  input.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(actions, ['create']);
  assert.equal(controller.getValue(), 'c');
  assert.equal(input.getAttribute('aria-expanded'), 'true');
});

test('select type-ahead, Home/End, updates, focus, and disabled state follow the controller contract', () => {
  const harness = createHarness();
  const host = createElement();
  let changeCount = 0;
  const controller = harness.create({
    host,
    mode: 'select',
    options: [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Bravo' },
      { value: 'c', label: 'Charlie' },
    ],
    value: 'a',
    onChange() { changeCount += 1; },
  });
  const input = host.children[0];

  controller.update({ value: 'b' });
  assert.equal(controller.getValue(), 'b');
  assert.equal(changeCount, 0);
  input.dispatch('keydown', { key: 'c' });
  input.dispatch('keydown', { key: 'Enter' });
  assert.equal(controller.getValue(), 'c');

  controller.open();
  controller.update({ options: [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Bravo' },
    { value: 'c', label: 'Updated Charlie' },
  ] });
  assert.equal(input.value, 'Updated Charlie');
  assert.equal(changeCount, 1);
  const homeEvent = input.dispatch('keydown', { key: 'Home' });
  assert.equal(homeEvent.defaultPrevented, true);
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-0'), true);
  const endEvent = input.dispatch('keydown', { key: 'End' });
  assert.equal(endEvent.defaultPrevented, true);
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-2'), true);
  controller.close();
  const closedHomeEvent = input.dispatch('keydown', { key: 'Home' });
  assert.equal(closedHomeEvent.defaultPrevented, true);
  assert.equal(input.getAttribute('aria-expanded'), 'true');
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-0'), true);
  controller.close();
  controller.focus();
  assert.equal(input.focused, true);
  controller.update({ disabled: true });
  assert.equal(input.disabled, true);
  controller.open();
  assert.equal(input.getAttribute('aria-expanded'), 'false');
});

test('editable mode leaves Home/End navigation to the native input', () => {
  const harness = createHarness();
  const host = createElement();
  const controller = harness.create({
    host,
    mode: 'editable',
    options: [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Bravo' },
      { value: 'c', label: 'Charlie' },
    ],
    value: 'b',
  });
  const input = host.children[0];
  assert.equal(input.getAttribute('dir'), null);

  function assertInputNavigationIsUnintercepted(eventInit, expectedExpanded, expectedActiveOptionId) {
    input.value = 'Bravx';
    input.selectionStart = 2;
    input.selectionEnd = 2;
    const keyEvent = input.dispatch('keydown', eventInit);
    assert.equal(keyEvent.defaultPrevented, false);
    assert.equal(input.getAttribute('aria-expanded'), expectedExpanded);
    assert.equal(input.getAttribute('aria-activedescendant'), expectedActiveOptionId);
    assert.equal(input.value, 'Bravx');
    assert.equal(input.selectionStart, 2);
    assert.equal(input.selectionEnd, 2);
  }

  for (const key of ['Home', 'End']) {
    assertInputNavigationIsUnintercepted({ key }, 'false', null);
  }

  controller.open();
  const activeOptionId = input.getAttribute('aria-activedescendant');
  const modifierCases = [{}, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }];
  for (const key of ['Home', 'End']) {
    for (const modifiers of modifierCases) {
      assertInputNavigationIsUnintercepted({ key, ...modifiers }, 'true', activeOptionId);
    }
  }
});

test('editable mode filters, restores committed text, and leaves actions non-committing and open', () => {
  const harness = createHarness();
  const host = createElement();
  const actions = [];
  const changes = [];
  const controller = harness.create({
    host,
    mode: 'editable',
    options: [
      { value: '', label: 'None', variant: 'clear' },
      { value: 'easy', label: 'Easy' },
    ],
    value: 'easy',
    placeholder: 'Search',
    noResultsLabel: 'No results',
    resolveOptions(query, options) {
      if (query === 'New') return [{ action: 'create', label: 'Create New', variant: 'create' }];
      if (query === 'blocked') return [{ action: 'create', label: 'Blocked', disabled: true }];
      if (query === 'missing') return [];
      return options;
    },
    onChange(value) {
      changes.push(value);
    },
    onAction(option, owner) {
      actions.push([option.action, owner === controller]);
    },
  });
  const [input, popup] = host.children;
  const [listbox, status] = popup.children;

  input.dispatch('click');
  input.value = 'New';
  input.dispatch('input');
  controller.update({ options: [{ value: '', label: 'None', variant: 'clear' }, { value: 'easy', label: 'Updated Easy' }] });
  assert.equal(input.value, 'New');
  assert.equal(listbox.children[0].dataset.variant, 'create');
  input.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(actions, [['create', true]]);
  assert.equal(controller.getValue(), 'easy');
  assert.equal(input.getAttribute('aria-expanded'), 'true');

  input.value = 'blocked';
  input.dispatch('input');
  input.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(actions, [['create', true]]);

  input.dispatch('keydown', { key: 'Escape' });
  assert.equal(input.value, 'Updated Easy');
  controller.update({ value: '' });
  assert.equal(input.value, '');
  controller.update({ value: 'easy' });
  input.dispatch('click');
  input.value = 'missing';
  input.dispatch('input');
  assert.equal(status.textContent, 'No results');
  assert.equal(listbox.hidden, true);
  input.dispatch('keydown', { key: 'Tab' });
  assert.equal(input.value, 'Updated Easy');
  input.dispatch('click');
  listbox.children[0].dispatch('click');
  assert.equal(controller.getValue(), '');
  assert.equal(input.value, '');
  assert.deepEqual(changes, ['']);
});

test('only one popup stays open; outside clicks close it; destroy removes generated DOM', () => {
  const harness = createHarness();
  const firstHost = createElement();
  const secondHost = createElement();
  const first = harness.create({ host: firstHost, mode: 'select', options: [], value: '' });
  const second = harness.create({ host: secondHost, mode: 'select', options: [], value: '' });

  first.open();
  assert.equal(first.isOpen(), true);
  second.open();
  assert.equal(first.isOpen(), false);
  assert.equal(second.isOpen(), true);

  harness.document.dispatch('mousedown', { target: createElement() });
  assert.equal(second.isOpen(), false);
  second.destroy();
  assert.equal(secondHost.children.length, 0);
  assert.equal(secondHost.classList.contains('renderer-combobox'), false);
  first.destroy();
});

test('empty popup remains open without exposing an empty listbox or a fictitious status', () => {
  const { create } = createHarness();
  const host = createElement();
  const controller = create({ host, mode: 'select', options: [], value: '' });
  const [input, popup, announcement] = host.children;
  const [listbox, status] = popup.children;
  controller.open();
  assert.equal(controller.isOpen(), true);
  assert.equal(popup.hidden, false);
  assert.equal(listbox.hidden, true);
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, '');
  assert.equal(announcement.getAttribute('role'), 'status');
  assert.equal(announcement.textContent, '');
  assert.equal(input.getAttribute('aria-expanded'), 'false');
  controller.update({ noResultsLabel: 'No presets' });
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, 'No presets');
  assert.equal(status.getAttribute('aria-hidden'), 'true');
  assert.equal(announcement.textContent, 'No presets');
  controller.update({ noResultsLabel: '' });
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, '');
  assert.equal(announcement.textContent, '');
  controller.update({ noResultsLabel: 'No presets' });
  controller.close();
  assert.equal(announcement.textContent, '');
  controller.open();
  assert.equal(announcement.textContent, 'No presets');
  controller.update({ options: [{ value: 'a', label: 'Alpha' }] });
  assert.equal(status.hidden, true);
  assert.equal(listbox.hidden, false);
  assert.equal(input.getAttribute('aria-expanded'), 'true');
  assert.equal(input.getAttribute('aria-activedescendant'), listbox.children[0].id);
  controller.destroy();
});

test('Space distinguishes type-ahead from selection and focus movement dismisses without committing', () => {
  const { create, document, window } = createHarness();
  const host = createElement();
  const changes = [];
  const controller = create({ host, mode: 'select', value: 'a', options: [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta one' },
    { value: 'c', label: 'Betaonly' },
  ], onChange: (value) => changes.push(value) });
  const input = controller.input;
  const modifiedSpace = input.dispatch('keydown', { key: ' ', ctrlKey: true });
  assert.equal(modifiedSpace.defaultPrevented, true);
  assert.equal(controller.isOpen(), false);
  input.dispatch('keydown', { key: ' ' });
  assert.equal(controller.isOpen(), true);
  for (const key of 'beta') input.dispatch('keydown', { key });
  input.dispatch('keydown', { key: ' ' });
  input.dispatch('keydown', { key: 'o' });
  assert.equal(controller.isOpen(), true);
  assert.equal(controller.getValue(), 'a');
  assert.equal(input.getAttribute('aria-activedescendant').endsWith('-option-1'), true);
  input.dispatch('keydown', { key: 'Enter' });
  assert.equal(controller.getValue(), 'b');
  assert.deepEqual(changes, ['b']);
  input.dispatch('keydown', { key: ' ' });
  assert.equal(controller.isOpen(), true);
  input.dispatch('keydown', { key: 'ArrowUp' });
  controller.popup.dispatch('mousedown', { target: controller.popup });
  document.dispatch('focusin', { target: document.body, relatedTarget: input });
  assert.equal(controller.isOpen(), true);
  assert.equal(input.focused, true);
  assert.equal(input.focusOptions.preventScroll, true);
  const focusCount = input.focusCount;
  document.dispatch('mouseup', { target: createElement('div') });
  document.dispatch('focusin', { target: document.body, relatedTarget: input });
  assert.equal(input.focusCount, focusCount);
  assert.equal(controller.isOpen(), false);
  controller.open();
  controller.popup.dispatch('mousedown', { target: controller.popup });
  window.dispatch('blur');
  document.dispatch('focusin', { target: document.body, relatedTarget: input });
  assert.equal(input.focusCount, focusCount);
  assert.equal(controller.isOpen(), false);
  controller.open();
  document.dispatch('focusin', { target: createElement('button') });
  assert.equal(controller.isOpen(), false);
  assert.equal(controller.getValue(), 'b');
  controller.destroy();
});
