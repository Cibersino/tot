'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DOMParser } = require('@xmldom/xmldom');

function flushAsyncWork() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}

function readRendererValue(language, key) {
  if (language === 'app-french-canada') language = 'en';
  const bundle = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, `../../../i18n/${language}/renderer.json`),
    'utf8'
  ));
  return key.split('.').reduce((value, segment) => value?.[segment], bundle);
}

function createClassList() {
  const names = new Set();
  return {
    add(...values) { values.forEach((value) => names.add(value)); },
    remove(...values) { values.forEach((value) => names.delete(value)); },
    contains(value) { return names.has(value); },
    toggle(value, force) {
      const enabled = typeof force === 'boolean' ? force : !names.has(value);
      if (enabled) names.add(value);
      else names.delete(value);
      return enabled;
    },
  };
}

function createMockElement(id = '', onFocus = null) {
  const attributes = {};
  const listeners = new Map();
  const children = [];
  const element = {
    id,
    checked: false,
    classList: createClassList(),
    dataset: {},
    disabled: false,
    firstChild: null,
    hidden: false,
    innerHTML: '',
    parentNode: null,
    removed: false,
    style: { setProperty() {} },
    textContent: '',
    value: '',
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    dispatch(type, event = {}) {
      const safeEvent = { target: this, type, preventDefault() {}, ...event };
      (listeners.get(type) || []).forEach((listener) => listener(safeEvent));
    },
    appendChild(child) {
      child.parentNode = this;
      children.push(child);
      return child;
    },
    closest() { return null; },
    focus() {},
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    remove() { this.removed = true; },
    removeAttribute(name) { delete attributes[name]; },
    setAttribute(name, value) { attributes[name] = String(value); },
  };
  if (typeof onFocus === 'function') {
    element.focus = (...args) => onFocus({ args, id });
  }
  return element;
}

function createNoopSurface(overrides = {}) {
  const noOp = () => undefined;
  return new Proxy(overrides, {
    get(target, property) {
      if (Object.prototype.hasOwnProperty.call(target, property)) return target[property];
      return noOp;
    },
  });
}

async function createRendererHarness({
  absentElectronMethods = [],
  currentTextRuntimeOverrides = {},
  useRealCurrentTextRuntime = false,
  currentTextSelectorOverrides = {},
  textApplyResult = { ok: true, truncated: false },
  textExtractionEntryOverrides = {},
  useRealTextExtractionEntry = false,
  deferStartupReady = false,
  electronMethodOverrides = {},
  expectStartupError = false,
  expectEarlyStartupFailure = false,
  missingResourceOpeners = false,
  focusCalls = null,
  getHelpTips = null,
  loadLocalizedDocument = null,
  browserExtensionModalOverrides = {},
  notifyOverrides = {},
  requestAnimationFrameOverride = null,
  presetValue = '',
  mainLogoLinksAvailable = true,
  mainLogoLinksOverride = null,
  useRealMainLogoLinks = false,
  statusUiOverrides = {},
  startupSplashOverrides = {},
  getOcrLocaleTag = (language) => String(language || 'en'),
  transitionFailureLanguage = '',
  transitionFailure = null,
  transitionWait = null,
  useReadingSpeedTestUi = false,
  useRealBrowserExtensionModal = false,
  useRealMenuActions = false,
  wpmControlsOverrides = {},
  beforeMain = null,
  captureMainEvaluationError = false,
} = {}) {
  const absentElectronMethodSet = new Set(absentElectronMethods);
  const createElement = Array.isArray(focusCalls)
    ? (id = '') => createMockElement(id, (focusCall) => focusCalls.push(focusCall))
    : createMockElement;
  let activeLanguage = 'en';
  const errors = [];
  const bootstrapConsoleErrors = [];
  const infos = [];
  const notifications = [];
  const notificationCalls = [];
  const pendingStates = [];
  const subscriptions = {};
  const textExtractionDragDropConfigs = [];
  const textExtractionEntryConfigs = [];
  const textExtractionBatchFlowConfigs = [];
  const warnings = [];
  const warningOnceKeys = new Set();
  const currentTextRuntimeCalls = {
    bootstrapStates: [],
    copiedProcessingStates: [],
    currentTextSubscriptionArmedAtBootstrapSync: null,
    processingStates: [],
    terminalPresentationUnavailableCount: 0,
    textUpdates: [],
  };
  const statusUiCalls = {
    currentTextProcessingStates: [],
    processingModeStates: [],
  };
  const textApplyCalls = [];
  let selectorActions = null;
  let calculatorActions = null;
  const activeCustomPromptTranslationRefreshCounts = new Map([
    'SnapshotSaveTagsModal',
    'TextExtractionApplyModal',
    'TextExtractionBatchFinalModal',
    'TextExtractionBatchPlanningModal',
    'TextExtractionOcrActivationDisclosureModal',
    'TextExtractionPdfOptionsModal',
    'TextExtractionRouteChoiceModal',
    'TextExtractionSingleFileHeavyPdfModal',
  ].map((owner) => [owner, 0]));
  const infoModalLinkCalls = {
    boundContents: [],
    enhancedContents: [],
  };
  const menuActionHandlers = new Map();

  const recordActiveCustomPromptTranslationRefresh = (owner) => {
    activeCustomPromptTranslationRefreshCounts.set(
      owner,
      activeCustomPromptTranslationRefreshCounts.get(owner) + 1
    );
  };

  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) elements.set(id, createElement(id));
    return elements.get(id);
  };

  const preciseWrapper = createElement('preciseWrapper');
  const preciseLabel = createElement('preciseLabel');
  preciseLabel.closest = (selector) => (selector === '.toggle-wrapper' ? preciseWrapper : null);
  const queryElements = new Map([
    ['.wpm-row span', createElement('wpmLabel')],
    ['.toggle-wrapper .toggle-label', preciseLabel],
    ['.realwpm', createElement('realWpmLabel')],
    ['.crono-controls', createElement('cronoControls')],
    ['.vf-switch-wrapper', createElement('floatingStopwatchGroup')],
  ]);

  const document = {
    body: createElement('body'),
    documentElement: createElement('documentElement'),
    activeElement: null,
    createElement,
    getElementById: getElement,
    querySelector(selector) { return queryElements.get(selector) || null; },
  };
  document.activeElement = document.body;

  const infoModal = getElement('infoModal');
  const infoModalContent = getElement('infoModalContent');
  const infoModalClose = getElement('infoModalClose');
  Object.assign(getElement('startupSplash'), startupSplashOverrides);
  const infoModalPanel = createElement('infoModalPanel');
  const infoContentFocusTarget = createElement('infoContentFocusTarget');
  infoModalPanel.scrollTop = 0;
  infoModal.querySelector = (selector) => (selector === '.info-modal-panel' ? infoModalPanel : null);
  infoModalContent.contains = (node) => node === infoContentFocusTarget;
  if (Array.isArray(focusCalls)) {
    const focusInfoModalClose = infoModalClose.focus;
    infoModalClose.focus = (...args) => {
      focusInfoModalClose(...args);
      infoModalClose.focusCount = (infoModalClose.focusCount || 0) + 1;
      document.activeElement = infoModalClose;
    };
  } else {
    infoModalClose.focus = () => {
      infoModalClose.focusCount = (infoModalClose.focusCount || 0) + 1;
      document.activeElement = infoModalClose;
    };
  }

  const logger = {
    debug() {},
    error(...args) { errors.push(args); },
    errorOnce(...args) { errors.push(args); },
    info(...args) { infos.push(args); },
    warn(...args) { warnings.push(args); },
    warnOnce(key, ...args) {
      if (warningOnceKeys.has(key)) return;
      warningOnceKeys.add(key);
      warnings.push(args);
    },
  };
  const statusUi = createNoopSurface({
    applyCurrentTextProcessingState(state) {
      statusUiCalls.currentTextProcessingStates.push(state);
    },
    applyProcessingModeState(state) {
      statusUiCalls.processingModeStates.push(state);
    },
    getAbortButton() { return null; },
    isAbortFinalizationActive() { return false; },
    isCurrentTextAreaPendingActive() { return false; },
    isCurrentTextProcessingActive() { return false; },
    isProcessingModeActive() { return false; },
    isStandaloneFullRefreshPendingActive() { return false; },
    ...statusUiOverrides,
  });
  const currentTextSelectorSection = createNoopSurface({
    bindActions(actions) { selectorActions = actions; },
    setEditorLaunchPending(value) { pendingStates.push(value); },
    ...currentTextSelectorOverrides,
  });
  const readingSpeedTestUi = createNoopSurface({
    hasBlockingModalOpen() { return false; },
    isInteractionLocked() { return false; },
    isSessionActive() { return false; },
  });
  const presetComboboxUpdates = [];
  const presetCreatedCalls = [];
  const presetLoadCalls = [];
  const presetsCombobox = createNoopSurface({
    getValue() { return presetValue; },
    update(options) {
      presetComboboxUpdates.push({
        hostHidden: getElement('presets').hidden,
        options,
      });
    },
  });
  const wpmControls = createNoopSurface({
    getAllPresets() { return []; },
    getWpm() { return 200; },
    async handlePresetCreated(options) {
      presetCreatedCalls.push(options);
      return { selectionOutcome: null };
    },
    async loadPresets(options) {
      presetLoadCalls.push(options);
      return { selectionOutcome: null };
    },
    ...wpmControlsOverrides,
  });
  const currentTextRuntime = createNoopSurface({
    applyCurrentTextProcessingState(state, options) {
      currentTextRuntimeCalls.processingStates.push({
        state: { ...state },
        options: { ...options },
      });
    },
    copyCurrentTextProcessingState(state) {
      currentTextRuntimeCalls.copiedProcessingStates.push(state);
      return { ...state };
    },
    getCurrentCount() { return { stats: null, inputVersion: 0, failed: false }; },
    handleCurrentTextUpdated(payload, options) {
      currentTextRuntimeCalls.textUpdates.push({
        payload: { ...payload },
        options: { ...options },
      });
    },
    setTerminalPresentationUnavailable() {
      currentTextRuntimeCalls.terminalPresentationUnavailableCount += 1;
    },
    syncBootstrapState(state) {
      currentTextRuntimeCalls.bootstrapStates.push({
        initialText: state.initialText,
        processingState: { ...state.processingState },
      });
      currentTextRuntimeCalls.currentTextSubscriptionArmedAtBootstrapSync = (
        typeof subscriptions.currentTextUpdated === 'function'
      );
    },
    ...currentTextRuntimeOverrides,
  });
  const textApplyCanonical = createNoopSurface({
    async applyTextWithMode(payload) {
      textApplyCalls.push(payload);
      return textApplyResult;
    },
  });
  const infoModalLinks = createNoopSurface({
    bindInfoModalLinks(container) {
      infoModalLinkCalls.boundContents.push(container.innerHTML);
    },
    enhanceInfoModalScreenshots(container) {
      infoModalLinkCalls.enhancedContents.push(container.innerHTML);
    },
  });
  const browserExtensionModal = createNoopSurface({
    hasBlockingModalOpen() { return false; },
    ...browserExtensionModalOverrides,
  });

  const electronMethods = {
    async getAppConfig() { return {}; },
    async getCurrentText() { return ''; },
    async getCurrentTextProcessingState() {
      return {
        ok: true,
        state: { active: false, requestId: 0, sinceEpochMs: null, source: '', action: '' },
      };
    },
    getPathForFile() { return ''; },
    async getSettings() { return { language: 'en', modeConteo: 'preciso' }; },
    async setModeConteo(mode) { return { ok: true, mode }; },
    async setPreviewSpoilerEnabled(enabled) { return { ok: true, enabled }; },
    onEditorFirstShowState(callback) { subscriptions.editorFirstShowState = callback; },
    onCurrentTextProcessingStateChanged(callback) {
      subscriptions.currentTextProcessingStateChanged = callback;
    },
    onTextExtractionProcessingModeChanged(callback) {
      subscriptions.textExtractionProcessingModeChanged = callback;
    },
    onCurrentTextUpdated(callback) { subscriptions.currentTextUpdated = callback; },
    onCronoState(callback) { subscriptions.cronoState = callback; },
    onPresetCreated(callback) { subscriptions.presetCreated = callback; },
    onSettingsChanged(callback) { subscriptions.settingsChanged = callback; },
    onPreciseCountingFallback(callback) { subscriptions.preciseCountingFallback = callback; },
    onSpellcheckAvailabilityFailed(callback) { subscriptions.spellcheckAvailabilityFailed = callback; },
    onStartupReady(callback) { subscriptions.startupReady = callback; },
    onMenuClick(callback) { subscriptions.menuClick = callback; return () => {}; },
    async openEditor() { return { ok: true, launchDisposition: 'first-show-pending' }; },
    resolveCurrentTextProcessing() {},
    reportRendererStartupFailure() {},
    reportRendererTerminalFailure() {},
    sendStartupRendererCoreReady() {
      currentTextRuntimeCalls.currentTextSubscriptionArmedAtRendererCoreReady = (
        typeof subscriptions.currentTextUpdated === 'function'
      );
    },
    sendStartupSplashRemoved() {},
    ...electronMethodOverrides,
  };
  const electronAPI = new Proxy(electronMethods, {
    get(target, property) {
      if (absentElectronMethodSet.has(property)) return undefined;
      if (Object.prototype.hasOwnProperty.call(target, property)) return target[property];
      return () => undefined;
    },
  });

  const rendererI18n = {
    getLocaleTag(language) { return String(language || 'en'); },
    getOcrLocaleTag,
    getPreferenceScope(language) { return String(language || 'en'); },
    getLanguageDirection(language) { return String(language || '').startsWith('ar') ? 'rtl' : 'ltr'; },
    getRendererValue(key) {
      if (key === 'renderer.tips' && getHelpTips) return getHelpTips();
      return readRendererValue(activeLanguage, key);
    },
    async loadLocalizedDocument(documentId, language) {
      if (typeof loadLocalizedDocument === 'function') {
        return loadLocalizedDocument(documentId, language);
      }
      return { html: null, descriptor: null };
    },
    async transitionRendererTranslations(language, { applyTranslations } = {}) {
      if (typeof transitionWait === 'function') await transitionWait(language);
      if (language === transitionFailureLanguage) {
        throw transitionFailure || new Error(`Cannot prepare ${language} translations`);
      }
      activeLanguage = language;
      if (typeof applyTranslations === 'function') await applyTranslations({ language, restoring: false });
    },
    msgRenderer(key, params = {}) {
      return Object.entries(params).reduce(
        (text, [name, value]) => text.replace(`{${name}}`, String(value)),
        String(readRendererValue(activeLanguage, key) || key)
      );
    },
    tRenderer(key) { return readRendererValue(activeLanguage, key) || key; },
  };

  const window = {
    AppConstants: {
      DEFAULT_LANG: 'en',
      MAX_CLIPBOARD_REPEAT: 9999,
      TASK_LIST_MAX_ROWS: require('../../../electron/constants_main').TASK_LIST_MAX_ROWS,
      MAX_TEXT_CHARS: 100000,
      applyConfig() { return 100000; },
    },
    BrowserExtensionModal: browserExtensionModal,
    CountUtils: {
      contarTexto() { return { palabras: 0, caracteres: 0, caracteresSinEspacios: 0 }; },
      isPreciseCountFailure() { return false; },
    },
    CurrentTextRefreshPolicy: {
      isNumberFormattingChanged() { return false; },
      createController() { return createNoopSurface(); },
    },
    CurrentTextRuntime: currentTextRuntime,
    CurrentTextSelectorSection: currentTextSelectorSection,
    CurrentTextSnapshots: createNoopSurface(),
    FormatUtils: {
      formatearNumero(value) { return String(value); },
      obtenerSeparadoresDeNumeros() { return { decimal: '.', group: ',' }; },
    },
    InfoModalLinks: infoModalLinks,
    MainLogoLinks: mainLogoLinksAvailable
      ? (mainLogoLinksOverride || createNoopSurface())
      : null,
    Notify: createNoopSurface({
      activateModalFocus(_modal, { initialFocus }) {
        initialFocus.focus({ preventScroll: true });
      },
      deactivateModalFocus() {},
      isTopModal() { return true; },
      alert(key) {
        notifications.push(key);
        notificationCalls.push({ key, method: 'alert' });
      },
      toast(key) {
        notifications.push(key);
        notificationCalls.push({ key, method: 'toast' });
      },
      ...notifyOverrides,
    }),
    ReadingSpeedTestUi: readingSpeedTestUi,
    RendererCombobox: { create() { return presetsCombobox; } },
    RendererIcons: {
      applyIconToElement(element, iconName) { element.setAttribute('data-tot-icon', iconName); },
    },
    RendererI18n: rendererI18n,
    ResultsTimeMultiplier: createNoopSurface(),
    SnapshotSaveTagsModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('SnapshotSaveTagsModal'); },
    },
    TextApplyCanonical: textApplyCanonical,
    TextExtractionApplyModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionApplyModal'); },
    },
    TextExtractionBatchFinalModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionBatchFinalModal'); },
    },
    TextExtractionBatchFlow: createNoopSurface({
      configure(config) { textExtractionBatchFlowConfigs.push(config); },
    }),
    TextExtractionBatchPlanningModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionBatchPlanningModal'); },
    },
    TextExtractionDragDrop: createNoopSurface({
      configure(config) { textExtractionDragDropConfigs.push(config); },
    }),
    TextExtractionEntry: createNoopSurface({
      configure(config) { textExtractionEntryConfigs.push(config); },
      isCurrentOperation() { return false; },
      isOperationActive() { return false; },
      ...textExtractionEntryOverrides,
    }),
    TextExtractionOcrActivationDisclosureModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionOcrActivationDisclosureModal'); },
    },
    TextExtractionOcrActivation: createNoopSurface(),
    TextExtractionOcrConnectionFlow: createNoopSurface(),
    TextExtractionOcrActivationRecovery: createNoopSurface(),
    TextExtractionOcrDisconnect: createNoopSurface(),
    TextExtractionPdfOptionsModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionPdfOptionsModal'); },
    },
    TextExtractionRouteChoiceModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionRouteChoiceModal'); },
    },
    TextExtractionSingleFileHeavyPdfModal: {
      applyTranslations() { recordActiveCustomPromptTranslationRefresh('TextExtractionSingleFileHeavyPdfModal'); },
    },
    TextExtractionStatusUi: statusUi,
    TextTimeCalculatorLauncher: createNoopSurface({
      bindActions(actions) { calculatorActions = actions; },
    }),
    StopwatchTimeCore: require('../../../public/js/lib/stopwatch_time_core'),
    WpmControls: { createController() { return wpmControls; } },
    addEventListener() {},
    dispatchEvent() {},
    electronAPI,
    getLogger() { return logger; },
    menuActions: {
      initialize() {},
      registerMenuAction(actionId, handler) {
        menuActionHandlers.set(actionId, handler);
      },
    },
    requestAnimationFrame: requestAnimationFrameOverride || ((callback) => callback()),
  };

  const sandbox = {
    clearTimeout,
    console: captureMainEvaluationError
      ? { ...console, error: (...args) => bootstrapConsoleErrors.push(args) }
      : console,
    DOMParser: class DOMParser {
      parseFromString(html) {
        return {
          body: { innerHTML: String(html || '') },
          querySelectorAll() { return []; },
        };
      }
    },
    Event: class Event { constructor(type) { this.type = type; } },
    document,
    fetch: async () => ({ ok: true, text: async () => '' }),
    requestAnimationFrame(callback) { callback(); },
    setTimeout,
    window,
  };
  vm.createContext(sandbox);
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, '../../../public/js/crono.js'), 'utf8'),
    sandbox,
    { filename: 'public/js/crono.js' }
  );
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/resource_openers.js'), 'utf8'), sandbox);
  if (missingResourceOpeners) delete window.ResourceOpeners;
  if (useRealMainLogoLinks) {
    for (const [id, href] of [
      ['devLogoLink', 'https://totapp.org/'],
      ['kofiLogoLink', 'https://ko-fi.com/cibersino/'],
    ]) {
      const element = getElement(id);
      element.tagName = 'A';
      element.href = href;
      element.setAttribute('href', href);
    }
    const logoLinksSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/main_logo_links.js'), 'utf8'
    );
    vm.runInContext(logoLinksSource, sandbox, { filename: 'public/js/main_logo_links.js' });
  }
  if (useRealBrowserExtensionModal) {
    getElement('browserExtensionModal').setAttribute('aria-hidden', 'true');
    const extensionSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/browser_extension_modal.js'), 'utf8'
    );
    vm.runInContext(extensionSource, sandbox, { filename: 'public/js/browser_extension_modal.js' });
  }
  if (useRealMenuActions) {
    const menuActionsSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/menu_actions.js'), 'utf8'
    );
    vm.runInContext(menuActionsSource, sandbox, { filename: 'public/js/menu_actions.js' });
  }
  if (useRealTextExtractionEntry) {
    const entrySource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/text_extraction_entry.js'), 'utf8'
    );
    vm.runInContext(entrySource, sandbox, { filename: 'public/js/text_extraction_entry.js' });
  }
  if (useRealCurrentTextRuntime) {
    const { createReadingDurationUtils } = require('../../../public/js/lib/reading_duration_core');
    window.ReadingDurationUtils = createReadingDurationUtils();
    window.RendererI18n.renderLocalizedLabelWithInvariantValue = (element, { labelText, valueText }) => {
      element.textContent = `${labelText} ${valueText}`;
    };
    const runtimeSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/current_text_runtime.js'), 'utf8'
    );
    vm.runInContext(runtimeSource, sandbox, { filename: 'public/js/current_text_runtime.js' });
  }
  const currentTextRefreshPolicySource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/current_text_refresh_policy.js'),
    'utf8'
  );
  vm.runInContext(
    currentTextRefreshPolicySource,
    sandbox,
    { filename: 'public/js/current_text_refresh_policy.js' }
  );
  const infoModalSource = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/info_modal.js'),
    'utf8'
  );
  vm.runInContext(infoModalSource, sandbox, { filename: 'public/js/info_modal.js' });
  if (useReadingSpeedTestUi) {
    window.ReadingTestFiltersCore = require('../../../public/js/lib/reading_test_filters_core');
    window.SnapshotTagCatalog = require('../../../public/js/lib/snapshot_tag_catalog');
    getElement('readingTestEntryModal').setAttribute('aria-hidden', 'true');
    const readingTestSource = fs.readFileSync(
      path.resolve(__dirname, '../../../public/js/reading_speed_test.js'),
      'utf8'
    );
    vm.runInContext(readingTestSource, sandbox, { filename: 'public/js/reading_speed_test.js' });
  }
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/renderer.js'),
    'utf8'
  );
  if (beforeMain) beforeMain(window);
  let mainEvaluationError = null;
  try {
    vm.runInContext(source, sandbox, { filename: 'public/renderer.js' });
  } catch (error) {
    if (!captureMainEvaluationError) throw error;
    mainEvaluationError = error;
  }

  if (!expectEarlyStartupFailure) assert.equal(typeof subscriptions.startupReady, 'function');
  const completeStartupReady = async () => {
    subscriptions.startupReady();
    for (let index = 0; index < 4; index += 1) await flushAsyncWork();
  };

  if (!deferStartupReady && !expectEarlyStartupFailure) {
    await completeStartupReady();
  }

  if (!expectStartupError) {
    assert.ok(selectorActions, 'main renderer did not register selector actions');
    assert.equal(errors.length, 0, `main renderer logged initialization errors: ${String(errors[0] || '')}`);
  }

  return {
    mainEvaluationError,
    bootstrapConsoleErrors,
    currentTextRuntimeCalls,
    statusUiCalls,
    elements,
    errors,
    infos,
    getActiveCustomPromptTranslationRefreshCounts() {
      return Object.fromEntries(activeCustomPromptTranslationRefreshCounts);
    },
    getInfoModalLinkCalls() {
      return {
        boundContents: infoModalLinkCalls.boundContents.slice(),
        enhancedContents: infoModalLinkCalls.enhancedContents.slice(),
      };
    },
    infoModalPanel,
    invokeMenuAction(actionId) {
      const handler = menuActionHandlers.get(actionId);
      assert.ok(handler, `main renderer did not register ${actionId}`);
      return handler();
    },
    notificationCalls,
    pendingStates,
    presetComboboxUpdates,
    getTextExtractionDragDropConfig() {
      assert.equal(textExtractionDragDropConfigs.length, 1);
      return textExtractionDragDropConfigs[0];
    },
    getTextExtractionEntryConfig() {
      assert.equal(textExtractionEntryConfigs.length, 1);
      return textExtractionEntryConfigs[0];
    },
    getTextExtractionBatchFlowConfig() {
      assert.equal(textExtractionBatchFlowConfigs.length, 1);
      return textExtractionBatchFlowConfigs[0];
    },
    getPresetCreatedCalls() {
      return presetCreatedCalls.length;
    },
    presetCreatedCalls,
    presetLoadCalls,
    completeStartupReady,
    preciseLabel,
    preciseWrapper,
    selectorActions,
    calculatorActions,
    setInfoContentFocus() {
      document.activeElement = infoContentFocusTarget;
    },
    subscriptions,
    notifications,
    warnings,
    textApplyCalls,
    getElement,
  };
}

