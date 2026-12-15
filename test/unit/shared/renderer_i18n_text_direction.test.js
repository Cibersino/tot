'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(tagName = 'div') {
  return {
    tagName,
    attributes: {},
    style: {},
    childNodes: [],
    parentNode: null,
    hidden: false,
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    appendChild(node) {
      if (node && typeof node === 'object') {
        node.parentNode = this;
        this.childNodes.push(node);
      }
      return node;
    },
    get textContent() {
      return this._textContent || '';
    },
    set textContent(value) {
      this._textContent = String(value ?? '');
    },
  };
}

function detectDirection(text, fallbackDirection) {
  const value = String(text || '');
  for (const ch of value) {
    if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z')) {
      return 'ltr';
    }
    const code = ch.charCodeAt(0);
    if ((code >= 0x0590 && code <= 0x08FF) || (code >= 0xFB1D && code <= 0xFEFC)) {
      return 'rtl';
    }
  }
  return fallbackDirection === 'rtl' ? 'rtl' : 'ltr';
}

function collectLeafPaths(value, prefix = '', paths = []) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    Object.entries(value).forEach(([key, nestedValue]) => {
      collectLeafPaths(nestedValue, prefix ? `${prefix}.${key}` : key, paths);
    });
    return paths;
  }
  paths.push(prefix);
  return paths;
}

function getPath(value, pathText) {
  return pathText.split('.').reduce(
    (current, key) => (current && Object.prototype.hasOwnProperty.call(current, key)
      ? current[key]
      : undefined),
    value
  );
}

function createHarness(uiDirection = 'ltr', options = {}) {
  const { fetchImpl = null, defaultLang = 'en' } = options;
  const body = Object.prototype.hasOwnProperty.call(options, 'body')
    ? options.body
    : createElement('body');
  const getComputedStyle = Object.prototype.hasOwnProperty.call(options, 'getComputedStyle')
    ? options.getComputedStyle
    : (node) => {
      const fallbackDirection = node && node.parentNode
        ? node.parentNode.getAttribute('dir')
        : 'ltr';
      return {
        direction: detectDirection(node && node.textContent, fallbackDirection),
      };
    };
  const logEntries = [];
  const logMethods = [];
  const documentElement = {
    attributes: {
      lang: defaultLang,
      dir: 'ltr',
      'data-language-direction': uiDirection,
    },
    dataset: { languageDirection: uiDirection },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name)
        ? this.attributes[name]
        : null;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name === 'data-language-direction') this.dataset.languageDirection = String(value);
    },
    removeAttribute(name) {
      delete this.attributes[name];
      if (name === 'data-language-direction') delete this.dataset.languageDirection;
    },
  };
  Object.defineProperties(documentElement, {
    lang: {
      get() { return this.getAttribute('lang') || ''; },
      set(value) { this.setAttribute('lang', value); },
    },
    dir: {
      get() { return this.getAttribute('dir') || ''; },
      set(value) { this.setAttribute('dir', value); },
    },
  });

  const rootIds = ['ar', 'de', 'en', 'es', 'fr'];
  const languages = rootIds.map((id) => ({
    id,
    kind: 'root',
    parentId: null,
    resourceDirectory: id,
    localeTag: id,
    ocrLocaleTag: id,
    preferenceScopeId: id,
    selectable: true,
    label: id,
    aliases: [],
    searchTerms: [],
  }));
  languages.push({
    id: 'fr-CA',
    kind: 'overlay',
    parentId: 'fr',
    resourceDirectory: 'fr-ca',
    localeTag: 'fr-CA',
    ocrLocaleTag: 'fr-CA',
    preferenceScopeId: 'fr-CA',
    selectable: true,
    label: 'fr-CA',
    aliases: [],
    searchTerms: [],
  });
  const testCatalog = { schemaVersion: 1, languages };
  const suppliedFetch = fetchImpl || (async () => ({ ok: false, text: async () => '' }));
  const effectiveFetch = async (pathname, options) => {
    if (pathname === '../i18n/languages.json') {
      return { ok: true, text: async () => JSON.stringify(testCatalog) };
    }
    return suppliedFetch(pathname, options);
  };
  const sandbox = {
    window: {
      getLogger() {
        return {
          debug() {},
          warn(...args) { logMethods.push('warn'); logEntries.push(args); },
          warnOnce(...args) { logMethods.push('warnOnce'); logEntries.push(args); },
          error(...args) { logMethods.push('error'); logEntries.push(args); },
          errorOnce(...args) { logMethods.push('errorOnce'); logEntries.push(args); },
        };
      },
      AppConstants: {
        DEFAULT_LANG: defaultLang,
      },
      getComputedStyle,
      fetch: effectiveFetch,
    },
    document: {
      body,
      documentElement,
      createElement,
    },
    fetch: effectiveFetch,
    console,
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/lib/language_resource_graph.js'),
    'utf8'
  ), sandbox, { filename: 'public/js/lib/language_resource_graph.js' });
  sandbox.window.LanguageResourceGraph = sandbox.LanguageResourceGraph;
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/i18n.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/i18n.js' });

  return {
    i18n: sandbox.window.RendererI18n,
    sandbox,
    documentElement,
    logEntries,
    logMethods,
  };
}

