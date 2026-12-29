// electron/text_extraction_platform/text_extraction_file_picker_ipc.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-process IPC module for the text extraction file picker.
// Responsibilities:
// - Register the 'text-extraction-open-picker' IPC handler.
// - Enforce that only the main window can invoke the picker.
// - Resolve the initial picker directory from persisted state or platform defaults.
// - Persist the last selected directory when a valid file is chosen.
// - Normalize picker output before returning it to the renderer.

// =============================================================================
// Imports / logger
// =============================================================================

const { dialog, app } = require('electron');
const Log = require('../log');
const menuBuilder = require('../menu_builder');
const settingsState = require('../settings');
const { getTextExtractionStateFile, loadJson, saveJson } = require('../fs_storage');
const { getTextExtractionPlatformAdapter } = require('./text_extraction_platform_adapter');
const {
  getSupportedNativeExtensions,
  getSupportedOcrSourceExtensions,
} = require('./text_extraction_supported_formats');

const log = Log.get('text-extraction-picker');
const platformAdapter = getTextExtractionPlatformAdapter(process.platform);

// =============================================================================
// Constants / config
// =============================================================================

const PICKER_STATE_FALLBACK = Object.freeze({
  lastDirectory: '',
});

// =============================================================================
// Helpers
// =============================================================================

function normalizePickerState(rawState) {
  const state = rawState && typeof rawState === 'object' ? rawState : {};
  const lastDirectory = typeof state.lastDirectory === 'string'
    ? state.lastDirectory.trim()
    : '';
  return {
    lastDirectory,
  };
}

function resolveDefaultFolder() {
  return platformAdapter.resolveDefaultPickerPath({
    app,
    cwd: process.cwd(),
    log,
  });
}

function resolvePickerDefaultPath(pickerState) {
  const persisted = platformAdapter.normalizePersistedDirectory(pickerState.lastDirectory);
  if (persisted) return persisted;
  return resolveDefaultFolder();
}

function readPickerState() {
  try {
    const statePath = getTextExtractionStateFile();
    const raw = loadJson(statePath, PICKER_STATE_FALLBACK);
    return {
      statePath,
      state: normalizePickerState(raw),
    };
  } catch (error) {
    log.warn('Failed to read text extraction picker state (using defaults):', error);
    return {
      statePath: null,
      state: { ...PICKER_STATE_FALLBACK },
    };
  }
}

function persistPickerState(statePath, nextState) {
  if (!statePath) return;
  try {
    saveJson(statePath, nextState);
  } catch (error) {
    log.warn('Failed to persist text extraction picker state (ignored):', error);
  }
}

function getSupportedPickerExtensions() {
  const ordered = [
    ...getSupportedOcrSourceExtensions(),
    ...getSupportedNativeExtensions(),
  ];
  return ordered.filter((extension, index) => ordered.indexOf(extension) === index);
}

function getDialogTexts() {
  return menuBuilder.getDialogTexts(settingsState.getSettings().language);
}

function resolveDialogText(dialogTexts, key) {
  return menuBuilder.resolveDialogText(dialogTexts, key, {
    log,
  });
}

// =============================================================================
// IPC registration / handlers
// =============================================================================

function registerIpc(ipcMain, { getWindows, selection } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[text_extraction_picker] registerIpc requires ipcMain');
  }
  if (typeof getWindows !== 'function') {
    throw new Error('[text_extraction_picker] registerIpc requires getWindows');
  }
  if (!selection) {
    throw new Error('[text_extraction_picker] registerIpc requires selection');
  }

  const resolveMainWin = () => {
    const windows = getWindows() || {};
    return windows.mainWin || null;
  };

  ipcMain.handle('text-extraction-open-picker', async (event) => {
    const admission = selection.begin(event);
    if (!admission.ok) return admission;
    let retained = false;
    try {
      const mainWin = resolveMainWin();
      const stateInfo = readPickerState();
      const defaultPath = resolvePickerDefaultPath(stateInfo.state);
      const dialogTexts = getDialogTexts();

      const dialogResult = await dialog.showOpenDialog(mainWin, {
        defaultPath,
        filters: [
          {
            name: resolveDialogText(dialogTexts, 'text_extraction_picker_supported_files'),
            extensions: getSupportedPickerExtensions(),
          },
          { name: resolveDialogText(dialogTexts, 'all_files'), extensions: ['*'] },
        ],
        properties: ['openFile', 'multiSelections'],
      });

      if (!dialogResult || !Array.isArray(dialogResult.filePaths)) {
        log.warn('text-extraction-open-picker returned an invalid dialog result (treated as cancelled).');
        return { ok: true, canceled: true };
      }
      if (dialogResult.canceled) {
        return { ok: true, canceled: true };
      }
      if (!dialogResult.filePaths.length) {
        log.warn('text-extraction-open-picker returned no selected paths (treated as cancelled).');
        return { ok: true, canceled: true };
      }

      const accepted = selection.accept(event, admission.selectionId, dialogResult.filePaths);
      if (!accepted.ok) return accepted;
      const selectedDirectory = platformAdapter.normalizeSelectedDirectory(accepted.filePaths[0]);
      if (selectedDirectory) {
        persistPickerState(stateInfo.statePath, { lastDirectory: selectedDirectory });
      }

      retained = true;
      return { ...accepted, canceled: false };
    } catch (error) {
      log.error('text-extraction-open-picker failed:', error);
      return { ok: false, code: 'PICKER_FAILED', error: String(error) };
    } finally {
      if (!retained) selection.release(event, admission.selectionId);
    }
  });
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  registerIpc,
};

// =============================================================================
// End of electron/text_extraction_platform/text_extraction_file_picker_ipc.js
// =============================================================================
