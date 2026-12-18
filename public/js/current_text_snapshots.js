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
// - Map { ok, code } responses to Notify messages (no DOM wiring).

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
  const NOTICE_KEYS = Object.freeze({
    saveSuccess: 'renderer.snapshots.alerts.save_success',
    saveError: 'renderer.snapshots.alerts.save_error',
    loadSuccess: 'renderer.snapshots.alerts.load_success',
    loadError: 'renderer.snapshots.alerts.load_error',
    outside: 'renderer.snapshots.alerts.outside',
    truncated: 'renderer.main.alerts.apply_truncated',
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

  function reportSnapshotResult(operation, result, unavailable = false) {
    const saving = operation === 'save';
    let key = saving ? NOTICE_KEYS.saveError : NOTICE_KEYS.loadError;
    let duration;
    if (unavailable) {
      key = NOTICE_KEYS.unavailable;
      duration = 'long';
    } else if (!isSnapshotIpcResult(result)) {
      log.error(`Snapshot ${operation} IPC returned an invalid result:`, result);
    } else if (result.ok) {
      const truncated = !saving && result.truncated;
      key = truncated ? NOTICE_KEYS.truncated : saving ? NOTICE_KEYS.saveSuccess : NOTICE_KEYS.loadSuccess;
      duration = truncated ? 'long' : 'short';
    } else if (result.code === 'CANCELLED' || (!saving && result.code === 'CONFIRM_DENIED')) {
      return;
    } else if (result.code === 'PATH_OUTSIDE_SNAPSHOTS') {
      key = NOTICE_KEYS.outside;
      duration = 'long';
    } else if (saving && result.code === 'MODAL_BUSY') {
      key = 'renderer.main.alerts.modal_action_blocked';
      duration = 'long';
    }

    try {
      if (duration) window.Notify.toast(key, { duration });
      else window.Notify.alert(key);
    } catch (error) {
      log.error(`Snapshot ${operation} notice failed:`, key, error);
    }
  }

  // =============================================================================
  // Snapshot operations
  // =============================================================================
  async function requestSnapshotSave({ canPresent }) {
    const payload = await window.Notify.promptSnapshotSave({ canPresent });
    if (payload && payload.modalAdmissionBlocked === true) {
      return { ok: false, code: 'MODAL_BUSY' };
    }
    if (!payload) {
      return { ok: false, code: 'CANCELLED' };
    }

    const normalizedTags = snapshotTagCatalog.normalizeTags(payload.tags);
    if (!normalizedTags) {
      log.error('Snapshot save prompt returned invalid tags.');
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
        return { ok: false, code: 'WRITE_FAILED' };
      }
      savePayload.wpm = getCurrentWpm();
    }

    return window.electronAPI.saveCurrentTextSnapshot(savePayload);
  }

  async function saveSnapshot({ canPresent } = {}) {
    if (!window.electronAPI || typeof window.electronAPI.saveCurrentTextSnapshot !== 'function') {
      log.warn('saveCurrentTextSnapshot unavailable in electronAPI');
      const result = { ok: false, code: 'WRITE_FAILED' };
      reportSnapshotResult('save', result, true);
      return result;
    }

    let result;
    try {
      result = await requestSnapshotSave({ canPresent });
    } catch (error) {
      log.error('snapshot save failed:', error);
      result = { ok: false, code: 'WRITE_FAILED', error: String(error) };
    }
    reportSnapshotResult('save', result);
    return result;
  }

  async function loadSnapshot() {
    if (!window.electronAPI || typeof window.electronAPI.loadCurrentTextSnapshot !== 'function') {
      log.warn('loadCurrentTextSnapshot unavailable in electronAPI');
      const result = { ok: false, code: 'READ_FAILED' };
      reportSnapshotResult('load', result, true);
      return result;
    }

    let result;
    try {
      result = await window.electronAPI.loadCurrentTextSnapshot();
    } catch (error) {
      log.error('snapshot load failed:', error);
      result = { ok: false, code: 'READ_FAILED', error: String(error) };
    }
    reportSnapshotResult('load', result);
    return result;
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
