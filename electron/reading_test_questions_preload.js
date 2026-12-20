// electron/reading_test_questions_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb, invalidMessage, callbackErrorMessage, unsubscribeErrorMessage) {
  if (typeof cb !== 'function') {
    console.error(invalidMessage, cb);
    return () => {};
  }

  const listener = (_event, payload) => {
    try {
      cb(payload);
    } catch (error) {
      console.error(callbackErrorMessage, error);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => {
    try {
      ipcRenderer.removeListener(channel, listener);
    } catch (error) {
      console.error(unsubscribeErrorMessage, error);
    }
  };
}

contextBridge.exposeInMainWorld('readingTestQuestionsAPI', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  openExternalUrl: (url) => ipcRenderer.invoke('open-external-url', url),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb,
    'readingTestQuestionsAPI.onSettingsChanged called with non-function callback:',
    'reading-test-questions settings callback error:',
    'reading-test-questions settings listener removal failed (ignored):'
  ),
  onInitData: (cb) => subscribe(
    'reading-test-questions-init', cb,
    'readingTestQuestionsAPI.onInitData called with non-function callback:',
    'reading-test-questions-init callback error:',
    'reading-test-questions-init unsubscribe failed (ignored):'
  ),
});
