// electron/navigation_protection.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Install navigation and window-opening restrictions when BrowserWindows are created.
// - Verify protection before returning or showing a window from createWindow.
// - Attempt to dispose of failed windows and terminate if disposal cannot be confirmed.

// =============================================================================
// Logger and shared state
// =============================================================================

const Log = require('./log');
const log = Log.get('navigation-protection');

let controller = null;
let disposingFailedWindow = false;

// =============================================================================
// Protection installation and window creation
// =============================================================================

function install({ app }) {
  if (controller) throw new Error('[navigation-protection] already installed');
  const results = new WeakMap();
  let containmentFailed = false;

  function contain(win, error) {
    try {
      // Main suppresses its ordinary last-window quit while disposal is in progress.
      disposingFailedWindow = true;
      if (!win.isDestroyed()) win.destroy();
      if (!win.isDestroyed()) throw new Error('BrowserWindow remained alive after destruction');
    } catch (containmentError) {
      containmentFailed = true;
      log.error('Navigation protection failure could not be contained; terminating application:', error, containmentError);
      try {
        app.exit(1);
      } catch (exitError) {
        log.error('Navigation protection terminal exit failed:', exitError);
        process.exit(1);
      }
    } finally {
      disposingFailedWindow = false;
    }
  }

  app.on('browser-window-created', (_event, win) => {
    try {
      if (containmentFailed) throw new Error('Navigation protection is in terminal failure state');
      const contents = win.webContents;
      contents.on('will-frame-navigate', (event) => event.preventDefault());
      contents.setWindowOpenHandler(() => ({ action: 'deny' }));
      contents.on('will-redirect', (event) => event.preventDefault());
      results.set(win, { ok: true });
    } catch (error) {
      results.set(win, { ok: false, error });
      log.error('BrowserWindow navigation protection establishment failed:', error);
    }
  });

  controller = { results, contain, isTerminal: () => containmentFailed };
}

function createWindow(BrowserWindow, options) {
  if (!controller || controller.isTerminal()) {
    throw new Error('[navigation-protection] protection unavailable; cannot create window');
  }
  const win = new BrowserWindow({ ...options, show: false });
  const result = controller.results.get(win);
  if (!result || !result.ok || win.isDestroyed()) {
    const error = result && result.error
      ? result.error : new Error('[navigation-protection] window protection was not established');
    controller.contain(win, error);
    throw error;
  }
  if (options.show !== false) {
    try {
      win.show();
    } catch (error) {
      controller.contain(win, error);
      throw error;
    }
  }
  return win;
}

// =============================================================================
// Module surface
// =============================================================================

module.exports = { install, createWindow, isDisposingFailedWindow: () => disposingFailedWindow };

// =============================================================================
// End of electron/navigation_protection.js
// =============================================================================
