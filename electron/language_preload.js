// electron/language_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  setLanguage: async (lang) => {
    const languageId = typeof lang === 'string' ? lang.trim() : '';
    return ipcRenderer.invoke('set-language', languageId);
  },
  getAvailableLanguages: () => ipcRenderer.invoke('get-available-languages'),
  getCurrentLanguage: () => ipcRenderer.invoke('get-current-language'),
  reportBootstrapFailure: () => ipcRenderer.invoke('language-chooser-bootstrap-failure'),
};

contextBridge.exposeInMainWorld('languageAPI', api);
