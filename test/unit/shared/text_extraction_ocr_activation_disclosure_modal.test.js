'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createElement(id) {
  const listeners = new Map();
  const attributes = {};

  return {
    id,
    attributes,
    focusCount: 0,
    textContent: '',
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
      return Promise.all(handlers.map((handler) => handler(event)));
    },
    setAttribute(name, value) {
      attributes[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    get dir() {
      return attributes.dir || '';
    },
    set dir(value) {
      attributes.dir = String(value);
    },
    focus() {
      this.focusCount += 1;
    },
  };
}

function createHarness({ languageDirection = 'rtl', electronAPI } = {}) {
  const registeredPromptNames = [];
  const notifications = [];
  let currentLanguageDirection = languageDirection;
  const elements = {
    textExtractionOcrActivationDisclosureModal: createElement('textExtractionOcrActivationDisclosureModal'),
    textExtractionOcrActivationDisclosureBackdrop: createElement('textExtractionOcrActivationDisclosureBackdrop'),
    textExtractionOcrActivationDisclosurePanel: createElement('textExtractionOcrActivationDisclosurePanel'),
    textExtractionOcrActivationDisclosureTitle: createElement('textExtractionOcrActivationDisclosureTitle'),
    textExtractionOcrActivationDisclosureIntro: createElement('textExtractionOcrActivationDisclosureIntro'),
    textExtractionOcrActivationDisclosureSelectedFiles: createElement('textExtractionOcrActivationDisclosureSelectedFiles'),
    textExtractionOcrActivationDisclosureLocalToken: createElement('textExtractionOcrActivationDisclosureLocalToken'),
    textExtractionOcrActivationDisclosureRemoteCleanup: createElement('textExtractionOcrActivationDisclosureRemoteCleanup'),
    textExtractionOcrActivationDisclosureDisconnect: createElement('textExtractionOcrActivationDisclosureDisconnect'),
    textExtractionOcrActivationDisclosurePrivacy: createElement('textExtractionOcrActivationDisclosurePrivacy'),
    textExtractionOcrActivationDisclosureProceed: createElement('textExtractionOcrActivationDisclosureProceed'),
    textExtractionOcrActivationDisclosureCancel: createElement('textExtractionOcrActivationDisclosureCancel'),
    textExtractionOcrActivationDisclosureClose: createElement('textExtractionOcrActivationDisclosureClose'),
  };

  const markup = fs.readFileSync(path.resolve(__dirname, '../../../public/index.html'), 'utf8');
  const privacyHref = markup.match(/id="textExtractionOcrActivationDisclosurePrivacy"[^>]*href="([^"]+)"/)[1];
  elements.textExtractionOcrActivationDisclosurePrivacy.setAttribute('href', privacyHref);

  const windowListeners = new Map();
  const translations = {
    'renderer.text_extraction.ocr_activation_disclosure.title': 'Review Google OCR activation',
    'renderer.text_extraction.ocr_activation_disclosure.intro': 'toT uses Google services for OCR.',
    'renderer.text_extraction.ocr_activation_disclosure.selected_files': 'Only selected files are sent to Google OCR.',
    'renderer.text_extraction.ocr_activation_disclosure.local_token': 'The Google token is encrypted and stored on your device.',
    'renderer.text_extraction.ocr_activation_disclosure.remote_cleanup': 'The app attempts Google Drive cleanup after export.',
    'renderer.text_extraction.ocr_activation_disclosure.disconnect': 'Preferences > Disconnect Google OCR remains available later.',
    'renderer.text_extraction.ocr_activation_disclosure.privacy_link': 'Open privacy policy',
    'renderer.text_extraction.ocr_activation_disclosure.proceed_button': 'Continue with Google',
    'renderer.text_extraction.ocr_activation_disclosure.cancel_button': 'Cancel',
    'renderer.text_extraction.ocr_activation_disclosure.close_aria': 'Close Google OCR activation disclosure',
  };

  const sandbox = {
    window: {
      Notify: {
        alert(key) {
          notifications.push(key);
        },
        activateModalFocus(_modal, { initialFocus }) {
          initialFocus.focus();
        },
        deactivateModalFocus() {},
        registerCustomPrompt(name, handler) {
          registeredPromptNames.push(name);
          this[name] = handler;
        },
      },
      RendererI18n: {
        tRenderer(key) {
          return translations[key] || key;
        },
      },
      electronAPI,
      getLogger() {
        return {
          debug() {},
          info() {},
          warn() {},
          warnOnce() {},
          error() {},
        };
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
      documentElement: {
        dataset: {
          get languageDirection() {
            return currentLanguageDirection;
          },
        },
      },
      getElementById(id) {
        return elements[id] || null;
      },
    },
    console,
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/resource_openers.js'), 'utf8'), sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/text_extraction_ocr_activation_disclosure_modal.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/text_extraction_ocr_activation_disclosure_modal.js' });

  return {
    applyTranslations: sandbox.window.TextExtractionOcrActivationDisclosureModal.applyTranslations,
    elements,
    notifications,
    getRegisteredPromptNames() {
      return registeredPromptNames.slice();
    },
    prompt: sandbox.window.Notify.promptTextExtractionOcrActivationDisclosure,
    setLanguageDirection(direction) {
      currentLanguageDirection = direction;
    },
    setTranslation(key, value) {
      translations[key] = value;
    },
  };
}

