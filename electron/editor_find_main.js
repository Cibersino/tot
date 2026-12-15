// electron/editor_find_main.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-process coordinator for Text Editor native find/search.
// Responsibilities:
// - Own the find window lifecycle (create/show/close/position).
// - Handle Text Editor/find-window shortcuts via before-input-event.
// - Coordinate native search state through editor_find_session and found-in-page events.
// - Publish find-window state and focus requests to its renderer.
// - Enforce that find IPC commands are accepted only from the find window.

// =============================================================================
// Imports / logger
// =============================================================================

const { BrowserWindow, screen } = require('electron');
const navigationProtection = require('./navigation_protection');
const path = require('path');
const Log = require('./log');
const {
  isDecreaseTextSizeShortcut,
  isEscape,
  isF3,
  isIncreaseTextSizeShortcut,
  isOpenFindShortcut,
  isOpenReplaceShortcut,
  isResetTextSizeShortcut,
} = require('./editor_find_shortcuts');
const { createSession } = require('./editor_find_session');
const {
  EDITOR_FIND_INPUT_MAX_CHARS,
} = require('./constants_main');

const log = Log.get('editor-find-main');

// =============================================================================
// Constants / config (paths, window size)
// =============================================================================
const EDITOR_FIND_WINDOW_HTML = path.join(__dirname, '../public/editor_find.html');
const EDITOR_FIND_PRELOAD = path.join(__dirname, 'editor_find_preload.js');
const FIND_WIN_WIDTH = 560;
const FIND_WIN_HEIGHT_COLLAPSED = 48;
const FIND_WIN_HEIGHT_EXPANDED = 84;

// =============================================================================
// Shared state (window refs + find session state)
// =============================================================================
let editorWinRef = null;
let findWin = null;

let editorListeners = null;
let findListeners = null;

let pendingFocusTarget = null;
let closingFindWindow = false;
let editorClosing = false;
let editorShortcutActions = null;
let isEditorPrestartActive = () => false;
let showInitialFindDocumentFailureDisclosure = null;
let replaceResponseListenerRegistered = false;

const state = {
  query: '',
  requestId: null,
  matches: 0,
  activeMatchOrdinal: 0,
  resultAvailability: 'pending',
  finalUpdate: true,
  expanded: false,
  busy: false,
};

// =============================================================================
// Helpers (guards, state publishing, search actions)
// =============================================================================
function isAliveWindow(win) {
  return !!(win && !win.isDestroyed());
}

function resolveEditorWindow() {
  return isAliveWindow(editorWinRef) ? editorWinRef : null;
}

function resolveFindWindow() {
  return isAliveWindow(findWin) ? findWin : null;
}

function getFindWindowHeight() {
  return state.expanded ? FIND_WIN_HEIGHT_EXPANDED : FIND_WIN_HEIGHT_COLLAPSED;
}

function clampFindInputText(value) {
  const text = String(value || '');
  if (text.length <= EDITOR_FIND_INPUT_MAX_CHARS) {
    return text;
  }
  return text.slice(0, EDITOR_FIND_INPUT_MAX_CHARS);
}

function buildPublicState() {
  return {
    query: state.query,
    matches: state.matches,
    activeMatchOrdinal: state.activeMatchOrdinal,
    resultAvailability: state.resultAvailability,
    finalUpdate: state.finalUpdate,
    expanded: state.expanded,
    busy: state.busy,
  };
}

function isLoadingWindowContents(wc) {
  if (!wc) return true;
  if (typeof wc.isLoadingMainFrame === 'function') {
    return wc.isLoadingMainFrame();
  }
  log.warn('Editor Find renderer load: isLoadingMainFrame unavailable; using isLoading() fallback.');
  return wc.isLoading();
}

