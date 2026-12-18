'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { loadRendererCrono } = require('../../helpers/renderer_crono_test_harness');

function createDisplayElement(value = '') {
  const attributes = {};

  return {
    value,
    disabled: false,
    classList: {
      toggle() {},
    },
    setAttribute(name, attributeValue) {
      attributes[name] = String(attributeValue);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

function createController(crono, getCurrentText) {
  const cronoDisplay = createDisplayElement('00:00:00');
  const realWpmDisplay = { innerHTML: '&nbsp;' };
  const controller = crono.createController({
    elements: {
      cronoDisplay,
      realWpmDisplay,
    },
    contarTexto(text) {
      return { palabras: text === 'restored text' ? 120 : 0 };
    },
    obtenerSeparadoresDeNumeros: () => ({ separadorMiles: '.', separadorDecimal: ',' }),
    formatearNumero(value) {
      return String(value);
    },
    getCurrentText,
  });

  return { controller, cronoDisplay, realWpmDisplay };
}

test('stopwatch action name follows state and translation changes without repeating tick updates', (t) => {
  const { crono } = loadRendererCrono(t);
  const toggle = createDisplayElement();
  const setAttribute = toggle.setAttribute;
  let nameWrites = 0;
  toggle.setAttribute = (name, value) => {
    if (name === 'aria-label') nameWrites += 1;
    setAttribute(name, value);
  };
  const controller = crono.createController({ elements: { tToggle: toggle } });

  controller.handleState({ elapsed: 1000, running: true });
  controller.updateToggleNames({ start: 'Start stopwatch', pause: 'Pause stopwatch' });
  assert.equal(toggle.getAttribute('aria-label'), 'Pause stopwatch');
  controller.handleState({ elapsed: 2000, running: true });
  assert.equal(nameWrites, 1);
  controller.updateToggleNames({ start: 'Iniciar cronómetro', pause: 'Pausar cronómetro' });
  assert.equal(toggle.getAttribute('aria-label'), 'Pausar cronómetro');
  controller.handleState({ elapsed: 2000, running: false });
  assert.equal(toggle.getAttribute('aria-label'), 'Iniciar cronómetro');
  controller.handleState({ elapsed: 0, running: false });
  assert.equal(toggle.getAttribute('aria-label'), 'Iniciar cronómetro');
  assert.equal(nameWrites, 3);
});

test('Real WPM formatting receives the canonical application-language ID', (t) => {
  const { crono } = loadRendererCrono(t);
  const languageIds = [];
  const controller = crono.createController({
    elements: {
      cronoDisplay: createDisplayElement('00:00:00'),
      realWpmDisplay: { innerHTML: '&nbsp;', textContent: '' },
    },
    contarTexto() {
      return { palabras: 120 };
    },
    obtenerSeparadoresDeNumeros(languageId) {
      languageIds.push(languageId);
      assert.equal(languageId, 'app-french-canada');
      return { separadorMiles: ' ', separadorDecimal: ',' };
    },
    formatearNumero(value) {
      return String(value);
    },
    getLanguageId() {
      return 'app-french-canada';
    },
    getCurrentText() {
      return 'un deux';
    },
  });

  controller.handleState({ elapsed: 60000, running: false });

  assert.deepEqual(languageIds, ['app-french-canada']);
});

test('empty current text preserves stopwatch state and allows cumulative Real WPM after text returns', (t) => {
  const { crono } = loadRendererCrono(t);
  let currentText = '';
  const { controller, cronoDisplay, realWpmDisplay } = createController(crono, () => currentText);

  controller.handleState({ elapsed: 60000, running: true });
  realWpmDisplay.textContent = '120 WPM';
  controller.handleTextChange('prior text', '');
  let state = controller.getState();
  assert.equal(state.elapsed, 60000);
  assert.equal(state.running, true);
  assert.equal(cronoDisplay.value, '00:01:00');
  assert.equal(realWpmDisplay.textContent, '\u00a0');

  currentText = 'restored text';
  controller.handleTextChange('', currentText);
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  controller.handleState({ elapsed: 60000, running: false });

  state = controller.getState();
  assert.equal(state.elapsed, 60000);
  assert.equal(state.running, false);
  assert.equal(cronoDisplay.value, '00:01:00');
  assert.equal(realWpmDisplay.textContent, '120 WPM');
});

test('a failed Real WPM calculation clears the old result and later calculation restores it', (t) => {
  const { crono } = loadRendererCrono(t);
  const realWpmDisplay = { textContent: '' };
  const realWpmUnavailable = { hidden: true };
  const controller = crono.createController({
    elements: { realWpmDisplay, realWpmUnavailable },
    contarTexto: () => ({ palabras: 60 }),
    obtenerSeparadoresDeNumeros() { return {}; },
    formatearNumero: String,
    getCurrentText: () => 'initial text',
  });
  controller.handleState({ elapsed: 60000, running: false });
  assert.equal(realWpmDisplay.textContent, '60 WPM');

  controller.updateDeps({ obtenerSeparadoresDeNumeros() { throw new Error('format unavailable'); } });
  controller.handleTextChange('initial text', 'new text');
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  assert.equal(realWpmUnavailable.hidden, false);

  controller.updateDeps({ obtenerSeparadoresDeNumeros() { return {}; } });
  controller.handleTextChange('new text', 'more text');
  assert.equal(realWpmDisplay.textContent, '60 WPM');
  assert.equal(realWpmUnavailable.hidden, true);
});

test('reset clears an established Real WPM result', (t) => {
  const { crono } = loadRendererCrono(t);
  const realWpmDisplay = { textContent: '' };
  const controller = crono.createController({
    elements: { realWpmDisplay },
    contarTexto: () => ({ palabras: 60 }),
    obtenerSeparadoresDeNumeros() { return {}; },
    formatearNumero: String,
    getCurrentText: () => 'initial text',
  });
  controller.handleState({ elapsed: 60000, running: false });
  assert.equal(realWpmDisplay.textContent, '60 WPM');
  controller.handleState({ elapsed: 0, running: false });
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  assert.equal(controller.getState().elapsed, 0);
});
