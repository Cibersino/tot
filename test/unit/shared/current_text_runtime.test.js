'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {
  createReadingDurationUtils,
} = require('../../../public/js/lib/reading_duration_core');
const {
  createStopwatchTimeUtils,
} = require('../../../public/js/lib/stopwatch_time_core');

function createClassList() {
  const values = new Set();
  return {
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
    contains(name) {
      return values.has(name);
    },
  };
}

function createElement(id) {
  const attributes = {};
  return {
    id,
    textContent: '',
    attributes,
    classList: createClassList(),
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
  };
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushAsyncWork() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setImmediate(resolve));
  await Promise.resolve();
}

function createHarness({
  readingDurationUtils = createReadingDurationUtils(),
  resolveCurrentTextProcessing = async () => ({ ok: true }),
  alert = () => {},
} = {}) {
  const warnings = [];
  const errors = [];
  const previewCalls = [];
  const resolveCalls = [];
  const countCalls = [];
  const standalonePendingCalls = [];
  let separatorError = null;
  const terminalReports = [];
  let unavailableError = null;
  let countError = null;
  const separatorLanguageIds = [];
  let separatorCalls = 0;
  const elements = {
    resChars: createElement('resChars'),
    resCharsNoSpace: createElement('resCharsNoSpace'),
    resWords: createElement('resWords'),
    resCharsLabel: createElement('resCharsLabel'),
    resCharsNoSpaceLabel: createElement('resCharsNoSpaceLabel'),
    resWordsLabel: createElement('resWordsLabel'),
    resTime: createElement('resTime'),
    selectorSection: createElement('selectorSection'),
    resultsSection: createElement('resultsSection'),
    preview: createElement('textPreview'),
  };

  let emptyPreviewText = '(empty:es)';
  let wpm = 200;
  let countContext = {
    modoConteo: 'simple',
    idioma: 'es',
  };
  let defaultCountLocaleTag = 'es-419';
  let defaultCountLocaleRequests = 0;
  let languageId = 'es';
  let settingsCache = {
    numberFormattingByScope: {
      es: { separadorMiles: '.', separadorDecimal: ',' },
      en: { separadorMiles: ',', separadorDecimal: '.' },
    },
  };
  let baseReadingDuration = null;
  const stopwatchTimeUtils = createStopwatchTimeUtils();

  const sandbox = {
    window: {
      getLogger() {
        return {
          debug() {},
          info() {},
          warn(...args) {
            warnings.push(args);
          },
          warnOnce(...args) {
            warnings.push(args);
          },
          error(...args) {
            errors.push(args);
          },
        };
      },
      CountUtils: {
        contarTexto(text, options) {
          const normalizedText = String(text || '');
          countCalls.push({
            text: normalizedText,
            options,
          });
          return {
            conEspacios: normalizedText.length,
            sinEspacios: normalizedText.replace(/\s/g, '').length,
            palabras: normalizedText.trim() ? normalizedText.trim().split(/\s+/).length : 0,
          };
        },
      },
      Notify: { alert },
      FormatUtils: {
        obtenerSeparadoresDeNumeros(requestedLanguageId, settings) {
          separatorCalls += 1;
          separatorLanguageIds.push(requestedLanguageId);
          if (separatorError) {
            const error = separatorError;
            separatorError = null;
            throw error;
          }
          const preferenceScopeIds = {
            es: 'es',
            en: 'en',
            'app-french-canada': 'fr',
          };
          const preferenceScopeId = preferenceScopeIds[requestedLanguageId];
          const entry = settings && settings.numberFormattingByScope && preferenceScopeId
            ? settings.numberFormattingByScope[preferenceScopeId]
            : null;
          return {
            separadorMiles: entry && entry.separadorMiles ? entry.separadorMiles : '.',
            separadorDecimal: entry && entry.separadorDecimal ? entry.separadorDecimal : ',',
          };
        },
        formatearNumero(value, separadorMiles, separadorDecimal) {
          return `${value}[${separadorMiles}${separadorDecimal}]`;
        },
      },
      ReadingDurationUtils: readingDurationUtils,
      StopwatchTimeCore: {
        createStopwatchTimeUtils() {
          return stopwatchTimeUtils;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          if (key === 'renderer.main.selector_empty') return emptyPreviewText;
          if (key === 'renderer.main.results.time_label') return 'Time';
          if (key === 'renderer.main.results.value_pending') return '[pending]';
          if (key === 'renderer.main.results.value_unavailable') {
            if (unavailableError) throw unavailableError;
            return '[unavailable]';
          }
          return key;
        },
        msgRenderer(key, params = {}) {
          return `${key}:${params.n}`;
        },
        renderLocalizedLabelWithInvariantValue(el, { labelText, valueText }) {
          el.textContent = `${labelText}|${valueText}`;
        },
      },
    },
    document: {
      getElementById(id) {
        return elements[id] || null;
      },
      querySelector(selector) {
        if (selector === '.selector-text') return elements.selectorSection;
        if (selector === '.results') return elements.resultsSection;
        return null;
      },
    },
    console,
    performance,
    setTimeout,
    clearTimeout,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/current_text_runtime.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/current_text_runtime.js' });

  const api = sandbox.window.CurrentTextRuntime;
  api.configure({
    onCountChanged() {},
    reportTerminalPresentationFailure() { terminalReports.push('current-text-presentation'); },
    currentTextSelectorSection: {
      renderPreview(text, { emptyText } = {}) {
        previewCalls.push({
          text,
          emptyText,
        });
        elements.preview.textContent = text || emptyText || '';
      },
    },
    resultsTimeMultiplier: {
      clearBaseReadingDuration() {
        baseReadingDuration = null;
      },
      setBaseReadingDuration(value) {
        baseReadingDuration = value;
      },
    },
    countText(text, options) {
      const normalizedText = String(text || '');
      countCalls.push({ text: normalizedText, options });
      if (countError) throw countError;
      return {
        conEspacios: normalizedText.length,
        sinEspacios: normalizedText.replace(/\s/g, '').length,
        palabras: normalizedText.trim() ? normalizedText.trim().split(/\s+/).length : 0,
      };
    },
    getCountContext() {
      return countContext;
    },
    getDefaultCountLocaleTag() {
      defaultCountLocaleRequests += 1;
      return defaultCountLocaleTag;
    },
    getLanguageId() {
      return languageId;
    },
    getSettingsCache() {
      return settingsCache;
    },
    getWpm() {
      return wpm;
    },
    async resolveCurrentTextProcessing(payload) {
      resolveCalls.push({ ...payload });
      return resolveCurrentTextProcessing(payload);
    },
    applyStandaloneFullRefreshPendingState(state, context = {}) {
      standalonePendingCalls.push({
        state: { ...state },
        context: { ...context },
      });
    },
  });

  return {
    api,
    countCalls,
    elements,
    errors,
    previewCalls,
    resolveCalls,
    warnings,
    get baseReadingDuration() {
      return baseReadingDuration;
    },
    readingDurationUtils,
    get separatorCalls() {
      return separatorCalls;
    },
    get separatorLanguageIds() {
      return separatorLanguageIds.slice();
    },
    get defaultCountLocaleRequests() {
      return defaultCountLocaleRequests;
    },
    standalonePendingCalls,
    terminalReports,
    failUnavailablePresentation(error) { unavailableError = error; },
    failCounting(error) { countError = error; },
    setCountContext(nextContext) {
      countContext = { ...countContext, ...nextContext };
    },
    setDefaultCountLocaleTag(nextLocaleTag) {
      defaultCountLocaleTag = nextLocaleTag;
    },
    setLanguageId(nextLanguageId) {
      languageId = nextLanguageId;
    },
    setEmptyPreviewText(nextText) {
      emptyPreviewText = String(nextText);
    },
    setSettingsCache(nextSettingsCache) {
      settingsCache = nextSettingsCache;
    },
    setWpm(nextWpm) {
      wpm = nextWpm;
    },
    failNextSeparatorLookup(error) { separatorError = error; },
  };
}

test('current-text display formatting resolves its preference scope from the application ID', async () => {
  const harness = createHarness();
  harness.setLanguageId('app-french-canada');
  harness.setCountContext({
    modoConteo: 'preciso',
    idioma: 'fr-CA',
  });
  harness.setSettingsCache({
    numberFormattingByScope: {
      fr: { separadorMiles: ' ', separadorDecimal: ',' },
    },
  });

  harness.api.handleCurrentTextUpdated({ text: 'un deux' });
  await flushAsyncWork();

  const countOptions = harness.countCalls.at(-1).options;
  assert.equal(countOptions.modoConteo, 'preciso');
  assert.equal(countOptions.idioma, 'fr-CA');
  assert.deepEqual(harness.separatorLanguageIds, ['app-french-canada']);
  assert.equal(harness.elements.resWords.textContent, '2[ ,]');
  assert.equal(harness.elements.resWordsLabel.textContent, 'renderer.main.results.words');
});

test('current-text Precise counting resolves a missing locale from its graph-owned default provider', async () => {
  const harness = createHarness();
  harness.setDefaultCountLocaleTag('es-419');
  harness.setCountContext({
    modoConteo: 'preciso',
    idioma: '',
  });

  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();

  assert.equal(harness.countCalls.at(-1).options.modoConteo, 'preciso');
  assert.equal(harness.countCalls.at(-1).options.idioma, 'es-419');
  assert.equal(harness.defaultCountLocaleRequests, 1);
});

test('current-text Simple counting does not resolve a locale when its count context omits one', async () => {
  const harness = createHarness();
  harness.setCountContext({
    modoConteo: 'simple',
    idioma: '',
  });

  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();

  assert.equal(harness.countCalls.at(-1).options.modoConteo, 'simple');
  assert.equal(Object.hasOwn(harness.countCalls.at(-1).options, 'idioma'), false);
  assert.equal(harness.defaultCountLocaleRequests, 0);
});

test('standalone full refresh enters pending before deferred recount starts and settles afterward', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();
  const countCallsBeforeRefresh = harness.countCalls.length;
  harness.api.requestDerivedRefresh('mode toggle');

  assert.equal(harness.countCalls.length, countCallsBeforeRefresh);
  assert.equal(harness.standalonePendingCalls.length, 1);
  assert.equal(harness.standalonePendingCalls[0].state.active, true);
  assert.equal(
    harness.elements.resChars.textContent,
    '[pending]'
  );
  assert.equal(
    harness.elements.selectorSection.classList.contains('current-text-status--pending'),
    true
  );
  assert.equal(harness.elements.selectorSection.getAttribute('aria-busy'), 'true');

  await flushAsyncWork();

  assert.equal(harness.countCalls.length, countCallsBeforeRefresh + 1);
  assert.equal(harness.standalonePendingCalls.at(-1).state.active, false);
  assert.equal(
    harness.elements.selectorSection.classList.contains('current-text-status--pending'),
    false
  );
  assert.equal(harness.elements.selectorSection.getAttribute('aria-busy'), 'false');
});

