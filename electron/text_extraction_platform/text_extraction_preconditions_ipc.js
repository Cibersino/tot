// electron/text_extraction_platform/text_extraction_preconditions_ipc.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-process IPC wrapper for text extraction start preconditions.
// Responsibilities:
// - Validate registration dependencies for the precondition IPC path.
// - Validate the shape of the injected precondition context before decisions.
// - Normalize open secondary-window entries into the log/result surface.
// - Return a structured ready, blocked, or failure result for the renderer.
// - Keep precondition rejection diagnostics local to this IPC boundary.

// =============================================================================
// Imports / logger
// =============================================================================

const { BrowserWindow } = require('electron');
const Log = require('../log');

const log = Log.get('text-extraction-preconditions');

// =============================================================================
// Helpers
// =============================================================================

function assertValidPreconditionContext(context) {
  if (!context || typeof context !== 'object') {
    throw new Error('text-extraction precondition context invalid');
  }
  if (!Array.isArray(context.openSecondaryWindows)) {
    throw new Error('text-extraction precondition context missing openSecondaryWindows array');
  }
  if (typeof context.stopwatchRunning !== 'boolean') {
    throw new Error('text-extraction precondition context missing stopwatchRunning boolean');
  }

  for (const item of context.openSecondaryWindows) {
    if (!item || typeof item !== 'object') {
      throw new Error('text-extraction precondition window entry invalid');
    }
    if (typeof item.id !== 'string' || !item.id.trim()) {
      throw new Error('text-extraction precondition window entry missing id');
    }
    if (typeof item.isOpen !== 'boolean') {
      throw new Error('text-extraction precondition window entry missing isOpen boolean');
    }
  }
}

function normalizeWindowEntries(rawWindows) {
  const list = Array.isArray(rawWindows) ? rawWindows : [];
  const normalized = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    const isOpen = !!item.isOpen;
    if (!id || !isOpen) continue;
    normalized.push({ id, label: label || id });
  }

  return normalized;
}

function buildBlockedResult({ openSecondaryWindows, stopwatchRunning }) {
  const reasons = [];
  if (openSecondaryWindows.length > 0) reasons.push('secondary_windows_open');
  if (stopwatchRunning) reasons.push('stopwatch_running');
  let guidanceKey = 'renderer.text_extraction.alerts.precondition_blocked';
  if (reasons.length === 1) {
    guidanceKey = openSecondaryWindows.length > 0
      ? 'renderer.text_extraction.alerts.precondition_windows_open'
      : 'renderer.text_extraction.alerts.precondition_stopwatch_running';
  }

  return {
    ok: true,
    canStart: false,
    state: 'precondition_rejected',
    reasons,
    guidanceKey,
    detailsSafeForLogs: {
      openSecondaryWindowIds: openSecondaryWindows.map((w) => w.id),
      openSecondaryWindowCount: openSecondaryWindows.length,
      stopwatchRunning: !!stopwatchRunning,
    },
  };
}

function buildReadyResult() {
  return {
    ok: true,
    canStart: true,
    state: 'ready',
    reasons: [],
    guidanceKey: '',
    detailsSafeForLogs: {
      openSecondaryWindowIds: [],
      openSecondaryWindowCount: 0,
      stopwatchRunning: false,
    },
  };
}

function isAuthorizedSender(event, mainWin) {
  try {
    const senderWin = event && event.sender
      ? BrowserWindow.fromWebContents(event.sender)
      : null;
    if (!mainWin || senderWin !== mainWin) {
      log.warnOnce(
        'text_extraction_preconditions.unauthorized',
        'text-extraction-check-preconditions unauthorized (ignored).'
      );
      return false;
    }
    return true;
  } catch (error) {
    log.warn('text-extraction-check-preconditions sender validation failed:', error);
    return false;
  }
}

// =============================================================================
// IPC registration / handler
// =============================================================================

function registerIpc(ipcMain, { getWindows, getPreconditionContext } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[text_extraction_preconditions] registerIpc requires ipcMain');
  }
  if (typeof getWindows !== 'function') {
    throw new Error('[text_extraction_preconditions] registerIpc requires getWindows()');
  }
  if (typeof getPreconditionContext !== 'function') {
    throw new Error('[text_extraction_preconditions] registerIpc requires getPreconditionContext()');
  }

  const resolveMainWin = () => {
    const windows = getWindows() || {};
    return windows.mainWin || null;
  };

  ipcMain.handle('text-extraction-check-preconditions', async (event) => {
    try {
      const mainWin = resolveMainWin();
      if (!isAuthorizedSender(event, mainWin)) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }

      const context = getPreconditionContext();
      assertValidPreconditionContext(context);
      const openSecondaryWindows = normalizeWindowEntries(context.openSecondaryWindows);
      const stopwatchRunning = context.stopwatchRunning;

      if (openSecondaryWindows.length > 0 || stopwatchRunning) {
        const blocked = buildBlockedResult({
          openSecondaryWindows,
          stopwatchRunning,
        });
        log.warn('text-extraction precondition_rejected:', blocked.detailsSafeForLogs);
        return blocked;
      }

      return buildReadyResult();
    } catch (error) {
      log.error('text-extraction precondition check failed:', error);
      return {
        ok: false,
        canStart: false,
        state: 'failure',
        reasons: ['precondition_check_failed'],
        guidanceKey: 'renderer.text_extraction.alerts.precondition_error',
        detailsSafeForLogs: {
          errorName: String(error && error.name ? error.name : 'Error'),
          errorMessage: String(error && error.message ? error.message : error || ''),
        },
      };
    }
  });
}

// =============================================================================
// Module surface
// =============================================================================

module.exports = {
  registerIpc,
};

// =============================================================================
// End of electron/text_extraction_platform/text_extraction_preconditions_ipc.js
// =============================================================================


