'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fileSelection = require('../../../electron/text_extraction_platform/text_extraction_file_selection');
const {
  installElectronModuleMock,
} = require('../../helpers/electron_module_mock');

function createIpcMainDouble() {
  const handlers = new Map();
  return {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
    async invoke(channel, event, ...args) {
      if (!handlers.has(channel)) {
        throw new Error(`No ipcMain.handle registered for ${channel}`);
      }
      return handlers.get(channel)(event, ...args);
    },
  };
}

function loadPicker(dialogOptions, { selectedPaths, settings } = {}) {
  const pickerModulePath = require.resolve('../../../electron/text_extraction_platform/text_extraction_file_picker_ipc');
  const settingsModulePath = require.resolve('../../../electron/settings');
  const fsStorageModulePath = require.resolve('../../../electron/fs_storage');
  const originalSettingsModule = require.cache[settingsModulePath];
  const originalFsStorageModule = require.cache[fsStorageModulePath];
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {},
  };
  const restoreElectronModule = installElectronModuleMock({
    app: {
      getPath() {
        return process.cwd();
      },
    },
    dialog: {
      async showOpenDialog(_mainWin, options) {
        dialogOptions.push(options);
        if (selectedPaths) return { canceled: false, filePaths: selectedPaths };
        return { canceled: true, filePaths: [] };
      },
    },
    BrowserWindow: {
      fromWebContents(webContents) {
        return webContents === senderWin.webContents ? senderWin : null;
      },
    },
  });

  require.cache[settingsModulePath] = {
    id: settingsModulePath,
    filename: settingsModulePath,
    loaded: true,
    exports: {
      getSettings() {
        if (settings) return settings;
        throw new Error('settings unavailable');
      },
    },
  };
  require.cache[fsStorageModulePath] = {
    id: fsStorageModulePath,
    filename: fsStorageModulePath,
    loaded: true,
    exports: {
      getTextExtractionStateFile() {
        return path.join(process.cwd(), 'unused-picker-state.json');
      },
      loadJson(_filePath, fallback) {
        return fallback;
      },
      saveJson() {},
    },
  };

  delete require.cache[pickerModulePath];
  const picker = require(pickerModulePath);

  function restore() {
    delete require.cache[pickerModulePath];
    if (originalSettingsModule) {
      require.cache[settingsModulePath] = originalSettingsModule;
    } else {
      delete require.cache[settingsModulePath];
    }
    if (originalFsStorageModule) {
      require.cache[fsStorageModulePath] = originalFsStorageModule;
    } else {
      delete require.cache[fsStorageModulePath];
    }
    restoreElectronModule();
  }

  return { picker, senderWin, restore };
}

test('text-extraction picker rejects when the admitted settings cache is unavailable', async (t) => {
  const dialogOptions = [];
  const { picker, senderWin, restore } = loadPicker(dialogOptions);
  t.after(restore);

  const ipcMain = createIpcMainDouble();
  const selection = fileSelection.createController({ getMainWindow: () => senderWin });
  senderWin.webContents.mainFrame = {};
  picker.registerIpc(ipcMain, {
    selection,
    getWindows() {
      return { mainWin: senderWin };
    },
  });

  const result = await ipcMain.invoke(
    'text-extraction-open-picker',
    { sender: senderWin.webContents, senderFrame: senderWin.webContents.mainFrame }
  );

  assert.deepEqual(result, {
    ok: false,
    code: 'PICKER_FAILED',
    error: 'Error: settings unavailable',
  });
  assert.deepEqual(dialogOptions, []);
});

test('the picker registers its native result with the same authority used for drops', async (t) => {
  const filePath = path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf');
  const dialogOptions = [];
  const { picker, senderWin, restore } = loadPicker(dialogOptions, {
    selectedPaths: [filePath],
    settings: { language: 'es' },
  });
  t.after(restore);
  const ipcMain = createIpcMainDouble();
  const selection = fileSelection.createController({ getMainWindow: () => senderWin });
  senderWin.webContents.mainFrame = {};
  const event = { sender: senderWin.webContents, senderFrame: senderWin.webContents.mainFrame };
  selection.registerIpc(ipcMain);
  picker.registerIpc(ipcMain, { getWindows: () => ({ mainWin: senderWin }), selection });

  const picked = await ipcMain.invoke('text-extraction-open-picker', event);
  assert.equal(picked.ok, true);
  assert.deepEqual(picked.filePaths, [filePath]);
  assert.equal(selection.resolveFile(event, { selectionId: picked.selectionId, filePath }).ok, true);
  assert.ok(dialogOptions[0].properties.includes('multiSelections'));

  await ipcMain.invoke('text-extraction-release-selection', event, picked.selectionId);
  assert.equal(selection.resolveFile(event, { selectionId: picked.selectionId, filePath }).code, 'INVALID_SELECTION');
});