test('a scheduled standalone recount includes display settings and WPM changed before counting starts', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();

  harness.api.requestDerivedRefresh('mode toggle');
  harness.setSettingsCache({
    numberFormattingByScope: {
      es: { separadorMiles: ' ', separadorDecimal: ';' },
      en: { separadorMiles: ',', separadorDecimal: '.' },
    },
  });
  harness.api.requestStatsDisplayRefresh('formatting change');
  harness.setWpm(60);
  harness.api.requestTimeOnlyRefresh('WPM change');

  assert.equal(harness.countCalls.length, 1);
  assert.equal(
    harness.elements.resChars.textContent,
    '[pending]'
  );

  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 2);
  assert.equal(harness.elements.resChars.textContent, '12[ ;]');
  assert.equal(harness.elements.resTime.textContent, 'Time|0h 0m 3s');
});

test('standalone full refresh failure clears pending and leaves degraded values visible', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();
  harness.failNextSeparatorLookup(new Error('separator failure'));
  harness.api.requestDerivedRefresh('mode toggle');

  await flushAsyncWork();

  assert.equal(harness.standalonePendingCalls.at(-1).state.active, false);
  assert.equal(
    harness.elements.selectorSection.classList.contains('current-text-status--pending'),
    false
  );
  assert.equal(
    harness.elements.selectorSection.classList.contains('current-text-status--degraded'),
    true
  );
  assert.equal(
    harness.elements.resChars.textContent,
    '[unavailable]'
  );
  assert.equal(harness.errors.length > 0, true);

  harness.api.requestDerivedRefresh('retry with current settings');
  await flushAsyncWork();

  assert.equal(harness.standalonePendingCalls.at(-1).state.active, false);
  assert.equal(harness.elements.resChars.textContent, '12[.,]');
});

