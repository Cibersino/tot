// electron/task_editor_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');


let lastInitData = null;

// Always-on listener: main may send 'task-editor-init' before renderer registers onInit.
ipcRenderer.on('task-editor-init', (_e, data) => {
  lastInitData = data;
});

function subscribe(channel, callback, callbackErrorMessage, removeErrorMessage) {
  const listener = (_event, payload) => {
    try {
      callback(payload);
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

function onInit(cb) {
  if (typeof cb !== 'function') {
    console.error('taskEditorAPI.onInit called with non-function callback:', cb);
    return () => {};
  }

  const unsubscribe = subscribe(
    'task-editor-init', cb, 'task-editor-init callback error:', 'removeListener error (task-editor-init):'
  );

  // Deliver the latest early init synchronously; subsequent inits arrive through the live listener.
  if (lastInitData !== null) {
    try {
      cb(lastInitData);
    } catch (error) {
      console.error('task-editor-init replay callback error:', error);
    }
  }
  return unsubscribe;
}

const api = {
  onInit,
  reportTerminalState: (payload) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('taskEditorAPI.reportTerminalState requires an object');
    }
    ipcRenderer.send('task-editor-terminal', payload);
  },
  saveTaskList: (payload) => ipcRenderer.invoke('task-list-save', payload),
  deleteTaskList: (path) => ipcRenderer.invoke('task-list-delete', { path }),
  selectTaskFile: () => ipcRenderer.invoke('task-file-select'),
  selectTaskFiles: () => ipcRenderer.invoke('task-files-select'),
  selectTaskRowSnapshot: () => ipcRenderer.invoke('current-text-snapshot-select'),
  inspectTaskRowSnapshot: (snapshotRelPath) => ipcRenderer.invoke(
    'current-text-snapshot-inspect',
    { snapshotRelPath }
  ),
  loadTaskRowSnapshot: (snapshotRelPath) => ipcRenderer.invoke('current-text-snapshot-load', { snapshotRelPath }),
  listLibrary: () => ipcRenderer.invoke('task-library-list'),
  saveLibraryEntry: (entry) => ipcRenderer.invoke('task-library-save', { entry }),
  deleteLibraryEntry: (texto) => ipcRenderer.invoke('task-library-delete', { texto }),
  openTaskLink: (raw) => ipcRenderer.invoke('task-open-link', { raw }),
  getColumnLayout: () => ipcRenderer.invoke('task-columns-load'),
  saveColumnLayout: (record) => ipcRenderer.invoke('task-columns-save', { record }),
  setDirtyState: (payload) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || typeof payload.dirty !== 'boolean' || !Number.isInteger(payload.initId)) {
      throw new Error('taskEditorAPI.setDirtyState requires dirty and initId');
    }
    ipcRenderer.send('task-editor-dirty-state', payload);
  },
  getSettings: () => ipcRenderer.invoke('get-settings'),
  onSettingsChanged: (cb) => subscribe(
    'settings-updated', cb, 'task editor settings callback error:', 'removeListener error (settings-updated):'
  ),
  onRequestClose: (cb) => subscribe(
    'task-editor-request-close', () => cb(), 'task editor close request callback error:',
    'removeListener error (task-editor-request-close):'
  ),
  respondToClose: (payload) => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('taskEditorAPI.respondToClose requires an object');
    }
    ipcRenderer.send('task-editor-close-response', payload);
  },
};

contextBridge.exposeInMainWorld('taskEditorAPI', api);
