'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createClassList() {
  const values = new Set();
  return {
    add(...names) {
      names.forEach((name) => values.add(name));
    },
    remove(...names) {
      names.forEach((name) => values.delete(name));
    },
    toggle(name, force) {
      if (force === true) {
        values.add(name);
        return true;
      }
      if (force === false) {
        values.delete(name);
        return false;
      }
      if (values.has(name)) {
        values.delete(name);
        return false;
      }
      values.add(name);
      return true;
    },
  };
}

function createElement(id = '') {
  const listeners = {};
  return {
    id,
    value: '',
    hidden: false,
    disabled: false,
    checked: false,
    readOnly: false,
    placeholder: '',
    title: '',
    attributes: {},
    style: {
      values: {},
      setProperty(name, value) {
        this.values[name] = value;
      },
    },
    listeners,
    classList: createClassList(),
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    addEventListener(type, listener) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(listener);
    },
    dispatch(type, event = {}) {
      const entries = listeners[type] || [];
      entries.forEach((listener) => listener(event));
    },
    focus() {},
    select() {},
  };
}

function createEditorUiHarness({ resolveDirection = () => 'ltr', translate = () => '' } = {}) {
  const documentElement = {
    style: {
      values: {},
      setProperty(name, value) {
        this.values[name] = value;
      },
    },
  };
  const body = {
    classList: createClassList(),
  };
  const editor = Object.assign(createElement('editorArea'), {
    value: 'rtl:seed',
    clientHeight: 600,
    scrollHeight: 600,
    scrollTop: 0,
    scrollLeft: 0,
    selectionStart: 0,
    selectionEnd: 0,
  });
  const readingTestPrestartOverlay = createElement('readingTestPrestartOverlay');
  const readingTestPrestartMessage = createElement('readingTestPrestartMessage');
  const editorWrap = createElement('editorWrap');
  const editorMain = createElement('editorMain');
  const bottomBar = createElement('bottomBar');
  const otherControl = createElement('otherControl');
  const focusCalls = [];
  let activeElement = null;
  editor.focus = () => {
    focusCalls.push('editor');
    activeElement = editor;
  };
  readingTestPrestartOverlay.focus = () => {
    focusCalls.push('reading-test-prestart-overlay');
    activeElement = readingTestPrestartOverlay;
  };
  readingTestPrestartOverlay.contains = (element) => element === readingTestPrestartOverlay;
  readingTestPrestartOverlay.blur = () => { activeElement = body; };
  body.focus = () => { activeElement = body; };
  otherControl.focus = () => { activeElement = otherControl; };

  const sandbox = {
    setTimeout,
    window: {
      getLogger() {
        return {
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
          debug() {},
        };
      },
      requestAnimationFrame(cb) {
        cb();
        return 1;
      },
      setTimeout,
      clearTimeout,
    },
    document: {
      body,
      documentElement,
      get activeElement() { return activeElement; },
    },
  };

  vm.createContext(sandbox);
  const uiSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/editor_ui.js'),
    'utf8'
  );
  vm.runInContext(uiSource, sandbox, { filename: 'public/js/editor_ui.js' });

  const ui = sandbox.window.EditorUI.createEditorUI({
    editorAPI: {},
    DEFAULT_LANG: 'en',
    EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: 960,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: 480,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: 1600,
    EDITOR_MAXIMIZED_GUTTER_MIN_PX: 40,
    EDITOR_FONT_SIZE_DEFAULT_PX: 20,
    EDITOR_FONT_SIZE_MIN_PX: 12,
    EDITOR_FONT_SIZE_MAX_PX: 36,
    EDITOR_FONT_SIZE_STEP_PX: 2,
    editorMaximizedLayoutCore: require('../../../public/js/lib/editor_maximized_layout_core'),
    rendererI18n: {
      tRenderer: translate,
      msgRenderer(_path, params = {}) { return String(params.value ?? ''); },
      resolveUserTextDirection: resolveDirection,
      getLocaleTag(language) { return String(language || 'en'); },
    },
    dom: {
      editorMain,
      editorWrap,
      editorLayout: { clientWidth: 1600 },
      editorLeftGutter: createElement('editorLeftGutter'),
      editorTextColumn: { clientWidth: 960 },
      editorRightGutter: createElement('editorRightGutter'),
      editor,
      btnTrash: createElement('btnTrash'),
      calcWhileTyping: createElement('calcWhileTyping'),
      spellcheckToggle: createElement('spellcheckToggle'),
      btnCalc: createElement('btnCalc'),
      calcLabel: createElement('calcLabel'),
      spellcheckLabel: createElement('spellcheckLabel'),
      textSizeControls: createElement('textSizeControls'),
      textSizeLabel: createElement('textSizeLabel'),
      btnTextSizeDecrease: createElement('btnTextSizeDecrease'),
      btnTextSizeIncrease: createElement('btnTextSizeIncrease'),
      btnTextSizeReset: createElement('btnTextSizeReset'),
      textSizeValue: createElement('textSizeValue'),
      readProgress: createElement('readProgress'),
      readProgressLabel: createElement('readProgressLabel'),
      readProgressValue: createElement('readProgressValue'),
      bottomBar,
      readingTestPrestartOverlay,
      readingTestPrestartMessage,
    },
    state: {
      idiomaActual: 'en',
      translationsLoadedFor: null,
      spellcheckEnabled: true,
      spellcheckAvailable: true,
      editorFontSizePx: 20,
      editorWindowMaximized: false,
      maximizedTextWidthPx: 960,
      editorMarginDrag: null,
      readProgressFramePending: false,
    },
    engine: {
      setCaretSafe() {},
      setSelectionSafe(start, end) {
        editor.selectionStart = start;
        editor.selectionEnd = end;
      },
    },
  });

  return {
    ui,
    editor,
    readingTestPrestartOverlay,
    readingTestPrestartMessage,
    editorMain,
    editorWrap,
    bottomBar,
    otherControl,
    body,
    focusCalls,
    getActiveElement() {
      return activeElement;
    },
  };
}

function createDefaultAppConstants() {
  return {
    DEFAULT_LANG: 'en',
    PASTE_ALLOW_LIMIT: 100000,
    SMALL_UPDATE_THRESHOLD: 100,
    EDITOR_FONT_SIZE_MIN_PX: 12,
    EDITOR_FONT_SIZE_MAX_PX: 36,
    EDITOR_FONT_SIZE_DEFAULT_PX: 20,
    EDITOR_FONT_SIZE_STEP_PX: 2,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: 480,
    EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: 1600,
    EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: 960,
    EDITOR_MAXIMIZED_GUTTER_MIN_PX: 40,
    MAX_TEXT_CHARS: 100000,
    applyConfig(cfg = {}) {
      const max = Number(cfg.maxTextChars);
      return Number.isFinite(max) && max > 0 ? max : 100000;
    },
  };
}