test('replacing a scheduled standalone recount before its timer runs releases only the replacement', async () => {
  const harness = createHarness();
  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();

  harness.api.requestDerivedRefresh('first mode toggle');
  const firstState = harness.standalonePendingCalls.at(-1).state;
  harness.setCountContext({ modoConteo: 'preciso', idioma: 'es-419' });
  harness.api.requestDerivedRefresh('second mode toggle');
  const replacementState = harness.standalonePendingCalls.at(-1).state;

  assert.equal(replacementState.active, true);
  assert.ok(replacementState.ownerSequence > firstState.ownerSequence);
  assert.equal(harness.elements.resChars.textContent, '[pending]');

  await flushAsyncWork();

  assert.equal(harness.standalonePendingCalls.at(-1).state.active, false);
  assert.equal(harness.standalonePendingCalls.filter(({ state }) => !state.active).length, 1);
  assert.deepEqual(harness.countCalls.map(({ options }) => options.modoConteo), ['simple', 'preciso']);
});

test('current-text processing takeover releases standalone full-refresh pending state', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();
  harness.api.requestDerivedRefresh('mode toggle');
  assert.equal(harness.standalonePendingCalls.at(-1).state.active, true);

  harness.api.applyCurrentTextProcessingState({
    active: true,
    requestId: 1,
    sinceEpochMs: 1,
    source: 'test',
    action: 'takeover',
  }, { source: 'test_takeover' });

  assert.equal(harness.standalonePendingCalls.at(-1).state.active, false);
  assert.equal(
    harness.standalonePendingCalls.at(-1).context.source,
    'standalone_full_refresh_taken_over:test_takeover'
  );

  await flushAsyncWork();
});

