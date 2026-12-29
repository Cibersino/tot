// electron/reading_test_pool_import.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-owned reading-test pool import helpers + IPC.
// Responsibilities:
// - Open a native picker for one or more .json/.zip files.
// - Validate imported candidates against the reading-test pool contract.
// - Flatten valid zip entries into pool-file candidates.
// - Handle destination-filename duplicates explicitly before writing.
// - Install validated files into the local reading-test pool directory.

// =============================================================================
// Imports / logger
// =============================================================================

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const Log = require('./log');
const menuBuilder = require('./menu_builder');
const readingTestPool = require('./reading_test_pool');
const settingsState = require('./settings');
const {
  getReadingTestPoolImportStateFile,
  loadJson,
  saveJson,
} = require('./fs_storage');
const { getTextExtractionPlatformAdapter } = require('./text_extraction_platform/text_extraction_platform_adapter');

const log = Log.get('reading-test-pool-import');

// =============================================================================
// Constants / config
// =============================================================================

const IMPORT_CONFLICT_STRATEGY = Object.freeze({
  SKIP: 'skip',
  REPLACE: 'replace',
  CANCEL: 'cancel',
});
const DEFAULT_PICKER_STATE = Object.freeze({
  lastDirectory: '',
});

// =============================================================================
// Helpers: import candidates and pool writes
// =============================================================================

function readJsonTextWithBomStrip(filePath) {
  try {
    return {
      ok: true,
      text: fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''),
    };
  } catch (error) {
    return { ok: false, code: 'READ_FAILED', error };
  }
}

function parseJsonText(jsonText) {
  const source = typeof jsonText === 'string' ? jsonText.trim() : '';
  if (!source) return { ok: false, code: 'INVALID_JSON' };
  try {
    return { ok: true, data: JSON.parse(source) };
  } catch (error) {
    return { ok: false, code: 'INVALID_JSON', error };
  }
}

function normalizeDestinationName(rawName) {
  const fileName = path.basename(typeof rawName === 'string' ? rawName.trim() : '');
  if (!fileName || !fileName.toLowerCase().endsWith('.json')) return '';
  return fileName;
}

function buildCandidateFromJsonSource({ destinationName, jsonText, sourcePath, archiveEntryName = '' }) {
  const parseInfo = parseJsonText(jsonText);
  if (!parseInfo.ok) return { ok: false, code: parseInfo.code };

  const dataInfo = readingTestPool.sanitizePoolData(parseInfo.data);
  if (!dataInfo.ok) return { ok: false, code: dataInfo.code };

  return {
    ok: true,
    candidate: {
      destinationName,
      payload: dataInfo.data,
      sourcePath,
      archiveEntryName,
    },
  };
}

function collectJsonFileCandidate(filePath) {
  const destinationName = normalizeDestinationName(filePath);
  if (!destinationName) return { ok: false, code: 'INVALID_DESTINATION_NAME' };

  const textInfo = readJsonTextWithBomStrip(filePath);
  if (!textInfo.ok) {
    log.warn('Reading-test JSON file read failed:', filePath, textInfo.error);
    return { ok: false, code: textInfo.code };
  }

  return buildCandidateFromJsonSource({
    destinationName,
    jsonText: textInfo.text,
    sourcePath: filePath,
  });
}

function collectZipCandidates(zipPath) {
  const result = {
    candidates: [],
    failedValidation: 0,
    failedArchiveEntries: 0,
  };

  let zip;
  try {
    zip = new AdmZip(zipPath);
  } catch (error) {
    log.warn('Reading-test zip open failed:', zipPath, error);
    result.failedArchiveEntries += 1;
    return result;
  }

  const entries = Array.isArray(zip.getEntries()) ? zip.getEntries() : [];
  for (const entry of entries) {
    if (!entry || entry.isDirectory) continue;

    const destinationName = normalizeDestinationName(entry.entryName);
    if (!destinationName) continue;

    let entryText = '';
    try {
      entryText = entry.getData().toString('utf8').replace(/^\uFEFF/, '');
    } catch (error) {
      log.warn('Reading-test zip entry read failed:', { zipPath, entryName: entry.entryName }, error);
      result.failedArchiveEntries += 1;
      continue;
    }

    const candidateInfo = buildCandidateFromJsonSource({
      destinationName,
      jsonText: entryText,
      sourcePath: zipPath,
      archiveEntryName: entry.entryName,
    });
    if (!candidateInfo.ok) {
      result.failedValidation += 1;
      continue;
    }

    result.candidates.push(candidateInfo.candidate);
  }

  return result;
}