function createEditorScriptHarness({
  appConfig = {},
  getAppConfigImpl = async () => appConfig,
  getSettingsImpl = async () => ({
    language: 'en',
    spellcheckAvailable: true,
  }),
  getEditorStateImpl = async () => ({
    maximized: false,
    spellcheckEnabled: true,
    editorFontSizePx: 20,
    maximizedTextWidthPx: 960,
  }),
  getInitialCurrentTextSnapshotImpl = async () => ({ ok: true, text: '', revision: 1 }),
  setSpellcheckEnabledImpl = async () => ({ ok: true }),
  includeInitialCurrentTextSnapshot = true,
  includeAppConstants = true,
  appConstantsOverrides = {},
  omittedAppConstants = [],
  omitStartupPresentation = false,
  initialTextApplyResult = true,
  initialTextApplyThrows = false,
  externalUpdateResult = null,
  notifyMainError = null,
  updateDirectionError = null,
  throwUpdateDirectionAfterExternalUpdate = false,
  rejectTransitionLanguage = '',
  transitionFailure = null,
  holdTransitionLanguage = '',
  settingsListenerThrows = false,
  getLoggerUnavailable = false,
  getLoggerNonFunction = false,
  getLoggerError = null,
  basePresentationReportError = null,
  locationSearch = '?firstShowGeneration=1',
  captureEvaluationError = false,
  missingNotifyMethod = '',
} = {}) {
  const subscriptions = {};
  const updateDirectionCalls = [];
  let shouldThrowDirectionOnNextUpdate = false;
  const transitionLanguages = [];
  const replaceResponses = [];
  const basePresentationReports = [];
  const rendererFailureReports = [];
  const bootstrapApplyCalls = [];
  const sendCurrentTextCalls = [];
  const errorLogs = [];
  const infoLogs = [];
  const warnLogs = [];
  const consoleErrors = [];
  const spellcheckStateCalls = [];
  const fontSizeCalls = [];
  const gutterCalls = [];
  const normalInteractionCalls = [];
  const syncCanonicalTextSyncControlCalls = [];
  const notifyEditorCalls = [];
  const notifyMainCalls = [];
  const startupEvents = [];
  let getInitialCurrentTextSnapshotCallCount = 0;
  let releaseHeldTransition = null;
  let resolveHeldTransitionReached = null;
  let editorEngineContext = null;
  const heldTransition = holdTransitionLanguage
    ? new Promise((resolve) => { releaseHeldTransition = resolve; })
    : null;
  const heldTransitionReached = holdTransitionLanguage
    ? new Promise((resolve) => { resolveHeldTransitionReached = resolve; })
    : null;

  const elements = {
    editorMain: createElement('editorMain'),
    editorTitle: createElement('editorTitle'),
    editorWrap: createElement('editorWrap'),
    editorLayout: createElement('editorLayout'),
    editorLeftGutter: createElement('editorLeftGutter'),
    editorTextColumn: createElement('editorTextColumn'),
    editorRightGutter: createElement('editorRightGutter'),
    editorWidthDescription: createElement('editorWidthDescription'),
    editorArea: createElement('editorArea'),
    btnTrash: createElement('btnTrash'),
    calcWhileTyping: Object.assign(createElement('calcWhileTyping'), { checked: true }),
    spellcheckToggle: createElement('spellcheckToggle'),
    btnCalc: createElement('btnCalc'),
    calcLabel: createElement('calcLabel'),
    spellcheckLabel: createElement('spellcheckLabel'),
    editorTextSizeControls: createElement('editorTextSizeControls'),
    editorTextSizeLabel: createElement('editorTextSizeLabel'),
    btnTextSizeDecrease: createElement('btnTextSizeDecrease'),
    btnTextSizeIncrease: createElement('btnTextSizeIncrease'),
    btnTextSizeReset: createElement('btnTextSizeReset'),
    editorTextSizeValue: createElement('editorTextSizeValue'),
    editorReadProgressLabel: createElement('editorReadProgressLabel'),
    editorReadProgressValue: createElement('editorReadProgressValue'),
    bottomBar: createElement('bottomBar'),
    readingTestPrestartOverlay: createElement('readingTestPrestartOverlay'),
    readingTestPrestartMessage: createElement('readingTestPrestartMessage'),
  };

  const document = {
    title: '',
    body: {
      classList: createClassList(),
      addEventListener() {},
    },
    documentElement: {
      style: {
        setProperty() {},
      },
    },
    getElementById(id) {
      return elements[id] || null;
    },
    querySelector(selector) {
      if (selector === '.calc-label') return elements.calcLabel;
      if (selector === '.spellcheck-label') return elements.spellcheckLabel;
      return null;
    },
  };

  const appConstants = createDefaultAppConstants();
  Object.assign(appConstants, appConstantsOverrides);
  for (const name of omittedAppConstants) {
    delete appConstants[name];
  }

  const sandbox = {
    window: {
      location: {
        search: locationSearch,
      },
      getLogger: getLoggerUnavailable ? undefined : (getLoggerNonFunction ? {} : () => {
        if (getLoggerError) throw getLoggerError;
        return {
          debug() {},
          info(...args) {
            infoLogs.push(args);
          },
          warn(...args) {
            warnLogs.push(args);
          },
          warnOnce(...args) {
            warnLogs.push(args);
          },
          error(...args) {
            errorLogs.push(args);
          },
          errorOnce(...args) {
            errorLogs.push(args);
          },
        };
      }),
      AppConstants: includeAppConstants ? appConstants : undefined,
      EditorMaximizedLayoutCore: {
        clampPreferredTextWidthPx(value, options = {}) {
          return Number(value) || options.defaultPx || 960;
        },
        clampRenderedTextWidthPx(value) {
          return Number(value) || 960;
        },
        computeNextPreferredTextWidthPxFromDrag() {
          return 960;
        },
      },
      EditorFindReplaceCore: {
        resolveLiteralMatchByOrdinal() { return null; },
        computeLiteralReplaceAll() {
          return { replacements: 0, nextValue: '' };
        },
      },
      EditorStartupPresentation: {
        parseStartupQuery() {
          return {};
        },
        createStartupPresentationController() {
          return {
            firstShowGeneration: 1,
            isInitiallyMaximized() { return false; },
            captureActualEditorState(editorState) { return editorState || null; },
            releaseStartupLock() { return null; },
          };
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return key;
        },
        resolveUserTextDirection() {
          return 'ltr';
        },
        getLocaleTag(language) {
          return String(language || 'en');
        },
        async transitionRendererTranslations(lang, { applyTranslations } = {}) {
          transitionLanguages.push(lang);
          if (lang === rejectTransitionLanguage) {
            throw transitionFailure || new Error(`Cannot apply ${lang} translations`);
          }
          if (lang === holdTransitionLanguage) {
            resolveHeldTransitionReached();
            await heldTransition;
          }
          if (typeof applyTranslations === 'function') {
            await applyTranslations({ language: lang, restoring: false });
          }
        },
      },
      EditorUI: {
        createEditorUI(editorCtx) {
          return {
            clampEditorFontSizePx(value) { return Number(value) || 20; },
            clampEditorMaximizedTextWidthPx(value) { return Number(value) || 960; },
            setLocalSpellcheckState(value) {
              editorCtx.state.spellcheckEnabled = value.preferenceEnabled !== false;
              editorCtx.state.spellcheckAvailable = value.available !== false;
              spellcheckStateCalls.push(value);
            },
            setLocalEditorFontSizePx(value) {
              const normalizedValue = Number(value) || 20;
              editorCtx.state.editorFontSizePx = normalizedValue;
              fontSizeCalls.push(normalizedValue);
            },
            setLocalEditorMaximizedTextWidthPx() {},
            setLocalEditorWindowMaximized() {},
            setNormalInteractionAvailable(available) {
              normalInteractionCalls.push(available === true);
              startupEvents.push(`normal:${available === true}`);
            },
            syncCanonicalTextSyncControls() {
              syncCanonicalTextSyncControlCalls.push(editorCtx.state.canonicalTextSyncIsolated === true);
            },
            async applyEditorTranslations() {},
            applyTextareaDefaults() {},
            applyEditorLanguage() {},
            updateReadProgressUi() {},
            scheduleReadProgressUiUpdate() {},
            restoreFocusToEditor() {},
            focusEditorAtTop() {
              startupEvents.push('focus-editor-at-top');
            },
            updateEditorTextDirection() {
              updateDirectionCalls.push(elements.editorArea.value);
              if (shouldThrowDirectionOnNextUpdate && updateDirectionError) {
                shouldThrowDirectionOnNextUpdate = false;
                throw updateDirectionError;
              }
            },
            applyReadingTestPrestartState() {},
            updateEditorTextSizeUi() {},
            syncEditorMaximizedLayout() {},
            async decreaseEditorFontSize() {},
            async increaseEditorFontSize() {},
            async resetEditorFontSize() {},
            handleEditorMarginPointerDown(_event, side) { gutterCalls.push(`pointer:${side}`); },
            handleEditorMarginKeyDown(event) { gutterCalls.push(`key:${event.key}`); },
            async resetEditorMaximizedTextWidth() { gutterCalls.push('reset'); },
          };
        },
      },
      EditorEngine: {
        createEditorEngine(engineCtx) {
          editorEngineContext = engineCtx;
          return {
            getSelectionRange() { return { start: 0, end: 0 }; },
            getInsertionCapacity() { return 100000; },
            getBeforeInputIncomingLength() { return null; },
            async applyInitialText(payload) {
              startupEvents.push('initial-text');
              bootstrapApplyCalls.push({
                payload,
                maxTextCharsAtApply: engineCtx.state.maxTextChars,
              });
              if (payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'text')) {
                elements.editorArea.value = String(payload.text || '');
              } else {
                elements.editorArea.value = String(payload || '');
              }
              if (initialTextApplyThrows) {
                throw new Error('initial text application failed');
              }
              return initialTextApplyResult;
            },
            async applyExternalUpdate(payload, options) {
              bootstrapApplyCalls.push({
                payload,
                options,
                maxTextCharsAtApply: engineCtx.state.maxTextChars,
              });
              if (payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'text')) {
                elements.editorArea.value = String(payload.text || '');
              } else {
                elements.editorArea.value = String(payload || '');
              }
              const result = typeof externalUpdateResult === 'function'
                ? externalUpdateResult(payload, engineCtx)
                : externalUpdateResult;
              if (result && result.canonicalTextSyncIsolationLatched === true) {
                engineCtx.state.canonicalTextSyncIsolated = true;
                engineCtx.ui.syncCanonicalTextSyncControls();
              }
              if (throwUpdateDirectionAfterExternalUpdate) {
                shouldThrowDirectionOnNextUpdate = true;
              }
              return result;
            },
            sendCurrentTextToMain(action, options) {
              sendCurrentTextCalls.push({
                action,
                options,
                baseNonEditorRevision: engineCtx.state.latestNonEditorRevisionSeen,
              });
              return true;
            },
            handleTextTransferInsert(event, transferConfig) {
              const text = transferConfig.getText(event);
              elements.editorArea.value = String(text || '');
              elements.editorArea.dispatch('input');
            },
            handleReplaceRequest(payload) {
              elements.editorArea.value = String(payload && payload.replacement || '');
              elements.editorArea.dispatch('input');
              return {
                requestId: Number(payload && payload.requestId),
                operation: payload && payload.operation === 'replace-all' ? 'replace-all' : 'replace-current',
                ok: true,
                status: 'replaced',
                replacements: 1,
                finalTextLength: elements.editorArea.value.length,
                error: '',
              };
            },
            handleTruncationResponse() {},
            setCaretSafe() {},
            setSelectionSafe() {},
          };
        },
      },
      Notify: {
        toast(...args) {
          notifyEditorCalls.push(args);
        },
        alert(key) {
          notifyMainCalls.push(key);
          if (notifyMainError) throw notifyMainError;
        },
      },
      addEventListener() {},
      removeEventListener() {},
    },
    document,
    console: {
      error(...args) {
        consoleErrors.push(args);
      },
    },
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    URLSearchParams,
    setTimeout,
    clearTimeout,
  };

  sandbox.window.editorAPI = {
    setCurrentText() { return { ok: true }; },
    onExternalUpdate(cb) {
      subscriptions.externalUpdate = cb;
    },
    onReplaceRequest(cb) {
      subscriptions.replaceRequest = cb;
    },
    sendReplaceResponse(response) {
      replaceResponses.push(response);
    },
    async getAppConfig() { return getAppConfigImpl(); },
    async getSettings() {
      return getSettingsImpl();
    },
    async getEditorState() { return getEditorStateImpl(); },
    reportBasePresentationState(payload) {
      basePresentationReports.push(payload);
      startupEvents.push(`base-presentation:${payload.status}`);
      if (basePresentationReportError) throw basePresentationReportError;
    },
    reportRendererTerminalFailure(payload) {
      rendererFailureReports.push(payload);
    },
    onSettingsChanged(cb) {
      if (settingsListenerThrows) {
        throw new Error('settings listener registration failed');
      }
      subscriptions.settingsChanged = cb;
    },
    onEditorStateChanged(cb) {
      subscriptions.editorStateChanged = cb;
    },
    onEditorFontSizePersistenceFailed(cb) {
      subscriptions.editorFontSizePersistenceFailed = cb;
    },
    onReadingTestPrestartStateChanged(cb) {
      subscriptions.prestartChanged = cb;
    },
    async setSpellcheckEnabled(enabled) {
      return setSpellcheckEnabledImpl(enabled);
    },
  };
  if (missingNotifyMethod === 'object') delete sandbox.window.Notify;
  else if (missingNotifyMethod) sandbox.window.Notify[missingNotifyMethod] = null;
  if (includeInitialCurrentTextSnapshot) {
    sandbox.window.editorAPI.getInitialCurrentTextSnapshot = async () => {
      getInitialCurrentTextSnapshotCallCount += 1;
      return getInitialCurrentTextSnapshotImpl();
    };
  }

  // contextBridge exposes this API as a Window global. Model its non-configurable
  // global binding so a top-level lexical declaration with the same name fails
  // exactly as it does in the Electron renderer.
  Object.defineProperty(sandbox, 'editorAPI', {
    value: sandbox.window.editorAPI,
    configurable: false,
    enumerable: true,
  });

  vm.createContext(sandbox);
  const startupPresentationSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/editor_startup_presentation.js'),
    'utf8'
  );
  vm.runInContext(startupPresentationSource, sandbox, {
    filename: 'public/js/editor_startup_presentation.js'
  });
  if (omitStartupPresentation) {
    delete sandbox.window.EditorStartupPresentation;
  }
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/editor.js'),
    'utf8'
  );
  let evaluationError = null;
  if (captureEvaluationError) {
    try {
      vm.runInContext(source, sandbox, { filename: 'public/editor.js' });
    } catch (err) {
      evaluationError = err;
    }
  } else {
    vm.runInContext(source, sandbox, { filename: 'public/editor.js' });
  }

  return {
    elements,
    subscriptions,
    updateDirectionCalls,
    transitionLanguages,
    replaceResponses,
    basePresentationReports,
    rendererFailureReports,
    bootstrapApplyCalls,
    sendCurrentTextCalls,
    errorLogs,
    infoLogs,
    warnLogs,
    consoleErrors,
    evaluationError,
    spellcheckStateCalls,
    fontSizeCalls,
    gutterCalls,
    normalInteractionCalls,
    syncCanonicalTextSyncControlCalls,
    notifyEditorCalls,
    notifyMainCalls,
    startupEvents,
    getInitialCurrentTextSnapshotCallCount: () => getInitialCurrentTextSnapshotCallCount,
    getEditorState() {
      return editorEngineContext ? editorEngineContext.state : null;
    },
    releaseHeldTransition() {
      if (releaseHeldTransition) releaseHeldTransition();
    },
    waitForHeldTransition() {
      return heldTransitionReached || Promise.resolve();
    },
  };
}