test('stats_display refresh reuses cached stats without recounting or rerendering a non-empty preview', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });
  await flushAsyncWork();

  const countCallsBefore = harness.countCalls.length;
  const previewCallsBefore = harness.previewCalls.length;
  harness.setSettingsCache({
    numberFormattingByScope: {
      es: { separadorMiles: ' ', separadorDecimal: ';' },
      en: { separadorMiles: ',', separadorDecimal: '.' },
    },
  });

  harness.api.requestStatsDisplayRefresh('stats display');
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, countCallsBefore);
  assert.equal(harness.previewCalls.length, previewCallsBefore);
  assert.equal(harness.elements.resChars.textContent, '12[ ;]');
  assert.equal(harness.elements.resWords.textContent, '3[ ;]');
});

test('stats_display refresh rerenders the localized empty preview without recounting', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: '' });
  await flushAsyncWork();

  const countCallsBefore = harness.countCalls.length;
  const previewCallsBefore = harness.previewCalls.length;
  harness.setEmptyPreviewText('(empty:en)');

  harness.api.requestStatsDisplayRefresh('empty preview display');
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, countCallsBefore);
  assert.equal(harness.previewCalls.length, previewCallsBefore + 1);
  assert.equal(harness.elements.preview.textContent, '(empty:en)');
});

test('time_only refresh preserves cached stats and avoids recounting', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();

  const countCallsBefore = harness.countCalls.length;
  const charsBefore = harness.elements.resChars.textContent;
  harness.setWpm(40);
  harness.api.requestTimeOnlyRefresh('wpm change');

  assert.equal(harness.countCalls.length, countCallsBefore);
  assert.equal(harness.elements.resChars.textContent, charsBefore);
  assert.equal(harness.elements.resTime.textContent, 'Time|0h 0m 3s');
  assert.equal(
    harness.readingDurationUtils.getRoundedReadingSeconds(harness.baseReadingDuration),
    3
  );
});

test('time_only refresh treats a failed reading-duration calculation as an invariant violation', async () => {
  const exactReadingDurationUtils = createReadingDurationUtils();
  let shouldFailDurationCalculation = false;
  const harness = createHarness({
    readingDurationUtils: {
      ...exactReadingDurationUtils,
      getRoundedReadingSeconds(duration, multiplier) {
        return shouldFailDurationCalculation
          ? null
          : exactReadingDurationUtils.getRoundedReadingSeconds(duration, multiplier);
      },
    },
  });

  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();
  const timeBeforeFailure = harness.elements.resTime.textContent;

  shouldFailDurationCalculation = true;
  assert.throws(
    () => harness.api.requestTimeOnlyRefresh('duration invariant test'),
    /estimated reading duration unavailable/
  );
  assert.equal(harness.elements.resTime.textContent, timeBeforeFailure);
});

