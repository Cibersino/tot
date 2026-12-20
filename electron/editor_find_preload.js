// electron/editor_find_preload.js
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

const api = {
  setQuery: (query) => ipcRenderer.invoke('editor-find-set-query', query),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  next: () => ipcRenderer.invoke('editor-find-next'),
  prev: () => ipcRenderer.invoke('editor-find-prev'),
  replaceCurrent: (replacement) => ipcRenderer.invoke('editor-find-replace-current', replacement),
  replaceAll: (replacement) => ipcRenderer.invoke('editor-find-replace-all', replacement),
  toggleExpanded: () => ipcRenderer.invoke('editor-find-toggle-expanded'),
  close: () => ipcRenderer.invoke('editor-find-close'),
  onInit: (cb) => subscribe(
    'editor-find-init', cb,
    'editorFindAPI.onInit called with non-function callback:',
    'editor-find-init callback error:',
    'editor-find-init unsubscribe error:'
  ),
  onState: (cb) => subscribe(
    'editor-find-state', cb,
    'editorFindAPI.onState called with non-function callback:',
    'editor-find-state callback error:',
    'editor-find-state unsubscribe error:'
  ),
  onFocusTarget: (cb) => subscribe(
    'editor-find-focus-target', cb,
    'editorFindAPI.onFocusTarget called with non-function callback:',
    'editor-find-focus-target callback error:',
    'editor-find-focus-target unsubscribe error:'
  ),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb,
    'editorFindAPI.onSettingsChanged called with non-function callback:',
    'editor-find settings callback error:',
    'editor-find settings unsubscribe error:'
  ),
};

contextBridge.exposeInMainWorld('editorFindAPI', api);