async function bootstrapEditorScriptHarness(options = {}) {
  const harness = createEditorScriptHarness(options);
  await tick();
  await tick();
  harness.updateDirectionCalls.length = 0;
  harness.transitionLanguages.length = 0;
  harness.spellcheckStateCalls.length = 0;
  harness.fontSizeCalls.length = 0;
  return harness;
}

test('editor reports missing Notify before establishing normal interaction', async () => {
  for (const missingNotifyMethod of ['object', 'alert', 'toast']) {
    const harness = await bootstrapEditorScriptHarness({ missingNotifyMethod });
    assert.deepEqual(harness.basePresentationReports.map((payload) => payload.status), ['failed']);
    assert.equal(harness.basePresentationReports[0].reason, 'bootstrap-failed');
    assert.equal(harness.normalInteractionCalls.includes(true), false);
    assert.equal(harness.getInitialCurrentTextSnapshotCallCount(), 0);
  }
});

test('editor wires both pointer gutters and resets but only the right gutter handles keys', async () => {
  const harness = await bootstrapEditorScriptHarness();
  harness.elements.editorLeftGutter.dispatch('pointerdown');
  harness.elements.editorRightGutter.dispatch('pointerdown');
  harness.elements.editorLeftGutter.dispatch('dblclick');
  harness.elements.editorRightGutter.dispatch('dblclick');
  harness.elements.editorLeftGutter.dispatch('keydown', { key: 'ArrowLeft' });
  harness.elements.editorRightGutter.dispatch('keydown', { key: 'ArrowRight' });
  assert.deepEqual(harness.gutterCalls, ['pointer:left', 'pointer:right', 'reset', 'reset', 'key:ArrowRight']);
});

