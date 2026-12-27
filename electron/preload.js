// electron/preload.js
'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');


const subscribeWithUnsub = (channel, listener, removeErrorMessage) => {
    try {
        ipcRenderer.on(channel, listener);
    } catch (error) {
        console.error('IPC listener registration failed:', channel, error);
        throw error;
    }
    return () => {
        try {
            ipcRenderer.removeListener(channel, listener);
        } catch (error) {
            console.error(removeErrorMessage, error);
        }
    };
};

const subscribeIsolated = (channel, callback, callbackErrorMessage, removeErrorMessage) => {
    const listener = (_event, payload) => {
        try {
            callback(payload);
        } catch (error) {
            console.error(callbackErrorMessage, error);
        }
    };
    return subscribeWithUnsub(channel, listener, removeErrorMessage);
};

let pendingTextExtractionDrop = null;
window.addEventListener('drop', (event) => {
    if (!event.isTrusted || !event.dataTransfer) return;
    pendingTextExtractionDrop = null;

    const paths = [];
    for (const file of event.dataTransfer.files) {
        try {
            const filePath = webUtils.getPathForFile(file);
            if (filePath) paths.push(filePath);
        } catch {
            // A failed path lookup does not grant access to this item.
        }
    }
    if (!paths.length) return;

    // The page can claim this capture once. Clear it if the drop is ignored.
    pendingTextExtractionDrop = paths;
    setTimeout(() => {
        if (pendingTextExtractionDrop === paths) pendingTextExtractionDrop = null;
    }, 0);
}, { capture: true });

function claimTextExtractionDrop() {
    const paths = pendingTextExtractionDrop;
    pendingTextExtractionDrop = null;
    if (!paths) return { ok: false, code: 'NO_SELECTED_FILES' };
    return ipcRenderer.invoke('text-extraction-claim-drop', paths);
}

