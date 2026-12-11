// electron/reading_test_session_windows.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Reading-test window helpers.
// Responsibilities:
// - Wait for Text Editor / Floating Stopwatch readiness and visibility.
// - Open the reading session windows.
// - Update the Text Editor prestart overlay state.
// - Open the result/questions modal windows.

// =============================================================================
// Imports
// =============================================================================

const { BrowserWindow } = require('electron');
const navigationProtection = require('./navigation_protection');

// =============================================================================
// Window readiness helpers
// =============================================================================

function hasLiveWebContents(win) {
  return !!(win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed());
}

function waitForWindowVisible(win, label, log, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!win || win.isDestroyed()) {
      reject(new Error(`READING_TEST_${label}_WINDOW_UNAVAILABLE`));
      return;
    }

    if (typeof win.isVisible === 'function' && win.isVisible()) {
      resolve();
      return;
    }

    let settled = false;
    let timeoutId = null;

    const cleanup = () => {
      try {
        win.removeListener('show', handleShow);
        win.removeListener('closed', handleClosed);
      } catch (error) {
        log.warn(`Reading-test ${label} window visibility cleanup failed (ignored):`, error);
      }
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const settle = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        reject(error);
        return;
      }
      resolve();
    };

    const handleShow = () => settle();
    const handleClosed = () => settle(new Error(`READING_TEST_${label}_WINDOW_CLOSED`));

    win.once('show', handleShow);
    win.once('closed', handleClosed);
    timeoutId = setTimeout(() => {
      settle(new Error(`READING_TEST_${label}_WINDOW_VISIBLE_TIMEOUT`));
    }, timeoutMs);
  });
}

function isWindowMainFrameLoading(win, log) {
  if (!hasLiveWebContents(win)) {
    return false;
  }

  if (typeof win.webContents.isLoadingMainFrame === 'function') {
    return win.webContents.isLoadingMainFrame();
  }

  log.warn('Reading-test renderer load: isLoadingMainFrame unavailable; using isLoading() fallback.');
  return win.webContents.isLoading();
}

function waitForWindowRendererLoad(win, label, log, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!hasLiveWebContents(win)) {
      reject(new Error(`READING_TEST_${label}_WINDOW_UNAVAILABLE`));
      return;
    }

    const { webContents } = win;
    if (!isWindowMainFrameLoading(win, log)) {
      resolve();
      return;
    }

    let settled = false;
    let timeoutId = null;

    const cleanup = () => {
      try {
        webContents.removeListener('did-finish-load', handleDidFinishLoad);
        webContents.removeListener('destroyed', handleDestroyed);
        win.removeListener('closed', handleClosed);
      } catch (error) {
        log.warn(`Reading-test ${label} renderer-load cleanup failed (ignored):`, error);
      }
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const settle = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) {
        reject(error);
        return;
      }
      resolve();
    };

    const handleDidFinishLoad = () => settle();
    const handleDestroyed = () => settle(new Error(`READING_TEST_${label}_WINDOW_WEB_CONTENTS_DESTROYED`));
    const handleClosed = () => settle(new Error(`READING_TEST_${label}_WINDOW_CLOSED`));

    webContents.once('did-finish-load', handleDidFinishLoad);
    webContents.once('destroyed', handleDestroyed);
    win.once('closed', handleClosed);
    timeoutId = setTimeout(() => {
      settle(new Error(`READING_TEST_${label}_WINDOW_LOAD_TIMEOUT`));
    }, timeoutMs);
  });
}

// =============================================================================
// Window orchestration helpers
// =============================================================================

async function openReadingSessionWindows(options = {}) {
  const {
    resetCrono,
    ensureEditorWindow,
    ensureFlotanteWindow,
    log,
    timeoutMs,
  } = options;

  resetCrono();
  const editorWindowInfo = ensureEditorWindow({
    deferShow: true,
    waitForBasePresentationReady: true,
    startupOwner: 'reading-test',
    initialPresentationMode: 'maximized',
  });
  if (!editorWindowInfo || editorWindowInfo.ok !== true || !editorWindowInfo.editorWin) {
    throw new Error(
      editorWindowInfo && editorWindowInfo.error
        ? String(editorWindowInfo.error)
        : 'READING_TEST_EDITOR_WINDOW_UNAVAILABLE'
    );
  }
  const editorWin = editorWindowInfo.editorWin;
  const flotanteWin = await ensureFlotanteWindow();
  await Promise.all([
    // Keep all readiness requirements. Install the lifecycle waiter first so
    // its causal terminal result is retained if lifecycle disposal also makes
    // the native renderer-load waiter reject.
    editorWindowInfo.baseReadyPromise || Promise.resolve(),
    waitForWindowRendererLoad(editorWin, 'EDITOR', log, timeoutMs),
    waitForWindowVisible(flotanteWin, 'FLOTANTE', log, timeoutMs),
  ]);

  return { editorWin, flotanteWin };
}

function setEditorPrestartVisible(editorWin, visible) {
  if (!hasLiveWebContents(editorWin)) {
    throw new Error('READING_TEST_EDITOR_PRESTART_WINDOW_UNAVAILABLE');
  }

  editorWin.webContents.send('reading-test-prestart-state-changed', {
    visible: visible === true,
  });
}

