'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const mainSource = fs.readFileSync(
  path.resolve(__dirname, '../../../electron/main.js'),
  'utf8'
).replace(/\r\n/g, '\n');

function sourceSection(startMarker, endMarker) {
  const start = mainSource.indexOf(startMarker);
  const end = mainSource.indexOf(endMarker, start);
  assert.notEqual(start, -1, `Missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `Missing source marker: ${endMarker}`);
  return mainSource.slice(start, end);
}

function countFunctionCalls(source, functionName) {
  const callPattern = new RegExp(`\\b${functionName}\\s*\\(`, 'g');
  return [...source.matchAll(callPattern)].length;
}

function createMainDecoratorHarness({ decorateSpellcheck, getSnapshotTagPreferences, getSelectableLanguages = () => [], onSend = () => undefined, onQuit = () => undefined, processingController = null, extractionController = null, readingTestController = null, development = false, shortcutRegistered = true, windowDriver = null, initialLanguage = 'en', nativeDialogTexts = null, realTermination = false, additionalWindows = [], isTerminating = () => false, platform = 'win32' }) {
  const sentEvents = [];
  const listeners = new Map();
  const appListeners = new Map();
  const handlers = new Map();
  const shortcuts = new Map();
  const warnings = [];
  const errors = [];
  const menuLanguages = [];
  const nativeDialogCalls = [];
  const nativeDialogLanguages = [];
  const admittedSettings = { language: initialLanguage };
  let mainWindow = null;
  let publicationOptions = null;
  let menuDependencies = null;
  let discloseEditorStartupFailure = null;
  let readStopwatchStateForReadingTest = null;
  let focusedWindow;
  let menuOptions;
  const noop = () => undefined;
  const logger = {
    debug: noop,
    error: (...args) => errors.push(args),
    info: noop,
    warn: (...args) => warnings.push(args),
    warnOnce: noop,
  };

  class MockBrowserWindow {
    constructor() {
      mainWindow = this;
      this.windowListeners = new Map();
      this.webContents = {
        on: noop,
        removeListener: noop,
        send: (...args) => {
          onSend(...args);
          sentEvents.push(args);
        },
        toggleDevTools: noop,
        isDestroyed: () => this.destroyed === true,
      };
      if (realTermination) {
        const contents = new EventEmitter();
        Object.assign(contents, this.webContents);
        contents.on = EventEmitter.prototype.on;
        contents.removeListener = EventEmitter.prototype.removeListener;
        contents.isDestroyed = () => this.destroyed === true;
        this.webContents = contents;
      }
    }

    static fromWebContents(contents) {
      return [mainWindow, ...additionalWindows].find((win) => win && win.webContents === contents) || null;
    }

    static getFocusedWindow() {
      return focusedWindow === undefined ? mainWindow : focusedWindow;
    }

    isDestroyed() {
      return this.destroyed === true;
    }

    loadFile() {
      return {
        catch: noop,
        then: noop,
      };
    }

    on(channel, handler) {
      this.windowListeners.set(channel, handler);
      return this;
    }

    once(channel, handler) { return this.on(channel, handler); }
    setMenu() {}
    show() { this.shown = true; }
    hide() { this.hidden = true; }
    isVisible() { return !this.hidden; }
    isMinimized() { return !!this.minimized; }
    restore() { this.minimized = false; }
    focus() { focusedWindow = this; this.focused = true; }
    getChildWindows() { return []; }
    setAlwaysOnTop(value) { this.alwaysOnTop = value; }
    close() {
      if (!realTermination) return;
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      this.windowListeners.get('close')?.(event);
      if (!event.prevented) {
        this.destroyed = true;
        this.windowListeners.get('closed')?.();
      }
    }
  }

  const noopModule = new Proxy({}, {
    get: () => noop,
  });
  const app = {
    getAppPath: () => 'test-app-path',
    isPackaged: !development,
    on: (event, handler) => appListeners.set(event, handler),
    quit: onQuit,
    whenReady: () => ({
      then: (callback) => {
        callback();
        return { catch: noop };
      },
    }),
  };
  const modules = new Map([
    ['electron', {
      app,
      BrowserWindow: windowDriver ? windowDriver.BrowserWindow : MockBrowserWindow,
      dialog: { showMessageBoxSync: (...args) => nativeDialogCalls.push(args), showMessageBox: async () => ({ response: 0 }) },
      globalShortcut: { register: (key, handler) => { if (shortcutRegistered) shortcuts.set(key, handler); return shortcutRegistered; } },
      ipcMain: { handle: (channel, handler) => handlers.set(channel, handler), on: (channel, handler) => listeners.set(channel, handler), once: (channel, handler) => listeners.set(channel, handler), removeListener: (channel) => listeners.delete(channel) },
      screen: windowDriver ? windowDriver.screen : {},
      shell: {},
    }],
    ['path', path],
    ['./log', { get: () => logger }],
    ['./navigation_protection', { install: noop, createWindow: (Window, options) => new Window(options), isDisposingFailedWindow: () => false }],
    ['./app_temp_paths', { cleanupRuntimeTempRoot: noop }],
    ['./constants_main', {
      DEFAULT_LANG: 'es',
      MAX_IPC_CHARS: 1,
      MAX_META_STR_CHARS: 4096,
      MAX_TEXT_CHARS: 1,
    }],
    ['./fs_storage', {
      createJsonStrict: noop,
      createSettingsStartupBackup: noop,
      ensureConfigDir: noop,
      getBundledOcrGoogleDriveCredentialsFile: noop,
      getCurrentTextFile: noop,
      getOcrGoogleDriveCredentialsFile: noop,
      getOcrGoogleDriveTokenFile: noop,
      getSettingsFile: noop,
      getSnapshotTagsFile: noop,
      initStorage: noop,
      loadJson: noop,
      loadJsonWithStatus: noop,
      saveJson: noop,
      saveJsonDirect: noop,
      saveJsonStrict: noop,
    }],
    ['./language_resources', { initialize: noop, getSelectableLanguages }],
    ['./menu_builder', {
      buildAppMenu: (language, options) => { menuLanguages.push(language); menuOptions = options; },
      initializeDefaultMainTranslations: noop,
      getDialogTexts: (language) => { nativeDialogLanguages.push(language); return nativeDialogTexts; },
      resolveDialogText: require('../../../electron/menu_builder').resolveDialogText,
    }],
    ['./native_failure_disclosure', require('../../../electron/native_failure_disclosure')],
    ['./settings', {
      configurePublication: (options) => {
        publicationOptions = options;
      },
      getSettings: () => admittedSettings,
      init: () => admittedSettings,
      applyFallbackLanguageIfUnset: (language) => { if (!admittedSettings.language) admittedSettings.language = language; },
      registerIpc: (_ipc, dependencies) => { menuDependencies = dependencies; },
    }],
    ['./snapshot_tag_settings', {
      getSnapshotTagPreferences,
      init: noop,
      registerIpc: noop,
    }],
    ['./application_termination', realTermination
      ? require('../../../electron/application_termination')
      : { createController: () => ({ handleEvent: noop, isHandedOff: () => false, isTerminating }) }],
    ['./application_termination_renderer_bridge', realTermination
      ? require('../../../electron/application_termination_renderer_bridge')
      : { createBridge: () => ({ send: noop }) }],
    ['./editor_window_lifecycle', {
      createStartupFailureDisclosure: require('../../../electron/editor_window_lifecycle').createStartupFailureDisclosure,
      createController: (options) => {
        discloseEditorStartupFailure = options.showStartupFailureDisclosure;
        return {
          hasLiveWebContents: require('../../../electron/editor_window_lifecycle').hasLiveWebContents,
          isAliveWindow: (window) => !!window && !window.isDestroyed(),
        };
      },
      hasLiveWebContents: require('../../../electron/editor_window_lifecycle').hasLiveWebContents,
      isAliveWindow: (window) => !!window && !window.isDestroyed(),
    }],
    ['./reading_test_pool', { synchronizeBundledPoolContent: () => ({ ok: true }) }],
    ['./reading_test_session', {
      createController({ getCronoState }) {
        readStopwatchStateForReadingTest = getCronoState;
        return readingTestController || {
          isInteractionLocked: () => false,
          handleFlotanteCommand: () => false,
          registerIpc: noop,
        };
      },
    }],
    ['./spellcheck', {
      createController: () => ({
        apply: noop,
        decorateSettings: decorateSpellcheck,
      }),
    }],
    ['./link_openers', { registerLinkIpc: noop }],
    ['./stopwatch_main', require('../../../electron/stopwatch_main')],
    ['../public/js/lib/stopwatch_time_core', require('../../../public/js/lib/stopwatch_time_core')],
    ['./text_extraction_platform/ocr_google_drive_bundled_credentials', {
      materializeBundledCredentials: noop,
    }],
  ]);

  for (const request of [
    './text_state',
    './current_text_processing_state_ipc',
    './current_text_processing_main_bridge',
    './editor_state',
    './editor_find_main',
    './task_editor_state',
    './task_editor_window_lifecycle',
    './presets_main',
    './current_text_snapshots_main',
    './tasks_main',
    './reading_test_pool_import',
    './updater',
    './text_extraction_platform/text_extraction_file_picker_ipc',
    './text_extraction_platform/text_extraction_preconditions_ipc',
    './text_extraction_platform/text_extraction_processing_mode_ipc',
    './text_extraction_platform/text_extraction_ocr_activation_ipc',
    './text_extraction_platform/text_extraction_ocr_disconnect_ipc',
    './text_extraction_platform/text_extraction_pdf_inspect_ipc',
    './text_extraction_platform/text_extraction_prepare_ipc',
    './text_extraction_platform/text_extraction_execute_prepared_ipc',
    './text_extraction_platform/text_extraction_generated_pdf_reveal_ipc',
  ]) {
    modules.set(request, noopModule);
  }
  modules.set('./text_extraction_platform/text_extraction_file_selection', {
    createController: () => ({ registerIpc: noop, attachWindow: noop }),
  });
  modules.set('./presets_main', {
    registerIpc: noop,
    sanitizePresetInput: (preset) => require('../../../electron/presets_main').sanitizePresetInput(
      structuredClone(preset)
    ),
  });
  for (const request of [
    './current_text_processing_state_ipc',
    './text_extraction_platform/text_extraction_processing_mode_ipc',
  ]) {
    modules.set(request, { createController: () => (
      request === './current_text_processing_state_ipc'
        ? (processingController || { isActive: () => false })
        : (extractionController || { isActive: () => false })
    ), registerIpc: noop });
  }

  const context = vm.createContext({
    __dirname: path.resolve(__dirname, '../../../electron'),
    __filename: path.resolve(__dirname, '../../../electron/main.js'),
    clearInterval,
    console,
    process: { env: {}, platform },
    require: (request) => {
      assert.ok(modules.has(request), `Unexpected main.js dependency: ${request}`);
      return modules.get(request);
    },
    setInterval,
    setTimeout,
  });
  vm.runInContext(mainSource, context, { filename: 'electron/main.js' });

  assert.ok(publicationOptions, 'main startup must configure settings publication');
  return {
    decorateSettings: publicationOptions.decorateSettings,
    sentEvents,
    listeners,
    appListeners,
    handlers,
    shortcuts,
    warnings,
    errors,
    menuLanguages,
    nativeDialogCalls,
    nativeDialogLanguages,
    menuDependencies,
    getMenuOptions: () => menuOptions,
    setFocusedWindow: (window) => { focusedWindow = window; },
    discloseEditorStartupFailure,
    readStopwatchStateForReadingTest,
    setAdmittedLanguage: (language) => { admittedSettings.language = language; },
    getMainWindow: () => (windowDriver ? windowDriver.getMainWindow() : mainWindow),
    makePayload: (expression) => vm.runInContext(expression, context),
  };
}

test('preset requests reject invalid payloads before opening or refreshing the modal', () => {
  const windows = [];
  class BrowserWindow {
    constructor(options) {
      this.options = options;
      this.listeners = new Map();
      this.sent = [];
      this.webContents = { on() {}, removeListener() {}, send: (...args) => this.sent.push(args) };
      windows.push(this);
    }
    static fromWebContents(contents) { return windows.find((win) => win.webContents === contents) || null; }
    static getFocusedWindow() { return null; }
    isDestroyed() { return false; }
    on(name, callback) { this.listeners.set(name, callback); return this; }
    once(name, callback) { return this.on(name, callback); }
    loadFile() { return Promise.resolve(); }
    setMenu() {}
    show() {}
    focus() { this.focused = true; }
  }
  const windowDriver = {
    BrowserWindow,
    screen: {},
    getMainWindow: () => windows.find((win) => path.basename(win.options.webPreferences.preload) === 'preload.js') || null,
  };
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    windowDriver,
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  const open = (expression) => harness.handlers.get('open-preset-modal')(event, harness.makePayload(expression));
  const validEdit = "({ mode: ' edit ', preset: { name: ' Original ', wpm: 250.2, description: ' Before ' } })";
  const malformedPayloads = ['null', 'true', "'300'", '[]', 'new Date(0)', 'NaN', 'Infinity', '-Infinity'];
  const invalidRequests = [
    "({ mode: 'edit' })",
    "({ mode: 'edit', preset: { name: '', wpm: 250 } })",
    "({ preset: null })",
    "({ mode: 'edit', preset: undefined })",
    "({ mode: 'edit', preset: { name: 'Existing', wpm: NaN } })",
    "({ mode: 'edit', preset: { name: 'Existing', wpm: Infinity } })",
  ];
  for (const payload of malformedPayloads) {
    const result = open(payload);
    assert.equal(result.ok, false, payload);
    assert.equal(result.error, 'invalid payload', payload);
    assert.equal(windows.length, 1);
  }
  assert.equal(harness.warnings.filter(([message]) => message === 'open-preset-modal rejected: invalid payload.').length, malformedPayloads.length);
  for (const payload of invalidRequests) {
    assert.equal(open(payload).ok, false, payload);
    assert.equal(windows.length, 1);
  }
  assert.equal(harness.handlers.get('open-preset-modal')(event).ok, true);
  assert.equal(windows.length, 2);
  const modal = windows[1];
  modal.listeners.get('ready-to-show')();
  assert.equal(modal.sent[0][0], 'preset-init');
  assert.equal(Object.keys(modal.sent[0][1]).length, 0);

  for (const payload of malformedPayloads) {
    const result = open(payload);
    assert.equal(result.ok, false, payload);
    assert.equal(result.error, 'invalid payload', payload);
    assert.equal(windows.length, 2);
    assert.equal(modal.sent.length, 1);
    assert.equal(modal.focused, undefined);
  }
  assert.equal(harness.warnings.filter(([message]) => message === 'open-preset-modal rejected: invalid payload.').length, malformedPayloads.length * 2);
  for (const payload of invalidRequests) {
    assert.equal(open(payload).ok, false, payload);
    assert.equal(modal.sent.length, 1);
    assert.equal(modal.focused, undefined);
  }
  assert.equal(harness.getMainWindow(), windows[0]);
  assert.equal(open(validEdit).ok, true);
  assert.equal(modal.sent.length, 2);
  assert.equal(modal.focused, true);
  assert.equal(modal.sent[1][1].mode, 'edit');
  assert.equal(modal.sent[1][1].preset.name, 'Original');
  assert.equal(modal.sent[1][1].preset.wpm, 250);
  assert.equal(modal.sent[1][1].preset.description, 'Before');
  assert.equal(open('300').ok, true);
  assert.equal(modal.sent[2][1].wpm, 300);
  assert.equal(open('0').ok, true);
  assert.equal(modal.sent[3][1].wpm, 0);
  assert.equal(open("({ wpm: '315' })").ok, true);
  assert.equal(modal.sent[4][1].wpm, 315);
  assert.equal(open('undefined').ok, true);
  assert.equal(Object.keys(modal.sent[5][1]).length, 0);
});

test('ordinary floating open uses default placement and reuses the existing window', async () => {
  for (const hasWorkArea of [true, false]) {
    const area = { x: 100, y: 50, width: 1920, height: 1040 };
    const display = { bounds: { x: 100, y: 50, width: 1920, height: 1080 }, workArea: area };
    const windows = [];
    let focusedWindow = null;

    class BrowserWindow {
      constructor(options) {
        this.options = options;
        this.bounds = { x: options.x ?? 0, y: options.y ?? 0, width: options.width, height: options.height };
        this.setBoundsCalls = [];
        this.webContents = { on() {}, removeListener() {}, send() {} };
        windows.push(this);
      }
      static fromWebContents(contents) { return windows.find((win) => win.webContents === contents) || null; }
      static getFocusedWindow() { return focusedWindow; }
      isDestroyed() { return false; }
      on() { return this; }
      getBounds() { return { ...this.bounds }; }
      setBounds(bounds) { this.setBoundsCalls.push(bounds); this.bounds = { ...this.bounds, ...bounds }; }
      loadFile(filePath) { this.loadedFile = filePath; return Promise.resolve(); }
      focus() { focusedWindow = this; }
    }

    const windowDriver = {
      BrowserWindow,
      screen: {
        getPrimaryDisplay: () => (hasWorkArea ? display : null),
        getAllDisplays: () => (hasWorkArea ? [display] : []),
        getDisplayNearestPoint: () => (hasWorkArea ? display : null),
      },
      getMainWindow: () => windows.find((win) => path.basename(win.options.webPreferences.preload) === 'preload.js') || null,
    };
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: (settings) => settings,
      getSnapshotTagPreferences: () => ({}),
      windowDriver,
    });
    const mainWindow = harness.getMainWindow();
    const event = { sender: mainWindow.webContents };
    harness.listeners.get('startup:renderer-core-ready')(event);
    harness.listeners.get('startup:splash-removed')(event);

    assert.equal((await harness.handlers.get('flotante-open')(event)).ok, true);
    assert.equal(windows.length, 2);
    const floating = windows[1];
    assert.equal(harness.getMainWindow(), mainWindow);
    assert.equal(BrowserWindow.fromWebContents(mainWindow.webContents), mainWindow);
    assert.equal(BrowserWindow.fromWebContents(floating.webContents), floating);
    floating.focus();
    assert.equal(BrowserWindow.getFocusedWindow(), floating);
    assert.ok(floating.loadedFile.endsWith('flotante.html'));
    assert.equal(floating.options.width, 220);
    assert.equal(floating.options.height, 70);
    assert.equal(floating.options.webPreferences.sandbox, true);
    if (hasWorkArea) {
      assert.equal(floating.options.x, 1770);
      assert.equal(floating.options.y, 1000);
    } else {
      assert.equal(Object.hasOwn(floating.options, 'x'), false);
      assert.equal(Object.hasOwn(floating.options, 'y'), false);
      assert.ok(harness.warnings.some(([message]) => message.includes('using OS default position')));
    }

    floating.bounds.x = 300;
    floating.bounds.y = 200;
    assert.equal((await harness.handlers.get('flotante-open')(event)).ok, true);
    assert.equal(windows.length, 2);
    assert.equal(floating.bounds.x, 300);
    assert.equal(floating.bounds.y, 200);
    assert.equal(floating.setBoundsCalls.length, 0);
  }
});

test('secondary-window IPC identifies the startup guard without attempting a window action', async () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  for (const channel of ['open-editor', 'text-time-calculator-open', 'flotante-open', 'flotante-close']) {
    const result = await harness.handlers.get(channel)();
    assert.equal(result.ok, false, channel);
    assert.equal(result.code, 'BLOCKED', channel);
    assert.equal(result.reason, 'pre_ready', channel);
  }
  assert.deepEqual(harness.errors, []);
});

test('available-language IPC projects selectable graph search metadata', async () => {
  const graphApi = require('../../../public/js/lib/language_resource_graph');
  const catalog = require('../../../i18n/languages.json');
  const graph = graphApi.validateCatalog(catalog, { defaultLanguage: 'en' });
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    getSelectableLanguages: () => graphApi.getSelectableLanguages(graph),
  });
  const available = await harness.handlers.get('get-available-languages')();
  assert.equal(available.length, graphApi.getSelectableLanguages(graph).length);
  assert.equal(available.some((language) => language.id === 'es-CL'), false);
  const chinese = available.find((language) => language.id === 'zh-Hans');
  assert.deepEqual(Object.keys(chinese).sort(), ['id', 'label', 'localeTag', 'searchTerms']);
  assert.equal(chinese.label, '中文 (简体)');
  assert.ok(chinese.searchTerms.includes('mandarín'));
});

test('menu construction reads the admitted language at startup and runtime', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  assert.deepEqual(harness.menuLanguages, ['en']);

  harness.setAdmittedLanguage('es');
  harness.menuDependencies.buildAppMenu();
  assert.deepEqual(harness.menuLanguages, ['en', 'es']);
});

test('first-run menu construction waits for the selected or persisted fallback language', () => {
  for (const resolution of ['selected', 'fallback']) {
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: (settings) => settings,
      getSnapshotTagPreferences: () => ({}),
      initialLanguage: '',
    });
    assert.deepEqual(harness.menuLanguages, []);
    if (resolution === 'selected') {
      harness.setAdmittedLanguage('en');
      harness.menuDependencies.onLanguageSelectionCommitted({ sender: harness.getMainWindow().webContents });
    } else {
      harness.getMainWindow().windowListeners.get('closed')();
    }
    assert.deepEqual(harness.menuLanguages, [resolution === 'selected' ? 'en' : 'es']);
  }
});

test('first-run committed selection resolves only for the active chooser and hides it without closing', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    initialLanguage: '',
  });
  const chooser = harness.getMainWindow();
  harness.setAdmittedLanguage('en');
  harness.menuDependencies.onLanguageSelectionCommitted({ sender: {} });
  assert.deepEqual(harness.menuLanguages, []);
  harness.menuDependencies.onLanguageSelectionCommitted({ sender: chooser.webContents });
  assert.deepEqual(harness.menuLanguages, ['en']);
  assert.equal(chooser.hidden, true);
  assert.equal(chooser.alwaysOnTop, false);
  assert.notEqual(chooser.destroyed, true);
  harness.menuDependencies.onLanguageSelectionCommitted({ sender: chooser.webContents });
  assert.deepEqual(harness.menuLanguages, ['en']);
});

test('a selection arriving after the first-run chooser closes does not resolve startup again', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    initialLanguage: '',
  });
  const chooser = harness.getMainWindow();
  chooser.windowListeners.get('closed')();
  assert.deepEqual(harness.menuLanguages, ['es']);
  harness.menuDependencies.onLanguageSelectionCommitted({ sender: chooser.webContents });
  assert.deepEqual(harness.menuLanguages, ['es']);
});

test('first-run startup remains resolved if hiding the chooser fails', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    initialLanguage: '',
  });
  const chooser = harness.getMainWindow();
  chooser.hide = () => { throw new Error('hide failed'); };
  harness.setAdmittedLanguage('en');
  harness.menuDependencies.onLanguageSelectionCommitted({ sender: chooser.webContents });
  assert.deepEqual(harness.menuLanguages, ['en']);
  assert.equal(chooser.alwaysOnTop, false);
  assert.ok(harness.warnings.some(([message]) => message.includes('chooser hide failed')));
});

test('main IPC delegates stopwatch edits and broadcasts the authoritative state', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);

  assert.equal(harness.handlers.get('crono-set-elapsed')(event, 3500).status, 'accepted');
  const state = { elapsed: 3000, running: false, display: '00:00:03' };
  assert.deepEqual(harness.sentEvents.filter(([channel]) => channel === 'crono-state'), [
    ['crono-state', state],
  ]);
  assert.deepEqual(harness.readStopwatchStateForReadingTest(), state);
});

test('main rejects blocked or running stopwatch edits without publishing a refresh', (t) => {
  const { performance } = require('node:perf_hooks');
  t.mock.method(performance, 'now', () => 10000);
  t.mock.method(global, 'setInterval', () => ({}));
  t.mock.method(global, 'clearInterval', () => {});
  let processing = false;
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    processingController: { isActive: () => processing },
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  const edit = harness.handlers.get('crono-set-elapsed');
  processing = true;
  const before = harness.sentEvents.filter(([channel]) => channel === 'crono-state').length;
  assert.equal(edit(event, 3500).status, 'rejected');
  assert.equal(harness.sentEvents.filter(([channel]) => channel === 'crono-state').length, before);
  processing = false;
  harness.listeners.get('crono-toggle')(event);
  const runningEvents = harness.sentEvents.filter(([channel]) => channel === 'crono-state').length;
  assert.equal(edit(event, 3500).status, 'rejected');
  assert.equal(harness.readStopwatchStateForReadingTest().running, true);
  assert.equal(harness.sentEvents.filter(([channel]) => channel === 'crono-state').length, runningEvents);
  harness.listeners.get('crono-toggle')(event);
});

test('main reports an indeterminate edit if publication throws after the state changes', (t) => {
  const timeCore = require('../../../public/js/lib/stopwatch_time_core');
  const originalFactory = timeCore.createStopwatchTimeUtils;
  let failFormatting = false;
  t.mock.method(timeCore, 'createStopwatchTimeUtils', () => {
    const utils = originalFactory();
    return { ...utils, formatStopwatchMs(ms) {
      if (failFormatting) throw new Error('format failed');
      return utils.formatStopwatchMs(ms);
    } };
  });
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  failFormatting = true;
  assert.equal(harness.handlers.get('crono-set-elapsed')(event, 3500).status, 'indeterminate');
  failFormatting = false;
  assert.equal(harness.readStopwatchStateForReadingTest().elapsed, 3000);
});

test('unsupported floating set commands preserve the elapsed time set through main IPC', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  harness.handlers.get('crono-set-elapsed')(event, 3500);
  const before = harness.readStopwatchStateForReadingTest();
  const broadcastsBefore = harness.sentEvents.filter(([channel]) => channel === 'crono-state').length;

  for (const value of [12000, 'invalid', undefined]) {
    harness.listeners.get('flotante-command')(event, { cmd: 'set', value });
    assert.deepEqual(harness.readStopwatchStateForReadingTest(), before);
  }
  assert.equal(harness.sentEvents.filter(([channel]) => channel === 'crono-state').length, broadcastsBefore);
  assert.equal(harness.warnings.filter(([message]) => message.includes('unknown cmd')).length, 3);
});

test('unsupported floating set commands cannot alter active Reading Test or stopwatch state', () => {
  const readingTestFlow = require('../../../electron/reading_test_session_flow');
  const state = { active: false, stage: 'idle' };
  const actions = [];
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    readingTestController: {
      registerIpc() {},
      isInteractionLocked: () => state.active,
      handleFlotanteCommand: (cmd) => readingTestFlow.handleFlotanteCommand(cmd, {
        state,
        startArmedSession: () => actions.push('start'),
        cancelActiveSession: () => actions.push('cancel'),
        finishRunningSession: () => actions.push('finish'),
        log: { warn() {} },
      }),
    },
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  harness.handlers.get('crono-set-elapsed')(event, 3500);
  const before = harness.readStopwatchStateForReadingTest();

  state.active = true;
  for (const stage of ['arming', 'running']) {
    state.stage = stage;
    harness.listeners.get('flotante-command')(event, { cmd: 'set', value: 'invalid' });
    assert.deepEqual(harness.readStopwatchStateForReadingTest(), before);
    assert.equal(state.stage, stage);
    assert.equal(state.active, true);
  }
  assert.deepEqual(actions, []);
});

test('required renderer startup failure requests quit without settling initial processing', () => {
  const events = [];
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    processingController: {
      isActive: () => true,
      getState: () => ({ active: true, action: 'initial_load', requestId: 7 }),
      resolve: ({ requestId, ok }) => { events.push(['resolve', requestId, ok]); return { ok: true }; },
    },
    onQuit: () => events.push(['quit']),
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-failed')(event, { kind: 'required-initialization' });
  harness.listeners.get('startup:renderer-core-ready')(event);
  assert.deepEqual(events, [['quit']]);
  assert.equal(harness.sentEvents.some(([channel]) => channel === 'startup:ready'), false);
});

test('development shortcut toggles DevTools before READY without registering reload shortcuts', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    development: true,
  });
  const mainWindow = harness.getMainWindow();
  assert.ok(mainWindow);
  const operations = [];
  mainWindow.webContents.toggleDevTools = () => operations.push('toggleDevTools');
  assert.deepEqual([...harness.shortcuts.keys()], ['CommandOrControl+Shift+I']);
  harness.shortcuts.get('CommandOrControl+Shift+I')();
  assert.deepEqual(operations, ['toggleDevTools']);
});

test('both DevTools entry points use live focused and fallback windows and handle failures', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    development: true,
  });
  const calls = [];
  const main = harness.getMainWindow();
  main.webContents.toggleDevTools = () => calls.push('main');
  const focused = {
    isDestroyed: () => false,
    webContents: { isDestroyed: () => false, toggleDevTools: () => calls.push('focused') },
  };
  const actions = [harness.shortcuts.get('CommandOrControl+Shift+I'), harness.getMenuOptions().toggleDevTools];
  for (const action of actions) {
    harness.setFocusedWindow(focused);
    action();
    harness.setFocusedWindow(null);
    action();
    focused.webContents.isDestroyed = () => true;
    harness.setFocusedWindow(focused);
    action();
    focused.webContents.isDestroyed = () => false;
  }
  assert.deepEqual(calls, ['focused', 'main', 'main', 'focused', 'main', 'main']);
  focused.isDestroyed = () => true;
  actions[0]();
  assert.equal(calls.at(-1), 'main');
  main.destroyed = true;
  actions[1]();
  assert.ok(harness.warnings.some(([message]) => message === 'DevTools toggle ignored: no live target window.'));
  main.destroyed = false;
  main.webContents.toggleDevTools = () => { throw new Error('toggle failed'); };
  actions[0]();
  assert.ok(harness.warnings.some(([message, error]) => message === 'DevTools toggle failed (ignored):' && error.message === 'toggle failed'));
});

test('DevTools bypasses processing and Reading Test locks while ordinary actions remain blocked', () => {
  let currentTextLocked = false;
  let extractionLocked = false;
  let readingLocked = false;
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    development: true,
    processingController: { isActive: () => currentTextLocked },
    extractionController: { isActive: () => extractionLocked },
    readingTestController: { isInteractionLocked: () => readingLocked, getInteractionBlockReason: () => 'reading_test_session', registerIpc() {} },
  });
  const main = harness.getMainWindow();
  const event = { sender: main.webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  harness.listeners.get('startup:splash-removed')(event);
  let toggles = 0;
  main.webContents.toggleDevTools = () => { toggles += 1; };
  for (const setLock of [
    (value) => { currentTextLocked = value; },
    (value) => { extractionLocked = value; },
    (value) => { readingLocked = value; },
  ]) {
    setLock(true);
    assert.equal(harness.getMenuOptions().isMenuEnabled(), false);
    assert.equal(harness.handlers.get('crono-set-elapsed')(event, 1000).status, 'rejected');
    harness.shortcuts.get('CommandOrControl+Shift+I')();
    harness.getMenuOptions().toggleDevTools();
    setLock(false);
  }
  assert.equal(toggles, 6);
  assert.equal(harness.getMenuOptions().isMenuEnabled(), true);
});

test('packaged builds neither register the shortcut nor execute the shared DevTools action', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  let toggles = 0;
  harness.getMainWindow().webContents.toggleDevTools = () => { toggles += 1; };
  assert.equal(harness.shortcuts.size, 0);
  harness.getMenuOptions().toggleDevTools();
  assert.equal(toggles, 0);
});

test('startup failure disclosure applies blank and missing resolved dialog copy', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    nativeDialogTexts: { application_problem_title: '', ok: ' ' },
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-failed')(event, { kind: 'required-initialization' });
  assert.equal(harness.nativeDialogCalls.length, 1);
  const options = harness.nativeDialogCalls[0].at(-1);
  assert.equal(options.title, '');
  assert.equal(options.message, 'startup_registration_failure_message');
  assert.equal(options.buttons[0], ' ');
});

test('Main-owned startup disclosure attributes missing-key warnings to Main', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    nativeDialogTexts: { application_problem_title: 'Problem', ok: 'OK' },
  });
  const event = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-failed')(event, { kind: 'required-initialization' });
  assert.ok(harness.warnings.some((args) => args[0] === 'Missing dialog translation key (using key path):'
    && args[1] === 'startup_registration_failure_message'));
});

test('Text Editor startup disclosure uses the main parent and timeout copy', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    nativeDialogTexts: { text_editor_problem_title: 'Editor', editor_startup_timeout_message: 'Timeout', ok: 'OK' },
  });
  harness.discloseEditorStartupFailure({ cause: 'EDITOR_STARTUP_TIMEOUT' });
  assert.equal(harness.nativeDialogCalls.length, 1);
  assert.equal(harness.nativeDialogCalls[0][0], harness.getMainWindow());
  assert.equal(harness.nativeDialogCalls[0][1].message, 'Timeout');
});

test('renderer i18n failure discloses on its source window before closing it', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    nativeDialogTexts: { interface_problem_title: '', renderer_i18n_failure_message: 'Failure', ok: 'OK' },
  });
  const mainWindow = harness.getMainWindow();
  let dialogCountAtClose = -1;
  mainWindow.close = () => { dialogCountAtClose = harness.nativeDialogCalls.length; };
  harness.listeners.get('renderer-terminal-failed')({ sender: mainWindow.webContents }, { kind: 'transition-restoration' });
  assert.equal(dialogCountAtClose, 1);
  assert.equal(harness.nativeDialogCalls[0][0], mainWindow);
  assert.equal(harness.nativeDialogCalls[0][1].title, '');
  assert.equal(harness.nativeDialogCalls[0][1].message, 'Failure');
  assert.deepEqual(harness.nativeDialogLanguages, ['en']);
});

test('renderer terminal failures request closure when selected-language acquisition fails', () => {
  for (const kind of ['transition-restoration', 'notify-bootstrap']) {
    const questions = { webContents: {}, isDestroyed: () => false, closeCalls: 0, close() { this.closeCalls += 1; } };
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: (settings) => settings,
      getSnapshotTagPreferences: () => ({}),
      additionalWindows: [questions],
      readingTestController: {
        getSettingsWindows: () => ({ readingTestQuestionsWin: questions }),
        registerIpc() {},
        isInteractionLocked: () => false,
      },
      nativeDialogTexts: { interface_problem_title: 'Problem', ok: 'OK' },
    });
    const source = kind === 'notify-bootstrap' ? questions : harness.getMainWindow();
    if (source !== questions) source.close = () => { source.closeCalls = (source.closeCalls || 0) + 1; };
    harness.setAdmittedLanguage('');

    assert.doesNotThrow(() => {
      harness.listeners.get('renderer-terminal-failed')({ sender: source.webContents }, { kind });
    });
    assert.equal(source.closeCalls, 1);
    assert.deepEqual(harness.nativeDialogCalls, []);
    assert.deepEqual(harness.nativeDialogLanguages, []);
    const context = kind === 'notify-bootstrap' ? 'Reading-test questions Notify failure' : 'Renderer i18n failure';
    assert.ok(harness.errors.some(([message, error]) =>
      message === `${context} native dialog translations unavailable:`
      && error.message === 'Selected language is unavailable after settings initialization'));
    assert.ok(harness.errors.some(([message]) => message === `${context} native dialog copy unavailable.`));
  }
});

for (const settlementFails of [false, true]) {
  test(`interactive Main i18n failure uses termination acknowledgments when extraction settlement ${settlementFails ? 'fails' : 'succeeds'}`, async () => {
    const events = [];
    let harness;
    let pendingSettlement;
    const processing = require('../../../electron/current_text_processing_state_ipc')
      .createController({ onStateChanged() {} });
    harness = createMainDecoratorHarness({
      decorateSpellcheck: (settings) => settings,
      getSnapshotTagPreferences: () => ({}),
      nativeDialogTexts: { interface_problem_title: 'Problem', renderer_i18n_failure_message: 'Failure', ok: 'OK' },
      processingController: processing,
      readingTestController: {
        isInteractionLocked: () => false,
        registerIpc() {},
        getSettingsWindows: () => ({}),
        terminateForApplication() { events.push('reading'); },
      },
      realTermination: true,
      development: true,
      onQuit: () => events.push('quit'),
      onSend(channel, payload) {
        if (channel !== 'application-termination-command') return;
        events.push(payload.command);
        const respond = (ok) => harness.listeners.get('application-termination-response')(
          { sender: harness.getMainWindow().webContents }, { id: payload.id, ok }
        );
        if (payload.command === 'settle') pendingSettlement = respond;
        else queueMicrotask(() => respond(true));
      },
    });
    const main = harness.getMainWindow();
    const sender = { sender: main.webContents };
    harness.listeners.get('startup:renderer-core-ready')(sender);
    assert.ok(harness.sentEvents.some(([channel]) => channel === 'startup:ready'));
    harness.listeners.get('startup:splash-removed')(sender);
    const derived = processing.begin({ source: 'test', action: 'derived' });
    harness.listeners.get('renderer-terminal-failed')(sender, { kind: 'transition-restoration' });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(harness.nativeDialogCalls.length, 1);
    assert.equal(main.isDestroyed(), false);
    assert.deepEqual(events, ['begin', 'admit', 'settle']);
    assert.equal(processing.getState().requestId, derived.requestId);
    assert.equal(processing.getState().active, true);
    let devToolsToggles = 0;
    main.webContents.toggleDevTools = () => { devToolsToggles += 1; };
    assert.equal(harness.getMenuOptions().isMenuEnabled(), false);
    harness.shortcuts.get('CommandOrControl+Shift+I')();
    harness.getMenuOptions().toggleDevTools();
    assert.equal(devToolsToggles, 2);
    pendingSettlement(!settlementFails);
    await new Promise((resolve) => setImmediate(resolve));
    if (settlementFails) {
      assert.deepEqual(events, ['begin', 'admit', 'settle', 'release']);
      assert.ok(harness.errors.some(([message]) => message === 'Application termination failed:'));
      assert.equal(main.isDestroyed(), false);
    } else {
      assert.deepEqual(events, ['begin', 'admit', 'settle', 'reading', 'quit']);
      assert.equal(processing.getState().active, true);
    }
  });
}

test('renderer i18n failure still closes its source when dialog copy is unavailable', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  const mainWindow = harness.getMainWindow();
  let closed = false;
  mainWindow.close = () => { closed = true; };
  harness.listeners.get('renderer-terminal-failed')({ sender: mainWindow.webContents }, { kind: 'transition-restoration' });
  assert.equal(harness.nativeDialogCalls.length, 0);
  assert.equal(closed, true);
  assert.ok(harness.errors.some(([message]) => message === 'Renderer i18n failure native dialog copy unavailable.'));
  assert.ok(harness.errors.some(([message]) => message === 'Renderer i18n failure requesting native close:'));
});

test('reading-test init listener failure accepts only owned result or questions senders', () => {
  const result = { webContents: {}, isDestroyed: () => false, closeCalls: 0, close() { this.closeCalls += 1; } };
  const questions = { webContents: {}, isDestroyed: () => false, closeCalls: 0, close() { this.closeCalls += 1; } };
  const unrelated = { webContents: {}, isDestroyed: () => false, closeCalls: 0, close() { this.closeCalls += 1; } };
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    additionalWindows: [result, questions, unrelated],
    readingTestController: { getSettingsWindows: () => ({ readingTestResultWin: result, readingTestQuestionsWin: questions }), registerIpc() {}, isInteractionLocked: () => false },
    nativeDialogTexts: { interface_problem_title: 'Problem', reading_test_init_listener_failure_message: 'Reading test data unavailable', ok: 'OK' },
  });
  const report = harness.listeners.get('renderer-terminal-failed');
  report({ sender: unrelated.webContents }, { kind: 'init-listener' });
  assert.equal(unrelated.closeCalls, 0);
  assert.equal(harness.nativeDialogCalls.length, 0);
  for (const win of [result, questions]) {
    report({ sender: win.webContents }, { kind: 'init-listener' });
    assert.equal(win.closeCalls, 1);
    assert.equal(harness.nativeDialogCalls.at(-1)[1].message, 'Reading test data unavailable');
  }
});

test('Questions Notify bootstrap failure uses its own disclosure and accepts only the Questions sender', () => {
  const makeWindow = () => ({ webContents: {}, isDestroyed: () => false, closeCalls: 0, close() { this.closeCalls += 1; } });
  const result = makeWindow();
  const questions = makeWindow();
  const unrelated = makeWindow();
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    additionalWindows: [result, questions, unrelated],
    readingTestController: { getSettingsWindows: () => ({ readingTestResultWin: result, readingTestQuestionsWin: questions }), registerIpc() {}, isInteractionLocked: () => false },
    nativeDialogTexts: { interface_problem_title: 'Problem', reading_test_questions_notify_failure_message: 'Questions notification service unavailable', ok: 'OK' },
  });
  const report = harness.listeners.get('renderer-terminal-failed');
  for (const win of [result, unrelated]) report({ sender: win.webContents }, { kind: 'notify-bootstrap' });
  assert.equal(harness.nativeDialogCalls.length, 0);
  assert.equal(result.closeCalls, 0);
  assert.equal(unrelated.closeCalls, 0);
  report({ sender: questions.webContents }, { kind: 'notify-bootstrap' });
  assert.equal(questions.closeCalls, 1);
  assert.equal(harness.nativeDialogCalls.at(-1)[1].message, 'Questions notification service unavailable');
});

test('failed development shortcut registration is reported without blocking startup', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    development: true,
    shortcutRegistered: false,
  });
  const mainWindow = harness.getMainWindow();
  assert.ok(mainWindow);
  assert.equal(harness.shortcuts.size, 0);
  assert.ok(harness.warnings.some(([message]) => message === 'Development DevTools shortcut registration failed (ignored).'));
  const event = { sender: mainWindow.webContents };
  harness.listeners.get('startup:renderer-core-ready')(event);
  assert.ok(harness.sentEvents.some(([channel]) => channel === 'startup:ready'));
  harness.listeners.get('startup:splash-removed')(event);
  harness.listeners.get('crono-reset')(event);
  assert.ok(harness.sentEvents.some(([channel]) => channel === 'crono-state'));
});

test('repeated blocked actions are reported each time', () => {
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
  });
  harness.listeners.get('crono-reset')();
  harness.listeners.get('crono-reset')();
  assert.equal(harness.warnings.filter(([message]) => message === 'BOOTSTRAP: crono-reset ignored (pre-READY).').length, 2);
});

test('main startup owns one initial menu installation before main-window construction', () => {
  const createMainWindow = sourceSection(
    'function createMainWindow()',
    '/**\n * Create the Text Editor window'
  );
  const resolveLanguage = sourceSection(
    'function resolveLanguage(reason)',
    '// =============================================================================\n// Floating Stopwatch'
  );

  assert.equal(countFunctionCalls(createMainWindow, 'buildAppMenu'), 0);
  assert.equal(countFunctionCalls(resolveLanguage, 'buildAppMenu'), 1);
  assert.ok(
    resolveLanguage.indexOf('buildAppMenu();') < resolveLanguage.indexOf('createMainWindow();'),
    'initial menu installation must precede main-window construction'
  );
  assert.match(
    resolveLanguage,
    /Initial application-menu installation[\s\S]*startup_menu_installation_failure_message/
  );
  assert.match(
    resolveLanguage,
    /Main BrowserWindow construction[\s\S]*startup_main_window_failure_message/
  );
});

test('required pre-i18n startup failures disclose in fixed Spanish and quit before later startup work', () => {
  const earlyTermination = sourceSection(
    'function showEarlyRequiredStartupFailureNotice()',
    'function showStartupFailureDisclosure('
  );
  const bootstrap = sourceSection(
    'app.whenReady().then(() => {',
    "app.on('window-all-closed', () => {"
  );

  assert.match(earlyTermination, /title: 'Problema de la aplicación'/);
  assert.match(earlyTermination, /message: 'No se pudo iniciar toT\. La aplicación se cerrará\.'/);
  assert.match(earlyTermination, /buttons: \['Aceptar'\]/);
  assert.match(earlyTermination, /Early required startup failure native notice failed:/);
  assert.match(earlyTermination, /app\.quit\(\)/);
  assert.match(bootstrap, /logMessage: 'Storage init failed:'/);
  assert.match(bootstrap, /logMessage: 'Required language catalog initialization failed:'/);
  assert.match(bootstrap, /logMessage: 'Required default main translations unavailable; startup terminated:'/);
  assert.ok(
    bootstrap.indexOf('initStorage(app)') < bootstrap.indexOf('settingsState.init({'),
    'storage initialization must occur before settings initialization'
  );
  assert.ok(
    bootstrap.indexOf('initializeDefaultMainTranslations()') < bootstrap.indexOf('textState.init({'),
    'default main translations must be established before current-text initialization'
  );
});

test('main startup lifecycle diagnostics follow the ready and interaction boundaries', () => {
  const readyAuthorization = sourceSection(
    'function maybeAuthorizeStartupReady() {',
    'function handleRendererStartupFailure('
  );
  const splashAcknowledgment = sourceSection(
    'function handleSplashRemoved(event) {',
    'function showEditorFindInitialDocumentFailureDisclosure('
  );
  const bootstrap = sourceSection(
    'app.whenReady().then(() => {',
    "app.on('window-all-closed', () => {"
  );

  const electronReadyLog = "log.info('Main startup: Electron ready; initializing required services.');";
  const servicesReadyLog = "log.info('Main startup: required services initialized and IPC registration complete.');";
  const rendererReadyLog = "log.info('Main startup: READY granted to initial renderer; awaiting splash acknowledgment.');";
  const interactiveLog = "log.info('Main startup: initial splash acknowledged; main interaction enabled.');";

  assert.notEqual(bootstrap.indexOf(electronReadyLog), -1);
  assert.notEqual(bootstrap.indexOf(servicesReadyLog), -1);
  assert.notEqual(readyAuthorization.indexOf(rendererReadyLog), -1);
  assert.notEqual(splashAcknowledgment.indexOf(interactiveLog), -1);
  assert.ok(bootstrap.indexOf(electronReadyLog) < bootstrap.indexOf('initStorage(app)'));
  assert.ok(bootstrap.indexOf('textState.init({') < bootstrap.indexOf(servicesReadyLog));
  assert.ok(readyAuthorization.indexOf('mainReadyState = \'READY\';') < readyAuthorization.indexOf(rendererReadyLog));
  assert.ok(splashAcknowledgment.indexOf('menuEnabled = true;') < splashAcknowledgment.indexOf(interactiveLog));
});

test('first-run selection defers settings-side menu rebuilding to the startup resolver', () => {
  const settingsRegistration = sourceSection(
    'settingsState.registerIpc(ipcMain, {',
    "startupRegistrationOperation = 'snapshot-tag settings IPC registration';"
  );
  const firstRunSelection = sourceSection(
    '  // First run: show language picker before creating the main window.',
    '// Windows/Linux behavior: quit when the last window is closed.'
  );
  assert.match(settingsRegistration, /shouldRebuildAppMenu: \(\) => languageResolved/);
  assert.match(settingsRegistration, /onLanguageSelectionCommitted:[\s\S]*resolveLanguage\('selected'\)/);
  assert.doesNotMatch(firstRunSelection, /language-selected/);
});

test('runtime menu-rebuild failure notice uses only the Language Window', () => {
  const notice = sourceSection(
    'async function showMenuRebuildFailureNotice(language) {',
    'function showEarlyRequiredStartupFailureNotice() {'
  );

  assert.match(notice, /if \(!isAliveWindow\(langWin\)\)/);
  assert.match(notice, /await dialog\.showMessageBox\(langWin, \{/);
  assert.match(notice, /menuBuilder\.resolveDialogText\(dialogTexts, 'application_problem_title', \{ log \}\)/);
  assert.match(notice, /menuBuilder\.resolveDialogText\(dialogTexts, 'application_menu_rebuild_failure_message', \{ log \}\)/);
  assert.doesNotMatch(notice, /\bmainWin\b/);
  assert.doesNotMatch(notice, /showMessageBox\(\{\s*/);
});

test('main startup terminates an initial main-document failure without special processing settlement', () => {
  const createMainWindow = sourceSection(
    'function createMainWindow()',
    '/**\n * Create the Text Editor window'
  );
  const termination = sourceSection(
    'function terminateAfterRequiredStartupFailure(',
    '/**\n * Developer-only global shortcuts'
  );

  assert.match(createMainWindow, /initialMainDocumentLoad\.catch/);
  assert.match(createMainWindow, /startup_main_document_failure_message/);
  assert.doesNotMatch(termination, /settleInitialCurrentTextProcessingForStartupFailure/);
  assert.match(termination, /app\.quit\(\)/);
});

test('initial main-renderer i18n causes disclose through the startup owner and quit before READY', () => {
  for (const kind of ['i18n-api', 'i18n-initialization']) {
    let quits = 0;
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: (settings) => settings,
      getSnapshotTagPreferences: () => ({}),
      onQuit: () => { quits += 1; },
      nativeDialogTexts: {
        application_problem_title: 'Startup problem',
        startup_renderer_i18n_failure_message: 'Language setup failed',
        ok: 'OK',
      },
    });
    const mainWindow = harness.getMainWindow();
    const sender = { sender: mainWindow.webContents };
    const report = harness.listeners.get('startup:renderer-failed');
    report({ sender: {} }, { kind });
    assert.equal(quits, 0);
    report(sender, { kind });
    harness.listeners.get('startup:renderer-core-ready')(sender);
    assert.equal(quits, 1);
    assert.equal(harness.sentEvents.some(([channel]) => channel === 'startup:ready'), false);
    assert.equal(harness.nativeDialogCalls[0][0], mainWindow);
    assert.equal(harness.nativeDialogCalls[0][1].message, 'Language setup failed');
    assert.ok(harness.errors.some(([, error]) => String(error).includes(kind)));
  }
});

test('Main rejects initial i18n reports after core READY and keeps the handshake allowance', () => {
  let quits = 0;
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    onQuit: () => { quits += 1; },
  });
  const sender = { sender: harness.getMainWindow().webContents };
  harness.listeners.get('startup:renderer-core-ready')(sender);
  const report = harness.listeners.get('startup:renderer-failed');
  report(sender, { kind: 'i18n-initialization' });
  report(sender, { kind: 'i18n-api' });
  assert.equal(quits, 0);
  report(sender, { kind: 'splash-removal' });
  assert.equal(quits, 1);
});

test('current-text terminal reports request native Main close without another disclosure', () => {
  const auxiliary = { webContents: {}, isDestroyed: () => false, close() { assert.fail('unrelated window closed'); } };
  const harness = createMainDecoratorHarness({
    decorateSpellcheck: (settings) => settings,
    getSnapshotTagPreferences: () => ({}),
    additionalWindows: [auxiliary],
    nativeDialogTexts: { interface_problem_title: 'Problem', ok: 'OK' },
  });
  const mainWindow = harness.getMainWindow();
  let closes = 0;
  mainWindow.close = () => { closes += 1; };
  const report = harness.listeners.get('renderer-terminal-failed');
  report({ sender: auxiliary.webContents }, { kind: 'current-text-presentation' });
  report({ sender: mainWindow.webContents }, { kind: 'unknown' });
  report({ sender: mainWindow.webContents }, { kind: 'startup-api' });
  assert.equal(closes, 0);
  report({ sender: mainWindow.webContents }, { kind: 'current-text-presentation' });
  assert.equal(closes, 1);
  assert.deepEqual(harness.nativeDialogCalls, []);
});

test('renderer settings decoration isolates spellcheck availability without weakening required snapshot-tag delivery', () => {
  const decoration = sourceSection(
    'function decorateRendererSettings(settingsPayload) {',
    '/**\n * Rebuild the application menu'
  );

  assert.match(decoration, /try \{[\s\S]*?spellcheckController\.decorateSettings\(settingsPayload\)/);
  assert.match(decoration, /spellcheckAvailable: false/);
  assert.match(decoration, /snapshotTags: snapshotTagSettings\.getSnapshotTagPreferences\(\)/);
  assert.match(decoration, /if \(spellcheckAvailabilityFailed\) notifySpellcheckAvailabilityFailure\(\)/);
  assert.ok(
    decoration.indexOf('snapshotTags: snapshotTagSettings.getSnapshotTagPreferences()')
      < decoration.indexOf('if (spellcheckAvailabilityFailed) notifySpellcheckAvailabilityFailure()'),
    'notification follows complete aggregate composition'
  );
});

test('configured settings publication dynamically contains spellcheck availability failures', () => {
  const settings = { language: 'en', theme: 'default' };
  const snapshotTags = { source: 'manual', tags: ['focus'] };

  {
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: (payload) => ({ ...payload, spellcheckAvailable: false }),
      getSnapshotTagPreferences: () => snapshotTags,
    });

    assert.deepEqual({ ...harness.decorateSettings(settings) }, {
      ...settings,
      spellcheckAvailable: false,
      snapshotTags,
    });
    assert.deepEqual(harness.sentEvents, []);
  }

  {
    let snapshotTagsRead = false;
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: () => {
        throw new Error('spellcheck service failed');
      },
      getSnapshotTagPreferences: () => {
        snapshotTagsRead = true;
        return snapshotTags;
      },
      onSend: () => assert.equal(snapshotTagsRead, true),
    });

    assert.deepEqual({ ...harness.decorateSettings(settings) }, {
      ...settings,
      spellcheckAvailable: false,
      snapshotTags,
    });
    assert.equal(snapshotTagsRead, true);
    assert.deepEqual(harness.sentEvents, [['spellcheck-availability-failed']]);
  }

  {
    const snapshotFailure = new Error('snapshot-tag settings unavailable');
    const harness = createMainDecoratorHarness({
      decorateSpellcheck: () => {
        throw new Error('spellcheck service failed');
      },
      getSnapshotTagPreferences: () => {
        throw snapshotFailure;
      },
    });

    assert.throws(
      () => harness.decorateSettings(settings),
      (error) => error === snapshotFailure
    );
    assert.deepEqual(harness.sentEvents, []);
  }
});

test('instance activation restores the existing Main Window and respects termination', () => {
  for (const [platform, event] of [['win32', 'second-instance'], ['darwin', 'activate']]) {
    let terminating = true;
    const harness = createMainDecoratorHarness({ platform, isTerminating: () => terminating });
    const currentWindow = harness.getMainWindow();
    harness.setFocusedWindow(platform === 'win32' ? currentWindow : null);
    currentWindow.minimized = true;
    harness.appListeners.get(event)();
    assert.equal(currentWindow.minimized, true);

    terminating = false;
    harness.appListeners.get(event)();
    assert.equal(harness.getMainWindow(), currentWindow);
    assert.equal(currentWindow.minimized, false);
    assert.equal(currentWindow.focused, true);
  }
});

test('first-run Language Window startup disclosures explicitly use the default presentation language', () => {
  const languageWindow = sourceSection(
    'function createLanguageWindow() {',
    'function maybeMarkMainInvariantsReady() {'
  );

  assert.match(
    languageWindow,
    /language: isFirstRunLanguageChooser \? DEFAULT_LANG : null/
  );
  assert.match(languageWindow, /parentMode: isFirstRunLanguageChooser \? 'none' : 'required'/);
  assert.match(
    languageWindow,
    /Initial fallback-language persistence[\s\S]*?language: DEFAULT_LANG/
  );
  assert.match(
    languageWindow,
    /Initial Language Window structural setup[\s\S]*?language: DEFAULT_LANG/
  );
});