function scanImportCandidates(selectedPaths) {
  const candidates = [];
  let failedValidation = 0;
  let failedArchiveEntries = 0;

  const paths = Array.isArray(selectedPaths) ? selectedPaths : [];
  for (const sourcePath of paths) {
    const normalizedPath = typeof sourcePath === 'string' ? sourcePath.trim() : '';
    if (!normalizedPath) continue;

    const lower = normalizedPath.toLowerCase();
    if (lower.endsWith('.json')) {
      const candidateInfo = collectJsonFileCandidate(normalizedPath);
      if (!candidateInfo.ok) {
        failedValidation += 1;
        continue;
      }
      candidates.push(candidateInfo.candidate);
      continue;
    }

    if (lower.endsWith('.zip')) {
      const zipInfo = collectZipCandidates(normalizedPath);
      candidates.push(...zipInfo.candidates);
      failedValidation += zipInfo.failedValidation;
      failedArchiveEntries += zipInfo.failedArchiveEntries;
      continue;
    }

    failedValidation += 1;
  }

  return {
    candidates,
    failedValidation,
    failedArchiveEntries,
  };
}

function countUniqueDestinationNames(candidates) {
  const destinationNames = new Set();
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    if (candidate && typeof candidate.destinationName === 'string' && candidate.destinationName) {
      destinationNames.add(candidate.destinationName);
    }
  }
  return destinationNames.size;
}

function resolveImportDestinationIdentity(nativePoolRoot, destinationPath) {
  const identity = readingTestPool.resolvePoolEntryPhysicalIdentity(destinationPath);
  if (!identity.ok) return identity;

  const destinationName = path.relative(nativePoolRoot, identity.path);
  if (!destinationName || normalizeDestinationName(destinationName) !== destinationName) {
    return { ok: false, code: 'INVALID_POOL_DESTINATION' };
  }
  return { ok: true, path: identity.path, destinationName };
}

function buildImportResult(scanInfo, {
  canceled = false,
  imported = 0,
  skippedDuplicates = 0,
  failedWrites = 0,
  writtenDestinationNames = [],
} = {}) {
  return {
    ok: true,
    canceled,
    imported,
    skippedDuplicates,
    failedValidation: scanInfo.failedValidation,
    failedArchiveEntries: scanInfo.failedArchiveEntries,
    failedWrites,
    writtenDestinationNames,
  };
}