test('Main reports incomplete Notify establishment before wiring and READY', async () => {
  for (const missing of [null, 'alert', 'confirm', 'toast', 'registerCustomPrompt',
    'activateModalFocus', 'deactivateModalFocus', 'claimModalEscape', 'isTopModal', 'focusWithoutScroll']) {
    const reports = [];
    let closes = 0;
    const harness = await createRendererHarness({
      expectStartupError: true, expectEarlyStartupFailure: true, captureMainEvaluationError: true,
      beforeMain(window) {
        window.electronAPI.reportRendererStartupFailure = (payload) => reports.push(payload.kind);
        window.close = () => { closes += 1; };
        if (missing === null) {
          window.Notify = null;
          // A dependent script may also fail to publish its surface when Notify is absent.
          window.InfoModal = null;
        }
        else window.Notify[missing] = 'not callable';
      },
    });
    assert.match(harness.mainEvaluationError.message, /required Notify methods unavailable/);
    assert.ok(harness.bootstrapConsoleErrors.length > 0);
    assert.deepEqual(reports, ['required-initialization']);
    assert.equal(closes, 0);
    assert.equal(harness.subscriptions.startupReady, undefined);
    assert.equal(harness.selectorActions, null);
  }
});

test('Main retains its i18n-specific startup failure disposition', async () => {
  const reports = [];
  const harness = await createRendererHarness({
    expectStartupError: true, expectEarlyStartupFailure: true, captureMainEvaluationError: true,
    beforeMain(window) {
      window.RendererI18n = null;
      window.electronAPI.reportRendererTerminalFailure = (payload) => reports.push(payload.kind);
      window.electronAPI.reportRendererStartupFailure = (payload) => reports.push(payload.kind);
    },
  });
  assert.match(harness.mainEvaluationError.message, /RendererI18n unavailable/);
  assert.deepEqual(reports, ['i18n-api']);
  assert.equal(harness.subscriptions.startupReady, undefined);
});

test('initial translation establishment aborts READY and uses the startup reporter or its local fallback', async () => {
  for (const reporterMode of ['available', 'missing', 'throws']) {
    const reports = [];
    let closes = 0;
    let acknowledgments = 0;
    const transitionFailure = Object.assign(new Error('default renderer resources unavailable'), {
      rendererI18nTransition: { hadEstablishedState: false, restorationFailed: false },
    });
    const harness = await createRendererHarness({
      expectStartupError: true,
      deferStartupReady: true,
      transitionFailureLanguage: 'en',
      transitionFailure,
      beforeMain(window) { window.close = () => { closes += 1; }; },
      electronMethodOverrides: {
        sendStartupSplashRemoved() { acknowledgments += 1; },
        reportRendererStartupFailure: reporterMode === 'missing' ? undefined : ({ kind }) => {
          reports.push(kind);
          if (reporterMode === 'throws') throw new Error('report send failed');
        },
        reportRendererTerminalFailure() { assert.fail('initial i18n used the terminal reporter'); },
      },
    });
    await flushAsyncWork();
    await harness.completeStartupReady();
    assert.equal(acknowledgments, 0);
    assert.equal(harness.getElement('startupSplash').removed, false);
    assert.equal(harness.currentTextRuntimeCalls.terminalPresentationUnavailableCount, 1);
    assert.deepEqual(reports, reporterMode === 'missing' ? [] : ['i18n-initialization']);
    assert.equal(closes, reporterMode === 'available' ? 0 : 1);
  }
});

test('runtime terminal reports diagnose failed sends without calling DOM close', async () => {
  for (const reportRendererTerminalFailure of [undefined, () => { throw new Error('report failed'); }]) {
    let closes = 0;
    let reportCurrentTextFailure;
    const transitionFailure = Object.assign(new Error('cannot restore translations'), {
      rendererI18nTransition: { hadEstablishedState: true, restorationFailed: true },
    });
    const harness = await createRendererHarness({
      transitionFailureLanguage: 'es',
      transitionFailure,
      beforeMain(window) { window.close = () => { closes += 1; }; },
      electronMethodOverrides: { reportRendererTerminalFailure },
      currentTextRuntimeOverrides: {
        configure(options) { reportCurrentTextFailure = options.reportTerminalPresentationFailure; },
      },
    });
    await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'simple' });
    reportCurrentTextFailure();
    assert.equal(closes, 0);
    assert.deepEqual(
      harness.errors.filter(([message]) => message.startsWith('Terminal renderer failure could not be reported'))
        .map(([, details]) => details.kind),
      ['transition-restoration', 'current-text-presentation']
    );
  }
});

test('Main required composition failures report before READY and fall back to local close if reporting fails', async () => {
  for (const mode of ['report', 'missing', 'throws']) {
    for (const breakSurface of [
      (window) => { window.InfoModal = null; },
      (window) => { window.RendererCombobox.create = () => { throw new Error('combobox failed'); }; },
      (window) => { window.CountUtils = null; },
      (window) => { window.FormatUtils = null; },
      (window) => { window.getLogger = null; },
      (window) => { window.getLogger = () => { throw new Error('logger acquisition failed'); }; },
    ]) {
      const reports = [];
      const reportFailure = new Error('report unavailable');
      let closes = 0;
      const harness = await createRendererHarness({
        expectStartupError: true, expectEarlyStartupFailure: true, captureMainEvaluationError: true,
        beforeMain(window) {
          window.close = () => { closes += 1; };
          window.electronAPI.reportRendererStartupFailure = mode === 'missing' ? undefined : (payload) => {
            reports.push(payload.kind);
            if (mode === 'throws') throw reportFailure;
          };
          breakSurface(window);
        },
      });
      assert.ok(harness.mainEvaluationError);
      assert.equal(harness.bootstrapConsoleErrors[0][1], harness.mainEvaluationError);
      if (mode !== 'report') {
        const diagnostic = harness.bootstrapConsoleErrors[1];
        assert.equal(diagnostic[1].failureKind, 'required-initialization');
        assert.equal(diagnostic[1].error, harness.mainEvaluationError);
        if (mode === 'throws') assert.equal(diagnostic[2], reportFailure);
      }
      assert.deepEqual(reports, mode === 'missing' ? [] : ['required-initialization']);
      assert.equal(closes, mode === 'report' ? 0 : 1);
      assert.equal(harness.subscriptions.startupReady, undefined);
      assert.equal(harness.selectorActions, null);
    }
  }
});

