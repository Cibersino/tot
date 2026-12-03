// electron/reading_test_result_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

let latestInitData = null;
const initDataListeners = new Set();

ipcRenderer.on('reading-test-result-init', (_event, payload) => {
  latestInitData = payload;
  for (const listener of initDataListeners) {
    try {
      listener(payload);
    } catch (error) {
      console.error('reading-test-result-init callback error:', error);
    }
  }
});

contextBridge.exposeInMainWorld('readingTestResultAPI', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  reportRendererI18nFailure: (payload) => ipcRenderer.send('renderer-i18n-failed', payload),
  onSettingsChanged: (cb) => {
    if (typeof cb !== 'function') {
      console.error('readingTestResultAPI.onSettingsChanged called with non-function callback:', cb);
      return () => {};
    }
    const listener = (_event, settings) => {
      try {
        cb(settings);
      } catch (error) {
        console.error('reading-test-result settings callback error:', error);
      }
    };
    ipcRenderer.on('settings-updated', listener);
    return () => {
      try {
        ipcRenderer.removeListener('settings-updated', listener);
      } catch (error) {
        console.error('removeListener error (reading-test-result settings-updated):', error);
      }
    };
  },
  onInitData: (cb) => {
    if (typeof cb !== 'function') {
      console.error('readingTestResultAPI.onInitData called with non-function callback:', cb);
      return () => {};
    }

    initDataListeners.add(cb);

    // Replay the latest init synchronously to each new subscriber when the payload is non-null.
    if (latestInitData !== null) {
      try {
        cb(latestInitData);
      } catch (error) {
        console.error('reading-test-result-init callback error:', error);
      }
    }

    return () => {
      try {
        initDataListeners.delete(cb);
      } catch (error) {
        console.error('reading-test-result-init unsubscribe failed (ignored):', error);
      }
    };
  },
});