async function importSelectedFiles({
  selectedPaths,
  poolDir,
  resolveConflictStrategy,
} = {}) {
  const scanInfo = scanImportCandidates(selectedPaths);
  const requestedPoolDir = typeof poolDir === 'string' && poolDir.trim()
    ? path.resolve(poolDir)
    : '';
  const poolContext = readingTestPool.resolvePoolContext(
    requestedPoolDir ? { poolDir: requestedPoolDir } : {}
  );
  // Use the same path form for the root and its destinations, including Windows short-name aliases.
  const poolIdentity = poolContext.ok
    ? readingTestPool.resolvePoolEntryPhysicalIdentity(poolContext.poolCanonical)
    : poolContext;
  if (!poolIdentity.ok) {
    if (poolIdentity.error) {
      log.error('Reading-test import failed to resolve the pool context:', poolIdentity.code, poolIdentity.error);
    } else {
      log.error('Reading-test import failed to resolve the pool context:', poolIdentity.code);
    }
    return buildImportResult(scanInfo, {
      failedWrites: countUniqueDestinationNames(scanInfo.candidates),
    });
  }

  const candidates = scanInfo.candidates;

  const existingDestinations = new Map();
  const unreplaceableNames = new Set();
  for (const candidate of candidates) {
    const destinationInfo = readingTestPool.resolvePoolDestination(
      poolContext,
      candidate.destinationName
    );
    if (!destinationInfo.ok || !destinationInfo.entry.exists) {
      continue;
    }
    if (destinationInfo.entry.kind !== 'file') {
      unreplaceableNames.add(candidate.destinationName);
      continue;
    }

    const identity = resolveImportDestinationIdentity(poolIdentity.path, destinationInfo.destinationPath);
    if (!identity.ok) {
      log.warn('Reading-test import could not identify an existing destination:', candidate.destinationName, identity.code, identity.error);
      unreplaceableNames.add(candidate.destinationName);
    } else if (!existingDestinations.has(identity.path)) {
      existingDestinations.set(identity.path, candidate.destinationName);
    }
  }

  let conflictStrategy = IMPORT_CONFLICT_STRATEGY.SKIP;
  const duplicateNames = [...existingDestinations.values(), ...unreplaceableNames];
  if (duplicateNames.length > 0) {
    conflictStrategy = typeof resolveConflictStrategy === 'function'
      ? await resolveConflictStrategy({
        duplicateCount: duplicateNames.length,
        duplicateNames: duplicateNames.sort((a, b) => a.localeCompare(b)),
      })
      : IMPORT_CONFLICT_STRATEGY.SKIP;

    if (conflictStrategy === IMPORT_CONFLICT_STRATEGY.CANCEL) {
      return buildImportResult(scanInfo, {
        canceled: true,
        imported: 0,
        skippedDuplicates: 0,
        failedWrites: 0,
        writtenDestinationNames: [],
      });
    }
  }

  let imported = 0;
  let skippedDuplicates = 0;
  let failedWrites = 0;
  const seenDestinationNames = new Set();
  const writtenDestinationNames = [];

  for (const candidate of candidates) {
    if (seenDestinationNames.has(candidate.destinationName)) {
      skippedDuplicates += 1;
      continue;
    }
    seenDestinationNames.add(candidate.destinationName);

    const destinationInfo = readingTestPool.resolvePoolDestination(
      poolContext,
      candidate.destinationName
    );
    if (!destinationInfo.ok) {
      failedWrites += 1;
      log.error('Reading-test imported candidate destination inspection failed:', candidate.destinationName, destinationInfo.code);
      continue;
    }
    const destinationExists = destinationInfo.entry.exists;

    if (destinationExists && conflictStrategy === IMPORT_CONFLICT_STRATEGY.SKIP) {
      skippedDuplicates += 1;
      continue;
    }

    let destinationName = candidate.destinationName;
    let replace = false;
    if (destinationInfo.entry.kind === 'file' && conflictStrategy === IMPORT_CONFLICT_STRATEGY.REPLACE) {
      const identity = resolveImportDestinationIdentity(poolIdentity.path, destinationInfo.destinationPath);
      if (!identity.ok) {
        failedWrites += 1;
        log.error('Reading-test import could not identify a replacement destination:', destinationName, identity.code, identity.error);
        continue;
      }
      if (!existingDestinations.delete(identity.path)) {
        skippedDuplicates += 1;
        continue;
      }
      destinationName = identity.destinationName;
      replace = true;
    }

    const writeInfo = readingTestPool.writePoolJsonEntry(poolContext, destinationName, candidate.payload, { replace });
    if (!writeInfo.ok && writeInfo.code === 'DESTINATION_EXISTS') {
      skippedDuplicates += 1;
      continue;
    }
    if (writeInfo.ok) {
      imported += 1;
      writtenDestinationNames.push(destinationName);
      if (writeInfo.created && conflictStrategy === IMPORT_CONFLICT_STRATEGY.REPLACE && existingDestinations.size > 0) {
        const identity = resolveImportDestinationIdentity(poolIdentity.path, writeInfo.destinationPath);
        if (identity.ok) {
          existingDestinations.delete(identity.path);
        } else {
          log.warn('Reading-test import could not identify a newly created destination:', destinationName, identity.code, identity.error);
        }
      }
    } else {
      failedWrites += 1;
      const diagnostic = {
        destinationName: candidate.destinationName,
        code: writeInfo.code,
      };
      if (writeInfo.error) {
        log.error('Reading-test imported candidate write failed:', diagnostic, writeInfo.error);
      } else {
        log.error('Reading-test imported candidate write failed:', diagnostic);
      }
    }
  }

  return buildImportResult(scanInfo, {
    canceled: false,
    imported,
    skippedDuplicates,
    failedWrites,
    writtenDestinationNames,
  });
}