function openQuestionsWindow(questions, options = {}) {
  const {
    resolveMainWindow,
    log,
    questionsWindowPreload,
    questionsWindowHtml,
    developerEmail,
    onWindowCreated,
    onWindowClosed,
  } = options;

  return new Promise((resolve) => {
    function tryCloseWindowIfAlive(winToClose) {
      try {
        if (!winToClose.isDestroyed()) winToClose.close();
      } catch (error) {
        log.warn('Reading-test questions window forced close failed (ignored):', error);
      }
    }

    const mainWin = resolveMainWindow();
    if (!mainWin || mainWin.isDestroyed()) {
      log.warn('Reading-test questions window unavailable (ignored): main window unavailable.');
      resolve({ ok: false, code: 'MAIN_WINDOW_UNAVAILABLE' });
      return;
    }

    let settled = false;
    let win = null;

    const settle = (result) => {
      if (settled) return false;
      settled = true;
      resolve(result);
      return true;
    };

    try {
      win = navigationProtection.createWindow(BrowserWindow, {
        width: 760,
        height: 464,
        minWidth: 680,
        minHeight: 360,
        parent: mainWin,
        modal: true,
        resizable: true,
        minimizable: false,
        maximizable: false,
        show: false,
        webPreferences: {
          preload: questionsWindowPreload,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
    } catch (error) {
      log.warn('Reading-test questions window create failed (ignored):', error);
      settle({ ok: false, code: 'QUESTIONS_WINDOW_CREATE_FAILED' });
      return;
    }

    win.setMenu(null);
    if (typeof onWindowCreated === 'function') {
      try {
        onWindowCreated(win);
      } catch (error) {
        log.warn('Reading-test questions window registration failed (ignored):', error);
      }
    }
    let loadPromise;
    win.once('ready-to-show', () => {
      if (settled || win.isDestroyed()) return;
      win.show();
      loadPromise.then((loaded) => {
        if (!loaded || settled || win.isDestroyed()) return;
        try {
          win.webContents.send('reading-test-questions-init', {
            developerEmail,
            questions,
          });
        } catch (error) {
          log.warn('Reading-test questions init failed (ignored):', error);
          if (settle({ ok: false, code: 'QUESTIONS_WINDOW_INIT_FAILED' })) {
            tryCloseWindowIfAlive(win);
          }
        }
      });
    });

    win.on('closed', () => {
      if (typeof onWindowClosed === 'function') {
        try {
          onWindowClosed(win);
        } catch (error) {
          log.warn('Reading-test questions window close registration failed (ignored):', error);
        }
      }
      if (settled) return;
      settle({ ok: true });
    });

    loadPromise = win.loadFile(questionsWindowHtml).then(() => true, (error) => {
      log.warn('Reading-test questions window load failed (ignored):', error);
      if (settle({ ok: false, code: 'QUESTIONS_WINDOW_LOAD_FAILED' })) {
        tryCloseWindowIfAlive(win);
      }
      return false;
    });
  });
}

function openResultWindow(resultInfo, options = {}) {
  const {
    resolveMainWindow,
    log,
    resultWindowPreload,
    resultWindowHtml,
    onWindowCreated,
    onWindowClosed,
  } = options;

  return new Promise((resolve) => {
    function tryCloseWindowIfAlive(winToClose) {
      try {
        if (!winToClose.isDestroyed()) winToClose.close();
      } catch (error) {
        log.warn('Reading-test result window forced close failed (ignored):', error);
      }
    }

    const mainWin = resolveMainWindow();
    if (!mainWin || mainWin.isDestroyed()) {
      log.warn('Reading-test result window unavailable (ignored): main window unavailable.');
      resolve({ ok: false, code: 'MAIN_WINDOW_UNAVAILABLE' });
      return;
    }

    let settled = false;
    let win = null;

    const settle = (result) => {
      if (settled) return false;
      settled = true;
      resolve(result);
      return true;
    };

    try {
      win = navigationProtection.createWindow(BrowserWindow, {
        width: 420,
        height: 320,
        parent: mainWin,
        modal: true,
        resizable: false,
        minimizable: false,
        maximizable: false,
        show: false,
        webPreferences: {
          preload: resultWindowPreload,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
    } catch (error) {
      log.warn('Reading-test result window create failed (ignored):', error);
      settle({ ok: false, code: 'RESULT_WINDOW_CREATE_FAILED' });
      return;
    }

    win.setMenu(null);
    if (typeof onWindowCreated === 'function') {
      try {
        onWindowCreated(win);
      } catch (error) {
        log.warn('Reading-test result window registration failed (ignored):', error);
      }
    }
    let loadPromise;
    win.once('ready-to-show', () => {
      if (settled || win.isDestroyed()) return;
      win.show();
      loadPromise.then((loaded) => {
        if (!loaded || settled || win.isDestroyed()) return;
        try {
          win.webContents.send('reading-test-result-init', resultInfo);
        } catch (error) {
          log.warn('Reading-test result init failed (ignored):', error);
          if (settle({ ok: false, code: 'RESULT_WINDOW_INIT_FAILED' })) {
            tryCloseWindowIfAlive(win);
          }
        }
      });
    });

    win.on('closed', () => {
      if (typeof onWindowClosed === 'function') {
        try {
          onWindowClosed(win);
        } catch (error) {
          log.warn('Reading-test result window close registration failed (ignored):', error);
        }
      }
      if (settled) return;
      settle({ ok: true });
    });

    loadPromise = win.loadFile(resultWindowHtml).then(() => true, (error) => {
      log.warn('Reading-test result window load failed (ignored):', error);
      if (settle({ ok: false, code: 'RESULT_WINDOW_LOAD_FAILED' })) {
        tryCloseWindowIfAlive(win);
      }
      return false;
    });
  });
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  waitForWindowVisible,
  waitForWindowRendererLoad,
  openReadingSessionWindows,
  setEditorPrestartVisible,
  openResultWindow,
  openQuestionsWindow,
};

// =============================================================================
// End of electron/reading_test_session_windows.js
// =============================================================================