test('Info menu respects an extension modal and preserves Info navigation', async () => {
  let extensionOpen = true;
  const harness = await createRendererHarness({
    browserExtensionModalOverrides: { hasBlockingModalOpen: () => extensionOpen },
  });
  harness.invokeMenuAction('guia_basica');
  assert.notEqual(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  assert.ok(harness.notifications.includes('renderer.main.alerts.modal_action_blocked'));
  extensionOpen = false;
  harness.invokeMenuAction('guia_basica');
  assert.equal(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  const oldTitle = harness.getElement('infoModal').getAttribute('aria-label');
  harness.invokeMenuAction('acerca_de');
  assert.notEqual(harness.getElement('infoModal').getAttribute('aria-label'), oldTitle);
});

test('an admitted extraction prevents Info and OCR modal entry', async () => {
  const harness = await createRendererHarness({
    textExtractionEntryOverrides: { isOperationActive: () => true },
  });
  harness.invokeMenuAction('faq');
  harness.invokeMenuAction('enable_google_ocr');
  assert.notEqual(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  assert.equal(harness.notifications.filter((key) => key === 'renderer.main.alerts.modal_action_blocked').length, 2);
  assert.equal(harness.getTextExtractionEntryConfig().guardUserAction('unrelated-action'), true);
});

test('Info menu remains blocked while the snapshot parent is open', async () => {
  const harness = await createRendererHarness();
  harness.getElement('snapshotSaveTagsModal').setAttribute('aria-hidden', 'false');
  harness.getElement('snapshotTagManagerModal').setAttribute('aria-hidden', 'false');
  harness.invokeMenuAction('faq');
  assert.notEqual(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  assert.equal(harness.getElement('snapshotTagManagerModal').getAttribute('aria-hidden'), 'false');
});

test('extension admission observes the extraction operation without locking the whole UI', async () => {
  let active = false;
  let extensionAdmission;
  const harness = await createRendererHarness({
    textExtractionEntryOverrides: { isOperationActive: () => active },
    browserExtensionModalOverrides: {
      configure(options) { extensionAdmission = options.hasBlockingModalOpen; },
    },
  });
  assert.equal(extensionAdmission(), false);
  active = true;
  assert.equal(extensionAdmission(), true);
  assert.equal(harness.getTextExtractionEntryConfig().guardUserAction('unrelated-action'), true);
});

test('Main startup has no programmatic initial DOM focus', async () => {
  const focusCalls = [];

  await createRendererHarness({ focusCalls });

  assert.deepEqual(focusCalls, []);
});

test('production renderer acknowledgment keeps termination waiting for extraction and dependent closure', async () => {
  const { EventEmitter } = require('node:events');
  const termination = require('../../../electron/application_termination');
  const rendererBridge = require('../../../electron/application_termination_renderer_bridge');
  const ipc = new EventEmitter();
  const contents = new EventEmitter();
  contents.isDestroyed = () => false;
  const main = { webContents: contents, isDestroyed: () => false };
  const dependent = new EventEmitter();
  let dependentDestroyed = false;
  dependent.isDestroyed = () => dependentDestroyed;
  dependent.close = () => {};
  const settlement = createDeferred();
  const events = [];
  let held = false;
  let commandHandler;
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      onApplicationTerminationCommand(handler) { commandHandler = handler; },
      respondToApplicationTermination(response) {
        ipc.emit('application-termination-response', { sender: contents }, response);
      },
    },
    textExtractionEntryOverrides: {
      beginTerminationAttempt() { events.push('begin'); },
      admitTermination() { held = true; events.push('admit'); },
      isTerminationAdmitted() { return held; },
      waitForTerminationSettlement() { events.push('settle'); return settlement.promise; },
      releaseTerminationAttempt() { held = false; events.push('release'); },
    },
  });
  assert.equal(typeof commandHandler, 'function');
  contents.send = (channel, payload) => {
    assert.equal(channel, 'application-termination-command');
    void commandHandler(payload);
  };
  const bridge = rendererBridge.createBridge({ ipcMain: ipc, resolveMainWindow: () => main });
  const sequencer = termination.createController({
    isReady: () => true,
    getMainWindow: () => main,
    getTaskWindow: () => null,
    requestTaskClose: async () => true,
    extractionCommand: bridge.send,
    abortExtraction: () => events.push('abort'),
    terminateReadingTest: () => events.push('reading'),
    getDependentWindows: () => [dependent],
    setInteractionHeld() {},
    quit: () => events.push('quit'),
    reportFailure: (error) => { throw error; },
    log: { error() {} },
  });
  const close = { prevented: false, preventDefault() { this.prevented = true; } };
  sequencer.handleEvent(close);
  await flushAsyncWork();
  assert.equal(close.prevented, true);
  assert.deepEqual(events, ['begin', 'admit', 'abort', 'settle']);
  assert.equal(harness.getElement('btnHelp').disabled, true);
  await harness.selectorActions.onClearText();
  assert.deepEqual(harness.textApplyCalls, []);
  const duplicate = { prevented: false, preventDefault() { this.prevented = true; } };
  sequencer.handleEvent(duplicate);
  assert.equal(duplicate.prevented, true);
  settlement.resolve();
  await flushAsyncWork();
  assert.deepEqual(events, ['begin', 'admit', 'abort', 'settle', 'reading']);
  dependentDestroyed = true;
  dependent.emit('closed');
  await flushAsyncWork();
  assert.deepEqual(events, ['begin', 'admit', 'abort', 'settle', 'reading', 'quit']);
});

test('terminal renderer i18n failure waits for the real extraction owner after processing abort', async () => {
  const { EventEmitter } = require('node:events');
  const termination = require('../../../electron/application_termination');
  const rendererBridge = require('../../../electron/application_termination_renderer_bridge');
  const processing = require('../../../electron/text_extraction_platform/text_extraction_processing_mode_ipc')
    .createController({ onStateChanged() {} });
  const ipc = new EventEmitter();
  const contents = new EventEmitter();
  contents.isDestroyed = () => false;
  const main = { webContents: contents, isDestroyed: () => false };
  const execution = createDeferred();
  const executionStarted = createDeferred();
  let cancellationSignal;
  let commandHandler;
  let quitCount = 0;
  let sequencer;
  const close = { prevented: false, preventDefault() { this.prevented = true; } };
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = { hadEstablishedState: true, restorationFailed: true };
  const harness = await createRendererHarness({
    useRealTextExtractionEntry: true,
    transitionFailureLanguage: 'es',
    transitionFailure,
    electronMethodOverrides: {
      onApplicationTerminationCommand(handler) { commandHandler = handler; },
      respondToApplicationTermination(response) {
        ipc.emit('application-termination-response', { sender: contents }, response);
      },
      reportRendererTerminalFailure(payload) {
        assert.equal(payload.kind, 'transition-restoration');
        sequencer.handleEvent(close);
      },
      async checkTextExtractionPreconditions() { return { ok: true, canStart: true }; },
      async openTextExtractionPicker() { return { ok: true, canceled: false, filePaths: ['book.txt'] }; },
      async inspectTextExtractionSelectedFile() { return { ok: true, isPdf: false }; },
      async prepareTextExtractionSelectedFile() {
        return { ok: true, prepareReady: true, prepareFailed: false, prepareId: 'one',
          routeMetadata: { chosenRoute: 'native', availableRoutes: ['native'] } };
      },
      async executePreparedTextExtraction() {
        const state = processing.enter().state;
        cancellationSignal = processing.getCancellationSignal(state.lockId);
        executionStarted.resolve();
        return execution.promise;
      },
    },
  });
  contents.send = (_channel, payload) => { void commandHandler(payload); };
  const bridge = rendererBridge.createBridge({ ipcMain: ipc, resolveMainWindow: () => main });
  sequencer = termination.createController({
    isReady: () => true,
    getMainWindow: () => main,
    getTaskWindow: () => null,
    requestTaskClose: async () => true,
    extractionCommand: bridge.send,
    abortExtraction: () => processing.requestAbort({ source: 'application', reason: 'termination' }),
    terminateReadingTest() {},
    getDependentWindows: () => [],
    setInteractionHeld() {},
    quit: () => { quitCount += 1; },
    reportFailure: (error) => { throw error; },
    log: { error() {} },
  });
  const operation = harness.selectorActions.onTextExtraction();
  let startupTimeout;
  try {
    await Promise.race([
      executionStarted.promise,
      new Promise((_, reject) => { startupTimeout = setTimeout(() => reject(new Error('extraction did not start')), 1000); }),
    ]);
  } finally {
    clearTimeout(startupTimeout);
  }
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  await flushAsyncWork();
  assert.equal(close.prevented, true);
  assert.equal(cancellationSignal.aborted, true);
  assert.equal(quitCount, 0);
  execution.resolve({ ok: true, result: { state: 'success', text: 'late', textApplicability: 'applicable' } });
  await operation;
  await flushAsyncWork();
  assert.equal(quitCount, 1);
  assert.deepEqual(harness.textApplyCalls, []);
});

test('terminal renderer i18n failure respects Task refusal without authorizing quit', async () => {
  const { EventEmitter } = require('node:events');
  const termination = require('../../../electron/application_termination');
  const rendererBridge = require('../../../electron/application_termination_renderer_bridge');
  const taskLifecycle = require('../../../electron/task_editor_window_lifecycle');
  const ipc = new EventEmitter();
  const contents = new EventEmitter();
  contents.isDestroyed = () => false;
  const main = { webContents: contents, isDestroyed: () => false };
  const task = new EventEmitter();
  task.isDestroyed = () => false;
  task.webContents = { send() {} };
  const taskOwner = taskLifecycle.createController({
    dialog: { async showMessageBox() { return { response: 1 }; } },
    getSelectedLanguage: () => 'es',
  });
  taskOwner.attachWindow(task);
  const events = [];
  let commandHandler;
  let sequencer;
  let updatesBeforeFailure;
  const close = { prevented: false, preventDefault() { this.prevented = true; } };
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = { hadEstablishedState: true, restorationFailed: true };
  const harness = await createRendererHarness({
    transitionFailureLanguage: 'es',
    transitionFailure,
    currentTextRuntimeOverrides: {
      setTerminalPresentationUnavailable() { throw new Error('runtime i18n must not disable presentation'); },
    },
    statusUiOverrides: {
      setTerminalUnavailable() { throw new Error('runtime i18n must not disable status presentation'); },
    },
    electronMethodOverrides: {
      onApplicationTerminationCommand(handler) { commandHandler = handler; },
      respondToApplicationTermination(response) {
        ipc.emit('application-termination-response', { sender: contents }, response);
      },
      reportRendererTerminalFailure() {
        assert.equal(harness.presetComboboxUpdates.length, updatesBeforeFailure);
        sequencer.handleEvent(close);
      },
    },
    textExtractionEntryOverrides: {
      beginTerminationAttempt() { events.push('begin'); },
      releaseTerminationAttempt() { events.push('release'); },
    },
  });
  contents.send = (_channel, payload) => { void commandHandler(payload); };
  const bridge = rendererBridge.createBridge({ ipcMain: ipc, resolveMainWindow: () => main });
  sequencer = termination.createController({
    isReady: () => true,
    getMainWindow: () => main,
    getTaskWindow: () => task,
    requestTaskClose: () => taskOwner.requestNativeClose(main),
    extractionCommand: bridge.send,
    abortExtraction: () => events.push('abort'),
    terminateReadingTest: () => events.push('reading'),
    getDependentWindows: () => [],
    setInteractionHeld() {},
    quit: () => events.push('quit'),
    reportFailure: () => assert.fail('Task refusal is not a teardown failure'),
    log: { error() {} },
  });
  updatesBeforeFailure = harness.presetComboboxUpdates.length;
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  await flushAsyncWork();
  assert.equal(close.prevented, true);
  assert.deepEqual(events, ['begin']);
  taskOwner.handleCloseResponse({ sender: task.webContents }, { kind: 'normal', allow: false });
  await flushAsyncWork();
  assert.deepEqual(events, ['begin', 'release']);
  assert.equal(harness.getElement('btnHelp').disabled, false);
  harness.getElement('btnHelp').dispatch('click');
  assert.equal(harness.notificationCalls.length, 1);
});

test('main renderer logs initial listener, core-ready, and READY acknowledgment milestones', async () => {
  const startupSignals = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      sendStartupRendererCoreReady() {
        startupSignals.push('renderer-core-ready');
      },
      sendStartupSplashRemoved() {
        startupSignals.push('splash-removed');
      },
    },
  });

  assert.deepEqual(startupSignals, ['renderer-core-ready', 'splash-removed']);
  assert.equal(harness.getElement('startupSplash').removed, true);
  assert.deepEqual(
    harness.infos.map(([message]) => message),
    [
      'Main Window renderer startup: initial IPC subscriptions and UI listeners registered.',
      'Main Window renderer startup: core-ready signal sent to Main.',
      'Main Window renderer startup: READY received; splash-removal acknowledgment sent to Main.',
    ]
  );
});

test('main renderer establishes the real menu listener before reaching READY', async () => {
  const harness = await createRendererHarness({ useRealMenuActions: true });
  assert.equal(typeof harness.subscriptions.menuClick, 'function');
  assert.equal(harness.getElement('startupSplash').removed, true);
  harness.subscriptions.menuClick('diseno_skins');
  assert.deepEqual(harness.notifications, ['renderer.main.alerts.wip.design_skins']);
});

for (const failure of ['missing', 'throws']) {
  test(`main renderer reports ${failure} menu listener registration and does not enter READY`, async () => {
    const reports = [];
    const signals = [];
    const harness = await createRendererHarness({
      useRealMenuActions: true,
      expectEarlyStartupFailure: true,
      expectStartupError: true,
      absentElectronMethods: failure === 'missing' ? ['onMenuClick'] : [],
      electronMethodOverrides: {
        ...(failure === 'throws' ? { onMenuClick() { throw new Error('registration failed'); } } : {}),
        reportRendererStartupFailure(payload) { reports.push(payload.kind); },
        sendStartupRendererCoreReady() { signals.push('core-ready'); },
        sendStartupSplashRemoved() { signals.push('splash-removed'); },
      },
    });
    assert.deepEqual(reports, ['required-initialization']);
    assert.deepEqual(signals, []);
    assert.equal(harness.subscriptions.startupReady, undefined);
    assert.equal(harness.getElement('startupSplash').removed, false);
  });
}

test('menu listener failure blocks admission even if the startup reporter is unavailable', async () => {
  const signals = [];
  const harness = await createRendererHarness({
    useRealMenuActions: true,
    expectEarlyStartupFailure: true,
    expectStartupError: true,
    absentElectronMethods: ['onMenuClick', 'reportRendererStartupFailure'],
    electronMethodOverrides: {
      sendStartupRendererCoreReady() { signals.push('core-ready'); },
    },
  });
  assert.deepEqual(signals, []);
  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.ok(harness.errors.some(([message]) => message.includes('reporter unavailable')));
});

test('main startup reports an unavailable required settings aggregate before READY', async () => {
  const startupFailureReports = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async getSettings() {
        throw new Error('[settings] renderer settings payload unavailable');
      },
      reportRendererStartupFailure(payload) {
        startupFailureReports.push(payload);
      },
    },
    expectStartupError: true,
  });

  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.equal(harness.presetLoadCalls.length, 0);
  assert.equal(harness.currentTextRuntimeCalls.bootstrapStates.length, 0);
  assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['required-initialization']);
});

test('main startup treats every required settings-aggregate failure as terminal', async () => {
  const startupFailureReports = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async getSettings() {
        throw new Error('settings IPC temporarily unavailable');
      },
      reportRendererStartupFailure(payload) {
        startupFailureReports.push(payload);
      },
    },
    expectStartupError: true,
  });

  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.presetLoadCalls.length, 0);
  assert.equal(harness.currentTextRuntimeCalls.bootstrapStates.length, 0);
  assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['required-initialization']);
});

test('main startup defers an unexpected spellcheck availability failure notice until READY', async () => {
  const harness = await createRendererHarness({ deferStartupReady: true });

  harness.subscriptions.spellcheckAvailabilityFailed();
  assert.deepEqual(harness.notifications, []);

  await harness.completeStartupReady();

  assert.deepEqual(harness.notifications, ['renderer.main.alerts.spellcheck_availability_failed']);
  assert.deepEqual(harness.notificationCalls, [{
    key: 'renderer.main.alerts.spellcheck_availability_failed',
    method: 'toast',
  }]);
});

test('main startup discloses a default-preset catalog failure only after READY', async () => {
  const catalogLoadCalls = [];
  const harness = await createRendererHarness({
    deferStartupReady: true,
    wpmControlsOverrides: {
      async loadPresets(options) {
        catalogLoadCalls.push(options);
        return { catalogFailure: { kind: 'partial', scope: 'en', failedResources: ['general'] }, selectionOutcome: null };
      },
    },
  });

  for (let index = 0; index < 4; index += 1) await flushAsyncWork();

  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.equal(catalogLoadCalls.length, 1);
  assert.deepEqual(harness.errors, []);

  await harness.completeStartupReady();

  assert.equal(harness.getElement('startupSplash').removed, true);
  assert.deepEqual(harness.notifications, ['renderer.presets.alerts.catalog_load_partial']);
  assert.deepEqual(harness.notificationCalls, [{
    key: 'renderer.presets.alerts.catalog_load_partial',
    method: 'alert',
  }]);
});

test('main startup distinguishes a complete default-preset catalog failure', async () => {
  const harness = await createRendererHarness({
    wpmControlsOverrides: {
      async loadPresets() {
        return { catalogFailure: { kind: 'complete', scope: 'en', failedResources: ['catalog'] }, selectionOutcome: null };
      },
    },
  });

  assert.deepEqual(harness.notifications, ['renderer.presets.alerts.catalog_load_complete']);
  assert.deepEqual(harness.notificationCalls, [{
    key: 'renderer.presets.alerts.catalog_load_complete',
    method: 'alert',
  }]);
  assert.deepEqual(harness.errors, []);
});

test('catalog feedback follows resource identity, scope and verified recovery', async () => {
  let failedResources = ['general'];
  const catalogResult = (scope) => ({
    catalogFailure: failedResources?.length
      ? { kind: 'partial', scope, failedResources }
      : failedResources === null ? null : undefined,
  });
  const harness = await createRendererHarness({
    wpmControlsOverrides: {
      async loadPresets({ language }) { return catalogResult(language); },
      async handlePresetCreated({ language }) { return catalogResult(language); },
    },
  });
  let scope = 'en';
  const reload = () => harness.subscriptions.presetCreated({
    preset: { name: 'Created' },
    settingsSnapshot: { language: scope },
    preferenceScopeId: scope,
  });

  await reload();
  assert.equal(harness.notifications.length, 1);
  failedResources = ['scope:en'];
  await reload();
  assert.equal(harness.notifications.length, 2);
  failedResources = ['general'];
  await reload();
  assert.equal(harness.notifications.length, 3);
  scope = 'es';
  await harness.subscriptions.settingsChanged({ language: scope });
  assert.equal(harness.notifications.length, 4);
  failedResources = [];
  await reload(); // A reconciliation without a catalog result is not recovery.
  failedResources = ['general'];
  await reload();
  assert.equal(harness.notifications.length, 4);
  failedResources = null;
  await reload();
  failedResources = ['general'];
  await reload();
  assert.equal(harness.notifications.length, 5);
  assert.ok(harness.notifications.every((key) => key === 'renderer.presets.alerts.catalog_load_partial'));
});

test('main renderer keeps stopwatch controls named without visual tooltips across language changes', async () => {
  const harness = await createRendererHarness();
  const toggle = harness.getElement('cronoToggle');
  const reset = harness.getElement('cronoReset');

  assert.equal(toggle.getAttribute('aria-label'), 'Start stopwatch');
  assert.equal(toggle.getAttribute('data-tot-tooltip'), null);
  assert.equal(reset.getAttribute('aria-label'), 'Stop and reset stopwatch');
  assert.equal(reset.getAttribute('data-tot-tooltip'), null);

  harness.subscriptions.cronoState({ elapsed: 1000, running: true });
  assert.equal(toggle.getAttribute('aria-label'), 'Pause stopwatch');
  assert.equal(toggle.getAttribute('data-tot-icon'), 'pause');
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });

  assert.equal(toggle.getAttribute('aria-label'), 'Pausar cronómetro');
  assert.equal(toggle.getAttribute('data-tot-icon'), 'pause');
  assert.equal(toggle.getAttribute('data-tot-tooltip'), null);
  assert.equal(reset.getAttribute('aria-label'), 'Detener y restablecer cronómetro');
  assert.equal(reset.getAttribute('data-tot-tooltip'), null);
  harness.subscriptions.cronoState({ elapsed: 1000, running: false });
  assert.equal(toggle.getAttribute('aria-label'), 'Iniciar cronómetro');
  assert.equal(toggle.getAttribute('data-tot-icon'), 'play');
  assert.deepEqual(harness.errors, []);
});

test('main renderer delivers Help tips through Notify toast', async () => {
  const toastCalls = [];
  const notifyKeys = [];
  const harness = await createRendererHarness({
    notifyOverrides: {
      alert(key) { notifyKeys.push(key); },
      toast(key, options) { toastCalls.push({ key, options }); },
    },
  });

  harness.getElement('btnHelp').dispatch('click');

  assert.equal(toastCalls.length, 1);
  assert.match(toastCalls[0].key, /^renderer\.tips\.tip\d+$/);
  assert.equal(toastCalls[0].options.duration, 'long');
  assert.deepEqual(notifyKeys, []);
  assert.deepEqual(harness.errors, []);
});

test('Help logs and presents nothing when its collection has no selectable keys', async () => {
  for (const tips of [undefined, null, [], {}, { other: 'Not a numbered tip' }, 'invalid']) {
    const harness = await createRendererHarness({ getHelpTips: () => tips });
    harness.getElement('btnHelp').dispatch('click');
    assert.deepEqual(harness.notificationCalls, []);
    assert.ok(harness.warnings.some((args) => args[0] === 'Help tip list has no selectable entries.'));
  }
});

test('Help selects blank individual tips and avoids immediately repeating a selectable key', async () => {
  const toastKeys = [];
  const harness = await createRendererHarness({
    getHelpTips: () => ({ tip2: '', tip10: '   ', other: 'Ignored' }),
    notifyOverrides: { toast: (key) => toastKeys.push(key) },
  });
  harness.getElement('btnHelp').dispatch('click');
  harness.getElement('btnHelp').dispatch('click');
  assert.deepEqual(new Set(toastKeys), new Set(['renderer.tips.tip2', 'renderer.tips.tip10']));
  assert.equal(toastKeys.length, 2);
  assert.deepEqual(harness.warnings, []);
});