// =============================================================================
// Helpers: main-owned dialog copy and picker state
// =============================================================================

function getDialogTexts() {
  return menuBuilder.getDialogTexts(settingsState.getSettings().language);
}

function resolveDialogText(dialogTexts, key) {
  return menuBuilder.resolveDialogText(dialogTexts, key, {
    log,
  });
}

function normalizePickerState(rawState) {
  const state = rawState && typeof rawState === 'object' ? rawState : {};
  const lastDirectory = typeof state.lastDirectory === 'string'
    ? state.lastDirectory.trim()
    : '';
  return {
    lastDirectory,
  };
}

function readPickerState() {
  try {
    const statePath = getReadingTestPoolImportStateFile();
    const raw = loadJson(statePath, DEFAULT_PICKER_STATE);
    return {
      statePath,
      state: normalizePickerState(raw),
    };
  } catch (error) {
    log.warn('Failed to read reading-test pool import picker state (using defaults):', error);
    return {
      statePath: null,
      state: { ...DEFAULT_PICKER_STATE },
    };
  }
}

function persistPickerState(statePath, nextState) {
  if (!statePath) return;
  try {
    saveJson(statePath, nextState);
  } catch (error) {
    log.warn('Failed to persist reading-test pool import picker state (ignored):', error);
  }
}

function resolvePickerDefaultPath(platformAdapter, app, pickerState) {
  const persisted = platformAdapter.normalizePersistedDirectory(pickerState.lastDirectory);
  if (persisted) return persisted;
  return platformAdapter.resolveDefaultPickerPath({
    app,
    cwd: process.cwd(),
    log,
  });
}

// =============================================================================
// IPC registration / handler
// =============================================================================