function safeSendToFindWindow(channel, payload) {
  const win = resolveFindWindow();
  if (!win) return;

  const wc = win.webContents;
  // The load callback republishes state and attempts queued focus, so pre-load sends are skipped.
  if (isLoadingWindowContents(wc)) return;

  try {
    wc.send(channel, payload);
  } catch (error) {
    if (channel === 'editor-find-state') {
      log.warnOnce(
        'editorFind.send.editor-find-state',
        `Text Editor find send('${channel}') failed (ignored):`,
        error
      );
    } else {
      log.warn(`Text Editor find send('${channel}') failed (ignored):`, error);
    }
  }
}

function publishInit() {
  safeSendToFindWindow('editor-find-init', buildPublicState());
}

function publishState() {
  safeSendToFindWindow('editor-find-state', buildPublicState());
}

function sendToFindWindowAfterLoad(wc, channel, payload) {
  if (!wc) return;

  try {
    wc.send(channel, payload);
  } catch (error) {
    log.warn(`Text Editor find post-load send('${channel}') failed (ignored):`, error);
  }
}

function buildFocusTargetPayload(target, selectAll = false) {
  return {
    target: target === 'replace' ? 'replace' : 'query',
    selectAll: !!selectAll,
  };
}

function focusEditorWindow() {
  if (editorClosing) return;
  const editorWin = resolveEditorWindow();
  if (!editorWin) return;

  try {
    editorWin.focus();
    editorWin.webContents.focus();
  } catch (error) {
    log.warn('Unable to focus Text Editor after find close (ignored):', error);
  }
}

const session = createSession({
  log,
  state,
  clampFindInputText,
  resolveEditorWindow,
  publishState,
});

function clearPendingSessionState(status) {
  session.clearPendingResyncRequest();
  session.clearPendingSearchWait(status);
  session.clearPendingEditorReplace(status);
}

function runEditorShortcutAction(actionName) {
  const actions = editorShortcutActions;
  if (!actions || typeof actions[actionName] !== 'function') {
    log.warnOnce(
      `editorFind.shortcutAction.missing:${actionName}`,
      'Text Editor shortcut action unavailable (ignored):',
      actionName
    );
    return;
  }

  try {
    actions[actionName]();
  } catch (error) {
    log.error(`Error running Text Editor shortcut action '${actionName}':`, error);
  }
}

function sendFocusTarget(target, selectAll = false) {
  safeSendToFindWindow(
    'editor-find-focus-target',
    buildFocusTargetPayload(target, selectAll)
  );
}

function queueFocusTarget(target, selectAll = false) {
  pendingFocusTarget = buildFocusTargetPayload(target, selectAll);
}

function tryDispatchPendingFocus() {
  if (!pendingFocusTarget) return;
  const win = resolveFindWindow();
  if (!win) return;

  const wc = win.webContents;
  if (isLoadingWindowContents(wc)) return;

  sendFocusTarget(pendingFocusTarget.target, pendingFocusTarget.selectAll);
  pendingFocusTarget = null;
}

function setExpanded(expanded, { publish = true } = {}) {
  const nextExpanded = !!expanded;
  const changed = state.expanded !== nextExpanded;
  state.expanded = nextExpanded;

  if (changed) {
    positionFindWindow();
    if (publish) {
      publishState();
    }
  }

  return changed;
}

function handleSharedFindShortcut(event, input) {
  if (isF3(input)) {
    event.preventDefault();
    session.navigate(!input.shift);
    return true;
  }

  let actionName = null;
  if (isIncreaseTextSizeShortcut(input)) {
    actionName = 'onIncreaseTextSize';
  } else if (isDecreaseTextSizeShortcut(input)) {
    actionName = 'onDecreaseTextSize';
  } else if (isResetTextSizeShortcut(input)) {
    actionName = 'onResetTextSize';
  }

  if (!actionName) return false;

  event.preventDefault();
  runEditorShortcutAction(actionName);
  return true;
}