test('Help passes a numbered tip with a non-string value to the normal notification path', async () => {
  const harness = await createRendererHarness({ getHelpTips: () => ({ tip3: null }) });
  harness.getElement('btnHelp').dispatch('click');
  assert.deepEqual(harness.notificationCalls, [{ key: 'renderer.tips.tip3', method: 'toast' }]);
});

test('Main stays usable when reading-test registration fails and the session is inactive or unknown', async () => {
  for (const [registration, stateCase] of [
    ['missing', 'inactive'],
    ['throws', 'inactive'],
    ['missing', 'missing'],
    ['throws', 'invalid'],
    ['missing', 'rejects'],
    ['throws', 'pending'],
  ]) {
    const absentElectronMethods = [];
    if (registration === 'missing') absentElectronMethods.push('onReadingTestStateChanged');
    if (stateCase === 'missing') absentElectronMethods.push('getReadingTestState');
    let startCalls = 0;
    const harness = await createRendererHarness({
      useReadingSpeedTestUi: true,
      absentElectronMethods,
      electronMethodOverrides: {
        getReadingTestState() {
          if (stateCase === 'rejects') return Promise.reject(new Error('state unavailable'));
          if (stateCase === 'pending') return new Promise(() => {});
          return Promise.resolve(stateCase === 'invalid' ? {} : { active: false });
        },
        onReadingTestStateChanged() { throw new Error('registration failed'); },
        startReadingTest() { startCalls += 1; },
      },
    });
    assert.deepEqual(harness.notifications, []);
    await harness.selectorActions.onReadingSpeedTest();
    assert.ok(harness.notifications.includes('renderer.reading_test.alerts.unavailable'));
    assert.equal(harness.getElement('btnHelp').disabled, false);
    harness.getElement('btnHelp').dispatch('click');
    assert.ok(harness.notifications.some((key) => /^renderer\.tips\.tip\d+$/.test(key)));
    assert.equal(startCalls, 0);
    assert.deepEqual(harness.errors, []);
  }
});

test('Main gives window-request feedback only for failures without a lifecycle or guard owner', async () => {
  for (const [method, getAction, prefix] of [
    ['openEditor', (harness) => harness.selectorActions.onOpenEditor, 'editor_open'],
    ['openTextTimeCalculator', (harness) => harness.calculatorActions.onOpenCalculator, 'calculator_open'],
  ]) {
    for (const [invoke, expected] of [
      [null, ['toast', `${prefix}_unavailable`]],
      [() => ({ ok: true, launchDisposition: 'reused-visible' }), null],
      [() => ({ ok: false, code: 'TERMINAL_OWNER' }), null],
      [() => ({ ok: false, code: 'SUPERSEDED' }), null],
      [() => ({ ok: false, code: 'BLOCKED', reason: 'termination' }), null],
      [() => ({ ok: false, code: 'BLOCKED', reason: 'processing_mode' }), ['toast', 'renderer.text_extraction.alerts.processing_locked']],
      [() => ({ ok: false, code: 'OPEN_FAILED' }), ['alert', `${prefix}_failed`]],
      [() => ({ ok: false }), ['alert', `${prefix}_unconfirmed`]],
      [() => { throw new Error('lost IPC'); }, ['alert', `${prefix}_unconfirmed`]],
    ]) {
      const notices = [];
      const record = (type, key, options) => {
        assert.equal(harness.getElement('editorLoader').classList.contains('visible'), false);
        notices.push([type, key, options?.duration]);
      };
      const harness = await createRendererHarness({
        absentElectronMethods: invoke ? [] : [method],
        electronMethodOverrides: { [method]: invoke },
        notifyOverrides: {
          alert: (key) => record('alert', key),
          toast: (key, options) => record('toast', key, options),
        },
      });
      await getAction(harness)();
      assert.equal(harness.getElement('editorLoader').classList.contains('visible'), false);
      assert.deepEqual(notices, expected
        ? [[expected[0], expected[1].startsWith('renderer.') ? expected[1] : `renderer.main.alerts.${expected[1]}`,
          expected[0] === 'toast' ? 'long' : undefined]]
        : []);
    }
  }
});

test('Main discloses update check request failures without repeating native results', async () => {
  for (const [invoke, expected] of [
    [null, { method: 'toast', key: 'renderer.main.alerts.update_check_unavailable' }],
    [() => ({ disposition: 'native-owner' }), null],
    [() => ({ disposition: 'suppressed' }), null],
    [() => ({ disposition: 'request-failed' }), { method: 'alert', key: 'renderer.main.alerts.update_check_request_failed' }],
    [() => ({ ok: true }), { method: 'alert', key: 'renderer.main.alerts.update_check_unconfirmed' }],
    [() => { throw new Error('lost IPC'); }, { method: 'alert', key: 'renderer.main.alerts.update_check_unconfirmed' }],
  ]) {
    const harness = await createRendererHarness({
      absentElectronMethods: invoke ? [] : ['checkForUpdates'],
      electronMethodOverrides: {
        checkForUpdates(manual) {
          assert.equal(manual, true);
          return invoke();
        },
      },
    });
    harness.invokeMenuAction('actualizar_version');
    await flushAsyncWork();
    assert.deepEqual(harness.notificationCalls, expected ? [expected] : []);
  }
});

test('Main stays usable when reading-test notice registration is missing or throws', async () => {
  for (const registration of ['missing', 'throws']) {
    let startCalls = 0;
    const harness = await createRendererHarness({
      useReadingSpeedTestUi: true,
      absentElectronMethods: registration === 'missing' ? ['onReadingTestNotice'] : [],
      electronMethodOverrides: {
        getReadingTestState: async () => ({ active: false }),
        onReadingTestStateChanged() { return () => {}; },
        onReadingTestNotice() { throw new Error('notice registration failed'); },
        startReadingTest() { startCalls += 1; },
      },
    });
    assert.deepEqual(harness.notifications, []);
    await harness.selectorActions.onReadingSpeedTest();
    assert.ok(harness.notifications.includes('renderer.reading_test.alerts.unavailable'));
    assert.equal(harness.getElement('btnHelp').disabled, false);
    harness.getElement('btnHelp').dispatch('click');
    assert.ok(harness.notifications.some((key) => /^renderer\.tips\.tip\d+$/.test(key)));
    assert.equal(startCalls, 0);
    assert.deepEqual(harness.errors, []);
  }
});

function readingTestEntryData(overrides = {}) {
  return {
    ok: true,
    canOpen: true,
    currentTextAvailable: true,
    showBundledEntries: true,
    poolExhausted: false,
    entryEmptyState: 'none',
    entries: [{ snapshotRelPath: '/reading_speed_test_pool/test.json', tags: { language: ['en'] }, used: false }],
    ...overrides,
  };
}

function createReadingTestEntryHarness({ methods = {}, absentElectronMethods, notifyOverrides } = {}) {
  return createRendererHarness({
    useReadingSpeedTestUi: true,
    absentElectronMethods,
    notifyOverrides,
    electronMethodOverrides: {
      getReadingTestState: async () => ({ active: false }),
      onReadingTestStateChanged() {},
      onReadingTestNotice() {},
      getReadingTestEntryData: async () => readingTestEntryData(),
      ...methods,
    },
  });
}

test('reading-test admission distinguishes a missing bridge, known refusal and failed initial scan', async () => {
  for (const [options, method, key] of [
    [{ absentElectronMethods: ['getReadingTestEntryData'] }, 'toast', 'unavailable'],
    [{ methods: { getReadingTestEntryData: async () => ({
      ok: true, canOpen: false, code: 'STOPWATCH_NOT_READY', guidanceKey: 'renderer.reading_test.alerts.stopwatch_not_reset',
    }) } }, 'toast', 'stopwatch_not_reset'],
    [{ methods: { getReadingTestEntryData: async () => ({
      ok: false, code: 'POOL_SCAN_FAILED', guidanceKey: 'renderer.reading_test.alerts.pool_error',
    }) } }, 'alert', 'pool_error'],
  ]) {
    const harness = await createReadingTestEntryHarness(options);
    await harness.selectorActions.onReadingSpeedTest();
    assert.equal(harness.getElement('readingTestEntryModal').getAttribute('aria-hidden'), 'true');
    assert.deepEqual(harness.notificationCalls, [{ method, key: `renderer.reading_test.alerts.${key}` }]);
  }
});

test('a random-start pool read failure invalidates the entry view, while unrelated failure preserves it', async () => {
  const starts = [];
  const harness = await createReadingTestEntryHarness({
    methods: {
      async startReadingTest({ sourceMode }) {
        starts.push(sourceMode);
        if (sourceMode === 'current_text') return { ok: true };
        if (starts.length === 1) return { ok: false, code: 'TEXT_APPLY_FAILED' };
        return { ok: false, code: 'POOL_STATE_UNAVAILABLE', poolUnavailable: true };
      },
    },
    notifyOverrides: { confirm: () => true },
  });
  const get = (suffix) => harness.getElement(`readingTestEntryModal${suffix}`);
  await harness.selectorActions.onReadingSpeedTest();
  get('Start').dispatch('click');
  await flushAsyncWork();
  assert.equal(get('EligibleCountNumber').textContent, '1');
  assert.equal(get('Start').disabled, false);
  assert.deepEqual(harness.notificationCalls.splice(0), [{ method: 'alert', key: 'renderer.reading_test.alerts.start_failed' }]);

  get('Start').dispatch('click');
  await flushAsyncWork();
  assert.equal(get('EligibleCount').hidden, true);
  assert.equal(harness.getElement('readingTestEntryLanguageSection').hidden, true);
  assert.equal(get('ShowBundled').indeterminate, true);
  assert.equal(get('Start').disabled, true);
  assert.equal(get('StartCurrentText').disabled, false);
  assert.equal(get('Warning').textContent, readRendererValue('en', 'renderer.reading_test.entry.pool_unavailable'));
  assert.deepEqual(harness.notificationCalls, []);
  get('Start').dispatch('click');
  get('StartCurrentText').dispatch('click');
  await flushAsyncWork();
  assert.deepEqual(starts, ['pool', 'pool', 'current_text']);
});

test('confirmed reset survives an unavailable refresh and hides stale pool data while allowing current text', async () => {
  const refresh = createDeferred();
  let reads = 0;
  const starts = [];
  const harness = await createReadingTestEntryHarness({
    methods: {
      getReadingTestEntryData: async () => ++reads === 2 ? refresh.promise : readingTestEntryData(),
      resetReadingTestPool: async () => ({ ok: true, updated: 2 }),
      startReadingTest: async ({ sourceMode }) => { starts.push(sourceMode); return { ok: true }; },
    },
    notifyOverrides: { confirm: () => true },
  });
  const get = (suffix) => harness.getElement(`readingTestEntryModal${suffix}`);
  await harness.selectorActions.onReadingSpeedTest();
  assert.equal(get('EligibleCountNumber').textContent, '1');
  get('Reset').dispatch('click');
  await flushAsyncWork();
  assert.equal(get('EligibleCount').hidden, true);
  assert.equal(get('EligibleCountNumber').textContent, '');
  assert.equal(get('Warning').textContent, readRendererValue('en', 'renderer.reading_test.entry.pool_refreshing'));
  assert.equal(get('Start').disabled, true);
  get('Start').dispatch('click');
  refresh.resolve({ ok: true, canOpen: false, code: 'PROCESSING_ACTIVE' });
  await flushAsyncWork();
  assert.deepEqual(starts, []);
  assert.equal(get('StartCurrentText').disabled, false);
  assert.equal(get('Import').disabled, false);
  assert.equal(get('ShowBundled').indeterminate, true);
  assert.equal(get('Warning').textContent, readRendererValue('en', 'renderer.reading_test.entry.pool_unavailable'));
  assert.deepEqual(harness.notificationCalls, [{ method: 'toast', key: 'renderer.reading_test.alerts.pool_reset_success' }]);

  get('StartCurrentText').dispatch('click');
  await flushAsyncWork();
  assert.deepEqual(starts, ['current_text']);
  await harness.selectorActions.onReadingSpeedTest();
  assert.equal(get('EligibleCount').hidden, false);
  assert.equal(get('Start').disabled, false);
});

test('closing during pool refresh discards the late view and reopening fetches a fresh list', async () => {
  const refresh = createDeferred();
  let reads = 0;
  const harness = await createReadingTestEntryHarness({
    methods: {
      getReadingTestEntryData: async () => ++reads === 2 ? refresh.promise : readingTestEntryData(),
      resetReadingTestPool: async () => ({ ok: true, updated: 1 }),
    },
    notifyOverrides: { confirm: () => true },
  });
  const get = (suffix) => harness.getElement(`readingTestEntryModal${suffix}`);
  await harness.selectorActions.onReadingSpeedTest();
  get('Reset').dispatch('click');
  await flushAsyncWork();
  assert.equal(reads, 2);
  get('Close').dispatch('click');
  await harness.selectorActions.onReadingSpeedTest();
  assert.equal(reads, 2);
  refresh.resolve(readingTestEntryData({ entries: [] }));
  await flushAsyncWork();
  assert.equal(get('').getAttribute('aria-hidden'), 'true');
  assert.deepEqual(harness.notificationCalls, [{ method: 'toast', key: 'renderer.reading_test.alerts.pool_reset_success' }]);

  await harness.selectorActions.onReadingSpeedTest();
  assert.equal(reads, 3);
  assert.equal(get('EligibleCountNumber').textContent, '1');
});

test('reading-test visibility distinguishes a confirmed change, verified restitution and a lost reply', async () => {
  for (const [mutate, reread, expected] of [
    [async () => ({ ok: true, showBundledEntries: false }), async () => { throw new Error('read failed'); },
      { checked: false, unknown: false, notice: null }],
    [async () => ({ ok: false, code: 'WRITE_FAILED' }), async () => readingTestEntryData(),
      { checked: true, unknown: false, notice: 'bundled_visibility_restored' }],
    [async () => { throw new Error('lost reply'); }, async () => { throw new Error('read failed'); },
      { checked: false, unknown: true, notice: 'bundled_visibility_unconfirmed' }],
  ]) {
    let reads = 0;
    const harness = await createReadingTestEntryHarness({
      methods: {
        getReadingTestEntryData: async () => ++reads === 1 ? readingTestEntryData() : reread(),
        setReadingTestShowBundledEntries: mutate,
      },
    });
    await harness.selectorActions.onReadingSpeedTest();
    const toggle = harness.getElement('readingTestEntryModalShowBundled');
    toggle.checked = false;
    toggle.dispatch('change');
    await flushAsyncWork();
    assert.equal(toggle.checked, expected.checked);
    assert.equal(toggle.indeterminate, expected.unknown);
    assert.equal(toggle.disabled, expected.unknown);
    assert.deepEqual(harness.notificationCalls, expected.notice
      ? [{ method: 'toast', key: `renderer.reading_test.alerts.${expected.notice}` }] : []);
  }
});

test('reading-test import reports one summary and keeps cancellation silent and the pool view current', async () => {
  const goodImport = { ok: true, canceled: false, imported: 2, skippedDuplicates: 1, failedValidation: 0, failedArchiveEntries: 0, failedWrites: 0 };
  for (const [result, recheck, expected] of [
    [{ ok: true, canceled: true }, null, null],
    [goodImport, readingTestEntryData(), { method: 'toast', key: 'renderer.reading_test.entry.import.import_summary' }],
    [{ ...goodImport, failedWrites: 1 }, readingTestEntryData(), { method: 'alert', key: 'renderer.reading_test.entry.import.import_summary' }],
    [{ ...goodImport, failedValidation: 1, stateCleanupFailed: true }, { ok: false, code: 'POOL_STATE_UNAVAILABLE' },
      { method: 'alert', key: 'renderer.reading_test.entry.import.summary_with_details' }],
    [undefined, { ok: false, code: 'POOL_SCAN_FAILED' }, { method: 'alert', key: 'renderer.reading_test.alerts.pool_import_unconfirmed' }],
  ]) {
    let reads = 0;
    const notices = [];
    const harness = await createReadingTestEntryHarness({
      methods: {
        getReadingTestEntryData: async () => ++reads === 1 ? readingTestEntryData() : recheck,
        importReadingTestPoolFiles: async () => result,
      },
      notifyOverrides: {
        alert(key, params) { notices.push({ method: 'alert', key, params }); },
        toast(key, options) { notices.push({ method: 'toast', key, params: options?.params }); },
      },
    });
    await harness.selectorActions.onReadingSpeedTest();
    harness.getElement('readingTestEntryModalImport').dispatch('click');
    await flushAsyncWork();
    assert.equal(reads, recheck ? 2 : 1);
    assert.deepEqual(notices.map(({ method, key }) => ({ method, key })), expected ? [expected] : []);
    if (result?.stateCleanupFailed) {
      const { summary, details } = notices[0].params;
      assert.match(summary, /Imported: 2/);
      assert.match(summary, /Failed validation: 1/);
      assert.match(details, /pool state could not be fully updated/);
      assert.match(details, /on-screen list .* could not be refreshed/);
    }
  }
});

test('main renderer logs Help-tip toast failures without a feature-local dialog fallback', async () => {
  const toastFailure = new Error('toast unavailable');
  const toastKeys = [];
  const notifyKeys = [];
  const harness = await createRendererHarness({
    notifyOverrides: {
      alert(key) { notifyKeys.push(key); },
      toast(key) {
        toastKeys.push(key);
        throw toastFailure;
      },
    },
  });

  harness.getElement('btnHelp').dispatch('click');

  assert.equal(toastKeys.length, 1);
  assert.match(toastKeys[0], /^renderer\.tips\.tip\d+$/);
  assert.deepEqual(notifyKeys, []);
  assert.equal(harness.errors.length, 1);
  assert.equal(harness.errors[0][0], 'Help tip notification failed:');
  assert.equal(harness.errors[0][1], toastFailure);
});