test('current-text runtime rejects malformed authoritative text before it can become an empty estimate', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();
  const timeBeforeFailure = harness.elements.resTime.textContent;

  assert.throws(
    () => harness.api.handleCurrentTextUpdated({ text: false }),
    /current-text-updated requires an object with string text/
  );
  await flushAsyncWork();
  assert.equal(harness.elements.preview.textContent, 'uno dos');
  assert.equal(harness.countCalls.length, 1);
  assert.equal(harness.elements.resTime.textContent, timeBeforeFailure);
});

test('current-text runtime validates request IDs through the live update path', async () => {
  const harness = createHarness();

  harness.api.handleCurrentTextUpdated({ text: 'uno dos', requestId: 7 });
  await flushAsyncWork();
  assert.equal(harness.elements.preview.textContent, 'uno dos');

  assert.throws(
    () => harness.api.handleCurrentTextUpdated({ text: 'tres cuatro', requestId: '8' }),
    /requestId must be a positive safe integer/
  );
  await flushAsyncWork();
  assert.equal(harness.elements.preview.textContent, 'uno dos');
  assert.equal(harness.countCalls.length, 1);
});

test('current-text runtime rejects malformed processing state without replacing canonical state', () => {
  const harness = createHarness();
  const canonicalState = {
    active: true,
    requestId: 1,
    sinceEpochMs: Date.now(),
    source: 'main',
    action: 'overwrite',
  };

  harness.api.applyCurrentTextProcessingState(canonicalState);
  assert.deepEqual({ ...harness.api.copyCurrentTextProcessingState(canonicalState) }, canonicalState);
  assert.throws(
    () => harness.api.applyCurrentTextProcessingState({
      ...canonicalState,
      requestId: '1',
    }),
    /current-text processing state is invalid/
  );
  assert.doesNotThrow(() => harness.api.applyCurrentTextProcessingState(canonicalState));
});

test('a time-only refresh in the same turn preserves the preceding stats display refresh', () => {
  const harness = createHarness();
  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres' });

  harness.setSettingsCache({
    numberFormattingByScope: {
      es: { separadorMiles: ' ', separadorDecimal: ';' },
      en: { separadorMiles: ',', separadorDecimal: '.' },
    },
  });
  harness.api.requestStatsDisplayRefresh('number formatting change');
  harness.setWpm(60);
  harness.api.requestTimeOnlyRefresh('WPM change');

  assert.equal(harness.countCalls.length, 1);
  assert.equal(harness.elements.resChars.textContent, '12[ ;]');
  assert.equal(harness.elements.resWords.textContent, '3[ ;]');
  assert.equal(harness.elements.resTime.textContent, 'Time|0h 0m 3s');
});

test('deferred startup settlement uses display settings changed before kickoff', async () => {
  const harness = createHarness();
  harness.api.syncBootstrapState({
    initialText: 'uno dos tres',
    processingState: {
      active: true,
      requestId: 1,
      sinceEpochMs: Date.now(),
      source: 'main',
      action: 'initial_load',
    },
  });

  const previewCallsBefore = harness.previewCalls.length;
  harness.setSettingsCache({
    numberFormattingByScope: { es: { separadorMiles: ' ', separadorDecimal: ';' } },
  });
  harness.api.requestStatsDisplayRefresh('formatting change');
  assert.equal(harness.previewCalls.length, previewCallsBefore);
  assert.equal(harness.countCalls.length, 0);

  harness.api.startDeferredBootstrapSettle();
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 1);
  assert.equal(harness.elements.resChars.textContent, '12[ ;]');
  assert.deepEqual(harness.resolveCalls, [{ requestId: 1, ok: true }]);
});

test('syncBootstrapState with active startup pending installs placeholders without starting settle inline', async () => {
  const harness = createHarness();

  harness.api.syncBootstrapState({
    initialText: 'uno dos tres',
    processingState: {
      active: true,
      requestId: 1,
      sinceEpochMs: Date.now(),
      source: 'main',
      action: 'initial_load',
    },
  });

  assert.equal(harness.countCalls.length, 0);
  assert.equal(
    harness.elements.resChars.textContent,
    '[pending]'
  );

  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 0);

  harness.api.startDeferredBootstrapSettle();
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 1);
});

