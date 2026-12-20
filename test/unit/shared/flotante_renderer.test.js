const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id, onFocus = null) {
  const listeners = new Map();
  const attributes = {};
  const element = {
    id,
    textContent: '',
    disabled: false,
    addEventListener(type, callback) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(callback);
    },
    dispatch(type, event = {}) {
      const callbacks = listeners.get(type) || [];
      callbacks.forEach((callback) => callback(event));
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
  };
  if (typeof onFocus === 'function') {
    element.focus = (...args) => onFocus({ args, id });
  }
  return element;
}

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function runFlotante(sandbox) {
  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });
}

function createBootstrapHarness() {
  const elements = {
    crono: createElement('crono'),
    toggle: createElement('toggle'),
    reset: createElement('reset'),
  };
  const errors = [];
  let closeCalls = 0;
  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: {
        applyIconToElement() {},
      },
      RendererI18n: {
        async transitionRendererTranslations() {},
        tRenderer(key) { return key; },
      },
      flotanteAPI: {
        getSettings() { return Promise.resolve({ language: 'en' }); },
        onSettingsChanged() {},
        onState() {},
        reportRendererTerminalFailure() {},
        sendCommand() {},
      },
      getLogger() {
        return {
          debug() {},
          error(...args) { errors.push(args); },
          errorOnce() {},
          warn() {},
          warnOnce() {},
        };
      },
      addEventListener() {},
      close() { closeCalls += 1; },
    },
    document: {
      title: '',
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  return {
    elements,
    errors,
    sandbox,
    getCloseCalls: () => closeCalls,
  };
}

test('Floating Stopwatch fail-closes direct required bootstrap failures', () => {
  const cases = [
    {
      name: 'missing logger',
      configure(harness) {
        delete harness.sandbox.window.getLogger;
      },
      error: /window\.getLogger unavailable/,
    },
    {
      name: 'logger acquisition failure',
      configure(harness) {
        harness.sandbox.window.getLogger = () => {
          throw new Error('logger unavailable');
        };
      },
      error: /window\.getLogger acquisition failed/,
    },
    {
      name: 'missing icon bridge',
      configure(harness) {
        delete harness.sandbox.window.RendererIcons;
      },
      error: /RendererIcons\.applyIconToElement unavailable/,
    },
    {
      name: 'missing constants',
      configure(harness) {
        delete harness.sandbox.window.AppConstants;
      },
      error: /AppConstants unavailable/,
    },
    {
      name: 'missing Floating bridge',
      configure(harness) {
        delete harness.sandbox.window.flotanteAPI;
      },
      error: /flotanteAPI unavailable/,
    },
    {
      name: 'missing state listener',
      configure(harness) {
        delete harness.sandbox.window.flotanteAPI.onState;
      },
      error: /flotanteAPI\.onState unavailable/,
    },
    {
      name: 'missing command sender',
      configure(harness) {
        delete harness.sandbox.window.flotanteAPI.sendCommand;
      },
      error: /flotanteAPI\.sendCommand unavailable/,
    },
    {
      name: 'state-listener registration failure',
      configure(harness) {
        harness.sandbox.window.flotanteAPI.onState = () => {
          throw new Error('listener registration failed');
        };
      },
      error: /flotanteAPI\.onState registration failed/,
    },
    {
      name: 'initial control lock failure',
      configure(harness) {
        Object.defineProperty(harness.elements.toggle, 'disabled', {
          configurable: true,
          get() {
            return false;
          },
          set() {
            throw new Error('initial control lock failed');
          },
        });
      },
      error: /Floating Stopwatch initial control lock failed/,
    },
  ];

  for (const failure of cases) {
    const harness = createBootstrapHarness();
    failure.configure(harness);

    assert.throws(() => runFlotante(harness.sandbox), failure.error, failure.name);
    assert.equal(harness.getCloseCalls(), 1, failure.name);
  }
});