// =============================================================================
// Find window lifecycle / wiring
// =============================================================================
function positionFindWindow() {
  const hostWin = resolveEditorWindow();
  const win = resolveFindWindow();
  if (!hostWin || !win) return;

  try {
    const height = getFindWindowHeight();
    const hostBounds = hostWin.getContentBounds();
    const margin = 12;

    let targetX = Math.round(hostBounds.x + Math.max(0, hostBounds.width - FIND_WIN_WIDTH - margin));
    let targetY = Math.round(hostBounds.y + margin);

    const display = screen.getDisplayNearestPoint({ x: targetX, y: targetY });
    const workArea = display && display.workArea ? display.workArea : null;
    if (workArea) {
      const maxX = workArea.x + workArea.width - FIND_WIN_WIDTH;
      const maxY = workArea.y + workArea.height - height;
      targetX = Math.min(Math.max(targetX, workArea.x), maxX);
      targetY = Math.min(Math.max(targetY, workArea.y), maxY);
    }

    win.setBounds({
      x: targetX,
      y: targetY,
      width: FIND_WIN_WIDTH,
      height,
    }, false);
  } catch (error) {
    log.warnOnce(
      'editorFind.position.failed',
      'Unable to position Text Editor find window (ignored):',
      error
    );
  }
}

function removeListenerWithWarn(target, eventName, listener, warnMessage) {
  try {
    target.removeListener(eventName, listener);
  } catch (error) {
    log.warn(warnMessage, error);
  }
}

function detachFindWindow() {
  if (!findListeners) return;
  const { wc, win, onBeforeInput, onDidFinishLoad, onFocus } = findListeners;

  removeListenerWithWarn(
    wc,
    'before-input-event',
    onBeforeInput,
    'Unable to detach Text Editor find before-input-event listener (ignored):'
  );
  removeListenerWithWarn(
    wc,
    'did-finish-load',
    onDidFinishLoad,
    'Unable to detach Text Editor find did-finish-load listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'focus',
    onFocus,
    'Unable to detach Text Editor find focus listener (ignored):'
  );

  findListeners = null;
}

function handleFindWindowClosed() {
  detachFindWindow();
  pendingFocusTarget = null;
  clearPendingSessionState('find-window-closed');

  // Coordinated closure already owns cleanup or editor teardown; this branch clears search and attempts focus restoration.
  if (!closingFindWindow) {
    session.clearSearch({ clearSelection: true });
    focusEditorWindow();
  }

  closingFindWindow = false;
}

function attachFindWindow(win) {
  detachFindWindow();
  if (!isAliveWindow(win)) return;

  const wc = win.webContents;

  const onBeforeInput = (event, input) => {
    try {
      handleFindBeforeInput(event, input);
    } catch (error) {
      log.error('Error in find before-input-event handler:', error);
    }
  };

  const onDidFinishLoad = () => {
    sendToFindWindowAfterLoad(wc, 'editor-find-init', buildPublicState());
    sendToFindWindowAfterLoad(wc, 'editor-find-state', buildPublicState());
    if (pendingFocusTarget) {
      sendToFindWindowAfterLoad(
        wc,
        'editor-find-focus-target',
        pendingFocusTarget
      );
      pendingFocusTarget = null;
    }
  };
  const onFocus = () => {
    tryDispatchPendingFocus();
    Promise.resolve()
      .then(() => session.refreshCurrentQueryKeepingActiveMatch())
      .catch((error) => {
        log.error('Error in find focus handler:', error);
      });
  };

  wc.on('before-input-event', onBeforeInput);
  wc.on('did-finish-load', onDidFinishLoad);
  win.on('focus', onFocus);
  findListeners = { wc, win, onBeforeInput, onDidFinishLoad, onFocus };
}

