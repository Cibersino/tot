// electron/preset_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');


let lastInitData = null;

// Always-on listener: main may send 'preset-init' before renderer registers onInit.
ipcRenderer.on('preset-init', (_e, data) => {
  lastInitData = data;
});

function subscribe(channel, cb, callbackErrorMessage, unsubscribeErrorMessage) {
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

function onInit(cb) {
  if (typeof cb !== 'function') {
    console.error('presetAPI.onInit called with non-function callback:', cb);
    return () => {};
  }

  const unsubscribe = subscribe(
    'preset-init', cb, 'preset-init callback error:', 'preset-init unsubscribe failed (ignored):'
  );

  // Deliver the latest early init synchronously; subsequent inits arrive through the live listener.
  if (lastInitData !== null) {
    try {
      cb(lastInitData);
    } catch (error) {
      console.error('preset-init replay callback error:', error);
    }
  }
  return unsubscribe;
}

const api = {
  createPreset: (preset) => ipcRenderer.invoke('create-preset', preset),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),

  // Reliable init hook
  onInit,

  // Main handles confirmation and preset replacement.
  editPreset: (originalName, newPreset) =>
    ipcRenderer.invoke('edit-preset', { originalName, newPreset }),

  getSettings: () => ipcRenderer.invoke('get-settings'),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb, 'settings callback error:', 'preset settings unsubscribe failed (ignored):'
  ),
};

contextBridge.exposeInMainWorld('presetAPI', api);