test('Floating Stopwatch fail-closes only missing required controls', async () => {
  for (const controlId of ['toggle', 'reset']) {
    const harness = createBootstrapHarness();
    harness.elements[controlId] = null;

    assert.throws(
      () => runFlotante(harness.sandbox),
      /required Floating Stopwatch controls unavailable/,
      controlId
    );
    assert.equal(harness.getCloseCalls(), 1, controlId);
    assert.deepEqual(harness.errors[0], [`element #${controlId} not found`], controlId);
  }

  const harness = createBootstrapHarness();
  harness.elements.crono = null;
  runFlotante(harness.sandbox);
  await tick();
  await tick();

  assert.equal(harness.getCloseCalls(), 0);
  assert.equal(harness.elements.toggle.disabled, false);
  assert.equal(harness.elements.reset.disabled, false);
});

test('Floating Stopwatch startup has no programmatic initial DOM focus', async () => {
  const focusCalls = [];
  const recordFocus = (focusCall) => focusCalls.push(focusCall);
  const elements = {
    crono: createElement('crono', recordFocus),
    toggle: createElement('toggle', recordFocus),
    reset: createElement('reset', recordFocus),
  };

  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: {
        applyIconToElement() {},
      },
      RendererI18n: {
        async transitionRendererTranslations(language, { applyTranslations } = {}) {
          if (typeof applyTranslations === 'function') await applyTranslations({ language });
        },
        tRenderer(key) {
          return key;
        },
      },
      flotanteAPI: {
        getSettings() {
          return Promise.resolve({ language: 'en' });
        },
        onSettingsChanged() {},
        onState() {},
        reportRendererTerminalFailure() {},
        sendCommand() {},
      },
      getLogger() {
        return {
          debug() {},
          error() {},
          errorOnce() {},
          warn() {},
          warnOnce() {},
        };
      },
      addEventListener() {},
    },
    document: {
      title: '',
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });
  await tick();
  await tick();

  assert.equal(elements.toggle.disabled, false);
  assert.deepEqual(focusCalls, []);
});

test('Floating Stopwatch preserves canonical Chinese application IDs during bootstrap', async () => {
  const harness = createBootstrapHarness();
  const translationRequests = [];
  harness.sandbox.window.flotanteAPI.getSettings = () => Promise.resolve({ language: 'zh-Hans' });
  harness.sandbox.window.RendererI18n.transitionRendererTranslations = async (language, { applyTranslations } = {}) => {
    translationRequests.push(language);
    if (typeof applyTranslations === 'function') {
      await applyTranslations({ language, restoring: false });
    }
  };

  runFlotante(harness.sandbox);
  await tick();
  await tick();

  assert.deepEqual(translationRequests, ['zh-Hans']);
});

test('Floating Stopwatch closes before normal interaction when live settings registration is unavailable', () => {
  const elements = {
    crono: createElement('crono'),
    toggle: createElement('toggle'),
    reset: createElement('reset'),
  };
  let reporterCalls = 0;
  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: { applyIconToElement() {} },
      RendererI18n: {
        async transitionRendererTranslations() {},
        tRenderer(key) { return key; },
      },
      flotanteAPI: {
        getSettings() { return Promise.resolve({ language: 'en' }); },
        onState() {},
        reportRendererTerminalFailure() { reporterCalls += 1; },
        sendCommand() {},
      },
      getLogger() {
        return { debug() {}, error() {}, errorOnce() {}, warn() {}, warnOnce() {} };
      },
      addEventListener() {},
    },
    document: {
      title: '',
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });

  assert.equal(reporterCalls, 1);
  assert.equal(elements.toggle.disabled, true);
  assert.equal(elements.reset.disabled, true);
});

test('Floating Stopwatch closes before normal interaction when live settings registration throws', () => {
  const elements = {
    crono: createElement('crono'),
    toggle: createElement('toggle'),
    reset: createElement('reset'),
  };
  let reporterCalls = 0;
  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: { applyIconToElement() {} },
      RendererI18n: {
        async transitionRendererTranslations() {},
        tRenderer(key) { return key; },
      },
      flotanteAPI: {
        getSettings() { return Promise.resolve({ language: 'en' }); },
        onSettingsChanged() {
          throw new Error('settings listener registration failed');
        },
        onState() {},
        reportRendererTerminalFailure() { reporterCalls += 1; },
        sendCommand() {},
      },
      getLogger() {
        return { debug() {}, error() {}, errorOnce() {}, warn() {}, warnOnce() {} };
      },
      addEventListener() {},
    },
    document: {
      title: '',
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });

  assert.equal(reporterCalls, 1);
  assert.equal(elements.toggle.disabled, true);
  assert.equal(elements.reset.disabled, true);
});

