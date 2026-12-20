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

function createController(crono, options = {}) {
  const cronoDisplay = createDisplayElement('00:00:00');
  const realWpmDisplay = { textContent: '\u00a0' };
  const realWpmUnavailable = { hidden: true };
  let count = { stats: null, inputVersion: 0 };
  const controller = crono.createController({
    elements: { cronoDisplay, realWpmDisplay, realWpmUnavailable },
    getCurrentCount: () => count,
    obtenerSeparadoresDeNumeros: () => ({ separadorMiles: '.', separadorDecimal: ',' }),
    formatearNumero: String,
    ...options,
  });
  return {
    controller,
    cronoDisplay,
    realWpmDisplay,
    realWpmUnavailable,
    publish(stats, inputVersion, failed = false) {
      count = { stats, inputVersion, failed };
      controller.handleCountChange();
    },
  };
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
  const controller = crono.createController({ elements: { tToggle: toggle }, getCurrentCount: () => ({ stats: null }) });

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

test('Real WPM uses both observed stopwatch state and the current count, in either order', (t) => {
  const { crono } = loadRendererCrono(t);
  for (const countFirst of [true, false]) {
    const languageIds = [];
    const { controller, publish, realWpmDisplay } = createController(crono, {
      getLanguageId: () => 'app-french-canada',
      obtenerSeparadoresDeNumeros(languageId) {
        languageIds.push(languageId);
        return { separadorMiles: ' ', separadorDecimal: ',' };
      },
    });
    const pause = () => controller.handleState({ elapsed: 60000, running: false });
    const count = () => publish({ palabras: 120 }, 1);
    (countFirst ? count : pause)();
    assert.equal(realWpmDisplay.textContent, '\u00a0');
    (countFirst ? pause : count)();
    assert.equal(realWpmDisplay.textContent, '120 WPM');
    pause();
    count();
    assert.deepEqual(languageIds, ['app-french-canada']);
  }
});

test('text or count-context changes during running clear the obsolete rate until pause', (t) => {
  const { crono } = loadRendererCrono(t);
  const { controller, publish, cronoDisplay, realWpmDisplay } = createController(crono);
  publish({ palabras: 60 }, 1);
  controller.handleState({ elapsed: 60000, running: false });
  controller.handleState({ elapsed: 60000, running: true });
  assert.equal(realWpmDisplay.textContent, '60 WPM');

  publish(null, 1);
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  publish({ palabras: 60 }, 1);
  assert.equal(realWpmDisplay.textContent, '60 WPM');

  publish({ palabras: 0 }, 2);
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  publish({ palabras: 120 }, 3);
  controller.refreshNumberFormatting();
  assert.equal(realWpmDisplay.textContent, '\u00a0');

  controller.handleState({ elapsed: 90000, running: false });
  assert.equal(cronoDisplay.value, '00:01:30');
  assert.equal(realWpmDisplay.textContent, '80 WPM');
  controller.handleState({ elapsed: 0, running: false });
  assert.equal(realWpmDisplay.textContent, '\u00a0');
});

test('failed formatting retains the numeric result and permits reformatting while running', (t) => {
  const { crono } = loadRendererCrono(t);
  let allowFormatting = false;
  const { controller, publish, realWpmDisplay, realWpmUnavailable } = createController(crono, {
    obtenerSeparadoresDeNumeros() {
      if (!allowFormatting) throw new Error('format unavailable');
      return {};
    },
  });
  publish({ palabras: 60 }, 1);
  controller.handleState({ elapsed: 30000, running: false });
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  assert.equal(realWpmUnavailable.hidden, false);

  controller.handleState({ elapsed: 90000, running: true });
  allowFormatting = true;
  controller.refreshNumberFormatting();
  assert.equal(realWpmDisplay.textContent, '120 WPM');
  assert.equal(realWpmUnavailable.hidden, true);

  allowFormatting = false;
  controller.refreshNumberFormatting();
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  assert.equal(realWpmUnavailable.hidden, false);
  allowFormatting = true;
  controller.refreshNumberFormatting();
  assert.equal(realWpmDisplay.textContent, '120 WPM');
});

test('a failed new count invalidates the previous rate and a later usable count recovers it', (t) => {
  const { crono } = loadRendererCrono(t);
  const { controller, publish, realWpmDisplay, realWpmUnavailable } = createController(crono);
  controller.handleState({ elapsed: 60000, running: false });
  publish({ palabras: 60 }, 1);
  assert.equal(realWpmDisplay.textContent, '60 WPM');

  publish(null, 2, true);
  controller.refreshNumberFormatting();
  assert.equal(realWpmDisplay.textContent, '\u00a0');
  assert.equal(realWpmUnavailable.hidden, false);
  publish({ palabras: 120 }, 2);
  assert.equal(realWpmDisplay.textContent, '120 WPM');
  assert.equal(realWpmUnavailable.hidden, true);
});