test('resolveUserTextDirection uses UI fallback for empty and neutral-only text', () => {
  const { i18n: ltrI18n } = createHarness('ltr');
  const { i18n: rtlI18n } = createHarness('rtl');

  assert.equal(ltrI18n.resolveUserTextDirection(''), 'ltr');
  assert.equal(ltrI18n.resolveUserTextDirection('  ... 250 '), 'ltr');
  assert.equal(rtlI18n.resolveUserTextDirection(''), 'rtl');
  assert.equal(rtlI18n.resolveUserTextDirection('  ... 250 '), 'rtl');
});

test('resolveUserTextDirection resolves strong RTL and LTR content', () => {
  const { i18n } = createHarness('ltr');

  assert.equal(i18n.resolveUserTextDirection('שלום עולם'), 'rtl');
  assert.equal(i18n.resolveUserTextDirection('hello world'), 'ltr');
});

test('resolveUserTextDirection follows first-strong behavior for mixed text', () => {
  const { i18n } = createHarness('rtl');

  assert.equal(i18n.resolveUserTextDirection('שלום Google OCR'), 'rtl');
  assert.equal(i18n.resolveUserTextDirection('Google OCR שלום'), 'ltr');
});

test('resolveUserTextDirection diagnoses unavailable probe and computed-style fallbacks', () => {
  const probeUnavailable = createHarness('rtl', { body: null });
  const computedStyleUnavailable = createHarness('ltr', { getComputedStyle: undefined });

  assert.equal(probeUnavailable.i18n.resolveUserTextDirection('hello'), 'rtl');
  assert.equal(computedStyleUnavailable.i18n.resolveUserTextDirection('שלום'), 'ltr');
  assert.deepEqual(probeUnavailable.logMethods, ['warn']);
  assert.ok(probeUnavailable.logEntries.some(([message]) => (
    message === 'resolveUserTextDirection probe unavailable; using UI fallback direction.'
  )));
  assert.deepEqual(computedStyleUnavailable.logMethods, ['warnOnce']);
  assert.ok(computedStyleUnavailable.logEntries.some(([key, message]) => (
    key === 'i18n.resolveUserTextDirection.getComputedStyle.missing'
      && message === 'window.getComputedStyle unavailable; using UI fallback direction.'
  )));
});

test('localized document resources resolve selected node, declared parents, then DEFAULT_LANG in RendererI18n', async () => {
  const requestedPaths = [];
  const { i18n } = createHarness('ltr', {
    defaultLang: 'es',
    async fetchImpl(pathname) {
      requestedPaths.push(pathname);
      if (pathname === './info/instrucciones.es.html') {
        return { ok: true, text: async () => '<main>Instrucciones en español</main>' };
      }
      return { ok: false, text: async () => '' };
    },
  });

  const result = await i18n.loadLocalizedDocument('renderer.info.instructions', 'fr-CA');

  assert.deepEqual(requestedPaths, [
    './info/instrucciones.fr-CA.html',
    './info/instrucciones.fr.html',
    './info/instrucciones.es.html',
  ]);
  assert.equal(result.html, '<main>Instrucciones en español</main>');
  assert.equal(result.descriptor.id, 'es');
  assert.equal(result.descriptor.resourceDirectory, 'es');
  assert.equal(result.descriptor.localeTag, 'es');
});