function registerIpc(ipcMain, { getWindows, isReadingTestInteractionLocked } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[reading_test_pool_import] registerIpc requires ipcMain');
  }
  if (typeof getWindows !== 'function') {
    throw new Error('[reading_test_pool_import] registerIpc requires getWindows');
  }
  if (typeof isReadingTestInteractionLocked !== 'function') {
    throw new Error('[reading_test_pool_import] registerIpc requires isReadingTestInteractionLocked');
  }

  const { dialog, BrowserWindow, app } = require('electron');
  const platformAdapter = getTextExtractionPlatformAdapter(process.platform);

  function resolveMainWin() {
    const windows = getWindows() || {};
    return windows.mainWin || null;
  }

  function isAuthorizedSender(event, mainWin) {
    try {
      const senderWin = event && event.sender
        ? BrowserWindow.fromWebContents(event.sender)
        : null;
      if (!mainWin || senderWin !== mainWin) {
        log.warn(
          'reading-test-import-pool-files unauthorized or mainWin unavailable (ignored).'
        );
        return false;
      }
      return true;
    } catch (error) {
      log.warn('Reading-test import sender validation failed:', error);
      return false;
    }
  }

  ipcMain.handle('reading-test-import-pool-files', async (event) => {
    try {
      const mainWin = resolveMainWin();
      if (!isAuthorizedSender(event, mainWin)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }
      if (isReadingTestInteractionLocked()) {
        return {
          ok: false,
          code: 'SESSION_ACTIVE',
          guidanceKey: 'renderer.reading_test.alerts.precondition_blocked',
        };
      }

      const stateInfo = readPickerState();
      const defaultPath = resolvePickerDefaultPath(platformAdapter, app, stateInfo.state);
      const dialogTexts = getDialogTexts();
      const dialogResult = await dialog.showOpenDialog(mainWin, {
        defaultPath,
        filters: [
          { name: resolveDialogText(dialogTexts, 'reading_test_import_picker_files'), extensions: ['json', 'zip'] },
          { name: 'JSON', extensions: ['json'] },
          { name: 'ZIP', extensions: ['zip'] },
          { name: resolveDialogText(dialogTexts, 'all_files'), extensions: ['*'] },
        ],
        properties: ['openFile', 'multiSelections'],
      });

      if (!dialogResult) {
        log.error('reading-test-import-pool-files failed: showOpenDialog returned no result.');
        return {
          ok: false,
          code: 'IMPORT_FAILED',
          guidanceKey: 'renderer.reading_test.alerts.pool_import_failed',
        };
      }
      if (dialogResult.canceled) {
        return { ok: true, canceled: true };
      }
      if (!Array.isArray(dialogResult.filePaths)) {
        log.error('reading-test-import-pool-files failed: showOpenDialog returned invalid filePaths.');
        return {
          ok: false,
          code: 'IMPORT_FAILED',
          guidanceKey: 'renderer.reading_test.alerts.pool_import_failed',
        };
      }
      if (!dialogResult.filePaths.length) {
        log.warn(
          'reading-test-import-pool-files returned empty selection (treated as cancelled).'
        );
        return { ok: true, canceled: true };
      }

      const normalizedSelectedPaths = dialogResult.filePaths
        .map((filePath) => platformAdapter.normalizeSelectedFilePath(filePath))
        .filter(Boolean);
      if (!normalizedSelectedPaths.length) {
        log.warn(
          'reading-test-import-pool-files returned empty normalized selection (treated as cancelled).'
        );
        return { ok: true, canceled: true };
      }

      const normalizedFirstPath = normalizedSelectedPaths[0];
      const selectedDirectory = platformAdapter.normalizeSelectedDirectory(normalizedFirstPath);
      if (selectedDirectory) {
        persistPickerState(stateInfo.statePath, { lastDirectory: selectedDirectory });
      }

      const result = await importSelectedFiles({
        selectedPaths: normalizedSelectedPaths,
        resolveConflictStrategy: async ({ duplicateCount }) => {
          const conflictResult = await dialog.showMessageBox(mainWin, {
            type: 'question',
            title: resolveDialogText(dialogTexts, 'reading_test_import_conflict_title'),
            message: resolveDialogText(dialogTexts, 'reading_test_import_conflict_message'),
            detail: resolveDialogText(dialogTexts, 'reading_test_import_conflict_detail').replace('{count}', String(duplicateCount)),
            buttons: [
              resolveDialogText(dialogTexts, 'reading_test_import_conflict_skip'),
              resolveDialogText(dialogTexts, 'reading_test_import_conflict_replace'),
              resolveDialogText(dialogTexts, 'reading_test_import_conflict_cancel'),
            ],
            defaultId: 0,
            cancelId: 2,
            noLink: true,
          });

          if (!conflictResult || typeof conflictResult.response !== 'number') {
            throw new Error('reading-test-import-pool-files conflict dialog returned invalid result');
          }
          if (conflictResult.response === 2) {
            return IMPORT_CONFLICT_STRATEGY.CANCEL;
          }
          if (conflictResult.response === 1) {
            return IMPORT_CONFLICT_STRATEGY.REPLACE;
          }
          if (conflictResult.response !== 0) {
            throw new Error('reading-test-import-pool-files conflict dialog returned unsupported response');
          }
          return IMPORT_CONFLICT_STRATEGY.SKIP;
        },
      });

      if (result.writtenDestinationNames.length) {
        try {
          const stateUpdate = readingTestPool.clearImportedPoolEntriesState(result.writtenDestinationNames);
          if (stateUpdate.ok) return result;
          log.warn('Reading-test import state update failed after file import:', stateUpdate);
        } catch (error) {
          log.error('Reading-test import state update threw after file import:', error);
        }
        return { ...result, stateCleanupFailed: true };
      }

      return result;
    } catch (error) {
      log.error('reading-test-import-pool-files failed:', error);
      return {
        ok: false,
        code: 'IMPORT_FAILED',
        guidanceKey: 'renderer.reading_test.alerts.pool_import_failed',
      };
    }
  });
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  IMPORT_CONFLICT_STRATEGY,
  buildCandidateFromJsonSource,
  collectZipCandidates,
  importSelectedFiles,
  scanImportCandidates,
  registerIpc,
};

// =============================================================================
// End of electron/reading_test_pool_import.js
// =============================================================================
