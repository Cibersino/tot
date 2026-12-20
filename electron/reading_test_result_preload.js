// electron/reading_test_result_preload.js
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

contextBridge.exposeInMainWorld('readingTestResultAPI', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb,
    'readingTestResultAPI.onSettingsChanged called with non-function callback:',
    'reading-test-result settings callback error:',
    'reading-test-result settings listener removal failed (ignored):'
  ),
  onInitData: (cb) => subscribe(
    'reading-test-result-init', cb,
    'readingTestResultAPI.onInitData called with non-function callback:',
    'reading-test-result-init callback error:',
    'reading-test-result-init unsubscribe failed (ignored):'
  ),
});