function createFindWindow() {
  const hostWin = resolveEditorWindow();
  if (!hostWin) {
    log.warn('createFindWindow ignored: Text Editor unavailable.');
    return null;
  }

  const existing = resolveFindWindow();
  if (existing) return existing;

  findWin = navigationProtection.createWindow(BrowserWindow, {
    width: FIND_WIN_WIDTH,
    height: getFindWindowHeight(),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    thickFrame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    movable: false,
    skipTaskbar: true,
    parent: hostWin,
    modal: false,
    webPreferences: {
      preload: EDITOR_FIND_PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  findWin.setMenu(null);
  findWin.setMenuBarVisibility(false);

  const createdFindWindow = findWin;
  let createdFindWindowClosing = false;
  createdFindWindow.on('close', () => {
    createdFindWindowClosing = true;
  });

  attachFindWindow(createdFindWindow);
  createdFindWindow.once('ready-to-show', () => {
    positionFindWindow();
  });
  createdFindWindow.on('closed', () => {
    handleFindWindowClosed();
    findWin = null;
  });

  const initialFindDocumentLoad = createdFindWindow.loadFile(EDITOR_FIND_WINDOW_HTML);
  void initialFindDocumentLoad.catch((error) => {
    // A close can abort loadFile(). That established close lifecycle already owns disposition.
    if (createdFindWindowClosing || !isAliveWindow(createdFindWindow)) return;

    log.error('Text Editor find initial document load failed:', error);

    if (typeof showInitialFindDocumentFailureDisclosure === 'function') {
      try {
        showInitialFindDocumentFailureDisclosure(createdFindWindow);
      } catch (error) {
        log.error('Text Editor find initial document load native disclosure failed:', error);
      }
    } else {
      log.error('Text Editor find initial document load native disclosure unavailable.');
    }

    try {
      if (isAliveWindow(createdFindWindow)) {
        createdFindWindow.close();
      }
    } catch (error) {
      log.error('Text Editor find initial document load window close failed:', error);
    }
  });

  return findWin;
}

function ensureFindWindow() {
  const existing = resolveFindWindow();
  if (existing) return existing;
  return createFindWindow();
}

function closeFindWindow() {
  const win = resolveFindWindow();
  if (!win) {
    closingFindWindow = false;
    return;
  }
  closingFindWindow = true;
  try {
    win.close();
  } catch (error) {
    closingFindWindow = false;
    log.error('Error closing Text Editor find window:', error);
  }
}

function openFindUi({
  expanded = false,
  preserveExpandedWhenOpen = false,
  focusTarget = 'query',
} = {}) {
  const editorWin = resolveEditorWindow();
  if (!editorWin) {
    log.warn('openFindUi ignored: Text Editor unavailable.');
    return { ok: false, error: 'Text Editor unavailable' };
  }

  const existing = resolveFindWindow();
  if (!existing) {
    state.expanded = !!expanded;
  }

  let win;
  try {
    win = ensureFindWindow();
  } catch (error) {
    log.error('Find window construction failed:', error);
    return { ok: false, error: 'find window unavailable' };
  }
  if (!isAliveWindow(win)) {
    log.warn('openFindUi failed: find window was not created.');
    return { ok: false, error: 'find window unavailable' };
  }

  if (existing && !preserveExpandedWhenOpen) {
    setExpanded(expanded, { publish: false });
  }

  positionFindWindow();

  try {
    win.show();
    win.focus();
  } catch (error) {
    log.error('Error showing/focusing find window:', error);
  }

  publishInit();
  publishState();
  queueFocusTarget(focusTarget, true);
  tryDispatchPendingFocus();

  return { ok: true };
}

function closeFindUi({ restoreFocus = true } = {}) {
  session.clearSearch({ clearSelection: true });
  pendingFocusTarget = null;
  closeFindWindow();

  if (restoreFocus) {
    focusEditorWindow();
  }

  return { ok: true };
}

// =============================================================================
// Editor event handling / lifecycle wiring
// =============================================================================
function handleEditorBeforeInput(event, input) {
  if (!input || input.type !== 'keyDown') return;

  if (isEditorPrestartActive() && (
    isOpenFindShortcut(input) || isOpenReplaceShortcut(input) || isF3(input)
    || isIncreaseTextSizeShortcut(input) || isDecreaseTextSizeShortcut(input)
    || isResetTextSizeShortcut(input)
  )) {
    event.preventDefault();
    return;
  }

  if (isOpenFindShortcut(input)) {
    event.preventDefault();
    openFindUi({
      expanded: false,
      preserveExpandedWhenOpen: true,
      focusTarget: 'query',
    });
    return;
  }

  if (isOpenReplaceShortcut(input)) {
    event.preventDefault();
    openFindUi({
      expanded: true,
      preserveExpandedWhenOpen: false,
      focusTarget: session.hasQuery() ? 'replace' : 'query',
    });
    return;
  }

  if (handleSharedFindShortcut(event, input)) return;

  if (isEscape(input) && resolveFindWindow()) {
    event.preventDefault();
    closeFindUi({ restoreFocus: true });
  }
}

function handleFindBeforeInput(event, input) {
  if (!input || input.type !== 'keyDown') return;

  if (isOpenFindShortcut(input)) {
    event.preventDefault();
    queueFocusTarget('query', true);
    tryDispatchPendingFocus();
    return;
  }

  if (isOpenReplaceShortcut(input)) {
    event.preventDefault();
    if (!state.expanded) {
      setExpanded(true);
    }
    queueFocusTarget(session.hasQuery() ? 'replace' : 'query', true);
    tryDispatchPendingFocus();
    return;
  }

  if (handleSharedFindShortcut(event, input)) return;
}

function onEditorWindowWillClose() {
  editorClosing = true;
  clearPendingSessionState('editor-window-closed');
}

function onEditorWindowClosed() {
  editorClosing = false;
  pendingFocusTarget = null;
  clearPendingSessionState('editor-window-closed');
  closingFindWindow = false;
  editorShortcutActions = null;
  isEditorPrestartActive = () => false;
  showInitialFindDocumentFailureDisclosure = null;
  session.clearStateOnly();
  detachEditorWindow();
  editorWinRef = null;
}

function detachEditorWindow() {
  if (!editorListeners) return;
  const {
    win,
    wc,
    onBeforeInput,
    onFoundInPage,
    onMove,
    onResize,
    onMaximize,
    onUnmaximize,
    onClose,
    onClosed,
  } = editorListeners;

  removeListenerWithWarn(
    wc,
    'before-input-event',
    onBeforeInput,
    'Unable to detach Text Editor before-input-event listener (ignored):'
  );
  removeListenerWithWarn(
    wc,
    'found-in-page',
    onFoundInPage,
    'Unable to detach Text Editor found-in-page listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'move',
    onMove,
    'Unable to detach Text Editor move listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'resize',
    onResize,
    'Unable to detach Text Editor resize listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'maximize',
    onMaximize,
    'Unable to detach Text Editor maximize listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'unmaximize',
    onUnmaximize,
    'Unable to detach Text Editor unmaximize listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'close',
    onClose,
    'Unable to detach Text Editor close listener (ignored):'
  );
  removeListenerWithWarn(
    win,
    'closed',
    onClosed,
    'Unable to detach Text Editor closed listener (ignored):'
  );

  editorListeners = null;
}

function attachEditorWindow(editorWin, options = {}) {
  detachEditorWindow();
  editorWinRef = null;
  editorClosing = false;
  const attachOptions = options && typeof options === 'object' ? options : {};
  editorShortcutActions = attachOptions.shortcutActions || null;
  isEditorPrestartActive = typeof attachOptions.isPrestartActive === 'function'
    ? attachOptions.isPrestartActive
    : () => false;
  showInitialFindDocumentFailureDisclosure = typeof attachOptions.showInitialDocumentFailureDisclosure === 'function'
    ? attachOptions.showInitialDocumentFailureDisclosure
    : null;

  if (!isAliveWindow(editorWin)) {
    throw new Error('attachEditorWindow requires a live Text Editor window');
  }
  editorWinRef = editorWin;

  const wc = editorWin.webContents;
  const onBeforeInput = (event, input) => {
    try {
      handleEditorBeforeInput(event, input);
    } catch (error) {
      log.error('Error in Text Editor before-input-event handler:', error);
    }
  };
  const onFoundInPage = (_event, result) => {
    try {
      session.handleFoundInPage(result);
    } catch (error) {
      log.error('Error in Text Editor found-in-page handler:', error);
    }
  };

  const onMove = () => positionFindWindow();
  const onResize = () => positionFindWindow();
  const onMaximize = () => positionFindWindow();
  const onUnmaximize = () => positionFindWindow();
  const onClose = () => {
    onEditorWindowWillClose();
    closeFindWindow();
  };
  const onClosed = () => {
    onEditorWindowClosed();
  };

  wc.on('before-input-event', onBeforeInput);
  wc.on('found-in-page', onFoundInPage);
  editorWin.on('move', onMove);
  editorWin.on('resize', onResize);
  editorWin.on('maximize', onMaximize);
  editorWin.on('unmaximize', onUnmaximize);
  editorWin.on('close', onClose);
  editorWin.on('closed', onClosed);

  editorListeners = {
    win: editorWin,
    wc,
    onBeforeInput,
    onFoundInPage,
    onMove,
    onResize,
    onMaximize,
    onUnmaximize,
    onClose,
    onClosed,
  };
}

// =============================================================================
// IPC authorization + registration
// =============================================================================
function isAuthorizedFindSender(event) {
  const win = resolveFindWindow();
  if (!win || !event || !event.sender) return false;
  return event.sender === win.webContents;
}

function isAuthorizedEditorSender(event) {
  const editorWin = resolveEditorWindow();
  if (!editorWin || !event || !event.sender) return false;
  return event.sender === editorWin.webContents;
}

function registerAuthorizedFindIpc(ipcMain, channel, warnMessage, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isAuthorizedFindSender(event)) {
      log.warn(warnMessage);
      return { ok: false, error: 'unauthorized' };
    }
    return handler(...args);
  });
}