test('main renderer settings lifecycle updates precise-mode description and visual help together', async () => {
  const harness = await createRendererHarness();
  const description = harness.getElement('preciseModeDescription');

  assert.equal(harness.preciseLabel.textContent, 'Precise mode');
  assert.equal(description.textContent, 'Based on Intl.Segmenter');
  assert.equal(harness.preciseWrapper.getAttribute('data-tot-tooltip'), 'Based on Intl.Segmenter');
  assert.equal(harness.preciseLabel.getAttribute('aria-label'), null);

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });

  assert.equal(harness.preciseLabel.textContent, 'Modo preciso');
  assert.equal(description.textContent, 'Basado en Intl.Segmenter');
  assert.equal(harness.preciseWrapper.getAttribute('data-tot-tooltip'), 'Basado en Intl.Segmenter');
  assert.equal(harness.preciseLabel.getAttribute('aria-label'), null);
  assert.equal(harness.errors.length, 0);
});

test('main renderer keeps the Precise toggle disabled while persistence is pending and a global lock is active', async () => {
  let processingActive = false;
  let resolveModePersistence = null;
  const modePersistence = new Promise((resolve) => {
    resolveModePersistence = resolve;
  });
  const harness = await createRendererHarness({
    statusUiOverrides: {
      isProcessingModeActive() { return processingActive; },
    },
    electronMethodOverrides: {
      setModeConteo() { return modePersistence; },
    },
  });
  const toggle = harness.getElement('toggleModoPreciso');

  toggle.checked = false;
  toggle.dispatch('change');
  await flushAsyncWork();

  assert.equal(toggle.checked, true);
  assert.equal(toggle.disabled, true);

  processingActive = true;
  harness.subscriptions.textExtractionProcessingModeChanged({ active: true });
  assert.equal(toggle.disabled, true);

  resolveModePersistence({ ok: true, mode: 'simple' });
  await flushAsyncWork();

  assert.equal(toggle.disabled, true);

  processingActive = false;
  harness.subscriptions.textExtractionProcessingModeChanged({ active: false });
  assert.equal(toggle.disabled, false);
});

test('main renderer unlocks the Precise toggle after each settled standalone recount without a text update', async () => {
  const pendingPersistences = [createDeferred(), createDeferred()];
  const persistedModes = [];
  const recountReasons = [];
  let applyStandalonePendingState = null;
  let standalonePending = false;
  let ownerSequence = 0;
  const harness = await createRendererHarness({
    currentTextRuntimeOverrides: {
      configure(config) {
        applyStandalonePendingState = config.applyStandaloneFullRefreshPendingState;
      },
      requestDerivedRefresh(reason) {
        recountReasons.push(reason);
        ownerSequence += 1;
        applyStandalonePendingState({
          active: true,
          ownerSequence,
          sinceEpochMs: ownerSequence,
          reason,
        }, { source: 'standalone_full_refresh_begin' });
      },
    },
    electronMethodOverrides: {
      setModeConteo(mode) {
        persistedModes.push(mode);
        return pendingPersistences[persistedModes.length - 1].promise;
      },
    },
    statusUiOverrides: {
      applyStandaloneFullRefreshPendingState(state) {
        standalonePending = state.active === true;
      },
      isCurrentTextAreaPendingActive() {
        return standalonePending;
      },
    },
  });
  const toggle = harness.getElement('toggleModoPreciso');

  assert.equal(typeof applyStandalonePendingState, 'function');

  toggle.checked = false;
  toggle.dispatch('change');
  await flushAsyncWork();
  assert.deepEqual(persistedModes, ['simple']);

  await harness.subscriptions.settingsChanged({ language: 'en', modeConteo: 'simple' });
  assert.deepEqual(recountReasons, ['settings change']);
  assert.equal(toggle.checked, false);
  assert.equal(toggle.disabled, true);

  pendingPersistences[0].resolve({ ok: true, mode: 'simple' });
  await flushAsyncWork();
  assert.equal(toggle.disabled, true);

  applyStandalonePendingState({
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
    reason: '',
  }, { source: 'standalone_full_refresh_settled' });
  assert.equal(toggle.disabled, false);

  toggle.checked = true;
  toggle.dispatch('change');
  await flushAsyncWork();
  assert.deepEqual(persistedModes, ['simple', 'preciso']);

  await harness.subscriptions.settingsChanged({ language: 'en', modeConteo: 'preciso' });
  assert.deepEqual(recountReasons, ['settings change', 'settings change']);
  assert.equal(toggle.checked, true);
  assert.equal(toggle.disabled, true);

  pendingPersistences[1].resolve({ ok: true, mode: 'preciso' });
  await flushAsyncWork();
  assert.equal(toggle.disabled, true);

  applyStandalonePendingState({
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
    reason: '',
  }, { source: 'standalone_full_refresh_settled' });
  assert.equal(toggle.disabled, false);
  assert.deepEqual(harness.currentTextRuntimeCalls.textUpdates, []);
});

test('main renderer projects standalone recount failure release to main controls', async () => {
  let applyStandalonePendingState = null;
  let standalonePending = false;
  const harness = await createRendererHarness({
    currentTextRuntimeOverrides: {
      configure(config) {
        applyStandalonePendingState = config.applyStandaloneFullRefreshPendingState;
      },
    },
    statusUiOverrides: {
      applyStandaloneFullRefreshPendingState(state) {
        standalonePending = state.active === true;
      },
      isCurrentTextAreaPendingActive() {
        return standalonePending;
      },
    },
  });
  const controls = [
    harness.getElement('toggleModoPreciso'),
    harness.getElement('btnHelp'),
    harness.getElement('wpmInput'),
  ];

  applyStandalonePendingState({
    active: true,
    ownerSequence: 1,
    sinceEpochMs: 1,
    reason: 'mode toggle',
  }, { source: 'standalone_full_refresh_begin' });
  assert.equal(controls.every((control) => control.disabled), true);

  applyStandalonePendingState({
    active: false,
    ownerSequence: 0,
    sinceEpochMs: null,
    reason: '',
  }, { source: 'standalone_full_refresh_failed' });
  assert.equal(controls.every((control) => control.disabled), false);
});

test('main renderer keeps controls locked through standalone recount takeover until current-text processing resolves', async () => {
  let applyStandalonePendingState = null;
  let currentTextProcessingActive = false;
  let standalonePending = false;
  const harness = await createRendererHarness({
    currentTextRuntimeOverrides: {
      configure(config) {
        applyStandalonePendingState = config.applyStandaloneFullRefreshPendingState;
      },
      applyCurrentTextProcessingState(state) {
        if (!state.active) return;
        applyStandalonePendingState({
          active: false,
          ownerSequence: 0,
          sinceEpochMs: null,
          reason: '',
        }, { source: 'standalone_full_refresh_taken_over:ipc_event' });
      },
    },
    statusUiOverrides: {
      applyCurrentTextProcessingState(state) {
        currentTextProcessingActive = state.active === true;
      },
      applyStandaloneFullRefreshPendingState(state) {
        standalonePending = state.active === true;
      },
      isCurrentTextAreaPendingActive() {
        return currentTextProcessingActive || standalonePending;
      },
    },
  });
  const controls = [
    harness.getElement('toggleModoPreciso'),
    harness.getElement('btnHelp'),
    harness.getElement('wpmInput'),
  ];
  const assertControlLock = (locked) => {
    assert.equal(controls.every((control) => control.disabled === locked), true);
  };

  applyStandalonePendingState({
    active: true,
    ownerSequence: 1,
    sinceEpochMs: 1,
    reason: 'mode toggle',
  }, { source: 'standalone_full_refresh_begin' });
  assertControlLock(true);

  harness.subscriptions.currentTextProcessingStateChanged({
    active: true,
    requestId: 1,
    sinceEpochMs: 1,
    source: 'test',
    action: 'takeover',
  });
  assert.equal(standalonePending, false);
  assert.equal(currentTextProcessingActive, true);
  assertControlLock(true);

  harness.subscriptions.currentTextProcessingStateChanged({
    active: false,
    requestId: 1,
    sinceEpochMs: null,
    source: '',
    action: '',
  });
  assert.equal(currentTextProcessingActive, false);
  assertControlLock(false);
});

for (const [requestMethod, target, diagnostic] of [
  ['requestTimeOnlyRefresh', 'resTime', 'Current-text processing follow-up after resolution failed:'],
  ['requestDerivedRefresh', 'resChars', 'Current-text standalone full refresh setup failed after settings change:'],
]) {
  for (const inactiveFirst of [true, false]) {
    test(`a failed ${requestMethod} handoff keeps Main interaction state accurate, inactive event first: ${inactiveFirst}`, async () => {
      const { createController } = require('../../../electron/current_text_processing_state_ipc');
      const resolutionSent = createDeferred();
      const response = createDeferred();
      const resolutions = [];
      const standaloneStates = [];
      const reports = [];
      let runtime;
      let statusState;
      const harness = await createRendererHarness({
        useRealCurrentTextRuntime: true,
        beforeMain(window) { runtime = window.CurrentTextRuntime; },
        electronMethodOverrides: {
          resolveCurrentTextProcessing(request) {
            resolutions.push({ ...request });
            resolutionSent.resolve(request);
            return response.promise;
          },
          reportRendererTerminalFailure(report) { reports.push(report); },
        },
        statusUiOverrides: {
          applyCurrentTextProcessingState(state) { statusState = state; },
          applyStandaloneFullRefreshPendingState(state) { standaloneStates.push(state.active); },
          isCurrentTextAreaPendingActive() {
            return statusState?.active === true || standaloneStates.at(-1) === true;
          },
        },
      });
      let inactiveState;
      const main = createController({
        onStateChanged(state) {
          if (state.active || inactiveFirst) harness.subscriptions.currentTextProcessingStateChanged(state);
          else inactiveState = state;
        },
      });
      const { requestId } = main.begin({ source: 'main', action: 'overwrite' });
      harness.subscriptions.currentTextUpdated({ text: 'one two three', requestId });
      const resolution = await resolutionSent.promise;
      assert.equal(harness.getElement('wpmInput').disabled, true);

      runtime[requestMethod]('settings change');
      const injectedError = new Error('follow-up presentation failed');
      const element = harness.getElement(target);
      const original = Object.getOwnPropertyDescriptor(element, 'textContent');
      Object.defineProperty(element, 'textContent', { set() { throw injectedError; } });
      try {
        response.resolve(main.resolve(resolution));
        await flushAsyncWork();
        if (!inactiveFirst) harness.subscriptions.currentTextProcessingStateChanged(inactiveState);
        await flushAsyncWork();
      } finally {
        Object.defineProperty(element, 'textContent', original);
      }

      assert.equal(main.isActive(), false);
      assert.equal(statusState.requestId, requestId);
      assert.equal(statusState.active, false);
      assert.equal(harness.getElement('wpmInput').disabled, false);
      assert.deepEqual(standaloneStates, requestMethod === 'requestDerivedRefresh' ? [true, false] : []);
      assert.deepEqual(resolutions, [{ requestId, ok: true }]);
      assert.deepEqual(reports, []);
      assert.equal(harness.errors.filter(([message, error]) => message === diagnostic && error === injectedError).length, 1);
    });
  }
}

test('main renderer disables Precise persistence when its bridge capability is absent or invalid', async () => {
  const unavailableCapabilityCases = [
    {
      name: 'absent',
      options: { absentElectronMethods: ['setModeConteo'] },
    },
    {
      name: 'non-function',
      options: { electronMethodOverrides: { setModeConteo: null } },
    },
  ];

  for (const { name, options } of unavailableCapabilityCases) {
    const harness = await createRendererHarness(options);
    const toggle = harness.getElement('toggleModoPreciso');

    assert.equal(toggle.checked, true, `${name} capability should preserve the established mode`);
    assert.equal(toggle.disabled, true, `${name} capability should disable persistence`);

    toggle.checked = false;
    toggle.dispatch('change');
    await flushAsyncWork();

    assert.equal(toggle.checked, true, `${name} capability should not admit a persistence attempt`);
    assert.equal(toggle.disabled, true, `${name} capability should remain disabled`);
    assert.deepEqual(harness.notifications, ['renderer.main.alerts.counting_mode_persistence_failed']);

    await harness.subscriptions.settingsChanged({ language: 'en', modeConteo: 'simple' });

    assert.equal(toggle.checked, false, `${name} capability should still reflect external settings`);
    assert.equal(toggle.disabled, true, `${name} capability should remain unavailable after settings changes`);
  }
});

test('main renderer keeps Precise persistence retryable after a present bridge invocation fails', async () => {
  let persistCalls = 0;
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async setModeConteo() {
        persistCalls += 1;
        throw new Error('disk full');
      },
    },
  });
  const toggle = harness.getElement('toggleModoPreciso');

  toggle.checked = false;
  toggle.dispatch('change');
  await flushAsyncWork();

  assert.equal(persistCalls, 1);
  assert.equal(toggle.checked, true);
  assert.equal(toggle.disabled, false);
  assert.deepEqual(harness.notifications, ['renderer.main.alerts.counting_mode_persistence_failed']);

  toggle.checked = false;
  toggle.dispatch('change');
  await flushAsyncWork();

  assert.equal(persistCalls, 2);
  assert.equal(toggle.checked, true);
  assert.equal(toggle.disabled, false);
  assert.deepEqual(harness.notifications, [
    'renderer.main.alerts.counting_mode_persistence_failed',
    'renderer.main.alerts.counting_mode_persistence_failed',
  ]);
});

test('main renderer wires unavailable Spoiler persistence as a disabled capability', async () => {
  const unavailableCapabilityCases = [
    {
      name: 'absent',
      options: { absentElectronMethods: ['setPreviewSpoilerEnabled'] },
    },
    {
      name: 'non-function',
      options: { electronMethodOverrides: { setPreviewSpoilerEnabled: null } },
    },
  ];

  for (const { name, options } of unavailableCapabilityCases) {
    const harness = await createRendererHarness(options);

    assert.equal(
      harness.selectorActions.onPreviewSpoilerEnabledChange,
      null,
      `${name} capability should be passed to the selector as unavailable`,
    );
  }
});

test('main renderer Spoiler persistence adapter rejects non-ok bridge results', async () => {
  let persistCalls = 0;
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async setPreviewSpoilerEnabled(enabled) {
        persistCalls += 1;
        return { ok: false, error: `cannot save ${enabled}` };
      },
    },
  });

  await assert.rejects(
    harness.selectorActions.onPreviewSpoilerEnabledChange(false),
    /setPreviewSpoilerEnabled failed/,
  );
  assert.equal(persistCalls, 1);
});

test('main renderer maps canonical language IDs through OCR locale metadata for both extraction flows', async () => {
  const ocrLocaleCalls = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async getSettings() {
        return { language: 'app-french-canada', modeConteo: 'preciso' };
      },
    },
    getOcrLocaleTag(languageId) {
      ocrLocaleCalls.push(languageId);
      assert.equal(languageId, 'app-french-canada');
      return 'fr';
    },
  });

  assert.equal(harness.getTextExtractionEntryConfig().getOcrLanguage(), 'fr');
  assert.equal(harness.getTextExtractionBatchFlowConfig().getOcrLanguage(), 'fr');
  assert.deepEqual(ocrLocaleCalls, ['app-french-canada', 'app-french-canada']);
});

test('main renderer wires Entry dropped-file resolution only through getPathForFile', async () => {
  const droppedFile = { path: 'C:\\legacy\\drop.txt' };
  let receivedFile = null;
  const validHarness = await createRendererHarness({
    electronMethodOverrides: {
      getPathForFile(file) {
        receivedFile = file;
        return '  C:\\current\\drop.txt  ';
      },
    },
  });
  const validResolver = validHarness.getTextExtractionEntryConfig().resolveDroppedFilePath;

  assert.equal(await validResolver(droppedFile), 'C:\\current\\drop.txt');
  assert.equal(receivedFile, droppedFile);

  const unresolvedCases = [
    {
      name: 'unavailable',
      options: { absentElectronMethods: ['getPathForFile'] },
      diagnostic: 'getPathForFile unavailable; dropped file path cannot be resolved.',
    },
    {
      name: 'throwing',
      options: {
        electronMethodOverrides: {
          getPathForFile() {
            throw new Error('bridge failure');
          },
        },
      },
      diagnostic: 'getPathForFile failed; dropped file path unresolved:',
    },
    {
      name: 'empty',
      options: { electronMethodOverrides: { getPathForFile() { return ''; } } },
      diagnostic: 'getPathForFile returned empty/invalid; dropped file path unresolved.',
    },
    {
      name: 'invalid',
      options: { electronMethodOverrides: { getPathForFile() { return {}; } } },
      diagnostic: 'getPathForFile returned empty/invalid; dropped file path unresolved.',
    },
  ];

  for (const { name, options, diagnostic } of unresolvedCases) {
    const harness = await createRendererHarness(options);
    const resolver = harness.getTextExtractionEntryConfig().resolveDroppedFilePath;

    assert.equal(await resolver(droppedFile), '', `${name} result should leave the file unresolved`);
    assert.ok(
      harness.warnings.some((args) => args.includes(diagnostic)),
      `${name} result should produce its resolver diagnostic`,
    );
    if (name === 'unavailable') {
      assert.equal(await resolver(droppedFile), '');
      assert.equal(
        harness.warnings.filter((args) => args.includes(diagnostic)).length,
        1,
        'per-file dropped-path resolution should deduplicate the same unavailable bridge diagnostic',
      );
    }
  }
});

test('main renderer reports non-hot optional bridge unavailability for each admitted action', async () => {
  const diagnostic = 'setCurrentText unavailable; clear-text action skipped.';
  const harness = await createRendererHarness({
    absentElectronMethods: ['setCurrentText'],
  });

  await harness.selectorActions.onClearText();
  await harness.selectorActions.onClearText();

  assert.equal(
    harness.warnings.filter((args) => args.includes(diagnostic)).length,
    2,
  );
});

