// flotante_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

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

const api = {
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  // Receive status updates from main (channel is now 'crono-state')
  onState: (cb) => subscribe(
    'crono-state', cb, 'Floating Stopwatch state callback failed:',
    'Floating Stopwatch state listener removal failed (ignored):'
  ),

  // Send a toggle or reset command to main.
  sendCommand: (cmd) => {
    ipcRenderer.send('flotante-command', cmd);
  },

  // Get settings to know the language (reuses handler from main)
  getSettings: () => ipcRenderer.invoke('get-settings'),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb, 'settings callback error:',
    'Floating Stopwatch settings listener removal failed (ignored):'
  )
};

contextBridge.exposeInMainWorld('flotanteAPI', api);