test('deferred bootstrap settle starts only once', async () => {
  const harness = createHarness();

  harness.api.syncBootstrapState({
    initialText: 'uno dos tres',
    processingState: {
      active: true,
      requestId: 1,
      sinceEpochMs: Date.now(),
      source: 'main',
      action: 'initial_load',
    },
  });

  harness.api.startDeferredBootstrapSettle();
  harness.api.startDeferredBootstrapSettle();
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 1);
});

test('deferred bootstrap settle cancels silently when startup request is no longer active at kickoff', async () => {
  const harness = createHarness();

  harness.api.syncBootstrapState({
    initialText: 'uno dos tres',
    processingState: {
      active: true,
      requestId: 1,
      sinceEpochMs: Date.now(),
      source: 'main',
      action: 'initial_load',
    },
  });
  harness.api.applyCurrentTextProcessingState({
    active: false,
    requestId: 1,
    sinceEpochMs: null,
    source: '',
    action: '',
  });

  harness.api.startDeferredBootstrapSettle();
  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 0);
});

test('non-startup current-text pending paths still settle without deferred bootstrap kickoff', async () => {
  const harness = createHarness();

  harness.api.applyCurrentTextProcessingState({
    active: true,
    requestId: 2,
    sinceEpochMs: Date.now(),
    source: 'main',
    action: 'overwrite',
  });
  harness.api.handleCurrentTextUpdated({
    text: 'uno dos tres',
    requestId: 2,
  });

  await flushAsyncWork();

  assert.equal(harness.countCalls.length, 1);
});

test('terminal presentation fencing preserves settlement of deferred startup current-text work', async () => {
  const harness = createHarness();
  harness.api.syncBootstrapState({
    initialText: 'uno dos tres',
    processingState: { active: true, requestId: 3, sinceEpochMs: 1, source: 'main', action: 'initial_load' },
  });
  const previewCallsBeforeTerminal = harness.previewCalls.length;
  const charsBeforeTerminal = harness.elements.resChars.textContent;
  harness.api.setTerminalPresentationUnavailable();
  harness.api.startDeferredBootstrapSettle();

  await flushAsyncWork();

  assert.deepEqual(harness.resolveCalls, [{ requestId: 3, ok: true }]);
  assert.equal(harness.previewCalls.length, previewCallsBeforeTerminal);
  assert.equal(harness.elements.resChars.textContent, charsBeforeTerminal);
  assert.equal(harness.baseReadingDuration, null);
});

test('terminal Runtime processes a later authoritative active request with its matching text', async () => {
  const harness = createHarness();
  harness.api.setTerminalPresentationUnavailable();

  harness.api.applyCurrentTextProcessingState({
    active: true,
    requestId: 4,
    sinceEpochMs: Date.now(),
    source: 'main',
    action: 'overwrite',
  });
  harness.api.handleCurrentTextUpdated({ text: 'cuatro cinco', requestId: 4 });
  await flushAsyncWork();

  assert.deepEqual(harness.countCalls.map(({ text }) => text), ['cuatro cinco']);
  assert.deepEqual(harness.resolveCalls, [{ requestId: 4, ok: true }]);
  assert.equal(harness.previewCalls.length, 0);
  assert.equal(harness.elements.resChars.textContent, '');
});

test('terminal presentation fencing preserves genuine current-text failure settlement', async () => {
  const harness = createHarness();
  harness.failNextSeparatorLookup(new Error('separator failure'));
  harness.api.setTerminalPresentationUnavailable();

  harness.api.applyCurrentTextProcessingState({
    active: true,
    requestId: 5,
    sinceEpochMs: Date.now(),
    source: 'main',
    action: 'overwrite',
  });
  harness.api.handleCurrentTextUpdated({ text: 'seis siete', requestId: 5 });
  await flushAsyncWork();

  assert.deepEqual(harness.resolveCalls, [{ requestId: 5, ok: false }]);
  assert.equal(harness.previewCalls.length, 0);
  assert.equal(harness.elements.resChars.textContent, '');
});

function beginTextRequest(harness, requestId, text) {
  harness.api.applyCurrentTextProcessingState({
    active: true, requestId, sinceEpochMs: 1, source: 'main', action: 'overwrite',
  });
  harness.api.handleCurrentTextUpdated({ text, requestId });
}