test('batch integration resolver binds snapshot methods and reports each unavailable folder action', async () => {
  const diagnostic = 'openCurrentTextSnapshotsFolder failed (ignored): method unavailable.';
  const harness = await createRendererHarness({
    absentElectronMethods: ['openCurrentTextSnapshotsFolder'],
    electronMethodOverrides: {
      snapshotProviderMarker: 'main-preload-provider',
      saveCurrentTextSnapshot(payload) { return { marker: this.snapshotProviderMarker, payload }; },
    },
  });
  const resolve = harness.getTextExtractionBatchFlowConfig().getOptionalElectronMethod;
  const save = resolve('saveCurrentTextSnapshot', { unavailableMessage: 'snapshot unavailable' });
  const payload = { nonInteractive: true };
  const result = save(payload);
  assert.equal(result.marker, 'main-preload-provider');
  assert.equal(result.payload, payload);

  assert.equal(resolve('openCurrentTextSnapshotsFolder', { unavailableMessage: diagnostic }), null);
  assert.equal(resolve('openCurrentTextSnapshotsFolder', { unavailableMessage: diagnostic }), null);
  assert.equal(harness.warnings.filter((args) => args.includes(diagnostic)).length, 2);
});

test('OCR consumers use the renderer resolver contract and report every unavailable action', async () => {
  const harness = await createRendererHarness({
    absentElectronMethods: [
      'prepareTextExtractionOcrActivation',
      'launchTextExtractionOcrActivation',
      'disconnectTextExtractionOcr',
    ],
  });
  const productionResolver = harness.getTextExtractionEntryConfig().getOptionalElectronMethod;
  const resolutions = [];
  const notifications = [];
  const window = {
    getLogger: () => ({ debug() {}, info() {}, warn() {}, error() {} }),
    Notify: { alert(key) { notifications.push(key); } },
  };
  const context = vm.createContext({ window, console });
  for (const name of [
    'text_extraction_ocr_connection_flow',
    'text_extraction_ocr_activation',
    'text_extraction_ocr_activation_recovery',
    'text_extraction_ocr_disconnect',
  ]) {
    const filename = path.resolve(__dirname, '../../../public/js', `${name}.js`);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  const getOptionalElectronMethod = (name, options) => {
    resolutions.push({ name, keys: Object.keys(options), message: options.unavailableMessage });
    return productionResolver(name, options);
  };
  const connection = window.TextExtractionOcrConnectionFlow;
  connection.configure({ getOptionalElectronMethod });
  window.TextExtractionOcrActivation.configure({ ocrConnectionFlow: connection, canPresentDisclosure: () => true });
  window.TextExtractionOcrActivationRecovery.configure({ ocrConnectionFlow: connection });
  window.TextExtractionOcrDisconnect.configure({ getOptionalElectronMethod, ocrConnectionFlow: connection });

  const activation = await window.TextExtractionOcrActivation.startFromPreferencesMenu();
  assert.equal(activation.code, 'bridge_unavailable');
  const preparation = {
    ok: true,
    prepareFailed: true,
    error: { code: 'ocr_activation_required' },
    routeMetadata: { availableRoutes: ['ocr'] },
  };
  let retries = 0;
  const recovery = await window.TextExtractionOcrActivationRecovery.recoverAfterSetupFailure({
    preparation,
    retryPrepare: async () => { retries += 1; },
    getOptionalElectronMethod,
  });
  assert.equal(recovery.handled, false);
  assert.equal(recovery.preparation, preparation);
  assert.equal(retries, 0);
  await window.TextExtractionOcrDisconnect.startFromPreferencesMenu();
  await window.TextExtractionOcrDisconnect.startFromPreferencesMenu();

  const expected = [
    ['prepareTextExtractionOcrActivation', 'prepareTextExtractionOcrActivation unavailable; OCR activation flow cannot continue.'],
    ['launchTextExtractionOcrActivation', 'launchTextExtractionOcrActivation unavailable; OCR activation flow cannot continue.'],
    ['disconnectTextExtractionOcr', 'disconnectTextExtractionOcr unavailable; OCR disconnect action skipped.'],
  ];
  assert.deepEqual(resolutions.map(({ name }) => name), [
    expected[0][0], expected[1][0], expected[0][0], expected[1][0], expected[2][0], expected[2][0],
  ]);
  for (const [name, message] of expected) {
    const calls = resolutions.filter((entry) => entry.name === name);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((entry) => entry.message === message && entry.keys.length === 1 && entry.keys[0] === 'unavailableMessage'));
    assert.equal(harness.warnings.filter((args) => args[0] === message).length, 2);
  }
  assert.deepEqual(notifications, [
    'renderer.text_extraction.alerts.ocr.enable_failed',
    'renderer.text_extraction.alerts.ocr.disconnect_failed',
    'renderer.text_extraction.alerts.ocr.disconnect_failed',
  ]);
});

test('preset-created waits for a language transition and uses the saved mutation snapshot', async () => {
  const transition = createDeferred();
  const harness = await createRendererHarness({
    transitionWait: (language) => language === 'es' ? transition.promise : undefined,
  });
  const snapshot = { language: 'es', presetsByScope: { es: [{ name: 'Nueva', wpm: 300 }] } };
  const languageUpdate = harness.subscriptions.settingsChanged({ language: 'es' });
  await flushAsyncWork();
  const reconciliation = harness.subscriptions.presetCreated({
    preset: { name: 'Nueva', wpm: 300 },
    preferenceScopeId: 'es',
    settingsSnapshot: snapshot,
  });
  await flushAsyncWork();
  assert.equal(harness.getPresetCreatedCalls(), 0);

  transition.resolve();
  await languageUpdate;
  await reconciliation;
  assert.equal(harness.getPresetCreatedCalls(), 1);
  assert.equal(harness.presetCreatedCalls[0].settingsSnapshot, snapshot);
  assert.equal(harness.presetCreatedCalls[0].language, 'es');
});

test('preset-created does not select an old-language preset after a language change', async () => {
  const harness = await createRendererHarness();
  await harness.subscriptions.settingsChanged({ language: 'es' });
  await harness.subscriptions.presetCreated({
    preset: { name: 'Old', wpm: 300 },
    preferenceScopeId: 'en',
    settingsSnapshot: { language: 'en' },
  });
  assert.equal(harness.getPresetCreatedCalls(), 0);
});

for (const scenario of [
  { name: 'delete', method: 'requestDeletePreset', button: 'btnDeletePreset' },
  { name: 'restore', method: 'requestRestoreDefaults', button: 'btnResetDefaultPresets' },
]) {
  test(`preset ${scenario.name} waits for settings work and uses its saved snapshot`, async () => {
    const transition = createDeferred();
    const snapshot = { language: 'es', presetsByScope: { es: [] } };
    const harness = await createRendererHarness({
      presetValue: 'Selected',
      transitionWait: (language) => language === 'es' ? transition.promise : undefined,
      electronMethodOverrides: {
        [scenario.method]: async () => ({ ok: true, preferenceScopeId: 'es', settingsSnapshot: snapshot }),
      },
    });
    const languageUpdate = harness.subscriptions.settingsChanged({ language: 'es' });
    await flushAsyncWork();
    harness.getElement(scenario.button).dispatch('click');
    await flushAsyncWork();
    assert.equal(harness.presetLoadCalls.some((call) => call.settingsSnapshot === snapshot), false);

    transition.resolve();
    await languageUpdate;
    await flushAsyncWork();
    assert.equal(harness.presetLoadCalls.filter((call) => call.settingsSnapshot === snapshot).length, 1);
  });
}

test('Main reports explicit preset persistence after applying the effective selection', async () => {
  const events = [];
  let applySelection;
  const harness = await createRendererHarness({
    wpmControlsOverrides: { handlePresetSelectionChange: () => applySelection() },
    notifyOverrides: { toast(key, options) { events.push([key, options.duration]); } },
  });
  const { onChange } = harness.presetComboboxUpdates.find(({ options }) => options.onChange).options;
  for (const [failure, notice] of [
    ['restored', ['renderer.main.alerts.preset_selection_restored', 'short']],
    ['retained', ['renderer.main.alerts.preset_selection_persistence_failed', 'long']],
    [null, null],
  ]) {
    const result = createDeferred();
    applySelection = async () => {
      await result.promise;
      events.push('effective state applied');
      return { persistenceFailure: failure };
    };
    const change = onChange();
    assert.deepEqual(events, []);
    result.resolve();
    await change;
    assert.deepEqual(events.splice(0), notice ? ['effective state applied', notice] : ['effective state applied']);
  }
});

test('Main uses nonblocking preset admission notices and keeps the generic open-failure alert', async () => {
  for (const [button, methods, notice] of [
    ['btnNewPreset', { absentElectronMethods: ['openPresetModal'] }, { method: 'toast', key: 'renderer.presets.alerts.unavailable' }],
    ['btnEditPreset', {}, { method: 'toast', key: 'renderer.presets.alerts.not_found' }],
    ['btnNewPreset', { electronMethodOverrides: { async openPresetModal() { return { ok: false }; } } },
      { method: 'alert', key: 'renderer.presets.alerts.open_error' }],
  ]) {
    const harness = await createRendererHarness({ ...methods, presetValue: 'Missing preset' });
    harness.getElement(button).dispatch('click');
    await flushAsyncWork();
    assert.deepEqual(harness.notificationCalls, [notice]);
  }
});

test('Main uses a shared catalog denial notice, preserving cancellation and confirmed restore outcomes', async () => {
  let result;
  const harness = await createRendererHarness({
    presetValue: 'Selected',
    electronMethodOverrides: {
      async requestDeletePreset() { return result; },
      async requestRestoreDefaults() { return result; },
    },
  });
  for (const [button, failureNotice] of [
    ['btnDeletePreset', { method: 'toast', key: 'renderer.presets.alerts.delete_error' }],
    ['btnResetDefaultPresets', { method: 'alert', key: 'renderer.presets.alerts.restore_error' }],
  ]) {
    for (const [outcome, notice] of [
      [{ ok: false, code: 'CANCELLED' }, null],
      [{ ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' }, { method: 'toast', key: 'renderer.presets.alerts.catalog_operation_unavailable' }],
      [{ ok: false }, failureNotice],
      [{ ok: true, preferenceScopeId: 'en', settingsSnapshot: { language: 'en' } },
        button === 'btnResetDefaultPresets' ? { method: 'toast', key: 'renderer.presets.alerts.restore_success' } : null],
    ]) {
      result = outcome;
      harness.getElement(button).dispatch('click');
      await flushAsyncWork();
      assert.deepEqual(harness.notificationCalls.splice(0), notice ? [notice] : []);
    }
  }
});

test('settings language change dispatches its refresh before reporting catalog degradation', async () => {
  const events = [];
  let loads = 0;
  const harness = await createRendererHarness({
    wpmControlsOverrides: { async loadPresets() {
      loads += 1;
      return { catalogFailure: loads === 1 ? null : { kind: 'partial', scope: 'es', failedResources: ['general'] }, selectionOutcome: { wpmChanged: true } };
    } },
    currentTextRuntimeOverrides: { requestDerivedRefresh() { events.push('refresh'); } },
    notifyOverrides: { alert() { events.push('notice'); throw new Error('notice failed'); } },
  });
  events.length = 0;
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  assert.deepEqual(events, ['refresh', 'notice']);
  assert.deepEqual(harness.errors.map(([message]) => message), ['Default preset catalog failure notice failed:']);
});

for (const operation of ['created', 'delete', 'restore']) {
  test(`preset ${operation} dispatches the selection outcome before the catalog notice`, async () => {
    const events = [];
    const settingsSnapshot = { language: 'en' };
    let startup = true;
    const result = () => ({ catalogFailure: { kind: 'complete', scope: 'en', failedResources: ['catalog'] }, selectionOutcome: { wpmChanged: true } });
    const harness = await createRendererHarness({
      presetValue: 'Selected',
      wpmControlsOverrides: {
        async loadPresets() { if (startup) { startup = false; return { selectionOutcome: null }; } return result(); },
        async handlePresetCreated() { return result(); },
      },
      currentTextRuntimeOverrides: { requestTimeOnlyRefresh() { events.push('refresh'); } },
      notifyOverrides: {
        alert() { events.push('notice'); throw new Error('notice failed'); },
        toast(key) { events.push(key); },
      },
      electronMethodOverrides: {
        async requestDeletePreset() { return { ok: true, preferenceScopeId: 'en', settingsSnapshot }; },
        async requestRestoreDefaults() { return { ok: true, preferenceScopeId: 'en', settingsSnapshot }; },
      },
    });
    events.length = 0;
    if (operation === 'created') {
      await harness.subscriptions.presetCreated({ preset: { name: 'New' }, preferenceScopeId: 'en', settingsSnapshot });
    } else {
      harness.getElement(operation === 'delete' ? 'btnDeletePreset' : 'btnResetDefaultPresets').dispatch('click');
      await flushAsyncWork();
    }
    assert.deepEqual(events, operation === 'restore'
      ? ['refresh', 'notice', 'renderer.presets.alerts.restore_success']
      : ['refresh', 'notice']);
    assert.deepEqual(harness.errors.map(([message]) => message), ['Default preset catalog failure notice failed:']);
  });
}

test('main renderer applies independent settings after a recoverable language transition failure', async () => {
  const transitionFailure = new Error('Cannot prepare Spanish translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: false,
  };
  const harness = await createRendererHarness({
    transitionFailureLanguage: 'es',
    transitionFailure,
  });

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'simple' });

  assert.equal(harness.preciseLabel.textContent, 'Precise mode');
  assert.equal(harness.getElement('toggleModoPreciso').checked, false);
  assert.equal(harness.errors.length, 1);
});

test('main renderer applies independent settings and preset events after a terminal language failure', async () => {
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: true,
  };
  let failedLanguageAttempts = 0;
  let failureReports = 0;
  const harness = await createRendererHarness({
    transitionFailureLanguage: 'es',
    transitionFailure,
    transitionWait(language) { if (language === 'es') failedLanguageAttempts += 1; },
    electronMethodOverrides: { reportRendererTerminalFailure() { failureReports += 1; } },
  });

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'simple' });
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'simple' });
  await harness.subscriptions.settingsChanged({ language: 'en', modeConteo: 'simple' });
  await harness.subscriptions.presetCreated({
    preset: { name: 'Available after terminal failure', wpm: 300 },
    preferenceScopeId: 'en',
    settingsSnapshot: { language: 'en' },
  });

  assert.equal(harness.getElement('toggleModoPreciso').checked, false);
  assert.equal(harness.getPresetCreatedCalls(), 1);
  assert.equal(failedLanguageAttempts, 1);
  assert.equal(failureReports, 1);
});

test('main renderer retains brand-logo action admission after terminal i18n failure', async () => {
  let canAcceptBrandLinkAction = null;
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: true,
  };
  const harness = await createRendererHarness({
    mainLogoLinksOverride: {
      applyTranslations() {},
      bindBrandLinks(options) {
        canAcceptBrandLinkAction = options.canAcceptBrandLinkAction;
      },
    },
    transitionFailureLanguage: 'es',
    transitionFailure,
  });

  assert.equal(typeof canAcceptBrandLinkAction, 'function');
  assert.equal(canAcceptBrandLinkAction(), true);

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });

  assert.equal(canAcceptBrandLinkAction(), true);
});

for (const pending of [false, true]) {
  test(`READY synchronizes and schedules settlement before notices with initial processing ${pending ? 'active' : 'inactive'}`, async () => {
    const events = [];
    const harness = await createRendererHarness({
      deferStartupReady: true,
      statusUiOverrides: { isCurrentTextAreaPendingActive: () => pending },
      browserExtensionModalOverrides: { setInteractionLocked(locked) { events.push(['sync', locked]); } },
      startupSplashOverrides: { remove() { events.push(['splash']); } },
      requestAnimationFrameOverride() { events.push(['schedule']); },
      electronMethodOverrides: {
        async getCurrentTextProcessingState() {
          return { ok: true, state: { active: pending, requestId: pending ? 1 : 0, sinceEpochMs: null, source: 'main', action: 'initial_load' } };
        },
        sendStartupSplashRemoved() { events.push(['ack']); },
      },
      wpmControlsOverrides: {
        async loadPresets() {
          return { catalogFailure: { kind: 'partial', scope: 'en', failedResources: ['general'] }, selectionOutcome: null };
        },
      },
      notifyOverrides: {
        toast() { events.push(['spellcheck']); throw new Error('toast failure'); },
        alert() { events.push(['catalog']); throw new Error('alert failure'); },
      },
    });
    await flushAsyncWork();
    assert.deepEqual(harness.errors, []);
    harness.subscriptions.spellcheckAvailabilityFailed();
    events.length = 0;
    await harness.completeStartupReady();
    assert.deepEqual(events, [['sync', pending], ['splash'], ['ack'], ['schedule'], ['spellcheck'], ['catalog']]);
    assert.deepEqual(harness.errors.map(([message]) => message), [
      'Spellcheck availability notice failed:',
      'Default preset catalog failure notice failed:',
    ]);
  });
}

test('READY synchronization failure reports before splash removal and acknowledgment', async () => {
  const events = [];
  let failSync = false;
  const harness = await createRendererHarness({
    deferStartupReady: true,
    browserExtensionModalOverrides: { setInteractionLocked() { if (failSync) throw new Error('sync failed'); } },
    startupSplashOverrides: { remove() { events.push('splash'); } },
    electronMethodOverrides: {
      sendStartupSplashRemoved() { events.push('ack'); },
      reportRendererStartupFailure(payload) { events.push(payload.kind); },
    },
  });
  await flushAsyncWork();
  assert.deepEqual(harness.errors, []);
  failSync = true;
  await harness.completeStartupReady();
  assert.deepEqual(events, ['renderer-core-ready']);
  assert.deepEqual(harness.errors.map(([message]) => message), [
    'Error synchronizing interaction state during renderer READY:',
  ]);
});

test('required asynchronous preview initialization failure is reported', async () => {
  const reports = [];
  const previewError = new Error('preview failed');
  const harness = await createRendererHarness({
    deferStartupReady: true,
    expectStartupError: true,
    currentTextSelectorOverrides: { setPreviewSpoilerEnabled() { throw previewError; } },
    electronMethodOverrides: { reportRendererStartupFailure(payload) { reports.push(payload.kind); } },
  });
  await flushAsyncWork();
  assert.deepEqual(reports, ['required-initialization']);
  assert.deepEqual(harness.errors, [['Error initializing renderer:', previewError]]);
});