function handleEditorReplaceResponse(event, payload) {
  if (!isAuthorizedEditorSender(event)) {
    log.warn('editor-replace-response unauthorized (ignored).');
    return;
  }

  session.handleEditorReplaceResponse(payload);
}

function registerIpc(ipcMain) {
  if (!ipcMain || typeof ipcMain.handle !== 'function' || typeof ipcMain.on !== 'function') {
    throw new Error('[editor-find-main] registerIpc requires ipcMain.handle and ipcMain.on');
  }

  if (!replaceResponseListenerRegistered) {
    ipcMain.on('editor-replace-response', handleEditorReplaceResponse);
    replaceResponseListenerRegistered = true;
  }

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-set-query',
    'editor-find-set-query unauthorized (ignored).',
    (rawQuery) => {
      session.clearPendingResyncRequest();
      return session.setQuery(rawQuery);
    }
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-next',
    'editor-find-next unauthorized (ignored).',
    () => session.navigate(true)
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-prev',
    'editor-find-prev unauthorized (ignored).',
    () => session.navigate(false)
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-replace-current',
    'editor-find-replace-current unauthorized (ignored).',
    (replacement) => session.replaceCurrent(replacement)
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-replace-all',
    'editor-find-replace-all unauthorized (ignored).',
    (replacement) => session.replaceAll(replacement)
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-toggle-expanded',
    'editor-find-toggle-expanded unauthorized (ignored).',
    () => {
      setExpanded(!state.expanded);
      return { ok: true, expanded: state.expanded };
    }
  );

  registerAuthorizedFindIpc(
    ipcMain,
    'editor-find-close',
    'editor-find-close unauthorized (ignored).',
    () => closeFindUi({ restoreFocus: true })
  );
}

// =============================================================================
// Exports / module surface
// =============================================================================
module.exports = {
  registerIpc,
  attachEditorWindow,
  closeFindWindow,
  getFindWindow: resolveFindWindow,
};

// =============================================================================
// End of electron/editor_find_main.js
// =============================================================================
