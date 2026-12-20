// electron/text_time_calculator_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  onSettingsChanged: (cb) => {
    const listener = (_event, settings) => {
      try {
        cb(settings);
      } catch (error) {
        console.error('settings callback error:', error);
      }
    };

    ipcRenderer.on('settings-updated', listener);

    return () => {
      try {
        ipcRenderer.removeListener('settings-updated', listener);
      } catch (error) {
        console.error('Text-time calculator settings listener removal failed (ignored):', error);
      }
    };
  },
};

contextBridge.exposeInMainWorld('textTimeCalculatorAPI', api);