function publishInactive(harness, requestId) {
  return harness.api.applyCurrentTextProcessingState({
    active: false, requestId, sinceEpochMs: null, source: '', action: '',
  });
}

for (const failed of [false, true]) {
  for (const inactiveFirst of [false, true]) {
    test(`hands off one full refresh after ${failed ? 'failed' : 'successful'} settlement, inactive first: ${inactiveFirst}`, async () => {
      const response = createDeferred();
      const requestSent = createDeferred();
      const harness = createHarness({
        resolveCurrentTextProcessing(payload) {
          requestSent.resolve(payload.ok);
          return response.promise;
        },
      });
      if (failed) harness.failNextSeparatorLookup(new Error('formatting failed'));
      beginTextRequest(harness, 1, 'uno dos tres');
      assert.equal(await requestSent.promise, !failed);
      assert.equal(harness.api.getCurrentCount().stats.palabras, 3);

      harness.setCountContext({ modoConteo: 'preciso', idioma: 'es-419' });
      harness.api.requestTimeOnlyRefresh('preset');
      harness.api.requestDerivedRefresh('count mode');
      harness.api.requestStatsDisplayRefresh('separators');
      assert.equal(harness.api.getCurrentCount().stats, null);
      assert.equal(harness.countCalls.length, 1);

      if (inactiveFirst) {
        publishInactive(harness, 1);
        await flushAsyncWork();
        assert.equal(harness.countCalls.length, 2);
      }
      response.resolve({ ok: true });
      await flushAsyncWork();
      publishInactive(harness, 1);
      await flushAsyncWork();
      assert.equal(harness.countCalls.length, 2);
      assert.equal(harness.countCalls[1].options.modoConteo, 'preciso');
      assert.equal(harness.elements.resWords.textContent, '3[.,]');
      assert.deepEqual(harness.resolveCalls, [{ requestId: 1, ok: !failed }]);
    });
  }
}

test('an indeterminate resolver response keeps the partial follow-up until authoritative inactivity', async () => {
  const response = createDeferred();
  const harness = createHarness({ resolveCurrentTextProcessing: () => response.promise });
  beginTextRequest(harness, 1, 'uno dos');
  await flushAsyncWork();
  harness.setSettingsCache({ numberFormattingByScope: { es: { separadorMiles: ' ', separadorDecimal: ';' } } });
  harness.api.requestStatsDisplayRefresh('separators');
  harness.api.requestTimeOnlyRefresh('preset');
  response.resolve({ ok: false, code: 'UNCONFIRMED' });
  await flushAsyncWork();
  assert.equal(harness.elements.resWords.textContent, '2[.,]');
  assert.equal(harness.resolveCalls.length, 1);

  publishInactive(harness, 1);
  await flushAsyncWork();
  assert.equal(harness.elements.resWords.textContent, '2[ ;]');
  assert.equal(harness.countCalls.length, 1);
  assert.equal(harness.standalonePendingCalls.length, 0);
  assert.equal(harness.resolveCalls.length, 1);
});

test('a newer authoritative request consumes current settings without duplicating an old follow-up', async () => {
  const response = createDeferred();
  const harness = createHarness({
    resolveCurrentTextProcessing: ({ requestId }) => requestId === 1 ? response.promise : { ok: true },
  });
  beginTextRequest(harness, 1, 'uno dos');
  await flushAsyncWork();
  harness.setCountContext({ modoConteo: 'preciso', idioma: 'es-419' });
  harness.api.requestDerivedRefresh('count mode');

  harness.api.applyCurrentTextProcessingState({
    active: true, requestId: 2, sinceEpochMs: 1, source: 'main', action: 'overwrite',
  });
  assert.equal(publishInactive(harness, 1), false);
  assert.equal(harness.api.getCurrentCount().stats, null);
  harness.api.handleCurrentTextUpdated({ text: 'uno dos tres', requestId: 2 });
  await flushAsyncWork();
  assert.equal(harness.elements.resWords.textContent, '3[.,]');
  response.resolve({ ok: true });
  await flushAsyncWork();
  assert.equal(harness.countCalls.length, 2);
  assert.deepEqual(harness.resolveCalls.map(({ requestId }) => requestId), [1, 2]);
  assert.equal(harness.standalonePendingCalls.length, 0);
});