test('editor UI applies resolved direction to the textarea surface', () => {
  const harness = createEditorUiHarness({
    resolveDirection(value) {
      return String(value || '').startsWith('rtl:') ? 'rtl' : 'ltr';
    },
  });

  harness.ui.applyTextareaDefaults();
  assert.equal(harness.editor.getAttribute('dir'), 'rtl');
  assert.equal(harness.editor.wrap, 'soft');
  assert.equal(harness.editor.style.whiteSpace, 'pre-wrap');
  assert.equal(harness.editor.style.wordBreak, 'break-word');

  harness.editor.value = 'ltr:Testing';
  const direction = harness.ui.updateEditorTextDirection();
  assert.equal(direction, 'ltr');
  assert.equal(harness.editor.getAttribute('dir'), 'ltr');
});

test('editor textarea keeps its accessible name independent of its placeholder across languages', async () => {
  let bundle = require('../../../i18n/en/renderer.json');
  const harness = createEditorUiHarness({
    translate(key) { return key.split('.').reduce((value, part) => value && value[part], bundle) || ''; },
  });
  await harness.ui.applyEditorTranslations('en');
  assert.equal(harness.editor.getAttribute('aria-label'), 'Editor text');
  assert.equal(harness.editor.getAttribute('placeholder'), 'Type or paste here...');
  bundle = require('../../../i18n/es/renderer.json');
  await harness.ui.applyEditorTranslations('es');
  assert.equal(harness.editor.getAttribute('aria-label'), 'Texto del editor');
  assert.equal(harness.editor.getAttribute('placeholder'), 'Escribe o pega aquí...');
  assert.equal(harness.editor.getAttribute('aria-describedby'), null);
});

test('editor UI focuses the document beginning and lets Reading Test prestart take overlay focus', () => {
  const harness = createEditorUiHarness();
  harness.editor.selectionStart = 18;
  harness.editor.selectionEnd = 18;
  harness.editor.scrollTop = 320;
  harness.editor.scrollLeft = 24;

  harness.ui.focusEditorAtTop();

  assert.deepEqual(harness.focusCalls, ['editor']);
  assert.equal(harness.getActiveElement(), harness.editor);
  assert.equal(harness.editor.selectionStart, 0);
  assert.equal(harness.editor.selectionEnd, 0);
  assert.equal(harness.editor.scrollTop, 0);
  assert.equal(harness.editor.scrollLeft, 0);

  harness.ui.applyReadingTestPrestartState({ visible: true });

  assert.deepEqual(harness.focusCalls, ['editor', 'reading-test-prestart-overlay']);
  assert.equal(harness.getActiveElement(), harness.readingTestPrestartOverlay);
});

test('prestart composes background inertness with Editor availability and releases overlay focus', () => {
  const h = createEditorUiHarness();
  h.ui.setNormalInteractionAvailable(true);
  h.ui.applyReadingTestPrestartState({ visible: true });
  assert.equal(h.editorMain.inert, true);
  assert.equal(h.editor.disabled, false);
  assert.equal(h.editorMain.getAttribute('aria-busy'), 'false');
  h.ui.setNormalInteractionAvailable(false);
  h.ui.setNormalInteractionAvailable(true);
  h.ui.focusEditorAtTop();
  assert.equal(h.getActiveElement(), h.readingTestPrestartOverlay);
  h.ui.applyReadingTestPrestartState({ visible: false });
  assert.equal(h.editorMain.inert, false);
  assert.equal(h.getActiveElement(), h.editor);
  assert.equal(h.readingTestPrestartOverlay.getAttribute('aria-hidden'), 'true');

  h.ui.applyReadingTestPrestartState({ visible: true });
  h.ui.setNormalInteractionAvailable(false);
  h.ui.applyReadingTestPrestartState({ visible: false });
  assert.equal(h.editorMain.inert, true);
  assert.equal(h.editorMain.getAttribute('aria-busy'), 'true');
  assert.equal(h.editor.disabled, true);
  assert.equal(h.getActiveElement(), h.body);
});

test('prestart does not override focus moved elsewhere or on repeated state notifications', () => {
  const h = createEditorUiHarness();
  h.ui.setNormalInteractionAvailable(true);
  h.ui.applyReadingTestPrestartState({ visible: true });
  h.otherControl.focus();
  h.ui.applyReadingTestPrestartState({ visible: true });
  h.ui.applyReadingTestPrestartState({ visible: false });
  assert.equal(h.getActiveElement(), h.otherControl);
});

