// electron/language_preload.js
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  setLanguage: async (lang) => {
    const languageId = typeof lang === 'string' ? lang.trim() : '';
    const res = await ipcRenderer.invoke('set-language', languageId);
    if (res && res.ok === true) {
      try {
        ipcRenderer.send('language-selected', res.language);
      } catch (error) {
        console.error('Language selection succeeded, but language-selected notification failed:', error);
        throw error;
      }
    }
    return res;
  },
  getAvailableLanguages: () => ipcRenderer.invoke('get-available-languages'),
  getCurrentLanguage: () => ipcRenderer.invoke('get-current-language'),
  reportBootstrapFailure: () => ipcRenderer.invoke('language-chooser-bootstrap-failure'),
};

contextBridge.exposeInMainWorld('languageAPI', api);
