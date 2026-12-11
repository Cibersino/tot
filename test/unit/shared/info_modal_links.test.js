'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createHarness({ observerAvailable = true, observerThrows = false } = {}) {
  let activeElement = null;
  let screenshots = [];
  const windowListeners = new Map();
  const modalOpeners = new Map();
  const modalFocusStack = [];
  const notifications = [];
  const logs = [];
  let openLabel = 'Enlarge image:';
  let modalObserverCallback;

  function createElement(tagName = 'div') {
    const attributes = {};
    const listeners = new Map();
    const children = [];
    const element = {
      tagName,
      id: '',
      textContent: '',
      className: '',
      dataset: {},
      alt: '',
      src: '',
      currentSrc: '',
      parentNode: null,
      scrollTop: 0,
      get _children() {
        return children;
      },
      appendChild(child) {
        if (child.parentNode) {
          const siblings = child.parentNode._children;
          siblings.splice(siblings.indexOf(child), 1);
        }
        child.parentNode = this;
        children.push(child);
        return child;
      },
      before(sibling) {
        const siblings = this.parentNode._children;
        sibling.parentNode = this.parentNode;
        siblings.splice(siblings.indexOf(this), 0, sibling);
      },
      addEventListener(type, handler) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(handler);
      },
      getListenerCount(type) {
        return (listeners.get(type) || []).length;
      },
      dispatch(type, event = {}) {
        const safeEvent = {
          target: this,
          preventDefault() {},
          stopImmediatePropagation() {},
          ...event,
        };
        return (listeners.get(type) || []).map((handler) => handler(safeEvent));
      },
      setAttribute(name, value) {
        attributes[name] = String(value);
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name)
          ? attributes[name]
          : null;
      },
      removeAttribute(name) {
        delete attributes[name];
      },
      contains(candidate) {
        if (candidate === this) return true;
        return children.some((child) => child.contains(candidate));
      },
      closest(selector) {
        let current = this;
        while (current) {
          if (selector === '.instrucciones-media img' && screenshots.includes(current)) return current;
          if (selector === '.info-media-open' && current.className.split(/\s+/).includes('info-media-open')) return current;
          if (selector === '[lang]' && current.getAttribute('lang') !== null) return current;
          if (selector === '[dir]' && current.getAttribute('dir') !== null) return current;
          if (selector === 'a' && current.tagName.toLowerCase() === 'a') return current;
          current = current.parentNode;
        }
        return null;
      },
      querySelector(selector) {
        const className = selector.startsWith('.') ? selector.slice(1) : '';
        const pending = children.slice();
        while (pending.length) {
          const candidate = pending.shift();
          if ((selector === 'img' && candidate.tagName.toLowerCase() === 'img')
            || (className && String(candidate.className).split(/\s+/).includes(className))) {
            return candidate;
          }
          pending.push(...candidate._children);
        }
        return null;
      },
      querySelectorAll(selector) {
        if (selector === '.instrucciones-media img') return screenshots.slice();
        if (selector === '.info-media-open-label') {
          return screenshots.map((screenshot) => screenshot.parentNode._children[0]);
        }
        return [];
      },
      focus() {
        activeElement = this;
      },
    };
    return element;
  }

  const body = createElement('body');
  const infoModal = createElement();
  infoModal.setAttribute('aria-hidden', 'false');
  const container = createElement();
  container.setAttribute('lang', 'es');
  container.setAttribute('dir', 'ltr');
  const createScreenshot = () => {
    const screenshot = createElement('img');
    screenshot.currentSrc = './example.png';
    screenshot.alt = 'Example screenshot';
    return screenshot;
  };
  screenshots = [createScreenshot()];
  container.appendChild(screenshots[0]);

  const document = {
    body,
    documentElement: { lang: 'en' },
    get activeElement() {
      return activeElement;
    },
    getElementById(id) {
      return id === 'infoModal' ? infoModal : null;
    },
    createElement,
  };

  const window = {
    getLogger() {
      return {
        debug() {},
        info() {},
        warn(...args) { logs.push({ level: 'warn', args }); },
        warnOnce() {},
        error(...args) { logs.push({ level: 'error', args }); },
        errorOnce() {},
      };
    },
    RendererIcons: {
      createIconButton({ className = '', ariaLabel = '' } = {}) {
        const button = createElement('button');
        button.className = className;
        button.setAttribute('aria-label', ariaLabel);
        return button;
      },
    },
    RendererI18n: {
      tRenderer(key) {
        const translations = {
          'renderer.info.media_lightbox.open_aria': openLabel,
          'renderer.info.media_lightbox.title': 'Expanded screenshot',
          'renderer.info.media_lightbox.close_aria': 'Close expanded screenshot',
        };
        return translations[key] || key;
      },
    },
    Notify: {
      activateModalFocus(modal, { initialFocus }) {
        modalOpeners.set(modal, activeElement);
        if (!modalFocusStack.includes(modal)) modalFocusStack.push(modal);
        initialFocus.focus();
      },
      deactivateModalFocus(modal) {
        const opener = modalOpeners.get(modal);
        modalOpeners.delete(modal);
        const modalIndex = modalFocusStack.indexOf(modal);
        if (modalIndex >= 0) modalFocusStack.splice(modalIndex);
        if (opener) opener.focus();
      },
      claimModalEscape(event, modal) {
        if (!event
          || event.key !== 'Escape'
          || event.defaultPrevented
          || modalFocusStack[modalFocusStack.length - 1] !== modal) {
          return false;
        }
        event.preventDefault();
        return true;
      },
      alert(key) { notifications.push(key); },
    },
    addEventListener(type, handler) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(handler);
    },
  };

  class MutationObserver {
    constructor(callback) { modalObserverCallback = callback; }
    observe() { if (observerThrows) throw new Error('observer failed'); }
  }

  const sandbox = {
    window,
    document,
    MutationObserver: observerAvailable ? MutationObserver : undefined,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/resource_openers.js'), 'utf8'), sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../public/js/info_modal_links.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'public/js/info_modal_links.js' });

  return {
    body,
    container,
    logs,
    notifications,
    window,
    setOpenTranslation(lang, label) {
      document.documentElement.lang = lang;
      openLabel = label;
    },
    createLink(href) {
      const link = createElement('a');
      link.setAttribute('href', href);
      link.href = href;
      container.appendChild(link);
      return link;
    },
    getActiveElement() {
      return activeElement;
    },
    getScreenshot() {
      return screenshots[0];
    },
    replaceScreenshot() {
      const replacement = createScreenshot();
      container._children.splice(0, container._children.length, replacement);
      replacement.parentNode = container;
      screenshots = [replacement];
      return replacement;
    },
    enhance() {
      window.InfoModalLinks.enhanceInfoModalScreenshots(container);
    },
    bind() {
      window.InfoModalLinks.bindInfoModalLinks(container);
    },
    getContainerListenerCount(type) {
      return container.getListenerCount(type);
    },
    pressEscape() {
      const event = {
        key: 'Escape',
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopImmediatePropagation() {},
      };
      (windowListeners.get('keydown') || []).forEach((handler) => handler(event));
      return event;
    },
    closeInfoModal() {
      infoModal.setAttribute('aria-hidden', 'true');
      modalObserverCallback();
    },
  };
}