test('prestart overlay retains its keyboard containment while visible', () => {
  const h = createEditorScriptHarness();
  const overlay = h.elements.readingTestPrestartOverlay;
  overlay.setAttribute('aria-hidden', 'false');
  for (const shiftKey of [false, true]) {
    let prevented = false;
    let stopped = false;
    overlay.dispatch('keydown', {
      key: 'Tab', shiftKey,
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    assert.equal(prevented, true);
    assert.equal(stopped, true);
  }
  overlay.setAttribute('aria-hidden', 'true');
  let prevented = false;
  overlay.dispatch('keydown', { preventDefault() { prevented = true; }, stopPropagation() {} });
  assert.equal(prevented, false);
});

test('prestart dialog name and reminder use the current locale', async () => {
  let bundle = require('../../../i18n/en/renderer.json');
  const h = createEditorUiHarness({ translate: (key) => key.split('.').reduce((value, part) => value?.[part], bundle) });
  await h.ui.applyEditorTranslations('en');
  assert.equal(h.readingTestPrestartOverlay.getAttribute('aria-label'), 'Reading test preparation');
  assert.equal(h.readingTestPrestartMessage.textContent, bundle.renderer.reading_test.prestart.reminder);
  bundle = require('../../../i18n/es/renderer.json');
  await h.ui.applyEditorTranslations('es');
  assert.equal(h.readingTestPrestartOverlay.getAttribute('aria-label'), 'Preparación del test de lectura');
  assert.equal(h.readingTestPrestartMessage.textContent, bundle.renderer.reading_test.prestart.reminder);
});

test('editor reports missing or invalid required logger acquisition through base presentation before failing fast', () => {
  const invalidLoggerCases = [
    { label: 'missing', options: { getLoggerUnavailable: true } },
    { label: 'non-function', options: { getLoggerNonFunction: true } },
  ];

  for (const { label, options } of invalidLoggerCases) {
    const harness = createEditorScriptHarness({ ...options, captureEvaluationError: true });

    assert.match(
      String(harness.evaluationError),
      /\[editor\] window\.getLogger unavailable; cannot continue/,
      label
    );
    assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
      { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
    ], label);
    assert.deepEqual(harness.normalInteractionCalls, [], label);
    assert.deepEqual(harness.consoleErrors, [], label);
  }
});

test('editor reports a throwing required logger acquisition through base presentation before rethrowing it', () => {
  const loggerError = new Error('logger acquisition failed');
  const harness = createEditorScriptHarness({ getLoggerError: loggerError, captureEvaluationError: true });

  assert.equal(harness.evaluationError, loggerError);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.deepEqual(harness.normalInteractionCalls, []);
  assert.deepEqual(harness.consoleErrors, []);
});

test('editor diagnoses a failed early base-presentation report before rethrowing the logger failure', () => {
  const loggerError = new Error('logger acquisition failed');
  const reportError = new Error('base presentation report failed');
  const harness = createEditorScriptHarness({
    getLoggerError: loggerError,
    basePresentationReportError: reportError,
    captureEvaluationError: true,
  });

  assert.equal(harness.evaluationError, loggerError);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.equal(harness.consoleErrors.length, 1);
  assert.match(
    String(harness.consoleErrors[0][0]),
    /reportBasePresentationState call failed before logger initialization/
  );
  assert.equal(harness.consoleErrors[0][1], reportError);
});

test('editor diagnoses when no valid base-presentation generation is available before failing fast', () => {
  const harness = createEditorScriptHarness({
    getLoggerUnavailable: true,
    locationSearch: '?firstShowGeneration=0',
    captureEvaluationError: true,
  });

  assert.match(
    String(harness.evaluationError),
    /\[editor\] window\.getLogger unavailable; cannot continue/
  );
  assert.deepEqual(harness.basePresentationReports, []);
  assert.equal(harness.consoleErrors.length, 1);
  assert.match(
    String(harness.consoleErrors[0][0]),
    /startup firstShowGeneration missing; base presentation report skipped before logger initialization/
  );
});

test('editor script focuses after normal interaction becomes available and before base readiness', async () => {
  const harness = await bootstrapEditorScriptHarness();
  const normalInteractionReady = harness.startupEvents.indexOf('normal:true');
  const initialFocus = harness.startupEvents.indexOf('focus-editor-at-top');
  const basePresentationReady = harness.startupEvents.indexOf('base-presentation:ready');

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'ready' },
  ]);
  assert.deepEqual(harness.infoLogs, [
    ['Text Editor startup: base presentation readiness reported to Main.'],
  ]);
  assert.deepEqual(harness.errorLogs, []);
  assert.ok(normalInteractionReady > harness.startupEvents.indexOf('initial-text'));
  assert.ok(initialFocus > normalInteractionReady);
  assert.ok(basePresentationReady > initialFocus);
});

test('editor closes before normal interaction when required live settings registration fails', async () => {
  const harness = createEditorScriptHarness({ settingsListenerThrows: true });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(JSON.parse(JSON.stringify(harness.rendererFailureReports)), [
    { kind: 'settings-listener' },
  ]);
  assert.equal(harness.subscriptions.settingsChanged, undefined);
  assert.equal(harness.normalInteractionCalls.includes(true), false);
});

test('editor script bootstraps initial text once through the versioned snapshot with init meta', async () => {
  const harness = await bootstrapEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => ({
      ok: true,
      text: 'bootstrap text',
      revision: 1,
    }),
  });

  assert.equal(harness.getInitialCurrentTextSnapshotCallCount(), 1);
  assert.equal(harness.bootstrapApplyCalls.length, 1);
  assert.equal(harness.bootstrapApplyCalls[0].payload.text, 'bootstrap text');
  assert.equal(harness.bootstrapApplyCalls[0].payload.meta.source, 'main');
  assert.equal(harness.bootstrapApplyCalls[0].payload.meta.action, 'init');
});

test('editor keeps a newer live current-text update over an older bootstrap snapshot', async () => {
  let resolveSnapshot;
  let markSnapshotRequested;
  const snapshotPending = new Promise((resolve) => { resolveSnapshot = resolve; });
  const snapshotRequested = new Promise((resolve) => { markSnapshotRequested = resolve; });
  const harness = createEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => {
      markSnapshotRequested();
      return snapshotPending;
    },
  });

  await snapshotRequested;
  await harness.subscriptions.externalUpdate({
    text: 'live newer text',
    revision: 2,
    meta: { source: 'main-window', action: 'overwrite' },
  });
  resolveSnapshot({ ok: true, text: 'bootstrap older text', revision: 1 });
  await tick();
  await tick();

  assert.equal(harness.elements.editorArea.value, 'live newer text');
  assert.equal(harness.bootstrapApplyCalls[0].options.duringStartup, true);
  assert.deepEqual(
    harness.bootstrapApplyCalls.map(({ payload }) => payload.text),
    ['live newer text']
  );

  await harness.subscriptions.externalUpdate({
    text: 'runtime text',
    revision: 3,
    meta: { source: 'main-window', action: 'overwrite' },
  });
  assert.equal(harness.bootstrapApplyCalls[1].options.duringStartup, false);
});

test('a pre-ready live mismatch reports bootstrap failure and prevents a pending snapshot from reporting ready', async () => {
  let resolveSnapshot;
  let markSnapshotRequested;
  const snapshotPending = new Promise((resolve) => { resolveSnapshot = resolve; });
  const snapshotRequested = new Promise((resolve) => { markSnapshotRequested = resolve; });
  const harness = createEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => {
      markSnapshotRequested();
      return snapshotPending;
    },
    externalUpdateResult: {
      canonicalTextSyncIsolationLatched: true,
    },
  });

  await snapshotRequested;
  await harness.subscriptions.externalUpdate({
    text: 'live mismatch text',
    revision: 2,
    meta: { source: 'main-window', action: 'overwrite' },
  });
  resolveSnapshot({ ok: true, text: 'later snapshot text', revision: 3 });
  await tick();
  await tick();

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.equal(harness.normalInteractionCalls.includes(true), false);
  assert.deepEqual(harness.notifyMainCalls, []);
  assert.equal(harness.getEditorState().canonicalTextSyncIsolated, true);
  assert.deepEqual(harness.syncCanonicalTextSyncControlCalls, [true]);
});

test('a post-ready live mismatch keeps base readiness and directly notifies the isolated Editor session', async () => {
  const harness = await bootstrapEditorScriptHarness({
    externalUpdateResult: {
      canonicalTextSyncIsolationLatched: true,
    },
  });

  await harness.subscriptions.externalUpdate({
    text: 'live mismatch text',
    revision: 2,
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'ready' },
  ]);
  assert.deepEqual(harness.notifyMainCalls, ['renderer.editor.alerts.sync_isolated']);
  assert.equal(harness.getEditorState().canonicalTextSyncIsolated, true);
  assert.deepEqual(harness.syncCanonicalTextSyncControlCalls, [false, true]);

  harness.elements.calcWhileTyping.checked = true;
  harness.elements.calcWhileTyping.dispatch('change');
  harness.elements.editorArea.value = 'local isolated edit';
  harness.elements.editorArea.dispatch('input');
  assert.deepEqual(harness.sendCurrentTextCalls, []);
  assert.equal(harness.getEditorState().debounceTimer, null);
});

