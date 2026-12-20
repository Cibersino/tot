// electron/editor_window_lifecycle.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Coordinate Text Editor creation and presentation for ordinary opens and hidden startup.
// - Own the single hidden-startup cycle used by ordinary and Reading Test paths.
// - Bind each cycle's waiter and renderer reports to its generation.
// - Finalize and report ordinary first show after an accepted ready report.
// - Resolve Reading Test's hidden-startup cycle without ordinary first-show finalization.
// - Distinguish lifecycle-owned disposal from an externally closed editor window.

// =============================================================================
// Imports and logger
// =============================================================================

const Log = require('./log');
const log = Log.get('editor-window-lifecycle');

// =============================================================================
// Constants / config
// =============================================================================
// Product rule override: after hidden-window creation, unresolved startup is capped at 60 seconds even if bootstrap is still progressing.
const EDITOR_HIDDEN_STARTUP_TIMEOUT_MS = 60000;

// =============================================================================
// Helpers
// =============================================================================
function isAliveWindow(win) {
  return !!(win && !win.isDestroyed());
}

function hasLiveWebContents(win) {
  return !!(isAliveWindow(win) && win.webContents && !win.webContents.isDestroyed());
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.getPrototypeOf(value) === Object.prototype;
}

function buildWaiterError(cause, disclosure) {
  const error = new Error(cause);
  error.code = cause;
  error.editorStartupLifecycle = {
    cause,
    disclosure,
  };
  return error;
}

function requireCreateEditorWindow(createEditorWindow, logContext) {
  if (typeof createEditorWindow === 'function') {
    return createEditorWindow;
  }
  throw new Error(`[editor_window_lifecycle] createEditorWindow required from ${logContext}`);
}

// Main composes this Editor-owned mapping with the shared native presenter.
function createStartupFailureDisclosure({ getSelectedLanguage, resolveMainWindow, showNativeFailureDisclosure }) {
  return function showEditorStartupFailureDisclosure(details = {}) {
    const cause = typeof details.cause === 'string' ? details.cause : 'EDITOR_STARTUP_FAILED';
    const isTimeout = cause === 'EDITOR_STARTUP_TIMEOUT';
    const selectedLanguage = getSelectedLanguage();
    const messageKey = isTimeout ? 'editor_startup_timeout_message' : 'editor_startup_failed_message';
    showNativeFailureDisclosure({
      log,
      titleKey: 'text_editor_problem_title',
      messageKey,
      language: selectedLanguage,
      getSourceWindow: resolveMainWindow,
      logContext: 'Text Editor startup failure',
      details: { cause },
    });
  };
}

