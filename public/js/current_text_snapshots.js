// public/js/current_text_snapshots.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer helper for current text snapshots.
// Responsibilities:
// - Prompt the pre-save snapshot metadata modal before saving.
// - Forward optional name/source metadata, metrics choices, and active WPM to IPC.
// - Call electronAPI save/load snapshot IPC.
// - Map { ok, code } responses to Notify toasts (no DOM wiring).

(() => {
  // =============================================================================
  // Runtime dependencies / logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[current-text-snapshots] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('current-text-snapshots');
  const snapshotTagCatalog = window.SnapshotTagCatalog || null;
  if (!snapshotTagCatalog || typeof snapshotTagCatalog.normalizeTags !== 'function') {
    throw new Error('[current-text-snapshots] SnapshotTagCatalog unavailable; cannot continue');
  }
  let getCurrentWpm = null;

  // =============================================================================
  // Constants / config
  // =============================================================================
  const TOAST_KEYS = Object.freeze({
    saveSuccess: 'renderer.snapshots.alerts.save_success',
    saveError: 'renderer.snapshots.alerts.save_error',
    loadSuccess: 'renderer.snapshots.alerts.load_success',
    loadError: 'renderer.snapshots.alerts.load_error',
    outside: 'renderer.snapshots.alerts.outside',
    truncated: 'renderer.snapshots.alerts.truncated',
    unavailable: 'renderer.snapshots.alerts.unavailable',
  });

  // =============================================================================
  // Helpers
  // =============================================================================
  function isSnapshotIpcResult(result) {
    if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean') {
      return false;
    }
    return result.ok === true
      || (result.ok === false && typeof result.code === 'string' && result.code.length > 0);
  }

  function handleSaveResult(result) {
    if (!isSnapshotIpcResult(result)) {
      log.error('Snapshot save IPC returned an invalid result:', result);
      window.Notify.toast(TOAST_KEYS.saveError, { duration: 'long' });
      return;
    }
    if (result.ok !== true) {
      const code = result.code;
      if (code === 'CANCELLED') return;
      if (code === 'PATH_OUTSIDE_SNAPSHOTS') {
        window.Notify.toast(TOAST_KEYS.outside, { duration: 'long' });
        return;
      }
      window.Notify.toast(TOAST_KEYS.saveError, { duration: 'long' });
      return;
    }
    window.Notify.toast(TOAST_KEYS.saveSuccess, { duration: 'short' });
  }

  function handleLoadResult(result) {
    if (!isSnapshotIpcResult(result)) {
      log.error('Snapshot load IPC returned an invalid result:', result);
      window.Notify.toast(TOAST_KEYS.loadError, { duration: 'long' });
      return;
    }
    if (result.ok !== true) {
      const code = result.code;
      if (code === 'CANCELLED' || code === 'CONFIRM_DENIED') return;
      if (code === 'PATH_OUTSIDE_SNAPSHOTS') {
        window.Notify.toast(TOAST_KEYS.outside, { duration: 'long' });
        return;
      }
      window.Notify.toast(TOAST_KEYS.loadError, { duration: 'long' });
      return;
    }
    window.Notify.toast(TOAST_KEYS.loadSuccess, { duration: 'short' });
    if (result.truncated) {
      window.Notify.toast(TOAST_KEYS.truncated, { duration: 'short' });
    }
  }

  // =============================================================================
  // Snapshot operations
  // =============================================================================
  async function saveSnapshot({ canPresent } = {}) {
    try {
      if (!window.electronAPI || typeof window.electronAPI.saveCurrentTextSnapshot !== 'function') {
        log.warn('saveCurrentTextSnapshot unavailable in electronAPI');
        window.Notify.toast(TOAST_KEYS.unavailable, { duration: 'long' });
        return { ok: false, code: 'WRITE_FAILED' };
      }

      const payload = await window.Notify.promptSnapshotSave({ canPresent });
      if (payload && payload.modalAdmissionBlocked === true) {
        window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
        return { ok: false, code: 'MODAL_BUSY' };
      }
      if (!payload) {
        return { ok: false, code: 'CANCELLED' };
      }

      const normalizedTags = snapshotTagCatalog.normalizeTags(payload.tags);
      if (!normalizedTags) {
        log.error('Snapshot save prompt returned invalid tags.');
        window.Notify.toast(TOAST_KEYS.saveError, { duration: 'long' });
        return { ok: false, code: 'INVALID_SCHEMA' };
      }
      const includeCount = payload.includeCount === true;
      const includeReading = payload.includeReading === true;
      const savePayload = {
        includeCount,
        includeReading,
        tags: normalizedTags,
      };
      if (typeof payload.name === 'string' && payload.name.trim()) {
        savePayload.name = payload.name;
      }
      if (typeof payload.sourceComment === 'string' && payload.sourceComment.trim()) {
        savePayload.sourceComment = payload.sourceComment;
      }
      if (includeReading) {
        if (typeof getCurrentWpm !== 'function') {
          log.error('Current WPM provider unavailable for snapshot reading metadata.');
          window.Notify.toast(TOAST_KEYS.saveError, { duration: 'long' });
          return { ok: false, code: 'WRITE_FAILED' };
        }
        savePayload.wpm = getCurrentWpm();
      }

      const saveResult = await window.electronAPI.saveCurrentTextSnapshot(savePayload);
      try {
        handleSaveResult(saveResult);
      } catch (error) {
        log.error('Snapshot save result notice failed:', error);
      }
      return saveResult;
    } catch (error) {
      log.error('snapshot save failed:', error);
      window.Notify.toast(TOAST_KEYS.saveError, { duration: 'long' });
      return { ok: false, code: 'WRITE_FAILED', error: String(error) };
    }
  }

  async function loadSnapshot() {
    try {
      if (!window.electronAPI || typeof window.electronAPI.loadCurrentTextSnapshot !== 'function') {
        log.warn('loadCurrentTextSnapshot unavailable in electronAPI');
        window.Notify.toast(TOAST_KEYS.unavailable, { duration: 'long' });
        return { ok: false, code: 'READ_FAILED' };
      }
      const loadResult = await window.electronAPI.loadCurrentTextSnapshot();
      try {
        handleLoadResult(loadResult);
      } catch (error) {
        log.error('Snapshot load result notice failed:', error);
      }
      return loadResult;
    } catch (error) {
      log.error('snapshot load failed:', error);
      window.Notify.toast(TOAST_KEYS.loadError, { duration: 'long' });
      return { ok: false, code: 'READ_FAILED', error: String(error) };
    }
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================
  function configure({ getCurrentWpm: nextGetCurrentWpm } = {}) {
    if (typeof nextGetCurrentWpm !== 'function') {
      throw new Error('[current-text-snapshots] configure requires getCurrentWpm()');
    }
    getCurrentWpm = nextGetCurrentWpm;
  }

  window.CurrentTextSnapshots = {
    configure,
    saveSnapshot,
    loadSnapshot,
  };
})();

// =============================================================================
// End of public/js/current_text_snapshots.js
// =============================================================================