test('a formatting failure keeps the count usable while blocking partial results refreshes', async () => {
  const harness = createHarness();
  harness.failNextSeparatorLookup(new Error('formatting failed'));
  beginTextRequest(harness, 1, 'uno dos');
  await flushAsyncWork();
  assert.equal(harness.api.getCurrentCount().stats.palabras, 2);
  assert.equal(harness.elements.resWords.textContent, '[unavailable]');
  harness.api.requestStatsDisplayRefresh('separators');
  harness.api.requestTimeOnlyRefresh('preset');
  await flushAsyncWork();
  assert.equal(harness.elements.resWords.textContent, '[unavailable]');
  assert.equal(harness.separatorCalls, 1);

  harness.api.requestDerivedRefresh('full refresh');
  await flushAsyncWork();
  assert.equal(harness.elements.resWords.textContent, '2[.,]');
  assert.equal(harness.countCalls.length, 2);
});

test('a display-only formatting failure leaves time-only refresh eligible', async () => {
  const harness = createHarness();
  harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
  await flushAsyncWork();
  const previousTime = harness.elements.resTime.textContent;
  harness.failNextSeparatorLookup(new Error('display formatting failed'));
  harness.api.requestStatsDisplayRefresh('separators');
  await flushAsyncWork();
  harness.setWpm(60);
  harness.api.requestTimeOnlyRefresh('preset');
  assert.notEqual(harness.elements.resTime.textContent, previousTime);
  assert.equal(harness.countCalls.length, 1);
  assert.deepEqual(harness.terminalReports, []);
});

for (const authoritative of [true, false]) {
  test(`partial results application followed by failed degradation reports the current ${authoritative ? 'authoritative' : 'standalone'} owner`, async () => {
    const firstError = new Error('derived application failed');
    const degradedError = new Error('unavailable presentation failed');
    const alertError = new Error('alert failed');
    const notices = [];
    const harness = createHarness({
      alert(key) {
        assert.deepEqual(harness.terminalReports, []);
        notices.push(key);
        throw alertError;
      },
    });
    if (!authoritative) {
      harness.api.handleCurrentTextUpdated({ text: 'uno dos' });
      await flushAsyncWork();
    }
    const writes = [];
    let charsText = harness.elements.resChars.textContent;
    Object.defineProperty(harness.elements.resChars, 'textContent', {
      get() { return charsText; },
      set(value) {
        if (value === '[pending]') {
          charsText = value;
          return;
        }
        writes.push([value, harness.elements.resWords.textContent]);
        throw value === '[unavailable]' ? degradedError : firstError;
      },
    });
    if (authoritative) beginTextRequest(harness, 1, 'uno dos');
    else harness.api.requestDerivedRefresh('recount');
    await flushAsyncWork();

    assert.deepEqual(writes, [['7[.,]', '2[.,]'], ['[unavailable]', '[unavailable]']]);
    assert.equal(harness.elements.resChars.textContent, '[pending]');
    assert.equal(harness.api.getCurrentCount().stats.palabras, 2);
    assert.deepEqual(harness.errors.map(([, error]) => error), [firstError, degradedError, alertError]);
    assert.deepEqual(notices, ['renderer.main.alerts.current_text_results_terminal']);
    assert.deepEqual(harness.terminalReports, ['current-text-presentation']);
    assert.deepEqual(harness.resolveCalls, []);
    if (!authoritative) assert.equal(harness.standalonePendingCalls.at(-1).state.active, true);
  });
}

test('a count failure followed by failed degradation publishes no fabricated count or settlement', async () => {
  const harness = createHarness();
  const countError = new Error('count unavailable');
  const presentationError = new Error('unavailable presentation failed');
  harness.failCounting(countError);
  harness.failUnavailablePresentation(presentationError);
  beginTextRequest(harness, 1, 'uno dos');
  await flushAsyncWork();
  assert.equal(harness.api.getCurrentCount().stats, null);
  assert.equal(harness.api.getCurrentCount().failed, true);
  assert.deepEqual(harness.errors.map(([, error]) => error), [countError, presentationError]);
  assert.deepEqual(harness.terminalReports, ['current-text-presentation']);
  assert.deepEqual(harness.resolveCalls, []);
});
