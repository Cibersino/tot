// electron/editor_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribeWithUnsub(channel, cb, callbackErrorMessage, removeErrorMessage) {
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
      console.error(removeErrorMessage, error);
    }
  };
}

const api = {
  getInitialCurrentTextSnapshot: () => ipcRenderer.invoke('get-editor-current-text-snapshot'),
  setCurrentText: (payload) => ipcRenderer.invoke('set-current-text', payload),
  getAppConfig: () => ipcRenderer.invoke('get-app-config'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  getEditorState: () => ipcRenderer.invoke('get-editor-state'),
  reportBasePresentationState: (payload) => ipcRenderer.send('editor-report-base-presentation-state', payload),
  reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
  setSpellcheckEnabled: (enabled) => ipcRenderer.invoke('set-editor-spellcheck-enabled', enabled),
  setEditorFontSizePx: (fontSizePx) => ipcRenderer.invoke('set-editor-font-size-px', fontSizePx),
  setMaximizedTextWidthPx: (textWidthPx) => ipcRenderer.invoke('set-editor-maximized-text-width-px', textWidthPx),
  onReplaceRequest: (cb) => subscribeWithUnsub(
    'editor-replace-request',
    cb,
    'editor-replace-request callback error:',
    'removeListener error (editor-replace-request):'
  ),
  sendReplaceResponse: (payload) => ipcRenderer.send('editor-replace-response', payload),
  onExternalUpdate: (cb) => subscribeWithUnsub(
    'editor-text-updated',
    cb,
    'editor-text-updated callback error:',
    'removeListener error (editor-text-updated):'
  ),
  onSettingsChanged: (cb) => subscribeWithUnsub(
    'settings-updated',
    cb,
    'editor settings callback error:',
    'removeListener error (settings-updated):'
  ),
  onEditorStateChanged: (cb) => subscribeWithUnsub(
    'editor-state-changed',
    cb,
    'editor-state-changed callback error:',
    'removeListener error (editor-state-changed):'
  ),
  onEditorFontSizePersistenceFailed: (cb) => subscribeWithUnsub(
    'editor-font-size-persistence-failed',
    cb,
    'editor-font-size-persistence-failed callback error:',
    'removeListener error (editor-font-size-persistence-failed):'
  ),
  onReadingTestPrestartStateChanged: (cb) => subscribeWithUnsub(
    'reading-test-prestart-state-changed',
    cb,
    'reading-test-prestart-state-changed callback error:',
    'removeListener error (reading-test-prestart-state-changed):'
  )
};

contextBridge.exposeInMainWorld('editorAPI', api);