test('a post-ready alert failure leaves synchronization isolation active', async () => {
  const alertError = new Error('alert failed');
  const harness = await bootstrapEditorScriptHarness({
    externalUpdateResult: {
      canonicalTextSyncIsolationLatched: true,
    },
    notifyMainError: alertError,
  });

  await harness.subscriptions.externalUpdate({
    text: 'live mismatch text',
    revision: 2,
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(harness.getEditorState().canonicalTextSyncIsolated, true);
  assert.deepEqual(harness.notifyMainCalls, ['renderer.editor.alerts.sync_isolated']);
  assert.equal(harness.errorLogs.at(-1)[0], 'Text Editor synchronization isolation alert failed:');
  assert.equal(harness.errorLogs.at(-1)[1], alertError);
});

test('a pre-ready direction failure cannot prevent the isolated update bootstrap failure report', async () => {
  let resolveSnapshot;
  let markSnapshotRequested;
  const snapshotPending = new Promise((resolve) => { resolveSnapshot = resolve; });
  const snapshotRequested = new Promise((resolve) => { markSnapshotRequested = resolve; });
  const directionError = new Error('direction update failed');
  const harness = createEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => {
      markSnapshotRequested();
      return snapshotPending;
    },
    externalUpdateResult: {
      canonicalTextSyncIsolationLatched: true,
    },
    updateDirectionError: directionError,
    throwUpdateDirectionAfterExternalUpdate: true,
  });

  await snapshotRequested;
  await assert.rejects(
    harness.subscriptions.externalUpdate({
      text: 'live mismatch text',
      revision: 2,
      meta: { source: 'main-window', action: 'overwrite' },
    }),
    directionError
  );
  assert.deepEqual(harness.errorLogs.at(-1), ['Text Editor external update callback failed:', directionError]);
  resolveSnapshot({ ok: true, text: 'later snapshot text', revision: 3 });
  await tick();
  await tick();

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.equal(harness.normalInteractionCalls.includes(true), false);
  assert.deepEqual(harness.notifyMainCalls, []);
});

test('a post-ready direction failure cannot prevent the isolated session alert', async () => {
  const directionError = new Error('direction update failed');
  const harness = await bootstrapEditorScriptHarness({
    externalUpdateResult: {
      canonicalTextSyncIsolationLatched: true,
    },
    updateDirectionError: directionError,
    throwUpdateDirectionAfterExternalUpdate: true,
  });

  await assert.rejects(
    harness.subscriptions.externalUpdate({
      text: 'live mismatch text',
      revision: 2,
      meta: { source: 'main-window', action: 'overwrite' },
    }),
    directionError
  );
  assert.deepEqual(harness.errorLogs.at(-1), ['Text Editor external update callback failed:', directionError]);

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'ready' },
  ]);
  assert.deepEqual(harness.notifyMainCalls, ['renderer.editor.alerts.sync_isolated']);
  assert.equal(harness.getEditorState().canonicalTextSyncIsolated, true);
});

test('editor accepts a revisioned live update when the processing requestId is absent', async () => {
  const harness = await bootstrapEditorScriptHarness();

  await harness.subscriptions.externalUpdate({
    text: 'committed without processing request',
    revision: 2,
    requestId: null,
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(harness.elements.editorArea.value, 'committed without processing request');
});

test('editor applies a newer bootstrap snapshot after an older live update arrives while it is pending', async () => {
  let resolveSnapshot;
  let markSnapshotRequested;
  const snapshotPending = new Promise((resolve) => { resolveSnapshot = resolve; });
  const snapshotRequested = new Promise((resolve) => { markSnapshotRequested = resolve; });
  const harness = createEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => {
      markSnapshotRequested();
      return snapshotPending;
    },
  });

  await snapshotRequested;
  await harness.subscriptions.externalUpdate({
    text: 'older live text',
    revision: 1,
    meta: { source: 'main-window', action: 'overwrite' },
  });
  resolveSnapshot({ ok: true, text: 'newer snapshot text', revision: 2 });
  await tick();
  await tick();

  assert.equal(harness.elements.editorArea.value, 'newer snapshot text');
  assert.deepEqual(
    harness.bootstrapApplyCalls.map(({ payload }) => payload.text),
    ['older live text', 'newer snapshot text']
  );

  await harness.subscriptions.externalUpdate({
    text: 'older delayed text',
    revision: 1,
    meta: { source: 'main-window', action: 'overwrite' },
  });
  assert.equal(harness.elements.editorArea.value, 'newer snapshot text');
  assert.equal(harness.bootstrapApplyCalls.length, 2);
});

test('editor tracks the non-Editor revision base for subsequent Editor writes', async () => {
  const harness = await bootstrapEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => ({
      ok: true,
      text: 'bootstrap text',
      revision: 4,
    }),
  });

  assert.equal(harness.getEditorState().latestNonEditorRevisionSeen, 4);

  harness.elements.calcWhileTyping.checked = false;
  harness.elements.calcWhileTyping.dispatch('change');
  harness.elements.editorArea.value = 'first Editor write';
  harness.elements.btnCalc.dispatch('click');
  assert.equal(harness.sendCurrentTextCalls[0].baseNonEditorRevision, 4);

  await harness.subscriptions.externalUpdate({
    text: 'newer Main text',
    revision: 5,
    meta: { source: 'main-window', action: 'overwrite' },
  });

  assert.equal(harness.getEditorState().latestNonEditorRevisionSeen, 5);
  harness.elements.editorArea.value = 'second Editor write';
  harness.elements.btnCalc.dispatch('click');
  assert.equal(harness.sendCurrentTextCalls[1].baseNonEditorRevision, 5);

  await harness.subscriptions.externalUpdate({
    text: 'Editor echo',
    revision: 6,
    meta: { source: 'editor', action: 'typing' },
  });

  assert.equal(harness.getEditorState().latestNonEditorRevisionSeen, 5);
  harness.elements.editorArea.value = 'third Editor write';
  harness.elements.btnCalc.dispatch('click');
  assert.equal(harness.sendCurrentTextCalls[2].baseNonEditorRevision, 5);
});

test('editor reports a bootstrap failure when the initial current-text snapshot is missing', async () => {
  const harness = await bootstrapEditorScriptHarness({ includeInitialCurrentTextSnapshot: false });

  assert.match(
    String(harness.errorLogs.at(-1)),
    /\[editor\] editorAPI\.getInitialCurrentTextSnapshot unavailable; cannot continue/
  );
  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
});

test('editor reports missing AppConstants through the established base-presentation boundary', async () => {
  const harness = await bootstrapEditorScriptHarness({ includeAppConstants: false });

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.match(
    String(harness.errorLogs.at(-1)),
    /AppConstants unavailable; verify constants\.js load order/
  );
});