test('Floating Stopwatch admits live language settings after its initial settings snapshot', async () => {
  const elements = {
    crono: createElement('crono'),
    toggle: createElement('toggle'),
    reset: createElement('reset'),
  };
  const transitionLanguages = [];
  const subscriptions = {};
  const commandCalls = [];
  let releaseInitialSettings;
  let markInitialSettingsRequested;
  const initialSettings = new Promise((resolve) => {
    releaseInitialSettings = resolve;
  });
  const initialSettingsRequested = new Promise((resolve) => {
    markInitialSettingsRequested = resolve;
  });

  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: {
        applyIconToElement(element, iconName) {
          element.setAttribute('data-tot-icon', iconName);
        },
      },
      RendererI18n: {
        async transitionRendererTranslations(language, { applyTranslations } = {}) {
          transitionLanguages.push(language);
          if (typeof applyTranslations === 'function') {
            await applyTranslations({ language });
          }
        },
        tRenderer(key) {
          if (key === 'renderer.main.names.crono_start' || key === 'renderer.main.names.crono_pause') {
            return `${transitionLanguages.at(-1)}:${key}`;
          }
          return key;
        },
      },
      flotanteAPI: {
        getSettings() {
          markInitialSettingsRequested();
          return initialSettings;
        },
        onSettingsChanged(callback) {
          subscriptions.settingsChanged = callback;
        },
        onState(callback) {
          subscriptions.stateChanged = callback;
        },
        reportRendererTerminalFailure() {},
        sendCommand(command) {
          commandCalls.push(command);
        },
      },
      getLogger() {
        return {
          debug() {},
          error() {},
          errorOnce() {},
          warn() {},
          warnOnce() {},
        };
      },
      addEventListener(type, callback) {
        if (type === 'keydown') subscriptions.keydown = callback;
      },
    },
    document: {
      title: '',
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });

  assert.equal(typeof subscriptions.settingsChanged, 'function');
  await initialSettingsRequested;
  subscriptions.stateChanged({ elapsed: 1000, running: true, display: '00:00:01' });
  assert.equal(elements.crono.textContent, '00:00:01');
  assert.equal(elements.toggle.disabled, true);
  assert.equal(elements.reset.disabled, true);
  assert.equal(subscriptions.keydown, undefined);
  elements.toggle.dispatch('click');
  assert.deepEqual(commandCalls, []);

  subscriptions.settingsChanged({ language: 'es' });
  assert.deepEqual(transitionLanguages, []);

  releaseInitialSettings({ language: 'en' });
  await tick();
  await tick();

  assert.deepEqual(transitionLanguages, ['en', 'es']);
  assert.equal(sandbox.document.title, 'renderer.main.names.floating_window');
  assert.equal(elements.toggle.getAttribute('aria-label'), 'es:renderer.main.names.crono_pause');
  assert.equal(elements.toggle.getAttribute('data-tot-icon'), 'pause');
  assert.equal(elements.crono.getAttribute('aria-label'), 'renderer.main.aria.crono_display');
  let nameWrites = 0;
  const setToggleAttribute = elements.toggle.setAttribute;
  elements.toggle.setAttribute = (name, value) => {
    if (name === 'aria-label') nameWrites += 1;
    setToggleAttribute(name, value);
  };
  subscriptions.stateChanged({ elapsed: 2000, running: true });
  assert.equal(nameWrites, 0);
  subscriptions.stateChanged({ elapsed: 2000, running: false });
  assert.equal(elements.toggle.getAttribute('aria-label'), 'es:renderer.main.names.crono_start');
  assert.equal(elements.toggle.getAttribute('data-tot-icon'), 'play');
  subscriptions.stateChanged({ elapsed: 0, running: false });
  assert.equal(nameWrites, 1);
  assert.equal(elements.toggle.getAttribute('data-tot-tooltip'), null);
  assert.equal(elements.reset.getAttribute('aria-label'), 'renderer.main.names.crono_reset');
  assert.equal(elements.reset.getAttribute('data-tot-tooltip'), null);
  assert.equal(elements.toggle.disabled, false);
  assert.equal(elements.reset.disabled, false);
  assert.equal(typeof subscriptions.keydown, 'function');
  elements.toggle.dispatch('click');
  let defaultPrevented = false;
  subscriptions.keydown({
    key: 'Backspace',
    ctrlKey: true,
    shiftKey: true,
    altKey: false,
    metaKey: false,
    getModifierState: () => false,
    preventDefault() { defaultPrevented = true; },
  });
  assert.equal(defaultPrevented, true);
  assert.deepEqual(commandCalls.map((command) => ({ cmd: command.cmd })), [
    { cmd: 'toggle' },
    { cmd: 'reset' },
  ]);
});