test('the DEFAULT_LANG renderer bundle contains the English root schema', () => {
  const defaultBundle = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, '../../../i18n/es/renderer.json'),
    'utf8'
  ));
  const englishBundle = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, '../../../i18n/en/renderer.json'),
    'utf8'
  ));
  const missingDefaultPaths = collectLeafPaths(englishBundle)
    .filter((pathText) => typeof getPath(defaultBundle, pathText) !== 'string');

  assert.deepEqual(missingDefaultPaths, []);
});

test('batch OCR and report messages resolve through RendererI18n in Spanish and English', async () => {
  const bundles = Object.fromEntries(['es', 'en'].map((language) => [
    language,
    JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../../i18n/${language}/renderer.json`), 'utf8')),
  ]));
  bundles.fr = { renderer: { text_extraction: { alerts: { route_choice_error: 'French fixture override' } } } };
  const { i18n } = createHarness('ltr', {
    defaultLang: 'es',
    async fetchImpl(pathname) {
      const match = /^\.\.\/i18n\/(es|en|fr)\/renderer\.json$/.exec(pathname);
      return match
        ? { ok: true, text: async () => JSON.stringify(bundles[match[1]]) }
        : { ok: false, status: 404, text: async () => '' };
    },
  });
  const suffixes = ['activation_required', 'credentials_missing', 'credentials_invalid', 'token_state_invalid', 'connectivity_failed', 'quota_or_rate_limited', 'unavailable'];
  const descriptions = {
    unsupported_format: ['formato no admitido', 'unsupported format'],
    unreadable_or_corrupt: ['archivo ilegible o corrupto', 'unreadable or corrupt file'],
    protected_pdf: ['PDF protegido o cifrado', 'protected or encrypted PDF'],
    page_count_unavailable: ['número de páginas desconocido', 'unknown page count'],
    page_selection_invalid: ['rango de páginas inválido', 'invalid page range'],
    pdf_generation_failed: ['error al generar PDF', 'PDF generation error'],
    ocr_activation_required: ['OCR sin activar', 'OCR not enabled'],
    credentials_missing: ['credenciales OCR ausentes', 'missing OCR credentials'],
    credentials_invalid: ['credenciales OCR inválidas', 'invalid OCR credentials'],
    ocr_token_state_invalid: ['sesión OCR inválida', 'invalid OCR sign-in state'],
    ocr_communication_failed: ['error de comunicación con OCR', 'OCR communication error'],
    ocr_usage_restricted: ['restricciones de uso de OCR', 'OCR usage restrictions'],
    ocr_unavailable: ['OCR no disponible', 'OCR unavailable'],
    preparation_error: ['error de preparación', 'preparation error'],
    execution_error: ['error de ejecución', 'execution error'],
    native_execution_error: ['error de extracción nativa', 'native extraction error'],
    ocr_execution_error: ['error de extracción OCR', 'OCR extraction error'],
    prepared_request_invalid: ['solicitud preparada inválida', 'invalid prepared request'],
    route_unresolved: ['ruta de extracción indeterminada', 'unresolved extraction route'],
    ocr_image_too_large: ['imagen demasiado grande para OCR', 'image too large for OCR'],
    ocr_pdf_too_large: ['PDF demasiado grande para OCR', 'PDF too large for OCR'],
    application_error: ['error de aplicación del texto', 'text application error'],
  };
  for (const language of ['es', 'en']) {
    await i18n.transitionRendererTranslations(language, { applyTranslations() {} });
    for (const suffix of suffixes) {
      const key = `renderer.text_extraction.alerts.ocr.batch_ocr.${suffix}`;
      assert.equal(i18n.tRenderer(key), bundles[language].renderer.text_extraction.alerts.ocr.batch_ocr[suffix]);
      assert.notEqual(i18n.tRenderer(key), key);
    }
    for (const [category, texts] of Object.entries(descriptions)) {
      const key = `renderer.text_extraction.failure_descriptions.${category}`;
      const expected = texts[language === 'es' ? 0 : 1];
      assert.equal(bundles[language].renderer.text_extraction.failure_descriptions[category], expected);
      assert.equal(i18n.tRenderer(key), expected);
    }
    for (const name of ['failed_with_description', 'snapshot_failed']) {
      const key = `renderer.text_extraction.batch_report.${name}`;
      assert.equal(i18n.tRenderer(key), bundles[language].renderer.text_extraction.batch_report[name]);
      assert.notEqual(i18n.tRenderer(key), key);
    }
    for (const name of ['cleanup_local_warning', 'cleanup_remote_warning', 'route_choice_error', 'heavy_pdf_recovery_error', 'pdf_options_error', 'result_modal_error', 'planning_modal_error', 'final_report_error']) {
      const key = `renderer.text_extraction.alerts.${name}`;
      assert.equal(i18n.tRenderer(key), bundles[language].renderer.text_extraction.alerts[name]);
      assert.notEqual(i18n.tRenderer(key), key);
    }
  }
  await i18n.transitionRendererTranslations('fr', { applyTranslations() {} });
  assert.equal(i18n.tRenderer('renderer.text_extraction.alerts.route_choice_error'), 'French fixture override');
  for (const name of ['failed_with_description', 'snapshot_failed']) {
    const key = `renderer.text_extraction.batch_report.${name}`;
    assert.equal(i18n.tRenderer(key), bundles.es.renderer.text_extraction.batch_report[name]);
  }
  assert.equal(
    i18n.tRenderer('renderer.text_extraction.failure_descriptions.preparation_error'),
    bundles.es.renderer.text_extraction.failure_descriptions.preparation_error
  );
  for (const name of ['cleanup_local_warning', 'cleanup_remote_warning', 'pdf_options_error', 'result_modal_error', 'planning_modal_error', 'final_report_error']) {
    const key = `renderer.text_extraction.alerts.${name}`;
    assert.equal(i18n.tRenderer(key), bundles.es.renderer.text_extraction.alerts[name]);
  }
  const spanishAlerts = bundles.es.renderer.text_extraction.alerts;
  assert.equal(spanishAlerts.route_choice_error, 'No se pudieron mostrar las opciones de ruta de extracción.');
  assert.equal(spanishAlerts.heavy_pdf_recovery_error, 'No se pudieron mostrar las opciones de recuperación para este PDF.');
  assert.equal(spanishAlerts.pdf_options_error, 'No se pudieron mostrar las opciones de extracción del PDF.');
  assert.equal(spanishAlerts.result_modal_error, 'No se pudo mostrar el resultado de la extracción.');
  assert.equal(spanishAlerts.planning_modal_error, 'No se pudieron mostrar las opciones de planificación de la extracción.');
  assert.equal(spanishAlerts.final_report_error, 'No se pudo mostrar el informe final de la extracción.');
});

test('renderer bundles diagnose declared-resource failures and continue through the graph chain', async () => {
  const requestedPaths = [];
  const { i18n, logEntries } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      requestedPaths.push(pathname);
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { defaultLabel: 'English' } }) };
      }
      if (pathname === '../i18n/fr-ca/renderer.json') {
        return { ok: true, text: async () => '[]' };
      }
      if (pathname === '../i18n/fr/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { localizedLabel: 'Français' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  await i18n.transitionRendererTranslations('fr-CA', {
    applyTranslations() {},
  });

  assert.deepEqual(requestedPaths, [
    '../i18n/en/renderer.json',
    '../i18n/fr/renderer.json',
    '../i18n/fr-ca/renderer.json',
  ]);
  assert.equal(i18n.tRenderer('renderer.defaultLabel'), 'English');
  assert.equal(i18n.tRenderer('renderer.localizedLabel'), 'Français');
  assert.ok(logEntries.some(([message, details]) => (
    message === 'renderer.json unavailable; continuing through declared graph chain:'
      && details && details.resourcePath === '../i18n/fr-ca/renderer.json'
  )));
});

test('a missing non-default root renderer bundle falls through to the default bundle', async () => {
  const requestedPaths = [];
  const { i18n, logEntries } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      requestedPaths.push(pathname);
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { defaultLabel: 'English' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  await i18n.transitionRendererTranslations('de', {
    applyTranslations() {},
  });

  assert.deepEqual(requestedPaths, [
    '../i18n/en/renderer.json',
    '../i18n/de/renderer.json',
  ]);
  assert.equal(i18n.tRenderer('renderer.defaultLabel'), 'English');
  assert.ok(logEntries.some(([message, details]) => (
    message === 'renderer.json unavailable; continuing through declared graph chain:'
      && details && details.languageId === 'de'
  )));
});

test('renderer bundles reject invalid shapes and the default bundle is terminal when unusable', async () => {
  const { i18n } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => '[]' };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  await assert.rejects(() => i18n.transitionRendererTranslations('fr', {
    applyTranslations() {},
  }), /default renderer\.json unavailable/i);
  assert.throws(() => i18n.tRenderer('renderer.example'), /before renderer translation state/);
});

test('failed post-bootstrap transition restores the last bundle and root language attributes', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'English' } }) };
      }
      if (pathname === '../i18n/ar/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'Arabic' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language }) => {
      applied.push(`${language}:${i18n.tRenderer('renderer.label')}`);
    },
  });

  await assert.rejects(() => i18n.transitionRendererTranslations('ar', {
    applyTranslations: ({ language, restoring }) => {
      applied.push(`${language}:${i18n.tRenderer('renderer.label')}`);
      if (!restoring && language === 'ar') {
        documentElement.dir = 'rtl';
        throw new Error('required owner rejected Arabic');
      }
    },
  }), /required owner rejected Arabic/);

  assert.equal(i18n.tRenderer('renderer.label'), 'English');
  assert.equal(documentElement.getAttribute('lang'), 'en');
  assert.equal(documentElement.getAttribute('dir'), 'ltr');
  assert.equal(documentElement.getAttribute('data-language-direction'), 'ltr');
  assert.deepEqual(applied, ['en:English', 'ar:Arabic', 'en:English']);
});

test('a post-bootstrap state-capture failure preserves the established state and permits a later transition', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/fr/renderer.json': 'French',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const originalGetAttribute = documentElement.getAttribute;
  let captureFails = true;
  documentElement.getAttribute = function getAttribute(name) {
    if (captureFails && name === 'lang') {
      captureFails = false;
      throw new Error('root language capture failed');
    }
    return originalGetAttribute.call(this, name);
  };

  await assert.rejects(() => i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language }) => applied.push(language),
  }), (err) => {
    assert.equal(err.rendererI18nTransition.hadEstablishedState, true);
    assert.equal(err.rendererI18nTransition.restorationFailed, false);
    return true;
  });

  assert.equal(i18n.tRenderer('renderer.label'), 'English');
  assert.equal(documentElement.getAttribute('lang'), 'en');
  assert.equal(documentElement.getAttribute('dir'), 'ltr');
  assert.equal(documentElement.getAttribute('data-language-direction'), 'ltr');
  assert.deepEqual(applied, ['en']);

  await i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  assert.equal(i18n.tRenderer('renderer.label'), 'German');
  assert.deepEqual(applied, ['en', 'de']);
});

test('a partial root-attribute update restores shared state without reapplying consumer semantics', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/ar/renderer.json': 'Arabic',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language, restoring }) => applied.push({ language, restoring }),
  });

  const originalSetAttribute = documentElement.setAttribute;
  let attributeUpdateFails = true;
  documentElement.setAttribute = function setAttribute(name, value) {
    if (attributeUpdateFails && name === 'dir') {
      attributeUpdateFails = false;
      throw new Error('root direction update failed');
    }
    return originalSetAttribute.call(this, name, value);
  };

  await assert.rejects(() => i18n.transitionRendererTranslations('ar', {
    applyTranslations: ({ language, restoring }) => applied.push({ language, restoring }),
  }), (err) => {
    assert.equal(err.rendererI18nTransition.hadEstablishedState, true);
    assert.equal(err.rendererI18nTransition.restorationFailed, false);
    return true;
  });

  assert.equal(i18n.tRenderer('renderer.label'), 'English');
  assert.equal(documentElement.getAttribute('lang'), 'en');
  assert.equal(documentElement.getAttribute('dir'), 'ltr');
  assert.equal(documentElement.getAttribute('data-language-direction'), 'ltr');
  assert.deepEqual(applied, [{ language: 'en', restoring: false }]);

  await i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language, restoring }) => applied.push({ language, restoring }),
  });

  assert.equal(i18n.tRenderer('renderer.label'), 'German');
  assert.deepEqual(applied, [
    { language: 'en', restoring: false },
    { language: 'de', restoring: false },
  ]);
});

test('an initial root-attribute failure is terminal and blocks queued transitions', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/fr/renderer.json': 'French',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const originalSetAttribute = documentElement.setAttribute;
  let attributeUpdateFails = true;
  documentElement.setAttribute = function setAttribute(name, value) {
    if (attributeUpdateFails && name === 'lang') {
      attributeUpdateFails = false;
      throw new Error('initial root language update failed');
    }
    return originalSetAttribute.call(this, name, value);
  };

  const applied = [];
  const terminal = i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language }) => applied.push(language),
  });
  const queued = i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const assertTerminalFailure = (err) => {
    assert.equal(err.rendererI18nTransition.hadEstablishedState, false);
    assert.equal(err.rendererI18nTransition.restorationFailed, false);
    return true;
  };
  await assert.rejects(terminal, assertTerminalFailure);
  await assert.rejects(queued, assertTerminalFailure);

  assert.deepEqual(applied, []);
  assert.equal(documentElement.getAttribute('lang'), 'en');
  assert.throws(() => i18n.tRenderer('renderer.label'), /before renderer translation state/);
});

test('a root-attribute restoration failure is terminal and blocks queued transitions', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/ar/renderer.json': 'Arabic',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const originalSetAttribute = documentElement.setAttribute;
  documentElement.setAttribute = function setAttribute(name, value) {
    if (name === 'dir') {
      throw new Error('root direction restoration failed');
    }
    return originalSetAttribute.call(this, name, value);
  };

  const terminal = i18n.transitionRendererTranslations('ar', {
    applyTranslations: ({ language }) => applied.push(language),
  });
  const queued = i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const assertTerminalFailure = (err) => {
    assert.equal(err.rendererI18nTransition.hadEstablishedState, true);
    assert.equal(err.rendererI18nTransition.restorationFailed, true);
    return true;
  };
  await assert.rejects(terminal, assertTerminalFailure);
  await assert.rejects(queued, assertTerminalFailure);

  assert.deepEqual(applied, ['en']);
  assert.equal(i18n.tRenderer('renderer.label'), 'English');
});

test('renderer language transitions serialize overlapping requests and converge to the newest successful request', async () => {
  const { i18n } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'English' } }) };
      }
      if (pathname === '../i18n/de/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'German' } }) };
      }
      if (pathname === '../i18n/fr/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'French' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  const older = i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language }) => applied.push(language),
  });
  const newer = i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const [olderResult, newerResult] = await Promise.all([older, newer]);
  assert.equal(olderResult, undefined);
  assert.equal(newerResult, undefined);
  assert.deepEqual(applied, ['fr', 'de']);
  assert.equal(i18n.tRenderer('renderer.label'), 'German');
});

test('a failed later renderer transition preserves the last successfully applied state', async () => {
  const { i18n, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/fr/renderer.json': 'French',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  await i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  await assert.rejects(() => i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language, restoring }) => {
      applied.push(language);
      if (!restoring && language === 'de') {
        throw new Error('required owner rejected German');
      }
    },
  }), /required owner rejected German/);

  assert.equal(i18n.tRenderer('renderer.label'), 'French');
  assert.equal(documentElement.getAttribute('lang'), 'fr');
  assert.deepEqual(applied, ['en', 'fr', 'de', 'fr']);
});

test('a terminal renderer transition prevents already-queued work from applying', async () => {
  let defaultBundleRequests = 0;
  const { i18n } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      if (pathname === '../i18n/en/renderer.json') {
        defaultBundleRequests += 1;
        return { ok: false, status: 404, text: async () => '' };
      }
      if (pathname === '../i18n/de/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'German' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  const terminal = i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language }) => applied.push(language),
  });
  const queued = i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  await assert.rejects(terminal, /default renderer\.json unavailable/i);
  await assert.rejects(queued, /default renderer\.json unavailable/i);
  assert.equal(defaultBundleRequests, 1);
  assert.deepEqual(applied, []);
  assert.throws(() => i18n.tRenderer('renderer.label'), /before renderer translation state/);
});

test('a recoverable renderer transition failure allows queued work to continue', async () => {
  const { i18n } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      const labels = {
        '../i18n/en/renderer.json': 'English',
        '../i18n/fr/renderer.json': 'French',
        '../i18n/de/renderer.json': 'German',
      };
      if (labels[pathname]) {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: labels[pathname] } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });

  const applied = [];
  await i18n.transitionRendererTranslations('en', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  const failed = i18n.transitionRendererTranslations('fr', {
    applyTranslations: ({ language, restoring }) => {
      applied.push(language);
      if (!restoring && language === 'fr') {
        throw new Error('required owner rejected French');
      }
    },
  });
  const queued = i18n.transitionRendererTranslations('de', {
    applyTranslations: ({ language }) => applied.push(language),
  });

  await assert.rejects(failed, /required owner rejected French/);
  await queued;
  assert.deepEqual(applied, ['en', 'fr', 'en', 'de']);
  assert.equal(i18n.tRenderer('renderer.label'), 'German');
});

test('RendererI18n exposes no direct renderer-state commit or root-attribute mutation API', () => {
  const { i18n } = createHarness('ltr');

  assert.equal(i18n.loadRendererTranslations, undefined);
  assert.equal(i18n.applyWindowLanguageAttributes, undefined);
});


test('translation state assertion shares the required renderer state guard', async () => {
  const { i18n } = createHarness();
  assert.throws(() => i18n.assertRendererTranslationState(), /before renderer translation state/);
  assert.throws(() => i18n.getRendererValue('renderer.any'), /before renderer translation state/);
});


test('individual notification failure does not roll back an otherwise valid language transition', async () => {
  const { i18n, sandbox, documentElement } = createHarness('ltr', {
    defaultLang: 'en',
    async fetchImpl(pathname) {
      if (pathname === '../i18n/en/renderer.json') {
        return { ok: true, text: async () => JSON.stringify({ renderer: { label: 'English' } }) };
      }
      return { ok: false, status: 404, text: async () => '' };
    },
  });
  sandbox.alert = () => {};
  sandbox.confirm = () => true;
  sandbox.setTimeout = setTimeout;
  sandbox.clearTimeout = clearTimeout;
  const source = fs.readFileSync(path.resolve(__dirname, '../../../public/js/notify.js'), 'utf8');
  vm.runInContext(source, sandbox, { filename: 'public/js/notify.js' });
  await i18n.transitionRendererTranslations('en', { applyTranslations() {} });
  const params = new Proxy({}, { ownKeys() { throw new Error('message interpolation failed'); } });
  await i18n.transitionRendererTranslations('fr', {
    applyTranslations() { sandbox.window.Notify.alert('renderer.label', params); },
  });
  assert.equal(documentElement.getAttribute('lang'), 'fr');
  assert.equal(i18n.tRenderer('renderer.label'), 'English');
});