test('editor rejects each required AppConstants value before startup work is admitted', async () => {
  const invalidCases = [
    { label: 'blank default language', overrides: { DEFAULT_LANG: '  ' } },
    { label: 'non-positive maximum text', overrides: { MAX_TEXT_CHARS: 0 } },
    { label: 'negative paste allowance', overrides: { PASTE_ALLOW_LIMIT: -1 } },
    { label: 'non-finite small update threshold', overrides: { SMALL_UPDATE_THRESHOLD: Number.NaN } },
    { label: 'negative font minimum', overrides: { EDITOR_FONT_SIZE_MIN_PX: -1 } },
    { label: 'non-finite font maximum', overrides: { EDITOR_FONT_SIZE_MAX_PX: Number.POSITIVE_INFINITY } },
    { label: 'non-finite font default', overrides: { EDITOR_FONT_SIZE_DEFAULT_PX: Number.NaN } },
    {
      label: 'reversed font range',
      overrides: { EDITOR_FONT_SIZE_MIN_PX: 37, EDITOR_FONT_SIZE_MAX_PX: 36 },
    },
    {
      label: 'font default outside range',
      overrides: { EDITOR_FONT_SIZE_DEFAULT_PX: 37 },
    },
    { label: 'non-positive font step', overrides: { EDITOR_FONT_SIZE_STEP_PX: 0 } },
    { label: 'negative maximized width minimum', overrides: { EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: -1 } },
    {
      label: 'non-finite maximized width maximum',
      overrides: { EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: Number.POSITIVE_INFINITY },
    },
    {
      label: 'non-finite maximized width default',
      overrides: { EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: Number.NaN },
    },
    {
      label: 'reversed maximized width range',
      overrides: {
        EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: 1601,
        EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: 1600,
      },
    },
    {
      label: 'maximized width default outside range',
      overrides: { EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: 1601 },
    },
    { label: 'negative maximized gutter minimum', overrides: { EDITOR_MAXIMIZED_GUTTER_MIN_PX: -1 } },
  ];
  const requiredNames = [
    'DEFAULT_LANG',
    'MAX_TEXT_CHARS',
    'PASTE_ALLOW_LIMIT',
    'SMALL_UPDATE_THRESHOLD',
    'EDITOR_FONT_SIZE_MIN_PX',
    'EDITOR_FONT_SIZE_MAX_PX',
    'EDITOR_FONT_SIZE_DEFAULT_PX',
    'EDITOR_FONT_SIZE_STEP_PX',
    'EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX',
    'EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX',
    'EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX',
    'EDITOR_MAXIMIZED_GUTTER_MIN_PX',
  ];

  for (const testCase of invalidCases) {
    const harness = await bootstrapEditorScriptHarness({
      appConstantsOverrides: testCase.overrides,
    });
    assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
      { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
    ], testCase.label);
    assert.equal(harness.getInitialCurrentTextSnapshotCallCount(), 0, testCase.label);
    assert.equal(harness.bootstrapApplyCalls.length, 0, testCase.label);
    assert.equal(harness.normalInteractionCalls.includes(true), false, testCase.label);
    assert.match(String(harness.errorLogs.at(-1)), /AppConstants\./, testCase.label);
  }

  for (const name of requiredNames) {
    const harness = await bootstrapEditorScriptHarness({ omittedAppConstants: [name] });
    assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
      { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
    ], `${name} missing`);
    assert.equal(harness.getInitialCurrentTextSnapshotCallCount(), 0, `${name} missing`);
    assert.equal(harness.bootstrapApplyCalls.length, 0, `${name} missing`);
    assert.equal(harness.normalInteractionCalls.includes(true), false, `${name} missing`);
    assert.match(String(harness.errorLogs.at(-1)), /AppConstants\./, `${name} missing`);
  }
});

test('editor reports a missing startup-presentation core through the base-presentation boundary', async () => {
  const harness = await bootstrapEditorScriptHarness({ omitStartupPresentation: true });

  assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
    { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
  ]);
  assert.deepEqual(harness.normalInteractionCalls, []);
  assert.equal(harness.bootstrapApplyCalls.length, 0);
  assert.match(
    String(harness.errorLogs.at(-1)),
    /EditorStartupPresentation\.parseStartupQuery unavailable/
  );
});

test('editor script logs a startup failure when the initial current-text snapshot rejects', async () => {
  const harness = await bootstrapEditorScriptHarness({
    getInitialCurrentTextSnapshotImpl: async () => {
      throw new Error('bootstrap failed');
    },
  });

  assert.equal(harness.getInitialCurrentTextSnapshotCallCount(), 1);
  assert.equal(harness.bootstrapApplyCalls.length, 0);
  assert.equal(harness.errorLogs.length, 1);
  assert.match(String(harness.errorLogs[0][0]), /BOOTSTRAP: Text Editor startup failed:/);
  assert.match(String(harness.errorLogs[0][1]), /editorAPI\.getInitialCurrentTextSnapshot failed during bootstrap/);
});

test('editor script resolves config before applying the initial text seed', async () => {
  const callOrder = [];
  const harness = await bootstrapEditorScriptHarness({
    getAppConfigImpl: async () => {
      callOrder.push('getAppConfig');
      return { maxTextChars: 7 };
    },
    getInitialCurrentTextSnapshotImpl: async () => {
      callOrder.push('getInitialCurrentTextSnapshot');
      return { ok: true, text: '123456789', revision: 1 };
    },
  });

  assert.deepEqual(callOrder, ['getAppConfig', 'getInitialCurrentTextSnapshot']);
  assert.equal(harness.bootstrapApplyCalls.length, 1);
  assert.equal(harness.bootstrapApplyCalls[0].maxTextCharsAtApply, 7);
});

test('editor reports bootstrap failure when startup-specific initial text application returns false or throws', async () => {
  for (const options of [
    { initialTextApplyResult: false },
    { initialTextApplyThrows: true },
  ]) {
    const harness = await bootstrapEditorScriptHarness(options);

    assert.deepEqual(JSON.parse(JSON.stringify(harness.basePresentationReports)), [
      { generation: 1, status: 'failed', reason: 'bootstrap-failed' },
    ]);
    assert.deepEqual(harness.normalInteractionCalls, [false, false]);
    assert.match(String(harness.errorLogs.at(-1)), /initial current-text application failed|initial text application failed/);
  }
});

test('editor script recomputes textarea direction on local input, external updates, and language changes', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.elements.editorArea.value = 'typed text';
  harness.elements.editorArea.dispatch('input');
  assert.deepEqual(harness.updateDirectionCalls, ['typed text']);

  harness.updateDirectionCalls.length = 0;
  await harness.subscriptions.externalUpdate({
    text: 'שלום',
    revision: 2,
    meta: { source: 'main' },
  });
  assert.deepEqual(harness.updateDirectionCalls, ['שלום']);

  harness.updateDirectionCalls.length = 0;
  harness.elements.editorArea.value = '  250  ';
  await harness.subscriptions.settingsChanged({
    language: 'ar',
    spellcheckAvailable: true,
  });
  assert.deepEqual(harness.transitionLanguages, ['ar']);
  assert.deepEqual(harness.updateDirectionCalls, ['  250  ']);
});

test('editor applies spellcheck availability from settings after a recoverable language failure', async () => {
  const transitionFailure = new Error('Cannot prepare Spanish translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: false,
  };
  const harness = await bootstrapEditorScriptHarness({
    rejectTransitionLanguage: 'es',
    transitionFailure,
  });

  await harness.subscriptions.settingsChanged({
    language: 'es',
    spellcheckAvailable: false,
  });

  assert.deepEqual(harness.transitionLanguages, ['es']);
  assert.equal(harness.spellcheckStateCalls.length, 1);
  assert.equal(harness.spellcheckStateCalls[0].preferenceEnabled, true);
  assert.equal(harness.spellcheckStateCalls[0].available, false);
  assert.deepEqual(harness.fontSizeCalls, []);
});

