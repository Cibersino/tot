// electron/main_entry.js
'use strict';

// Establish profile ownership before evaluating Main and its startup services.

const { app, dialog } = require('electron');
const path = require('path');

const MAIN_ENTRY_FAILURE_TITLE = 'Problema de la aplicación';
const MAIN_ENTRY_FAILURE_MESSAGE = 'No se pudo iniciar toT. La aplicación se cerrará.';

function describeError(error) {
  try {
    if (error && typeof error.stack === 'string' && error.stack.trim()) {
      return error.stack.trim();
    }
  } catch {}

  try {
    return String(error);
  } catch {
    return '[unavailable error details]';
  }
}

function writeEarlyDiagnostic(message) {
  try {
    process.stderr.write(`${message}\n`);
  } catch {
    try {
      console.error(message);
    } catch {}
  }
}

function handleMainLoadFailure(error) {
  writeEarlyDiagnostic(`Fatal error while loading Main entry point:\n${describeError(error)}`);

  try {
    dialog.showErrorBox(MAIN_ENTRY_FAILURE_TITLE, MAIN_ENTRY_FAILURE_MESSAGE);
  } catch (noticeError) {
    writeEarlyDiagnostic(`Main entry failure notice could not be displayed:\n${describeError(noticeError)}`);
  }

  try {
    app.exit(1);
  } catch (exitError) {
    writeEarlyDiagnostic(`Main entry failure could not exit through Electron:\n${describeError(exitError)}`);
  }

  process.exit(1);
}

try {
  if (process.env.TOT_SMOKE_TEST === '1') {
    const smokeProfile = process.env.TOT_SMOKE_USER_DATA_DIR?.trim();
    if (!smokeProfile) throw new Error('Smoke startup requires an isolated userData directory.');
    app.setPath('userData', path.resolve(smokeProfile));
  }

  if (app.requestSingleInstanceLock()) {
    require('./main');
  } else {
    writeEarlyDiagnostic('Application profile ownership was not acquired.');
    app.exit(0);
  }
} catch (error) {
  handleMainLoadFailure(error);
}
