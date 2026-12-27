'use strict';

const path = require('node:path');
const { randomUUID } = require('node:crypto');

// The entry flow owns one selection from acquisition through its final result.
// Only the native picker and the isolated preload can supply its source paths.
function createController({ getMainWindow }) {
  let current = null;

  function isAuthorized(event) {
    const mainWin = getMainWindow();
    return Boolean(mainWin && !mainWin.isDestroyed()
      && event?.sender === mainWin.webContents
      && event.senderFrame && event.senderFrame === mainWin.webContents.mainFrame);
  }

  function ownsSelection(event, selectionId) {
    return current && current.id === selectionId
      && current.sender === event.sender
      && current.frame === event.senderFrame;
  }

  function begin(event) {
    if (!isAuthorized(event)) return { ok: false, code: 'UNAUTHORIZED' };
    // Only an acquisition still in progress can block another one. An
    // accepted selection is superseded even if Entry's cleanup IPC was lost.
    if (current && !current.paths) return { ok: false, code: 'SELECTION_ACTIVE' };

    const selectionId = randomUUID();
    current = { id: selectionId, sender: event.sender, frame: event.senderFrame, paths: null };
    return { ok: true, selectionId };
  }

  function release(event, selectionId) {
    if (!isAuthorized(event)) return { ok: false, code: 'UNAUTHORIZED' };
    if (ownsSelection(event, selectionId)) current = null;
    return { ok: true };
  }

  function accept(event, selectionId, filePaths) {
    if (!isAuthorized(event)) return { ok: false, code: 'UNAUTHORIZED' };
    if (!ownsSelection(event, selectionId) || current.paths) {
      return { ok: false, code: 'INVALID_SELECTION' };
    }

    const selectedPaths = [];
    for (const source of Array.isArray(filePaths) ? filePaths : []) {
      const filePath = typeof source === 'string' ? source.trim() : '';
      if (path.isAbsolute(filePath) && !filePath.includes('\0')) {
        selectedPaths.push(path.resolve(filePath));
      }
    }
    if (!selectedPaths.length) {
      current = null;
      return { ok: false, code: 'NO_SELECTED_FILES' };
    }

    current.paths = new Set(selectedPaths);
    return { ok: true, selectionId, filePaths: selectedPaths };
  }

  function resolveFile(event, payload) {
    if (!isAuthorized(event)) return { ok: false, code: 'UNAUTHORIZED' };
    const { selectionId, filePath } = payload ?? {};
    if (typeof filePath !== 'string' || !filePath) {
      return { ok: false, code: 'INVALID_FILE_PATH' };
    }
    if (!ownsSelection(event, selectionId) || !current.paths?.has(filePath)) {
      return { ok: false, code: 'INVALID_SELECTION' };
    }
    return { ok: true, selectionId: current.id, filePath };
  }

  function attachWindow(win) {
    const contents = win.webContents;
    const revoke = () => {
      if (current?.sender === contents) current = null;
    };
    contents.on('did-navigate', revoke);
    contents.on('render-process-gone', revoke);
    contents.once('destroyed', revoke);
  }

  function registerIpc(ipcMain) {
    ipcMain.handle('text-extraction-claim-drop', (event, filePaths) => {
      const selection = begin(event);
      return selection.ok ? accept(event, selection.selectionId, filePaths) : selection;
    });
    ipcMain.handle('text-extraction-release-selection', (event, selectionId) => release(event, selectionId));
  }

  return { accept, attachWindow, begin, isAuthorized, registerIpc, release, resolveFile };
}

module.exports = { createController };