test('OCR activation disclosure modal registers its public prompt through window.Notify.registerCustomPrompt', () => {
  const harness = createHarness();

  assert.deepEqual(harness.getRegisteredPromptNames(), [
    'promptTextExtractionOcrActivationDisclosure',
  ]);
  assert.equal(typeof harness.prompt, 'function');
});

test('privacy policy failures notify while the disclosure remains available', async () => {
  const cases = [
    undefined,
    { openAppDoc: async () => ({ ok: false, reason: 'not_found' }) },
    { openAppDoc: async () => { throw new Error('open failed'); } },
  ];

  for (const electronAPI of cases) {
    const harness = createHarness({ electronAPI });
    const prompt = harness.prompt();
    await harness.elements.textExtractionOcrActivationDisclosurePrivacy.dispatch('click', { preventDefault() {} });
    assert.deepEqual(harness.notifications, ['renderer.info.appdoc.error']);
    assert.equal(harness.elements.textExtractionOcrActivationDisclosureModal.getAttribute('aria-hidden'), 'false');
    harness.elements.textExtractionOcrActivationDisclosureProceed.dispatch('click');
    assert.equal(await prompt, true);
  }
});

test('privacy policy success and failures after closing do not show an error', async () => {
  let completeRequest;
  const harness = createHarness({
    electronAPI: { openAppDoc: () => new Promise((resolve) => { completeRequest = resolve; }) },
  });
  const prompt = harness.prompt();
  const request = harness.elements.textExtractionOcrActivationDisclosurePrivacy.dispatch('click', { preventDefault() {} });
  harness.elements.textExtractionOcrActivationDisclosureCancel.dispatch('click');
  assert.equal(await prompt, false);
  completeRequest({ ok: false });
  await request;
  assert.deepEqual(harness.notifications, []);

  const opened = [];
  const success = createHarness({ electronAPI: { openAppDoc: async (key) => { opened.push(key); return { ok: true }; } } });
  const successPrompt = success.prompt();
  await success.elements.textExtractionOcrActivationDisclosurePrivacy.dispatch('click', { preventDefault() {} });
  assert.deepEqual(success.notifications, []);
  assert.deepEqual(opened, ['privacy-policy']);
  success.elements.textExtractionOcrActivationDisclosureCancel.dispatch('click');
  assert.equal(await successPrompt, false);
});

test('OCR activation disclosure modal uses RTL surface direction for RTL locales', async () => {
  const harness = createHarness({ languageDirection: 'rtl' });

  const promptPromise = harness.prompt();

  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureModal.getAttribute('aria-hidden'),
    'false'
  );
  assert.equal(harness.elements.textExtractionOcrActivationDisclosureModal.dir, 'rtl');
  assert.equal(harness.elements.textExtractionOcrActivationDisclosurePanel.dir, 'rtl');
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureTitle.textContent,
    'Review Google OCR activation'
  );
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureDisconnect.textContent,
    'Preferences > Disconnect Google OCR remains available later.'
  );
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureClose.getAttribute('aria-label'),
    'Close Google OCR activation disclosure'
  );
  assert.equal(harness.elements.textExtractionOcrActivationDisclosureProceed.focusCount, 1);

  harness.elements.textExtractionOcrActivationDisclosureCancel.dispatch('click');
  const accepted = await promptPromise;

  assert.equal(accepted, false);
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureModal.getAttribute('aria-hidden'),
    'true'
  );
});

test('OCR activation disclosure modal falls back to LTR when the window locale is not RTL', async () => {
  const harness = createHarness({ languageDirection: 'ltr' });

  const promptPromise = harness.prompt();

  assert.equal(harness.elements.textExtractionOcrActivationDisclosureModal.dir, 'ltr');
  assert.equal(harness.elements.textExtractionOcrActivationDisclosurePanel.dir, 'ltr');
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureProceed.textContent,
    'Continue with Google'
  );

  harness.elements.textExtractionOcrActivationDisclosureProceed.dispatch('click');
  const accepted = await promptPromise;

  assert.equal(accepted, true);
  assert.equal(
    harness.elements.textExtractionOcrActivationDisclosureModal.getAttribute('aria-hidden'),
    'true'
  );
});

test('OCR activation disclosure live translation preserves its pending prompt and focused control', async () => {
  const harness = createHarness({ languageDirection: 'rtl' });
  const promptPromise = harness.prompt();
  const { elements } = harness;
  const proceedFocusCount = elements.textExtractionOcrActivationDisclosureProceed.focusCount;

  harness.setLanguageDirection('ltr');
  harness.setTranslation(
    'renderer.text_extraction.ocr_activation_disclosure.title',
    'Revisar activación de OCR de Google'
  );
  harness.setTranslation(
    'renderer.text_extraction.ocr_activation_disclosure.proceed_button',
    'Continuar con Google'
  );
  harness.applyTranslations();

  assert.equal(elements.textExtractionOcrActivationDisclosureModal.getAttribute('aria-hidden'), 'false');
  assert.equal(elements.textExtractionOcrActivationDisclosureModal.dir, 'ltr');
  assert.equal(elements.textExtractionOcrActivationDisclosurePanel.dir, 'ltr');
  assert.equal(elements.textExtractionOcrActivationDisclosureTitle.textContent, 'Revisar activación de OCR de Google');
  assert.equal(elements.textExtractionOcrActivationDisclosureProceed.textContent, 'Continuar con Google');
  assert.equal(elements.textExtractionOcrActivationDisclosureProceed.focusCount, proceedFocusCount);

  elements.textExtractionOcrActivationDisclosureCancel.dispatch('click');
  assert.equal(await promptPromise, false);
});