test('Floating Stopwatch stops state, settings, and commands after terminal i18n failure', async () => {
  const elements = {
    crono: createElement('crono'),
    toggle: createElement('toggle'),
    reset: createElement('reset'),
  };
  const subscriptions = {};
  const transitionLanguages = [];
  let reporterCalls = 0;
  let commandCalls = 0;
  const terminalFailure = new Error('Cannot establish renderer translation state');
  terminalFailure.rendererI18nTransition = {
    hadEstablishedState: false,
    restorationFailed: false,
  };

  const sandbox = {
    window: {
      AppConstants: { DEFAULT_LANG: 'en' },
      RendererIcons: {
        applyIconToElement(element, iconName) {
          element.setAttribute('data-tot-icon', iconName);
        },
      },
      RendererI18n: {
        async transitionRendererTranslations(language) {
          transitionLanguages.push(language);
          throw terminalFailure;
        },
        tRenderer(key) {
          return key;
        },
      },
      flotanteAPI: {
        getSettings() {
          return Promise.resolve({ language: 'en' });
        },
        onSettingsChanged(callback) {
          subscriptions.settingsChanged = callback;
        },
        onState(callback) {
          subscriptions.stateChanged = callback;
        },
        reportRendererTerminalFailure() {
          reporterCalls += 1;
        },
        sendCommand() {
          commandCalls += 1;
        },
      },
      getLogger() {
        return {
          debug() {},
          error() {},
          errorOnce() {},
          warn() {},
          warnOnce() {},
        };
      },
      addEventListener() {},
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
    path.resolve(__dirname, '../../../public/flotante.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/flotante.js' });
  await tick();
  await tick();

  subscriptions.settingsChanged({ language: 'es' });
  subscriptions.stateChanged({ elapsed: 1000, display: '00:00:01' });
  elements.toggle.dispatch('click');
  await tick();

  assert.deepEqual(transitionLanguages, ['en']);
  assert.equal(reporterCalls, 1);
  assert.equal(commandCalls, 0);
  assert.equal(elements.crono.textContent, '');
  assert.equal(elements.toggle.disabled, true);
});

test('Floating Stopwatch closes and blocks later callbacks after control binding fails', async () => {
  const harness = createBootstrapHarness();
  const subscriptions = {};
  const transitionLanguages = [];
  let commandCalls = 0;
  harness.sandbox.window.RendererI18n.transitionRendererTranslations = async (language, { applyTranslations } = {}) => {
    transitionLanguages.push(language);
    if (typeof applyTranslations === 'function') await applyTranslations({ language });
  };
  harness.sandbox.window.flotanteAPI.onState = (callback) => {
    subscriptions.stateChanged = callback;
  };
  harness.sandbox.window.flotanteAPI.onSettingsChanged = (callback) => {
    subscriptions.settingsChanged = callback;
  };
  harness.sandbox.window.flotanteAPI.sendCommand = () => {
    commandCalls += 1;
  };
  harness.elements.reset.addEventListener = () => {
    throw new Error('reset listener binding failed');
  };

  runFlotante(harness.sandbox);
  await tick();
  await tick();

  assert.equal(harness.getCloseCalls(), 1);
  assert.equal(harness.elements.toggle.disabled, true);
  assert.equal(harness.elements.reset.disabled, true);
  assert.match(harness.errors[0][0], /BOOTSTRAP: Floating Stopwatch control binding failed/);

  subscriptions.settingsChanged({ language: 'es' });
  subscriptions.stateChanged({ elapsed: 1000, display: '00:00:01' });
  harness.elements.toggle.dispatch('click');
  await tick();

  assert.deepEqual(transitionLanguages, ['en']);
  assert.equal(harness.elements.crono.textContent, '');
  assert.equal(commandCalls, 0);
});

test('Floating Stopwatch closes and blocks commands after control unlock fails', async () => {
  const harness = createBootstrapHarness();
  const subscriptions = {};
  const transitionLanguages = [];
  let commandCalls = 0;
  const toggleDisabledAssignments = [];
  let toggleDisabled = false;
  Object.defineProperty(harness.elements.toggle, 'disabled', {
    configurable: true,
    get() {
      return toggleDisabled;
    },
    set(value) {
      toggleDisabledAssignments.push(value);
      toggleDisabled = value;
    },
  });
  let resetDisabled = false;
  Object.defineProperty(harness.elements.reset, 'disabled', {
    configurable: true,
    get() {
      return resetDisabled;
    },
    set(value) {
      if (value === false) {
        throw new Error('reset unlock failed');
      }
      resetDisabled = value;
    },
  });
  harness.sandbox.window.RendererI18n.transitionRendererTranslations = async (language, { applyTranslations } = {}) => {
    transitionLanguages.push(language);
    if (typeof applyTranslations === 'function') await applyTranslations({ language });
  };
  harness.sandbox.window.flotanteAPI.onSettingsChanged = (callback) => {
    subscriptions.settingsChanged = callback;
  };
  harness.sandbox.window.flotanteAPI.sendCommand = () => {
    commandCalls += 1;
  };

  runFlotante(harness.sandbox);
  await tick();
  await tick();

  assert.equal(harness.getCloseCalls(), 1);
  assert.match(harness.errors[0][0], /BOOTSTRAP: Floating Stopwatch control unlock failed/);
  assert.deepEqual(toggleDisabledAssignments, [true, false, true]);
  assert.equal(harness.elements.toggle.disabled, true);

  harness.elements.toggle.dispatch('click');
  subscriptions.settingsChanged({ language: 'es' });
  await tick();

  assert.equal(commandCalls, 0);
  assert.deepEqual(transitionLanguages, ['en']);
});

test('Floating Stopwatch reports terminal i18n failure despite a terminal control-lock failure', async () => {
  const harness = createBootstrapHarness();
  const terminalFailure = new Error('cannot establish translations');
  terminalFailure.rendererI18nTransition = {
    hadEstablishedState: false,
    restorationFailed: false,
  };
  let transitionCalls = 0;
  let reporterCalls = 0;
  let disabledAssignments = 0;
  let disabled = false;
  let settingsChanged;
  harness.sandbox.window.RendererI18n.transitionRendererTranslations = async (language, { applyTranslations } = {}) => {
    transitionCalls += 1;
    if (transitionCalls > 1) throw terminalFailure;
    if (typeof applyTranslations === 'function') await applyTranslations({ language });
  };
  harness.sandbox.window.flotanteAPI.onSettingsChanged = (callback) => {
    settingsChanged = callback;
  };
  harness.sandbox.window.flotanteAPI.reportRendererTerminalFailure = () => {
    reporterCalls += 1;
  };
  Object.defineProperty(harness.elements.toggle, 'disabled', {
    configurable: true,
    get() {
      return disabled;
    },
    set(value) {
      disabledAssignments += 1;
      if (disabledAssignments >= 3) {
        throw new Error('toggle terminal lock failed');
      }
      disabled = value;
    },
  });

  runFlotante(harness.sandbox);
  await tick();
  await tick();
  settingsChanged({ language: 'es' });
  await tick();

  assert.equal(reporterCalls, 1);
  assert.equal(harness.getCloseCalls(), 0);
  assert.match(harness.errors.at(-1)[0], /terminal control lock failed \(ignored\)/);
});