test('editor does not admit later settings semantics after a terminal language failure', async () => {
  const transitionFailure = new Error('Cannot restore editor translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: true,
  };
  const harness = await bootstrapEditorScriptHarness({
    rejectTransitionLanguage: 'es',
    transitionFailure,
  });

  await harness.subscriptions.settingsChanged({
    language: 'es',
    spellcheckAvailable: false,
  });
  await harness.subscriptions.settingsChanged({
    language: 'en',
    spellcheckAvailable: false,
  });
  const externalUpdateCallCount = harness.bootstrapApplyCalls.length;
  await harness.subscriptions.externalUpdate({ text: 'ignored after terminal failure', revision: 2 });

  assert.deepEqual(harness.spellcheckStateCalls, []);
  assert.deepEqual(harness.fontSizeCalls, []);
  assert.equal(harness.bootstrapApplyCalls.length, externalUpdateCallCount);
});

test('editor serializes overlapping full settings updates with their language transitions', async () => {
  const harness = await bootstrapEditorScriptHarness({ holdTransitionLanguage: 'es' });

  const spanishUpdate = harness.subscriptions.settingsChanged({
    language: 'es',
    spellcheckAvailable: false,
  });
  await harness.waitForHeldTransition();
  const englishUpdate = harness.subscriptions.settingsChanged({
    language: 'en',
    spellcheckAvailable: true,
  });
  harness.releaseHeldTransition();

  await Promise.all([spanishUpdate, englishUpdate]);

  assert.deepEqual(harness.transitionLanguages, ['es', 'en']);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.spellcheckStateCalls)), [
    { preferenceEnabled: true, available: false },
    { preferenceEnabled: true, available: true },
  ]);
  assert.deepEqual(harness.fontSizeCalls, []);
});

test('editor admits live full settings after the bootstrap settings snapshot applies', async () => {
  let releaseBootstrapSettings;
  let markBootstrapSettingsRequested;
  const bootstrapSettings = new Promise((resolve) => {
    releaseBootstrapSettings = resolve;
  });
  const bootstrapSettingsRequested = new Promise((resolve) => {
    markBootstrapSettingsRequested = resolve;
  });
  const harness = createEditorScriptHarness({
    getSettingsImpl: async () => {
      markBootstrapSettingsRequested();
      return bootstrapSettings;
    },
  });

  await bootstrapSettingsRequested;
  const liveUpdate = harness.subscriptions.settingsChanged({
    language: 'es',
    spellcheckAvailable: false,
  });
  releaseBootstrapSettings({
    language: 'en',
    spellcheckAvailable: true,
  });

  await liveUpdate;

  assert.deepEqual(harness.transitionLanguages, ['en', 'es']);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.spellcheckStateCalls)), [
    { preferenceEnabled: true, available: true },
    { preferenceEnabled: true, available: false },
    { preferenceEnabled: true, available: false },
  ]);
  assert.deepEqual(harness.fontSizeCalls, [20, 20]);
});

test('editor applies live editor-state preferences without reconfiguring global settings', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.subscriptions.editorStateChanged({
    maximized: false,
    spellcheckEnabled: false,
    editorFontSizePx: 24,
    maximizedTextWidthPx: 960,
  });

  assert.deepEqual(JSON.parse(JSON.stringify(harness.spellcheckStateCalls)), [
    { preferenceEnabled: false, available: true },
  ]);
  assert.deepEqual(harness.fontSizeCalls, [24]);
});

test('editor displays the narrow native-shortcut font persistence failure notice', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.subscriptions.editorFontSizePersistenceFailed();

  assert.deepEqual(JSON.parse(JSON.stringify(harness.notifyEditorCalls)), [[
    'renderer.editor.alerts.font_size_save_failed',
  ]]);
});

test('editor restores spellcheck after a strict persistence failure and shows one toast', async () => {
  const harness = await bootstrapEditorScriptHarness({
    setSpellcheckEnabledImpl: async () => ({ ok: false, error: 'write failed' }),
  });

  harness.elements.spellcheckToggle.checked = false;
  harness.elements.spellcheckToggle.dispatch('change');
  await tick();

  assert.deepEqual(JSON.parse(JSON.stringify(harness.spellcheckStateCalls)), [
    { preferenceEnabled: false, available: true },
    { preferenceEnabled: true, available: true },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.notifyEditorCalls)), [[
    'renderer.editor.alerts.spellcheck_save_failed',
  ]]);
});

test('editor script recomputes direction for paste, drop, replace, append updates, and trash clear', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.elements.editorArea.dispatch('paste', {
    clipboardData: {
      getData(type) {
        return type === 'text/plain' ? 'שלום paste' : '';
      },
    },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.deepEqual(harness.updateDirectionCalls, ['שלום paste']);

  harness.updateDirectionCalls.length = 0;
  harness.elements.editorArea.dispatch('drop', {
    dataTransfer: {
      getData(type) {
        return type === 'text/plain' ? 'drop Latin token' : '';
      },
    },
    preventDefault() {},
    stopPropagation() {},
  });
  assert.deepEqual(harness.updateDirectionCalls, ['drop Latin token']);

  harness.updateDirectionCalls.length = 0;
  harness.subscriptions.replaceRequest({
    requestId: 1,
    operation: 'replace-current',
    replacement: 'שלום replace',
  });
  await tick();
  assert.deepEqual(harness.updateDirectionCalls, ['שלום replace']);
  assert.equal(harness.replaceResponses[0].status, 'replaced');

  harness.updateDirectionCalls.length = 0;
  harness.subscriptions.replaceRequest({
    requestId: 2,
    operation: 'replace-all',
    replacement: 'Latin replace all',
  });
  await tick();
  assert.deepEqual(harness.updateDirectionCalls, ['Latin replace all']);
  assert.equal(harness.replaceResponses[1].operation, 'replace-all');

  harness.updateDirectionCalls.length = 0;
  await harness.subscriptions.externalUpdate({
    text: 'alpha\n\nbeta',
    revision: 2,
    meta: { source: 'main-window', action: 'append_newline' },
  });
  assert.deepEqual(harness.updateDirectionCalls, ['alpha\n\nbeta']);

  harness.updateDirectionCalls.length = 0;
  harness.elements.editorArea.value = 'trash me';
  harness.elements.btnTrash.dispatch('click');
  assert.deepEqual(harness.updateDirectionCalls, ['']);
});

test('editor Apply action uses the shared editor commit path with overwrite semantics', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.elements.calcWhileTyping.checked = false;
  harness.elements.calcWhileTyping.dispatch('change');
  harness.elements.editorArea.value = 'apply me';
  harness.elements.btnCalc.dispatch('click');

  assert.equal(harness.sendCurrentTextCalls.length, 1);
  assert.equal(harness.sendCurrentTextCalls[0].action, 'overwrite');
  assert.equal(harness.sendCurrentTextCalls[0].options.text, 'apply me');
});

test('editor Clear action commits empty text through the shared engine path when auto is on', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.elements.editorArea.value = 'trash me';
  harness.elements.btnTrash.dispatch('click');

  assert.equal(harness.elements.editorArea.value, '');
  assert.equal(harness.sendCurrentTextCalls.length, 1);
  assert.equal(harness.sendCurrentTextCalls[0].action, 'clear');
  assert.equal(harness.sendCurrentTextCalls[0].options.text, '');
});

test('editor Clear action does not commit when auto is off', async () => {
  const harness = await bootstrapEditorScriptHarness();

  harness.elements.calcWhileTyping.checked = false;
  harness.elements.calcWhileTyping.dispatch('change');
  harness.elements.editorArea.value = 'trash me';
  harness.elements.btnTrash.dispatch('click');

  assert.equal(harness.elements.editorArea.value, '');
  assert.equal(harness.sendCurrentTextCalls.length, 0);
});
