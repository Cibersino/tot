'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadLanguagePreload() {
  const invoked = [];
  const sent = [];
  let exposedApi = null;

  const ipcRenderer = {
    invoke(channel, payload) {
      invoked.push({ channel, payload });
      if (channel === 'get-current-language') return Promise.resolve('ar');
      if (channel === 'get-available-languages') {
        return Promise.resolve([{ id: 'ar', label: 'العربية', localeTag: 'ar', searchTerms: ['árabe', 'Arabic'] }]);
      }
      return Promise.resolve({ ok: true, language: payload });
    },
    send(channel, payload) {
      sent.push({ channel, payload });
    },
  };

  const sandbox = {
    require(request) {
      if (request === 'electron') {
        return {
          contextBridge: {
            exposeInMainWorld(name, api) {
              exposedApi = { name, api };
            },
          },
          ipcRenderer,
        };
      }
      return require(request);
    },
    module: { exports: {} },
    exports: {},
    console,
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../../electron/language_preload.js'),
    'utf8'
  );
  vm.runInContext(source, sandbox, { filename: 'electron/language_preload.js' });

  return { exposedApi, invoked, sent };
}

test('language preload exposes narrow reads for available and current languages', async () => {
  const { exposedApi, invoked } = loadLanguagePreload();

  assert.equal(exposedApi.name, 'languageAPI');
  const availableLanguages = await exposedApi.api.getAvailableLanguages();
  const currentLanguage = await exposedApi.api.getCurrentLanguage();

  assert.deepEqual(invoked, [
    { channel: 'get-available-languages', payload: undefined },
    { channel: 'get-current-language', payload: undefined },
  ]);
  assert.deepEqual(availableLanguages, [{ id: 'ar', label: 'العربية', localeTag: 'ar', searchTerms: ['árabe', 'Arabic'] }]);
  assert.equal(currentLanguage, 'ar');
});

test('language preload forwards an exact trimmed application-language ID', async () => {
  const { exposedApi, invoked, sent } = loadLanguagePreload();

  await exposedApi.api.setLanguage(' zh-Hans ');

  assert.deepEqual(invoked, [
    { channel: 'set-language', payload: 'zh-Hans' },
  ]);
  assert.deepEqual(sent, []);
});

test('language preload exposes only the chooser bootstrap-failure report channel', async () => {
  const { exposedApi, invoked } = loadLanguagePreload();

  await exposedApi.api.reportBootstrapFailure();

  assert.deepEqual(invoked, [
    { channel: 'language-chooser-bootstrap-failure', payload: undefined },
  ]);
});