const api = {
    onApplicationTerminationCommand: (callback) => {
        const listener = (_event, payload) => {
            // The async termination handler owns command acknowledgements.
            // Local synchronous isolation would log and suppress errors without resolving the pending request.
            callback(payload);
        };
        return subscribeWithUnsub('application-termination-command', listener, 'termination listener removal failed:');
    },
    respondToApplicationTermination: (payload) => ipcRenderer.send('application-termination-response', payload),
    // Text extraction
    openTextExtractionPicker: () => ipcRenderer.invoke('text-extraction-open-picker'),
    claimTextExtractionDrop,
    releaseTextExtractionSelection: (selectionId) => ipcRenderer.invoke('text-extraction-release-selection', selectionId),
    checkTextExtractionPreconditions: () => ipcRenderer.invoke('text-extraction-check-preconditions'),
    inspectTextExtractionSelectedFile: (payload) => ipcRenderer.invoke('text-extraction-inspect-selected-file', payload),
    prepareTextExtractionOcrActivation: () => ipcRenderer.invoke('text-extraction-prepare-ocr-activation'),
    launchTextExtractionOcrActivation: (payload) => ipcRenderer.invoke('text-extraction-launch-ocr-activation', payload),
    checkTextExtractionOcrAvailability: () => ipcRenderer.invoke('text-extraction-check-ocr-availability'),
    disconnectTextExtractionOcr: (payload) => ipcRenderer.invoke('text-extraction-disconnect-ocr', payload),
    prepareTextExtractionSelectedFile: (payload) => ipcRenderer.invoke('text-extraction-prepare-selected-file', payload),
    executePreparedTextExtraction: (payload) => ipcRenderer.invoke('text-extraction-execute-prepared', payload),
    revealTextExtractionGeneratedPdf: (payload) => ipcRenderer.invoke('text-extraction-reveal-generated-pdf', payload),
    getTextExtractionProcessingMode: () => ipcRenderer.invoke('text-extraction-get-processing-mode'),
    enterTextExtractionProcessingSession: (payload) => ipcRenderer.invoke('text-extraction-enter-processing-session', payload),
    updateTextExtractionProcessingSession: (payload) => ipcRenderer.invoke('text-extraction-update-processing-session', payload),
    exitTextExtractionProcessingSession: (payload) => ipcRenderer.invoke('text-extraction-exit-processing-session', payload),
    requestTextExtractionAbort: (payload) => ipcRenderer.invoke('text-extraction-request-abort', payload),
    onTextExtractionProcessingModeChanged: (cb) => subscribeIsolated(
        'text-extraction-processing-mode-changed',
        cb,
        'text-extraction processing-mode callback error:',
        'removeListener error (text-extraction-processing-mode-changed):'
    ),

    // Text / clipboard / Text Editor
    readClipboard: () => ipcRenderer.invoke('clipboard-read-text'),
    openEditor: () => ipcRenderer.invoke('open-editor'),
    openTextTimeCalculator: () => ipcRenderer.invoke('text-time-calculator-open'),
    getCurrentText: () => ipcRenderer.invoke('get-current-text'),
    setCurrentText: (payload) => ipcRenderer.invoke('set-current-text', payload),
    getCurrentTextProcessingState: () => ipcRenderer.invoke('current-text-processing-get-state'),
    resolveCurrentTextProcessing: (payload) => ipcRenderer.invoke('current-text-processing-resolve', payload),
    saveCurrentTextSnapshot: (payload) => ipcRenderer.invoke('current-text-snapshot-save', payload),
    openCurrentTextSnapshotsFolder: () => ipcRenderer.invoke('current-text-snapshot-open-folder'),
    loadCurrentTextSnapshot: () => ipcRenderer.invoke('current-text-snapshot-load'),
    onCurrentTextUpdated: (cb) => subscribeIsolated(
        'current-text-updated',
        cb,
        'current-text-updated callback error:',
        'removeListener error (current-text-updated):'
    ),
    onCurrentTextProcessingStateChanged: (cb) => subscribeIsolated(
        'current-text-processing-state-changed',
        cb,
        'current-text-processing-state callback error:',
        'removeListener error (current-text-processing-state-changed):'
    ),
    onEditorFirstShowState: (cb) => subscribeIsolated(
        'editor-first-show-state',
        cb,
        'editor-first-show-state callback error:',
        'removeListener error (editor-first-show-state):'
    ),

    // Settings / app info
    getSettings: () => ipcRenderer.invoke('get-settings'),
    getSnapshotTagPreferences: () => ipcRenderer.invoke('get-snapshot-tag-preferences'),
    setSnapshotTagPreferences: (payload) => ipcRenderer.invoke('set-snapshot-tag-preferences', payload),
    setModeConteo: (mode) => ipcRenderer.invoke('set-mode-conteo', mode),
    reportPreciseCountingFailure: (payload) => ipcRenderer.invoke('precise-counting-failed', payload),
    setPreviewSpoilerEnabled: (enabled) => ipcRenderer.invoke('set-preview-spoiler-enabled', enabled),
    getAppConfig: () => ipcRenderer.invoke('get-app-config'),
    getAppVersion: () => ipcRenderer.invoke('get-app-version'),
    getAppRuntimeInfo: () => ipcRenderer.invoke('get-app-runtime-info'),
    getAppDocAvailability: (docKey) => ipcRenderer.invoke('get-app-doc-availability', docKey),
    onSettingsChanged: (cb) => subscribeIsolated(
        'settings-updated', cb, 'settings callback error:', 'removeListener error (settings-updated):'
    ),
    onPreciseCountingFallback: (cb) => subscribeIsolated(
        'precise-counting-fallback',
        cb,
        'precise-counting fallback callback error:',
        'removeListener error (precise-counting-fallback):'
    ),
    onSpellcheckAvailabilityFailed: (cb) => subscribeIsolated(
        'spellcheck-availability-failed',
        () => cb(),
        'spellcheck availability callback error:',
        'removeListener error (spellcheck-availability-failed):'
    ),

    // Presets
    // openPresetModal accepts an optional finite number (wpm) or plain object { wpm, mode, preset }.
    // In supported object payloads, any supplied preset must be valid; edit mode requires one.
    openPresetModal: (payload) => ipcRenderer.invoke('open-preset-modal', payload),
    openDefaultPresetsFolder: () => ipcRenderer.invoke('open-default-presets-folder'),
    getDefaultPresets: () => ipcRenderer.invoke('get-default-presets'),
    setSelectedPreset: (name) => ipcRenderer.invoke('set-selected-preset', name),
    requestDeletePreset: (name) => ipcRenderer.invoke('request-delete-preset', name),
    requestRestoreDefaults: () => ipcRenderer.invoke('request-restore-defaults'),
    onPresetCreated: (cb) => subscribeIsolated(
        'preset-created', cb, 'preset-created callback error:', 'removeListener error (preset-created):'
    ),

    // Task Editor
    openTaskEditor: (mode) => ipcRenderer.invoke('open-task-editor', { mode }),

    // Menu / external links / updates
    onMenuClick: (cb) => subscribeIsolated(
        'menu-click', cb, 'menu-click callback error:', 'Error removing menu listener:'
    ),
    openExternalUrl: (url) => ipcRenderer.invoke('open-external-url', url),
    openAppDoc: (docKey) => ipcRenderer.invoke('open-app-doc', docKey),
    checkForUpdates: (manual = false) => ipcRenderer.invoke('check-for-updates', { manual }),

    // Crono
    sendCronoToggle: () => ipcRenderer.send('crono-toggle'),
    sendCronoReset: () => ipcRenderer.send('crono-reset'),
    setCronoElapsed: (ms) => ipcRenderer.invoke('crono-set-elapsed', ms),
    onCronoState: (cb) => subscribeIsolated(
        'crono-state', cb, 'onCronoState callback error:', 'removeListener error (crono-state):'
    ),

    // Floating Stopwatch (flotante)
    openFlotanteWindow: async () => {
        return ipcRenderer.invoke('flotante-open');
    },
    closeFlotanteWindow: async () => {
        return ipcRenderer.invoke('flotante-close');
    },
    onFlotanteClosed: (cb) => subscribeIsolated(
        'flotante-closed', () => cb(), 'flotante closed callback error:', 'removeListener error (flotante-closed):'
    ),

    // Reading test
    getReadingTestEntryData: () => ipcRenderer.invoke('reading-test-get-entry-data'),
    importReadingTestPoolFiles: (payload) => ipcRenderer.invoke('reading-test-import-pool-files', payload),
    resetReadingTestPool: () => ipcRenderer.invoke('reading-test-reset-pool'),
    setReadingTestShowBundledEntries: (value) => ipcRenderer.invoke('reading-test-set-show-bundled-entries', value),
    startReadingTest: (payload) => ipcRenderer.invoke('reading-test-start', payload),
    getReadingTestState: () => ipcRenderer.invoke('reading-test-get-state'),
    onReadingTestStateChanged: (cb) => subscribeIsolated(
        'reading-test-state-changed',
        cb,
        'reading-test-state callback error:',
        'removeListener error (reading-test-state-changed):'
    ),
    onReadingTestNotice: (cb) => subscribeIsolated(
        'reading-test-notice',
        cb,
        'reading-test-notice callback error:',
        'removeListener error (reading-test-notice):'
    ),

    // Startup handshake
    sendStartupRendererCoreReady: () => ipcRenderer.send('startup:renderer-core-ready'),
    reportRendererStartupFailure: (payload) => ipcRenderer.send('startup:renderer-failed', payload),
    reportRendererTerminalFailure: (payload) => ipcRenderer.send('renderer-terminal-failed', payload),
    onStartupReady: (cb) => subscribeIsolated(
        'startup:ready', () => cb(), 'startup:ready callback error:', 'removeListener error (startup:ready):'
    ),
    sendStartupSplashRemoved: () => ipcRenderer.send('startup:splash-removed')
};

contextBridge.exposeInMainWorld('electronAPI', api);