test('Info link binding fails when the modal observer cannot be established', () => {
  assert.throws(() => createHarness({ observerAvailable: false }).bind(), /MutationObserver/);
  assert.throws(() => createHarness({ observerThrows: true }).bind(), /observer failed/);
});

test('Info screenshot enhancements survive content replacement with one delegated binding', () => {
  const harness = createHarness();
  const firstScreenshot = harness.getScreenshot();
  harness.enhance();
  harness.bind();

  const firstButton = firstScreenshot.parentNode;
  assert.equal(firstButton.tagName.toLowerCase(), 'button');
  assert.equal(firstButton.type, 'button');
  assert.equal(firstButton.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(firstButton.getAttribute('aria-labelledby'), `${firstButton._children[0].id} ${firstScreenshot.id}`);
  assert.equal(firstButton._children[0].textContent, 'Enlarge image:');
  assert.equal(firstButton._children[0].getAttribute('lang'), 'en');
  assert.equal(firstScreenshot.alt, 'Example screenshot');
  assert.equal(harness.getContainerListenerCount('click'), 1);
  assert.equal(harness.getContainerListenerCount('keydown'), 0);
  harness.setOpenTranslation('fr', 'Agrandir l’image :');
  harness.window.InfoModalLinks.applyTranslations();
  assert.equal(firstButton._children[0].textContent, 'Agrandir l’image :');
  assert.equal(firstButton._children[0].getAttribute('lang'), 'fr');

  harness.container.dispatch('click', { target: firstButton });

  const lightbox = harness.body._children[0];
  const panel = lightbox.querySelector('.info-media-lightbox-panel');
  const closeButton = lightbox.querySelector('.info-media-lightbox-close');
  assert.equal(lightbox.getAttribute('aria-hidden'), 'false');
  assert.equal(panel.getAttribute('aria-label'), 'Expanded screenshot');
  assert.equal(lightbox.querySelector('.info-media-lightbox-image').alt, 'Example screenshot');
  assert.equal(lightbox.querySelector('.info-media-lightbox-image').getAttribute('lang'), 'es');
  assert.equal(lightbox.querySelector('.info-media-lightbox-image').getAttribute('dir'), 'ltr');
  assert.equal(closeButton.getAttribute('aria-label'), 'Close expanded screenshot');
  assert.equal(closeButton.getAttribute('data-tot-tooltip'), null);
  assert.equal(harness.getActiveElement(), closeButton);

  harness.pressEscape();
  assert.equal(lightbox.getAttribute('aria-hidden'), 'true');
  assert.equal(harness.getActiveElement(), firstButton);

  const replacementScreenshot = harness.replaceScreenshot();
  harness.enhance();
  const replacementButton = replacementScreenshot.parentNode;
  assert.equal(replacementButton.tagName.toLowerCase(), 'button');
  assert.equal(replacementButton.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(harness.getContainerListenerCount('click'), 1);
  assert.equal(harness.getContainerListenerCount('keydown'), 0);
  harness.container.dispatch('click', { target: replacementScreenshot });

  assert.equal(lightbox.getAttribute('aria-hidden'), 'false');
  assert.equal(harness.getActiveElement(), closeButton);

  harness.closeInfoModal();
  assert.equal(lightbox.getAttribute('aria-hidden'), 'true');
});

test('Info links diagnose an intercepted hash with no matching target on each attempt', () => {
  const harness = createHarness();
  harness.bind();
  const link = harness.createLink('#missing-section');
  let prevented = 0;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    harness.container.dispatch('click', { target: link, preventDefault() { prevented += 1; } });
  }

  const missingTargets = harness.logs.filter((entry) => entry.args[0] === 'Info modal link target unavailable:');
  assert.equal(prevented, 2);
  assert.equal(missingTargets.length, 2);
  assert.deepEqual(missingTargets.map((entry) => entry.args[1]), ['missing-section', 'missing-section']);
  assert.deepEqual(harness.notifications, []);
});

test('Info screenshot activation diagnoses an unavailable image source', () => {
  const harness = createHarness();
  harness.enhance();
  harness.bind();
  const screenshot = harness.getScreenshot();
  screenshot.currentSrc = '';
  screenshot.src = '';
  let prevented = false;

  harness.container.dispatch('click', { target: screenshot, preventDefault() { prevented = true; } });

  assert.equal(prevented, true);
  assert.equal(harness.body._children[0].getAttribute('aria-hidden'), 'true');
  assert.ok(harness.logs.some((entry) => entry.args[0] === 'Info media lightbox could not open: screenshot source unavailable.'));
});

test('Info opening diagnostics remain distinct from notification failure', async () => {
  const harness = createHarness();
  harness.bind();
  harness.window.Notify.alert = () => { throw new Error('notification failed'); };
  const [completion] = harness.container.dispatch('click', { target: harness.createLink('appdoc:license') });
  await assert.rejects(completion, /notification failed/);
  assert.equal(harness.logs[0].level, 'warn');
  assert.match(harness.logs[0].args[0], /openAppDoc unavailable/);
  assert.equal(harness.logs.length, 1);
});

test('Info links acquire the current provider only for bridge actions', async () => {
  const harness = createHarness();
  harness.enhance();
  const calls = [];
  let reads = 0;
  let currentProvider = null;
  Object.defineProperty(harness.window, 'electronAPI', {
    configurable: true,
    get() { reads += 1; return currentProvider; },
  });
  harness.bind();
  assert.equal(reads, 0);

  harness.container.dispatch('click', { target: harness.getScreenshot() });
  const hash = harness.createLink('#');
  harness.container.scrollTop = 100;
  harness.container.dispatch('click', { target: hash });
  assert.equal(harness.container.scrollTop, 0);
  assert.equal(reads, 0);

  currentProvider = {
    openAppDoc(key) {
      assert.equal(this, currentProvider);
      calls.push(['doc', key]);
      return Promise.resolve({ ok: true });
    },
  };
  const doc = harness.createLink('appdoc:license');
  harness.container.dispatch('click', { target: doc });
  currentProvider = {
    openExternalUrl(url) {
      assert.equal(this, currentProvider);
      calls.push(['external', url]);
      return Promise.resolve({ ok: true });
    },
  };
  const external = harness.createLink('https://example.com/');
  harness.container.dispatch('click', { target: external });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [['doc', 'license'], ['external', 'https://example.com/']]);
  assert.equal(reads, 2);
  assert.deepEqual(harness.notifications, []);
});

test('Info bridge actions preserve missing and failed operation feedback', async () => {
  const harness = createHarness();
  harness.bind();
  const doc = harness.createLink('appdoc:license');
  const external = harness.createLink('https://example.com/');

  harness.container.dispatch('click', { target: doc });
  harness.container.dispatch('click', { target: external });
  harness.window.electronAPI = {
    openAppDoc() { return Promise.resolve({ ok: false, reason: 'not_found' }); },
    openExternalUrl() { return Promise.reject(new Error('request failed')); },
  };
  harness.container.dispatch('click', { target: doc });
  harness.container.dispatch('click', { target: external });
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(harness.notifications, [
    'renderer.info.appdoc.error',
    'renderer.info.external.error',
    'renderer.info.appdoc.missing',
    'renderer.info.external.error',
  ]);
  assert.deepEqual(harness.logs.map((entry) => entry.level), ['warn', 'warn', 'warn', 'error']);
});


test('Info links cancel middle activation for resources and manual fragments', () => {
  const harness = createHarness();
  harness.bind();
  for (const href of ['https://example.com/', '#faq']) {
    let prevented = false;
    harness.container.dispatch('auxclick', { target: harness.createLink(href), button: 1, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  }
  assert.deepEqual(harness.notifications, []);
});