test('optional app configuration failure retains default startup behavior', async () => {
  const reports = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      async getAppConfig() { throw new Error('optional config unavailable'); },
      reportRendererStartupFailure(payload) { reports.push(payload.kind); },
    },
  });
  assert.deepEqual(reports, []);
  assert.equal(harness.getElement('startupSplash').removed, true);
  assert.ok(harness.warnings.some(([message]) => /getAppConfig failed/.test(message)));
});

test('unmarked startup language exception uses the required startup owner', async () => {
  const reports = [];
  const transitionError = new Error('unexpected transition failure');
  const harness = await createRendererHarness({
    deferStartupReady: true,
    expectStartupError: true,
    transitionFailureLanguage: 'en',
    transitionFailure: transitionError,
    electronMethodOverrides: { reportRendererStartupFailure(payload) { reports.push(payload.kind); } },
  });
  await flushAsyncWork();
  assert.deepEqual(reports, ['required-initialization']);
  assert.deepEqual(harness.errors, [['Error initializing renderer:', transitionError]]);
});

test('main renderer reports missing resource opener integration before READY', async () => {
  const reports = [];
  await createRendererHarness({
    missingResourceOpeners: true,
    expectEarlyStartupFailure: true,
    expectStartupError: true,
    electronMethodOverrides: { reportRendererStartupFailure(payload) { reports.push(payload.kind); } },
  });
  assert.deepEqual(reports, ['required-initialization']);
});

test('main renderer reports required logo integration failure before READY', async () => {
  const reports = [];
  const harness = await createRendererHarness({
    mainLogoLinksAvailable: false,
    expectEarlyStartupFailure: true,
    expectStartupError: true,
    electronMethodOverrides: { reportRendererStartupFailure(payload) { reports.push(payload.kind); } },
  });
  assert.deepEqual(reports, ['required-initialization']);
  assert.equal(harness.getElement('startupSplash').removed, false);
});

test('main renderer retains normal Runtime presentation and text ingestion after terminal i18n failure', async () => {
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = {
    hadEstablishedState: true,
    restorationFailed: true,
  };
  const harness = await createRendererHarness({
    transitionFailureLanguage: 'es',
    transitionFailure,
  });
  const processingStateCount = harness.statusUiCalls.processingModeStates.length;
  const currentTextStateCount = harness.statusUiCalls.currentTextProcessingStates.length;
  const runtimeStateCount = harness.currentTextRuntimeCalls.processingStates.length;
  const runtimeTextUpdateCount = harness.currentTextRuntimeCalls.textUpdates.length;

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  harness.subscriptions.textExtractionProcessingModeChanged({
    active: true,
    lockId: 42,
    sinceEpochMs: 4200,
  });
  harness.subscriptions.currentTextProcessingStateChanged({
    active: true,
    requestId: 42,
    sinceEpochMs: 4200,
  });
  harness.subscriptions.currentTextUpdated({
    text: 'authoritative terminal text',
    requestId: 42,
  });

  assert.equal(harness.currentTextRuntimeCalls.terminalPresentationUnavailableCount, 0);
  assert.equal(harness.statusUiCalls.processingModeStates.length, processingStateCount + 1);
  assert.equal(harness.statusUiCalls.currentTextProcessingStates.length, currentTextStateCount + 1);
  assert.equal(harness.currentTextRuntimeCalls.processingStates.length, runtimeStateCount + 1);
  assert.equal(harness.currentTextRuntimeCalls.textUpdates.length, runtimeTextUpdateCount + 1);
  assert.equal(harness.statusUiCalls.processingModeStates.at(-1).lockId, 42);
  assert.equal(harness.statusUiCalls.currentTextProcessingStates.at(-1).requestId, 42);
  assert.equal(harness.currentTextRuntimeCalls.processingStates.at(-1).state.requestId, 42);
  assert.equal(harness.currentTextRuntimeCalls.textUpdates.at(-1).payload.requestId, 42);
  assert.equal(harness.currentTextRuntimeCalls.textUpdates.at(-1).payload.text, 'authoritative terminal text');
});

test('main renderer admits brand-logo actions only after READY', async () => {
  let canAcceptBrandLinkAction = null;
  const harness = await createRendererHarness({
    deferStartupReady: true,
    mainLogoLinksOverride: {
      applyTranslations() {},
      bindBrandLinks(options) {
        canAcceptBrandLinkAction = options.canAcceptBrandLinkAction;
      },
    },
  });

  assert.equal(typeof canAcceptBrandLinkAction, 'function');
  assert.equal(canAcceptBrandLinkAction(), false);

  await harness.completeStartupReady();

  assert.equal(canAcceptBrandLinkAction(), true);
});

test('real logo action honors Main readiness and reports an admitted opening failure', async () => {
  const openedUrls = [];
  const harness = await createRendererHarness({
    deferStartupReady: true,
    useRealMainLogoLinks: true,
    electronMethodOverrides: {
      async openExternalUrl(url) {
        openedUrls.push(url);
        return { ok: false, reason: 'blocked' };
      },
    },
  });
  const logo = harness.getElement('devLogoLink');

  logo.dispatch('click');
  await flushAsyncWork();
  assert.deepEqual(openedUrls, []);
  assert.deepEqual(harness.notificationCalls, []);

  await harness.completeStartupReady();
  logo.dispatch('click');
  await flushAsyncWork();
  assert.deepEqual(openedUrls, ['https://totapp.org/']);
  assert.deepEqual(harness.notificationCalls, [{ key: 'renderer.info.external.blocked', method: 'toast' }]);
});

test('speed presets become visible with their localized accessible name after startup translation', async () => {
  const harness = await createRendererHarness();
  const ariaUpdate = harness.presetComboboxUpdates.find(
    (update) => Object.prototype.hasOwnProperty.call(update.options, 'ariaLabel')
  );

  assert.equal(ariaUpdate && ariaUpdate.hostHidden, true);
  assert.equal(harness.getElement('presets').hidden, false);
  assert.equal(
    ariaUpdate && ariaUpdate.options.ariaLabel,
    readRendererValue('en', 'renderer.main.aria.speed_presets')
  );
  assert.equal(ariaUpdate.options.noResultsLabel, readRendererValue('en', 'renderer.main.speed.no_presets'));
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  assert.equal(harness.presetComboboxUpdates.at(-1).options.noResultsLabel, readRendererValue('es', 'renderer.main.speed.no_presets'));
});

test('main renderer delegates language refresh to each feature-owned active custom prompt', async () => {
  const harness = await createRendererHarness();
  const before = harness.getActiveCustomPromptTranslationRefreshCounts();

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });

  const after = harness.getActiveCustomPromptTranslationRefreshCounts();
  assert.deepEqual(
    Object.fromEntries(Object.keys(before).map((owner) => [owner, after[owner] - before[owner]])),
    Object.fromEntries(Object.keys(before).map((owner) => [owner, 1]))
  );
  assert.equal(harness.errors.length, 0);
});

test('Main temporary locks retain the open Browser Extension modal', async () => {
  let processing = false;
  let terminationAdmitted = false;
  let terminationCommand = null;
  const focusCalls = [];
  const harness = await createRendererHarness({
    useRealBrowserExtensionModal: true,
    focusCalls,
    electronMethodOverrides: {
      onApplicationTerminationCommand(handler) { terminationCommand = handler; },
      respondToApplicationTermination() {},
    },
    textExtractionEntryOverrides: {
      admitTermination() { terminationAdmitted = true; },
      releaseTerminationAttempt() { terminationAdmitted = false; },
      isTerminationAdmitted() { return terminationAdmitted; },
    },
    statusUiOverrides: {
      isProcessingModeActive: () => processing,
      applyProcessingModeState(state) { processing = state.active; },
    },
  });
  const trigger = harness.getElement('browserExtensionLogoLink');
  const modal = harness.getElement('browserExtensionModal');
  trigger.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  const focusCount = focusCalls.length;

  harness.subscriptions.textExtractionProcessingModeChanged({ active: true });
  assert.equal(trigger.disabled, true);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(focusCalls.length, focusCount);
  harness.subscriptions.textExtractionProcessingModeChanged({ active: false });
  assert.equal(trigger.disabled, false);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(focusCalls.length, focusCount);

  await terminationCommand({ id: 1, command: 'admit' });
  assert.equal(trigger.disabled, true);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  await terminationCommand({ id: 2, command: 'release' });
  assert.equal(trigger.disabled, false);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(focusCalls.length, focusCount);

  harness.invokeMenuAction('guia_basica');
  assert.notEqual(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  assert.ok(harness.notifications.includes('renderer.main.alerts.modal_action_blocked'));
});

test('terminal Main translation failure leaves an open Browser Extension modal available', async () => {
  const transitionFailure = new Error('Cannot restore renderer translations');
  transitionFailure.rendererI18nTransition = { hadEstablishedState: true, restorationFailed: true };
  const harness = await createRendererHarness({
    useRealBrowserExtensionModal: true,
    transitionFailureLanguage: 'es',
    transitionFailure,
  });
  const trigger = harness.getElement('browserExtensionLogoLink');
  const modal = harness.getElement('browserExtensionModal');
  trigger.dispatch('click');
  assert.equal(modal.getAttribute('aria-hidden'), 'false');

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(trigger.disabled, false);
});

test('main renderer reports required Browser Extension configuration failure before READY', async () => {
  const reports = [];
  const harness = await createRendererHarness({
    browserExtensionModalOverrides: { configure() { throw new Error('configuration failed'); } },
    expectEarlyStartupFailure: true,
    expectStartupError: true,
    electronMethodOverrides: { reportRendererStartupFailure(payload) { reports.push(payload.kind); } },
  });
  assert.deepEqual(reports, ['required-initialization']);
  assert.equal(harness.getElement('startupSplash').removed, false);
});

test('open Info Modal refresh uses the effective document language and preserves modal state safely', async () => {
  const documentRequests = [];
  const harness = await createRendererHarness({
    async loadLocalizedDocument(_documentId, language) {
      documentRequests.push(language);
      if (language === 'es') {
        return {
          html: '<article>Fallback English instructions</article>',
          descriptor: { id: 'en', localeTag: 'en' },
        };
      }
      return {
        html: '<article>English instructions</article>',
        descriptor: { id: 'en', localeTag: 'en' },
      };
    },
  });

  harness.invokeMenuAction('instrucciones_completas');
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  const infoModal = harness.getElement('infoModal');
  const infoModalContent = harness.getElement('infoModalContent');
  const infoModalClose = harness.getElement('infoModalClose');
  assert.equal(infoModal.getAttribute('aria-hidden'), 'false');
  assert.equal(infoModalContent.getAttribute('lang'), 'en');

  harness.infoModalPanel.scrollTop = 37;
  harness.setInfoContentFocus();
  const focusBeforeRefresh = infoModalClose.focusCount;
  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  assert.deepEqual(documentRequests, ['en', 'es']);
  assert.equal(infoModal.getAttribute('aria-hidden'), 'false');
  assert.equal(infoModalContent.innerHTML, '<article>Fallback English instructions</article>');
  assert.equal(infoModalContent.getAttribute('lang'), 'en');
  assert.equal(infoModalContent.getAttribute('dir'), 'ltr');
  assert.equal(harness.infoModalPanel.scrollTop, 37);
  assert.equal(infoModalClose.focusCount, focusBeforeRefresh + 1);
  assert.equal(harness.errors.length, 0);
});

test('main renderer binds Info Modal once and enhances each completed render', async () => {
  const harness = await createRendererHarness({
    async loadLocalizedDocument(_documentId, language) {
      return {
        html: `<article><figure class="instrucciones-media"><img src="${language}.png"></figure></article>`,
        descriptor: { id: language, localeTag: language },
      };
    },
  });

  harness.invokeMenuAction('instrucciones_completas');
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  harness.getElement('infoModalClose').dispatch('click');
  harness.invokeMenuAction('instrucciones_completas');
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  const renderedContents = [
    '<article><figure class="instrucciones-media"><img src="en.png"></figure></article>',
    '<article><figure class="instrucciones-media"><img src="es.png"></figure></article>',
    '<article><figure class="instrucciones-media"><img src="es.png"></figure></article>',
  ];
  const infoModalLinkCalls = harness.getInfoModalLinkCalls();
  assert.deepEqual(infoModalLinkCalls.enhancedContents, renderedContents);
  assert.deepEqual(infoModalLinkCalls.boundContents, ['']);
  assert.equal(harness.errors.length, 0);
});

test('open Info Modal discards a stale localized-document refresh after a later language change', async () => {
  let resolveSpanishDocument;
  const harness = await createRendererHarness({
    async loadLocalizedDocument(_documentId, language) {
      if (language === 'es') {
        return new Promise((resolve) => {
          resolveSpanishDocument = resolve;
        });
      }
      return {
        html: `<article>${language} instructions</article>`,
        descriptor: { id: language, localeTag: language },
      };
    },
  });

  harness.invokeMenuAction('instrucciones_completas');
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  await flushAsyncWork();
  assert.equal(typeof resolveSpanishDocument, 'function');

  await harness.subscriptions.settingsChanged({ language: 'en', modeConteo: 'preciso' });
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();
  resolveSpanishDocument({
    html: '<article>stale Spanish instructions</article>',
    descriptor: { id: 'es', localeTag: 'es' },
  });
  for (let index = 0; index < 3; index += 1) await flushAsyncWork();

  const infoModalContent = harness.getElement('infoModalContent');
  assert.equal(infoModalContent.innerHTML, '<article>en instructions</article>');
  assert.equal(infoModalContent.getAttribute('lang'), 'en');
  assert.equal(harness.errors.length, 0);
});

test('main renderer delegates every supported Info menu action to the Info modal owner', async () => {
  const manualRequests = [];
  const harness = await createRendererHarness({
    async loadLocalizedDocument(_documentId, language) {
      manualRequests.push(language);
      return {
        html: `<article>${language} instructions</article>`,
        descriptor: { id: language, localeTag: language },
      };
    },
  });

  ['guia_basica', 'instrucciones_completas', 'faq', 'links_interes', 'acerca_de'].forEach((actionId) => {
    harness.invokeMenuAction(actionId);
  });
  for (let index = 0; index < 4; index += 1) await flushAsyncWork();

  assert.deepEqual(manualRequests, ['en', 'en', 'en', 'en']);
  assert.equal(harness.getElement('infoModal').getAttribute('aria-hidden'), 'false');
  assert.equal(harness.errors.length, 0);
});

test('main markup exposes precise-mode help only through the explicit description relationship', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');

  assert.match(
    markup,
    /id="toggleModoPreciso"[^>]*aria-describedby="preciseModeDescription"/
  );
  assert.doesNotMatch(markup, /id="toggleModoPreciso"[^>]*\stitle=/);
  assert.match(markup, /id="preciseModeDescription"\s+class="main-accessible-description"/);
});

test('main markup reaches primary controls before the fixed brand-link actions', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
  const bodyTag = '<body tabindex="-1">';
  const bodyStart = markup.indexOf(bodyTag);
  const bodyEnd = bodyStart + bodyTag.length;
  const appTitle = markup.indexOf('<h1 class="main-accessible-title">toT</h1>');
  const textExtractionAction = markup.indexOf('id="btnTextExtraction"');
  const textExtractionButtonStart = markup.lastIndexOf('<button', textExtractionAction);
  const browserExtensionLink = markup.indexOf('id="browserExtensionLogoLink"');

  assert.ok(bodyStart >= 0);
  assert.ok(appTitle > bodyStart);
  assert.ok(textExtractionAction > bodyStart);
  assert.ok(textExtractionButtonStart > bodyStart);
  assert.ok(browserExtensionLink > textExtractionAction);
  assert.match(markup, /<div\s+class="app-title"\s+aria-hidden="true"\s*>\s*<img\s+id="appLogo"[^>]*alt=""/);
  assert.doesNotMatch(
    markup.slice(bodyStart, textExtractionButtonStart),
    /<(?:a|button|input|select|textarea)\b/i
  );
  assert.doesNotMatch(markup.slice(bodyEnd, textExtractionButtonStart), /\btabindex\s*=/i);
});

test('main landmark contains primary controls while dialogs and branding remain outside', () => {
  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
  const doc = new DOMParser({
    onError(level, message) {
      if (level !== 'warning') console.error(message);
    },
  }).parseFromString(markup, 'text/html');
  const main = Array.from(doc.getElementsByTagName('main'))
    .find((element) => element.getAttribute('class') === 'app-container');
  const dialogs = Array.from(doc.getElementsByTagName('div'))
    .filter((element) => element.getAttribute('role') === 'dialog');
  const branding = Array.from(doc.getElementsByTagName('div'))
    .find((element) => element.getAttribute('class') === 'logo-container');
  assert.ok(main);
  assert.equal(main.parentNode.tagName, 'body');
  assert.equal(main.getElementsByTagName('h1')[0].textContent, 'toT');
  assert.ok(main.getElementsByTagName('section').length > 0);
  assert.equal(doc.getElementById('resTime').tagName, 'output');
  assert.equal(doc.getElementById('realWpmDisplay').parentNode.tagName, 'output');
  for (const id of ['resWords', 'resChars', 'resCharsNoSpace']) {
    const value = doc.getElementById(id);
    assert.equal(value.tagName, 'dd');
    assert.equal(doc.getElementById(`${id}Label`).tagName, 'dt');
    assert.equal(value.parentNode.parentNode.tagName, 'dl');
  }
  assert.ok(dialogs.length > 0);
  dialogs.forEach((dialog) => assert.equal(dialog.parentNode, main.parentNode));
  assert.equal(branding.parentNode, main.parentNode);
  dialogs.filter((dialog) => dialog.getAttribute('id') !== 'infoModal').forEach((dialog) => {
    const title = doc.getElementById(dialog.getAttribute('aria-labelledby'));
    assert.ok(title);
    assert.equal(title.tagName, 'h1');
    const panels = Array.from(dialog.getElementsByTagName('div'))
      .filter((element) => element.getAttribute('role') === 'document');
    assert.equal(panels.length, 0);
  });
  for (const [dialogId, descriptionId] of [
    ['textExtractionRouteModal', 'textExtractionRouteModalMessage'],
    ['textExtractionApplyModal', 'textExtractionApplyModalMessage'],
    ['snapshotSaveTagsModal', 'snapshotSaveTagsModalMessage'],
    ['snapshotTagManagerModal', 'snapshotTagManagerModalMessage'],
  ]) {
    const dialog = doc.getElementById(dialogId);
    assert.equal(dialog.getAttribute('aria-describedby'), descriptionId);
    assert.ok(Array.from(dialog.getElementsByTagName('p')).includes(doc.getElementById(descriptionId)));
  }
  const infoContent = doc.getElementById('infoModalContent');
  assert.equal(infoContent.getAttribute('role'), 'document');
  assert.notEqual(doc.getElementById('infoModalClose').parentNode, infoContent);
  assert.equal(infoContent.parentNode.hasAttribute('role'), false);
  assert.equal(doc.getElementById('textExtractionOcrActivationDisclosureModal')
    .getAttribute('aria-describedby'), 'textExtractionOcrActivationDisclosureIntro');
  ['readingTestEntryLanguageHeading', 'readingTestEntryTypeHeading', 'readingTestEntryDifficultyHeading']
    .forEach((id) => assert.equal(doc.getElementById(id).tagName, 'h2'));
});