// =============================================================================
// Controller factory / lifecycle coordination
// =============================================================================
function createController({ editorState, showStartupFailureDisclosure = null }) {
  if (!editorState || typeof editorState.notifyEditorState !== 'function') {
    throw new Error('[editor_window_lifecycle] createController requires editorState.notifyEditorState');
  }

  let nextFirstShowGeneration = 1;
  let hiddenStartupCycle = null;
  let pendingLifecycleOwnedCloseWindow = null;
  const startupCycleWaiters = new Map();

  // =============================================================================
  // Startup-cycle waiters and failure disclosure
  // =============================================================================

  function discloseStartupFailure(details) {
    if (!details || details.disclosure !== 'main-native') return;
    if (typeof showStartupFailureDisclosure !== 'function') {
      log.error('Text Editor startup failure disclosure unavailable:', details);
      return;
    }

    try {
      showStartupFailureDisclosure(details);
    } catch (error) {
      log.error('Text Editor startup failure disclosure failed:', details, error);
    }
  }

  // Hidden startup uses generation-scoped waiters so late or stale reports can be rejected safely.
  function createStartupCycleWaiter(generation) {
    let resolvePromise;
    let rejectPromise;

    const waiter = {
      settled: false,
      promise: new Promise((resolve, reject) => {
        resolvePromise = resolve;
        rejectPromise = reject;
      }),
      resolve(value) {
        if (this.settled) return;
        this.settled = true;
        resolvePromise(value);
        startupCycleWaiters.delete(generation);
      },
      reject(error) {
        if (this.settled) return;
        this.settled = true;
        rejectPromise(error);
        startupCycleWaiters.delete(generation);
      },
    };

    // Keep the original rejecting waiter for Reading Test while observing every
    // rejection from lifecycle ownership as soon as the waiter exists.
    waiter.promise.catch((error) => {
      const details = error && error.editorStartupLifecycle;
      if (!details) {
        log.error('Text Editor startup waiter rejected without lifecycle details:', error);
        return;
      }
      log.error('Text Editor startup waiter rejected:', details);
      discloseStartupFailure(details);
    });

    startupCycleWaiters.set(generation, waiter);
    return waiter;
  }

  function getStartupCycleWaiter(generation) {
    return startupCycleWaiters.get(generation) || null;
  }

  function resolveStartupCycleReady(generation) {
    const waiter = getStartupCycleWaiter(generation);
    if (!waiter) return;
    waiter.resolve({ generation });
  }

  function rejectStartupCycle(generation, cause, disclosure = 'main-native') {
    const waiter = getStartupCycleWaiter(generation);
    const lifecycleError = buildWaiterError(cause, disclosure);
    if (!waiter) return lifecycleError;
    waiter.reject(lifecycleError);
    return lifecycleError;
  }

  // =============================================================================
  // Window presentation, first-show state, and cleanup
  // =============================================================================

  function notifyMainEditorFirstShowState(mainWin, payload, logContext) {
    if (!hasLiveWebContents(mainWin)) {
      log.warn('editor-first-show-state notification failed (ignored): main window unavailable.', logContext);
      return false;
    }

    try {
      mainWin.webContents.send('editor-first-show-state', payload);
      return true;
    } catch (error) {
      log.warn('editor-first-show-state notification failed (ignored):', logContext, error);
      return false;
    }
  }

  function resolveHiddenStartupCycle(cycle) {
    if (!cycle || cycle.resolved) return;

    cycle.resolved = true;

    if (cycle.timeoutId) {
      clearTimeout(cycle.timeoutId);
      cycle.timeoutId = null;
    }

    if (hiddenStartupCycle && hiddenStartupCycle.generation === cycle.generation) {
      hiddenStartupCycle = null;
    }
  }

  function disposeHiddenStartupWindow(editorWin, logContext) {
    if (!isAliveWindow(editorWin)) return;

    // handleEditorWindowClosed treats this marker as a lifecycle-owned close.
    pendingLifecycleOwnedCloseWindow = editorWin;

    try {
      if (typeof editorWin.destroy === 'function') {
        editorWin.destroy();
        return;
      }
      editorWin.close();
    } catch (error) {
      if (pendingLifecycleOwnedCloseWindow === editorWin) {
        pendingLifecycleOwnedCloseWindow = null;
      }
      log.warn(`Hidden editor disposal failed from ${logContext} (ignored):`, error);
    }
  }

  function focusEditorWindow(editorWin) {
    if (typeof editorWin.focus === 'function') {
      editorWin.focus();
    }
    if (editorWin.webContents && typeof editorWin.webContents.focus === 'function') {
      editorWin.webContents.focus();
    }
  }

  function showEditorWindow(editorWin, options = {}) {
    if (!isAliveWindow(editorWin)) return null;

    const shouldMaximize = !!(
      options.maximize === true
      || (options.useSavedMaximized !== false && editorWin.__totSavedMaximized === true)
    );

    if (typeof editorWin.isMinimized === 'function' && editorWin.isMinimized()) {
      if (typeof editorWin.restore === 'function') {
        editorWin.restore();
      }
    }

    if (shouldMaximize && typeof editorWin.maximize === 'function' && !editorWin.isMaximized()) {
      editorWin.maximize();
    }

    if (typeof editorWin.show === 'function' && !editorWin.isVisible()) {
      editorWin.show();
    }

    focusEditorWindow(editorWin);
    editorState.notifyEditorState(editorWin, 'showEditorWindow');
    return editorWin;
  }

  function attemptLateOrdinaryFallback(editorWin, logContext) {
    if (!isAliveWindow(editorWin)) return false;

    try {
      if (typeof editorWin.isMinimized === 'function' && editorWin.isMinimized() && typeof editorWin.restore === 'function') {
        editorWin.restore();
      }
      if (typeof editorWin.show === 'function' && !editorWin.isVisible()) {
        editorWin.show();
      }
      focusEditorWindow(editorWin);
      editorState.notifyEditorState(editorWin, logContext);
      return true;
    } catch (error) {
      log.warn(`Late ordinary editor fallback failed from ${logContext} (ignored):`, error);
      return false;
    }
  }

  function emitOrdinaryFirstShowState(mainWin, cycle, payload, logContext) {
    notifyMainEditorFirstShowState(
      mainWin,
      {
        generation: cycle.generation,
        ...payload,
      },
      logContext
    );
  }

  function finalizeOrdinaryFirstShow(editorWin, mainWin, cycle, logContext) {
    try {
      // Ordinary first show uses the captured mode instead of __totSavedMaximized.
      showEditorWindow(editorWin, {
        maximize: cycle.initialPresentationMode === 'maximized',
        useSavedMaximized: false,
      });

      if (!isAliveWindow(editorWin)) {
        resolveHiddenStartupCycle(cycle);
        emitOrdinaryFirstShowState(mainWin, cycle, {
          state: 'closed',
          reason: 'window-closed-before-first-show',
        }, logContext);
        return false;
      }

      resolveHiddenStartupCycle(cycle);
      emitOrdinaryFirstShowState(mainWin, cycle, { state: 'ready' }, logContext);
      return true;
    } catch (error) {
      log.error('Text Editor ordinary first-show finalization failed:', error);

      const fallbackSucceeded = attemptLateOrdinaryFallback(
        editorWin,
        'ordinaryLateFinalizationFallback'
      );

      resolveHiddenStartupCycle(cycle);

      if (!fallbackSucceeded) {
        discloseStartupFailure({
          cause: 'EDITOR_FIRST_SHOW_FINALIZATION_FAILED',
          disclosure: 'main-native',
        });
        emitOrdinaryFirstShowState(mainWin, cycle, {
          state: 'failed',
          reason: 'late-finalization-failed',
        }, logContext);
        return false;
      }

      emitOrdinaryFirstShowState(mainWin, cycle, {
        state: 'ready',
        fallback: true,
        reason: 'late-finalization-fallback',
      }, logContext);
      return true;
    }
  }

  function armHiddenStartupTimeout(cycle, editorWin, mainWin, logContext) {
    cycle.timeoutId = setTimeout(() => {
      // Only the still-active matching cycle may be timed out by this callback.
      if (!hiddenStartupCycle || hiddenStartupCycle.generation !== cycle.generation || cycle.resolved) {
        return;
      }

      log.error('Text Editor hidden startup timed out at the product cap:', {
        generation: cycle.generation,
        owner: cycle.owner,
        timeoutMs: EDITOR_HIDDEN_STARTUP_TIMEOUT_MS,
      });

      cycle.waitingForBaseReady = false;
      rejectStartupCycle(cycle.generation, 'EDITOR_STARTUP_TIMEOUT');
      resolveHiddenStartupCycle(cycle);

      if (cycle.owner === 'ordinary') {
        emitOrdinaryFirstShowState(mainWin, cycle, {
          state: 'failed',
          reason: 'startup-timeout',
        }, logContext);
      }

      disposeHiddenStartupWindow(editorWin, `${logContext}.timeout`);
    }, EDITOR_HIDDEN_STARTUP_TIMEOUT_MS);
  }

  // =============================================================================
  // Hidden-startup creation and controller entry points
  // =============================================================================

  // This generation correlates baseReadyPromise and firstShowGeneration with matching renderer reports.
  function beginFreshHiddenStartup({
    owner,
    initialPresentationMode,
    mainWin,
    createEditorWindow,
    options,
    logContext,
  }) {
    const cycle = {
      generation: nextFirstShowGeneration++,
      owner,
      initialPresentationMode,
      editorWin: null,
      waitingForBaseReady: true,
      resolved: false,
      timeoutId: null,
    };
    const waiter = createStartupCycleWaiter(cycle.generation);

    hiddenStartupCycle = cycle;

    let freshEditorWin = null;

    try {
      const createWindow = requireCreateEditorWindow(createEditorWindow, logContext);
      freshEditorWin = createWindow({
        ...options,
        deferShow: true,
        waitForBasePresentationReady: true,
        initialPresentationMode,
        firstShowGeneration: cycle.generation,
      });
      cycle.editorWin = freshEditorWin;

      armHiddenStartupTimeout(cycle, freshEditorWin, mainWin, logContext);

      return {
        ok: true,
        editorWin: freshEditorWin,
        baseReadyPromise: waiter.promise,
      };
    } catch (error) {
      const lifecycleError = rejectStartupCycle(cycle.generation, 'EDITOR_STARTUP_CREATE_FAILED');
      resolveHiddenStartupCycle(cycle);
      disposeHiddenStartupWindow(freshEditorWin, `${logContext}.createFailure`);
      log.error('Text Editor hidden startup creation failed:', error);
      throw lifecycleError;
    }
  }

  function handleOpenEditor({
    editorWin,
    mainWin,
    createEditorWindow,
    startupState,
    getStartupState,
    logContext,
  }) {
    // A fresh ordinary Editor needs its state to choose its first presentation.
    const resolvedStartupState = isAliveWindow(editorWin)
      ? null
      : (typeof getStartupState === 'function' ? getStartupState() : startupState);
    const initialPresentationMode = resolvedStartupState && resolvedStartupState.maximized === true
      ? 'maximized'
      : 'reduced';

    let openResult;
    try {
      openResult = ensureEditorWindowOpen({
        editorWin,
        mainWin,
        createEditorWindow,
        options: {
          deferShow: true,
          waitForBasePresentationReady: true,
          startupOwner: 'ordinary',
          initialPresentationMode,
          startupState: isPlainObject(resolvedStartupState) ? resolvedStartupState : null,
        },
        logContext,
      });
    } catch (error) {
      if (error?.editorStartupLifecycle?.cause === 'EDITOR_STARTUP_CREATE_FAILED'
        && error.editorStartupLifecycle.disclosure === 'main-native') {
        return { ok: false, code: 'TERMINAL_OWNER', cause: error.editorStartupLifecycle.cause };
      }
      throw error;
    }

    if (openResult.ok === false) {
      // The active startup cycle belongs to a different workflow.
      return { ok: false, code: 'SUPERSEDED', cause: openResult.error };
    }

    return {
      ok: true,
      launchDisposition: openResult.baseReadyPromise
        ? 'first-show-pending'
        : 'reused-visible',
    };
  }

  function handleEditorWindowReady({
    editorWin,
    deferShow = false,
    waitForBasePresentationReady = false,
  }) {
    if (!isAliveWindow(editorWin)) return null;

    if (!deferShow && !waitForBasePresentationReady) {
      showEditorWindow(editorWin);
    }

    return editorWin;
  }

  function ensureEditorWindowOpen({ editorWin, mainWin, createEditorWindow, options = {}, logContext }) {
    const deferShow = !!(options && options.deferShow);
    const waitForBasePresentationReady = !!(options && options.waitForBasePresentationReady);
    const startupOwner = options && options.startupOwner === 'reading-test'
      ? 'reading-test'
      : 'ordinary';
    const initialPresentationMode = options && options.initialPresentationMode === 'maximized'
      ? 'maximized'
      : 'reduced';

    if (hiddenStartupCycle && !hiddenStartupCycle.resolved && !isAliveWindow(editorWin)) {
      log.warn('Hidden editor startup cycle found without a live editor window; resolving stale cycle.');
      rejectStartupCycle(hiddenStartupCycle.generation, 'EDITOR_WINDOW_UNAVAILABLE', 'silent');
      resolveHiddenStartupCycle(hiddenStartupCycle);
    }

    if (!isAliveWindow(editorWin)) {
      if (waitForBasePresentationReady) {
        return beginFreshHiddenStartup({
          owner: startupOwner,
          initialPresentationMode,
          mainWin,
          createEditorWindow,
          options,
          logContext,
        });
      }

      const createWindow = requireCreateEditorWindow(createEditorWindow, logContext);
      return {
        ok: true,
        editorWin: createWindow(options),
        baseReadyPromise: null,
      };
    }

    if (hiddenStartupCycle && !hiddenStartupCycle.resolved) {
      if (hiddenStartupCycle.owner !== startupOwner) {
        log.warn('Editor hidden startup owner conflict (ignored):', {
          requestedOwner: startupOwner,
          activeOwner: hiddenStartupCycle.owner,
          generation: hiddenStartupCycle.generation,
        });
        return {
          ok: false,
          error: 'EDITOR_STARTUP_OWNER_CONFLICT',
          editorWin,
        };
      }

      const activeWaiter = getStartupCycleWaiter(hiddenStartupCycle.generation);
      return {
        ok: true,
        editorWin,
        baseReadyPromise: activeWaiter ? activeWaiter.promise : null,
      };
    }

    const wasVisible = typeof editorWin.isVisible === 'function' && editorWin.isVisible();

    // A hidden, deferred Reading Test window is the only live-window case not presented here.
    if (wasVisible || !deferShow || startupOwner === 'ordinary') {
      showEditorWindow(editorWin, {
        maximize: options && options.maximize === true,
        useSavedMaximized: false,
      });
    }

    return {
      ok: true,
      editorWin,
      baseReadyPromise: null,
    };
  }

  // The Main-side BrowserWindow owner reports this only for the initial
  // editor.html navigation of a generation-scoped hidden startup cycle.
  function handleInitialDocumentLoadFailure({
    editorWin,
    mainWin,
    firstShowGeneration,
    error,
    logContext,
  }) {
    const cycle = hiddenStartupCycle;
    if (!cycle
      || cycle.resolved
      || !cycle.waitingForBaseReady
      || cycle.generation !== firstShowGeneration
      || cycle.editorWin !== editorWin) {
      log.warn('Text Editor initial document load failure ignored: no matching unresolved startup cycle.', {
        firstShowGeneration,
        activeGeneration: cycle ? cycle.generation : null,
        logContext,
      }, error);
      return false;
    }

    log.error('Text Editor initial document load failed:', {
      generation: cycle.generation,
      owner: cycle.owner,
      logContext,
    }, error);

    cycle.waitingForBaseReady = false;
    rejectStartupCycle(cycle.generation, 'EDITOR_INITIAL_DOCUMENT_LOAD_FAILED');
    resolveHiddenStartupCycle(cycle);

    if (cycle.owner === 'ordinary') {
      emitOrdinaryFirstShowState(mainWin, cycle, {
        state: 'failed',
        reason: 'initial-document-load-failed',
      }, logContext);
    }

    disposeHiddenStartupWindow(editorWin, `${logContext}.initialDocumentLoadFailed`);
    return true;
  }

  // Base-presentation reports are accepted only from the live editor window for the active generation.
  function handleBasePresentationStateReport({ event, editorWin, mainWin, payload, logContext }) {
    if (!isPlainObject(payload)) {
      log.warn('editor-report-base-presentation-state ignored: invalid payload.', payload);
      return false;
    }

    const cycle = hiddenStartupCycle;
    if (!cycle || cycle.resolved) {
      log.warn('editor-report-base-presentation-state ignored: no unresolved startup cycle.', payload);
      return false;
    }

    if (!hasLiveWebContents(editorWin)) {
      log.warn('editor-report-base-presentation-state ignored: editor window unavailable.', payload);
      return false;
    }

    if (!event || event.sender !== editorWin.webContents) {
      log.warn('editor-report-base-presentation-state ignored: sender is not the live editor window.', payload);
      return false;
    }

    if (payload.generation !== cycle.generation) {
      log.warn('editor-report-base-presentation-state ignored: stale generation.', payload);
      return false;
    }

    if (payload.status !== 'ready' && payload.status !== 'failed') {
      log.warn('editor-report-base-presentation-state ignored: invalid status.', payload);
      return false;
    }

    if (payload.status === 'failed') {
      cycle.waitingForBaseReady = false;
      rejectStartupCycle(cycle.generation, 'EDITOR_BOOTSTRAP_FAILED');
      resolveHiddenStartupCycle(cycle);

      if (cycle.owner === 'ordinary') {
        emitOrdinaryFirstShowState(mainWin, cycle, {
          state: 'failed',
          reason: 'bootstrap-failed',
        }, logContext);
      }

      disposeHiddenStartupWindow(editorWin, `${logContext}.bootstrapFailed`);
      return true;
    }

    cycle.waitingForBaseReady = false;
    resolveStartupCycleReady(cycle.generation);

    if (cycle.owner === 'reading-test') {
      // The waiter already resolved above; Reading Test now resolves the hidden-startup cycle.
      resolveHiddenStartupCycle(cycle);
      return true;
    }

    finalizeOrdinaryFirstShow(editorWin, mainWin, cycle, logContext);
    return true;
  }

  function handleEditorWindowClosed({ editorWin, mainWin, logContext }) {
    if (editorWin && pendingLifecycleOwnedCloseWindow === editorWin) {
      pendingLifecycleOwnedCloseWindow = null;
      return true;
    }

    const cycle = hiddenStartupCycle;
    if (!cycle || cycle.resolved) {
      return false;
    }

    if (cycle.waitingForBaseReady) {
      rejectStartupCycle(
        cycle.generation,
        'EDITOR_WINDOW_CLOSED_BEFORE_BASE_READY',
        'silent'
      );
      resolveHiddenStartupCycle(cycle);

      if (cycle.owner === 'ordinary') {
        emitOrdinaryFirstShowState(mainWin, cycle, {
          state: 'closed',
          reason: 'window-closed-before-base-ready',
        }, logContext);
      }

      return true;
    }

    resolveHiddenStartupCycle(cycle);

    if (cycle.owner === 'ordinary') {
      emitOrdinaryFirstShowState(mainWin, cycle, {
        state: 'closed',
        reason: 'window-closed-before-first-show',
      }, logContext);
    }

    return true;
  }

  return {
    handleOpenEditor,
    showEditorWindow,
    handleEditorWindowReady,
    ensureEditorWindowOpen,
    handleInitialDocumentLoadFailure,
    handleBasePresentationStateReport,
    handleEditorWindowClosed,
  };
}

// =============================================================================
// Exports / module surface
// =============================================================================
module.exports = {
  createStartupFailureDisclosure,
  EDITOR_HIDDEN_STARTUP_TIMEOUT_MS,
  isAliveWindow,
  hasLiveWebContents,
  createController,
};

// =============================================================================
// End of electron/editor_window_lifecycle.js
// =============================================================================