test('Editor launch lifecycle exposes, retranslates, and clears real live-region status text', async () => {
  const harness = await createRendererHarness();
  const editorLoader = harness.getElement('editorLoader');
  const editorLoaderStatus = harness.getElement('editorLoaderStatus');

  await harness.selectorActions.onOpenEditor();
  assert.equal(editorLoaderStatus.textContent, 'Loading Text Editor...');
  assert.equal(editorLoader.classList.contains('visible'), true);
  assert.deepEqual(harness.pendingStates, [true]);

  await harness.subscriptions.settingsChanged({ language: 'es', modeConteo: 'preciso' });
  assert.equal(editorLoaderStatus.textContent, 'Cargando Editor de Texto...');

  harness.subscriptions.editorFirstShowState({ state: 'ready' });
  assert.equal(editorLoaderStatus.textContent, '');
  assert.equal(editorLoader.classList.contains('visible'), false);
  assert.deepEqual(harness.pendingStates, [true, false]);
  assert.equal(harness.errors.length, 0);

  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
  assert.match(markup, /id="editorLoader"[^>]*aria-live="polite"/);
  assert.match(markup, /id="editorLoaderStatus"\s+class="main-accessible-description"/);
});

test('main renderer installs live current-text updates after the authoritative snapshot and before core readiness', async () => {
  const harness = await createRendererHarness();

  assert.deepEqual(harness.currentTextRuntimeCalls.bootstrapStates, [{
    initialText: '',
    processingState: { active: false, requestId: 0, sinceEpochMs: null, source: '', action: '' },
  }]);
  assert.equal(harness.currentTextRuntimeCalls.currentTextSubscriptionArmedAtBootstrapSync, false);
  assert.equal(harness.currentTextRuntimeCalls.currentTextSubscriptionArmedAtRendererCoreReady, true);
  assert.equal(typeof harness.subscriptions.currentTextUpdated, 'function');
});

test('main renderer aborts bootstrap instead of synthesizing current-text or processing state after required-query failures', async (t) => {
  const canonicalProcessingState = {
    active: false,
    requestId: 0,
    sinceEpochMs: null,
    source: '',
    action: '',
  };
  const cases = [
    {
      name: 'getCurrentText is unavailable',
      electronMethodOverrides: { getCurrentText: undefined },
    },
    {
      name: 'getCurrentText rejects',
      electronMethodOverrides: {
        async getCurrentText() {
          throw new Error('current text unavailable');
        },
      },
    },
    {
      name: 'getCurrentText returns a non-string',
      electronMethodOverrides: {
        async getCurrentText() { return false; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns documented failure',
      expectedDiagnostic: 'getCurrentTextProcessingState failed: STATE_READ_FAILED',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: false, code: 'STATE_READ_FAILED' }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState rejects',
      expectedDiagnostic: 'current text processing state unavailable',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() {
          throw new Error('current text processing state unavailable');
        },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns a malformed envelope',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid result envelope',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return null; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns an array result',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid result envelope',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return []; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns an envelope without ok',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid result envelope',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return {}; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns an envelope with a non-boolean ok',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid result envelope',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: 'true' }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns a failed result without code',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid failed result',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: false }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns a failed result with an invalid code',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid failed result',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: false, code: 0 }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns a failed result with an empty code',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid failed result',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: false, code: '' }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns a successful result without state',
      expectedDiagnostic: 'getCurrentTextProcessingState returned an invalid successful result',
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() { return { ok: true }; },
      },
    },
    {
      name: 'getCurrentTextProcessingState returns an invalid state',
      currentTextRuntimeOverrides: {
        copyCurrentTextProcessingState() {
          throw new Error('processing state invalid');
        },
      },
      electronMethodOverrides: {
        async getCurrentText() { return 'authoritative text'; },
        async getCurrentTextProcessingState() {
          return { ok: true, state: canonicalProcessingState };
        },
      },
    },
  ];

  for (const testCase of cases) {
    await t.test(testCase.name, async () => {
      const startupFailureReports = [];
      const harness = await createRendererHarness({
        ...testCase,
        electronMethodOverrides: {
          ...testCase.electronMethodOverrides,
          reportRendererStartupFailure(payload) {
            startupFailureReports.push(payload);
          },
        },
        expectStartupError: true,
      });

      assert.equal(harness.currentTextRuntimeCalls.bootstrapStates.length, 0);
      assert.equal(harness.errors.length > 0, true);
      assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['required-initialization']);
      if (testCase.expectedDiagnostic) {
        assert.equal(harness.errors[0][1].message, testCase.expectedDiagnostic);
      }
    });
  }
});

test('main renderer reports a core READY send failure when the startup reporter remains usable', async () => {
  const startupFailureReports = [];
  const harness = await createRendererHarness({
    electronMethodOverrides: {
      sendStartupRendererCoreReady() {
        throw new Error('core READY transport failed');
      },
      reportRendererStartupFailure(payload) {
        startupFailureReports.push(payload);
      },
    },
    expectStartupError: true,
  });

  assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['renderer-core-ready']);
  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.equal(harness.errors[0][1].message, '[renderer] sendStartupRendererCoreReady failed; cannot complete renderer READY handshake: Error: core READY transport failed');
});

test('main renderer does not claim a core READY failure was reported when its reporter is unavailable', async () => {
  let closes = 0;
  const harness = await createRendererHarness({
    beforeMain(window) { window.close = () => { closes += 1; }; },
    electronMethodOverrides: {
      sendStartupRendererCoreReady() {
        throw new Error('core READY transport failed');
      },
      reportRendererStartupFailure: undefined,
    },
    expectStartupError: true,
  });

  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.equal(harness.errors.some((entry) => entry[0] === 'Required renderer startup failure could not be reported: reporter unavailable.'), true);
  assert.equal(closes, 1);
});

test('main renderer diagnoses a failed later startup report with its scoped logger and closes locally', async () => {
  const reportFailure = new Error('startup report failed');
  let closes = 0;
  const harness = await createRendererHarness({
    beforeMain(window) { window.close = () => { closes += 1; }; },
    electronMethodOverrides: {
      sendStartupRendererCoreReady() { throw new Error('core READY transport failed'); },
      reportRendererStartupFailure() { throw reportFailure; },
    },
    expectStartupError: true,
  });

  const diagnostic = harness.errors.find((entry) => entry[0] === 'Required renderer startup failure could not be reported:');
  assert.equal(diagnostic[1].failureKind, 'renderer-core-ready');
  assert.match(diagnostic[1].error.message, /core READY transport failed/);
  assert.equal(diagnostic[2], reportFailure);
  assert.equal(closes, 1);
});

test('main renderer reports a startup-splash removal failure before acknowledgment', async () => {
  const startupFailureReports = [];
  const harness = await createRendererHarness({
    deferStartupReady: true,
    startupSplashOverrides: {
      remove() {
        throw new Error('splash removal failed');
      },
    },
    electronMethodOverrides: {
      reportRendererStartupFailure(payload) {
        startupFailureReports.push(payload);
      },
    },
  });

  await harness.completeStartupReady();

  assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['splash-removal']);
  assert.equal(harness.getElement('startupSplash').removed, false);
  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.errors[0][1].message, 'splash removal failed');
});

test('main renderer reports a startup-splash acknowledgment send failure without presenting deferred notices', async () => {
  const startupFailureReports = [];
  const harness = await createRendererHarness({
    deferStartupReady: true,
    electronMethodOverrides: {
      sendStartupSplashRemoved() {
        throw new Error('splash acknowledgment transport failed');
      },
      reportRendererStartupFailure(payload) {
        startupFailureReports.push(payload);
      },
    },
  });

  await harness.completeStartupReady();

  assert.deepEqual(startupFailureReports.map((payload) => payload.kind), ['splash-removed-send']);
  assert.equal(harness.getElement('startupSplash').removed, true);
  assert.deepEqual(harness.notifications, []);
  assert.equal(harness.errors[0][1].message, '[renderer] sendStartupSplashRemoved failed; cannot complete renderer READY handshake: Error: splash acknowledgment transport failed');
});

test('clipboard truncation uses a long toast after successful overwrite and append', async () => {
  for (const action of ['onOverwriteClipboard', 'onAppendClipboard']) {
    for (const truncated of [true, false]) {
      const toastCalls = [];
      const harness = await createRendererHarness({
        electronMethodOverrides: { async readClipboard() { return { ok: true, text: 'clipboard text' }; } },
        textApplyResult: { ok: true, truncated },
        notifyOverrides: { toast: (key, options) => toastCalls.push({ key, options }) },
      });
      await harness.selectorActions[action]();
      assert.equal(harness.textApplyCalls.length, 1);
      assert.equal(harness.textApplyCalls[0].mode, action === 'onOverwriteClipboard' ? 'overwrite' : 'append');
      assert.deepEqual(JSON.parse(JSON.stringify(toastCalls)), truncated ? [{
        key: 'renderer.main.alerts.apply_truncated', options: { duration: 'long' },
      }] : []);
      assert.deepEqual(harness.notificationCalls, []);
    }
  }
});

test('main renderer accepts clipboard text only from an explicit successful envelope', async () => {
  const malformedHarness = await createRendererHarness({
    electronMethodOverrides: {
      async readClipboard() { return { ok: null, text: '' }; },
    },
  });

  await malformedHarness.selectorActions.onOverwriteClipboard();
  assert.equal(malformedHarness.textApplyCalls.length, 0);
  assert.deepEqual(malformedHarness.notifications, ['renderer.main.alerts.overwrite_clipboard_error']);
  assert.equal(malformedHarness.errors.length, 1);

  const canonicalHarness = await createRendererHarness({
    electronMethodOverrides: {
      async readClipboard() { return { ok: true, text: 'clipboard text' }; },
    },
  });

  await canonicalHarness.selectorActions.onOverwriteClipboard();
  assert.equal(canonicalHarness.textApplyCalls.length, 1);
  assert.equal(canonicalHarness.textApplyCalls[0].textToApply, 'clipboard text');
  assert.deepEqual(canonicalHarness.notifications, []);
  assert.equal(canonicalHarness.errors.length, 0);
});

test('clipboard apply respects a processing lock acquired during the read', async () => {
  const pendingRead = Promise.withResolvers();
  const notices = [];
  let locked = false;
  const harness = await createRendererHarness({
    electronMethodOverrides: { readClipboard: () => pendingRead.promise },
    statusUiOverrides: { isProcessingModeActive: () => locked },
    notifyOverrides: { toast(key) { notices.push(key); } },
  });

  const action = harness.selectorActions.onOverwriteClipboard();
  locked = true;
  pendingRead.resolve({ ok: true, text: 'clipboard text' });
  await action;

  assert.deepEqual(harness.textApplyCalls, []);
  assert.deepEqual(notices, ['renderer.text_extraction.alerts.processing_locked']);
});

test('processing lock rejects menu actions and explains the current cause in one long toast', async () => {
  for (const [cause, key] of [
    ['isProcessingModeActive', 'renderer.text_extraction.alerts.processing_locked'],
    ['isStandaloneFullRefreshPendingActive', 'renderer.main.alerts.current_text_recount_locked'],
    ['isCurrentTextAreaPendingActive', 'renderer.main.alerts.current_text_processing_locked'],
    ['isAbortFinalizationActive', 'renderer.text_extraction.alerts.cancellation_pending_locked'],
  ]) {
    let locked = false;
    const notices = [];
    const harness = await createRendererHarness({
      statusUiOverrides: {
        [cause]: () => locked,
        ...(cause === 'isStandaloneFullRefreshPendingActive' ? { isCurrentTextAreaPendingActive: () => locked } : {}),
      },
      notifyOverrides: { toast(key, options) { notices.push([key, options?.duration]); } },
    });
    locked = true;
    harness.invokeMenuAction('__menu_processing_lock_notice__');
    harness.invokeMenuAction('diseno_skins');
    assert.deepEqual(notices, [[key, 'long']]);
    assert.deepEqual(harness.notificationCalls, []);
  }
});

test('preset folder feedback distinguishes an absent method, a failed open and a lost reply', async () => {
  for (const [method, key] of [
    [null, 'open_folder_unsupported'],
    [async () => ({ ok: false, error: 'shell failed' }), 'open_default_folder_failed'],
    [async () => { throw new Error('lost reply'); }, 'open_folder_error'],
    [async () => ({ ok: true }), null],
  ]) {
    const notices = [];
    const harness = await createRendererHarness({
      electronMethodOverrides: { openDefaultPresetsFolder: method },
      notifyOverrides: {
        toast(key, options) {
          notices.push([key, options?.duration]);
          throw new Error('notice failed');
        },
      },
    });
    harness.invokeMenuAction('presets_por_defecto');
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(notices, key ? [['renderer.presets.alerts.' + key, 'long']] : []);
    assert.deepEqual(harness.notificationCalls, []);
    if (key) assert.ok(harness.errors.some(([message]) => /folder notice failed/.test(message)));
  }
});

test('clipboard limit feedback and presentation failure do not change the application outcome', async () => {
  for (const [action, result, expected] of [
    ['onOverwriteClipboard', { ok: false, code: 'PAYLOAD_TOO_LARGE' }, ['renderer.main.alerts.apply_too_large', 'long']],
    ['onAppendClipboard', { ok: false, code: 'TEXT_LIMIT' }, ['renderer.main.alerts.append_text_limit', 'short']],
    ['onAppendClipboard', { ok: true, truncated: true }, ['renderer.main.alerts.apply_truncated', 'long']],
  ]) {
    const notices = [];
    const harness = await createRendererHarness({
      electronMethodOverrides: { async readClipboard() { return { ok: true, text: 'clipboard text' }; } },
      textApplyResult: result,
      notifyOverrides: {
        toast(key, { duration }) {
          notices.push([key, duration]);
          throw new Error('notice failed');
        },
      },
    });
    await harness.selectorActions[action]();
    assert.deepEqual(notices, [expected]);
    assert.equal(harness.textApplyCalls.length, 1);
    assert.deepEqual(harness.notificationCalls, []);
    assert.ok(harness.errors.some(([message]) => /application notice failed/.test(message)));
  }
});

test('extraction abort presents acceptance after the pending state and preserves silent NOT_ACTIVE reconciliation', async () => {
  const accepted = { ok: true, state: { active: true } };
  const notActive = { ok: false, code: 'NOT_ACTIVE', state: { active: false } };
  for (const [result, terminating, expected] of [
    [accepted, false, [['renderer.text_extraction.alerts.cancellation_requested', 'short']]],
    [accepted, true, []],
    [notActive, false, []],
    [{ ok: false, code: 'ABORT_FAILED' }, false, [['renderer.text_extraction.alerts.abort_error', 'alert']]],
  ]) {
    let pending = false;
    const notices = [];
    const importedState = [];
    const harness = await createRendererHarness({
      electronMethodOverrides: { requestTextExtractionAbort: async () => result },
      statusUiOverrides: {
        beginAbortFinalization() { pending = true; },
        applyProcessingModeState(state, options) {
          if (options?.source?.startsWith('abort_')) importedState.push(state);
        },
      },
      textExtractionEntryOverrides: { isTerminationAttempt: () => terminating },
      notifyOverrides: {
        toast(key, { duration = 'short' } = {}) {
          assert.equal(pending, true);
          notices.push([key, duration]);
        },
        alert(key) { notices.push([key, 'alert']); },
      },
    });
    await harness.selectorActions.onTextExtractionAbort();
    assert.equal(pending, result.ok);
    assert.deepEqual(notices, expected);
    assert.deepEqual(importedState, result.state ? [result.state] : []);
  }
});

test('Main distinguishes task selection limits and failures from cancelled or successful opening', async () => {
  for (const [method, key, modality] of [
    [null, 'task_unavailable', 'long'],
    [async () => ({ ok: false, code: 'ROWS_TOO_MANY' }), 'task_file_row_limit', 'long'],
    [async () => ({ ok: false, code: 'PATH_OUTSIDE_TASKS' }), 'task_path_outside', 'long'],
    [async () => ({ ok: false, code: 'INVALID_SCHEMA' }), 'task_invalid_file', 'long'],
    [async () => ({ ok: false, code: 'CANCELLED' }), null, null],
    [async () => ({ ok: true }), null, null],
    [async () => { throw new Error('reply lost'); }, 'task_load_error', 'alert'],
  ]) {
    const notices = [];
    const harness = await createRendererHarness({
      electronMethodOverrides: { openTaskEditor: method },
      notifyOverrides: {
        toast(notice, { duration }) { notices.push([notice, duration]); },
        alert(notice) { notices.push([notice, 'alert']); },
      },
    });
    await harness.selectorActions.onLoadTask();
    assert.deepEqual(notices, key ? [[`renderer.tasks.alerts.${key}`, modality]] : []);
  }
});
