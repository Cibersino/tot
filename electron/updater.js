// electron/updater.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Update helper for the main process.
// Responsibilities:
// - Fetch the latest release tag and compare SemVer.
// - Show update dialogs for manual checks.
// - Open the download URL when the user confirms.
// - Expose IPC registration and a one-time auto check.

// =============================================================================
// Imports / logger
// =============================================================================

const { dialog, shell, app } = require('electron');
const https = require('https');
const Log = require('./log');

const log = Log.get('updater');
const menuBuilder = require('./menu_builder');
const { DEFAULT_LANG } = require('./constants_main');

// =============================================================================
// Constants / config (paths, defaults)
// =============================================================================
const RELEASES_API_URL = 'https://api.github.com/repos/Cibersino/tot/releases/latest';
const DOWNLOAD_URL = 'https://github.com/Cibersino/tot/releases/latest';

// =============================================================================
// Shared state (window refs, lifecycle guard)
// =============================================================================
let mainWinRef = () => null;
let currentLanguageRef = () => DEFAULT_LANG;

let updateCheckDone = false;

// =============================================================================
// Helpers (i18n, SemVer, network)
// =============================================================================
const resolveDialogText = (dialogTexts, key) =>
  menuBuilder.resolveDialogText(dialogTexts, key, {
    log
  });

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/;

function parseSemVer(version) {
  const raw = String(version || '').trim();
  const match = SEMVER_RE.exec(raw);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) return null;

  const prerelease = match[4] ? match[4].split('.').filter(Boolean) : [];
  return { major, minor, patch, prerelease, raw };
}

function comparePrerelease(aIds, bIds) {
  const aLen = aIds.length;
  const bLen = bIds.length;

  if (aLen === 0 && bLen === 0) return 0;
  if (aLen === 0) return 1;
  if (bLen === 0) return -1;

  const max = Math.max(aLen, bLen);
  for (let i = 0; i < max; i++) {
    if (i >= aLen) return -1;
    if (i >= bLen) return 1;

    const aId = aIds[i];
    const bId = bIds[i];
    const aNum = /^[0-9]+$/.test(aId);
    const bNum = /^[0-9]+$/.test(bId);

    if (aNum && bNum) {
      const aVal = Number(aId);
      const bVal = Number(bId);
      if (aVal > bVal) return 1;
      if (aVal < bVal) return -1;
      continue;
    }

    if (aNum && !bNum) return -1;
    if (!aNum && bNum) return 1;

    if (aId > bId) return 1;
    if (aId < bId) return -1;
  }

  return 0;
}

function compareSemVer(a, b) {
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  return comparePrerelease(a.prerelease, b.prerelease);
}

function fetchLatestReleaseTag(url) {
  return new Promise((resolve) => {
    try {
      https.get(url, {
        headers: {
          'User-Agent': 'tot-updater',
          'Accept': 'application/vnd.github+json',
        }
      }, (res) => {
        if (res.statusCode !== 200) {
          log.warn('Latest release fetch failed with status:', res.statusCode);
          res.resume();
          return resolve(null);
        }
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(String(data || '').trim() || '{}');
            const tag = parsed && typeof parsed.tag_name === 'string' ? parsed.tag_name.trim() : '';
            if (!tag) {
              log.warn('Latest release payload missing tag_name.');
              return resolve(null);
            }
            resolve(tag);
          } catch (error) {
            log.warn('Failed to parse latest release JSON:', error);
            resolve(null);
          }
        });
      }).on('error', (error) => {
        log.warn('Latest release fetch error:', error);
        resolve(null);
      });
    } catch (error) {
      log.warn('Latest release fetch failed:', error);
      resolve(null);
    }
  });
}

// =============================================================================
// Update flow (manual vs auto)
// =============================================================================
async function readUpdateVersions() {
  let local = '';
  try {
    local = String(app.getVersion() || '').trim();
  } catch (error) {
    log.warn('Could not read local app version:', error);
  }
  const localParsed = parseSemVer(local);
  if (!localParsed) {
    log.warn('Local version is not valid SemVer:', local);
    return null;
  }

  const remoteTag = await fetchLatestReleaseTag(RELEASES_API_URL);
  if (!remoteTag) return null;
  if (!remoteTag.startsWith('v')) {
    log.warn('Latest release tag is missing required "v" prefix:', remoteTag);
    return null;
  }
  const remote = remoteTag.slice(1).trim();
  const remoteParsed = parseSemVer(remote);
  if (!remoteParsed) {
    log.warn('Remote version is not valid SemVer:', remote);
    return null;
  }
  return { local, remote, newer: compareSemVer(remoteParsed, localParsed) > 0 };
}

function isCurrentMainWindow(mainWin) {
  return mainWin && !mainWin.isDestroyed() && mainWin === mainWinRef();
}

async function showUpdateDialog(mainWin, texts, messageKey, versions) {
  try {
    let message = resolveDialogText(texts, messageKey);
    if (versions) message = message.replace('{remote}', versions.remote).replace('{local}', versions.local);
    const options = {
      type: 'none',
      title: resolveDialogText(texts, 'update_title'),
      message,
      defaultId: 0,
    };
    if (messageKey === 'update_message') {
      options.buttons = [resolveDialogText(texts, 'update_download'), resolveDialogText(texts, 'update_later')];
      options.cancelId = 1;
    } else {
      options.buttons = [resolveDialogText(texts, 'ok')];
    }
    return await dialog.showMessageBox(mainWin, options);
  } catch (error) {
    log.error('Update dialog presentation failed:', messageKey, error);
    return null;
  }
}

async function openDownloadPage(mainWin, texts) {
  try {
    await shell.openExternal(DOWNLOAD_URL);
  } catch (error) {
    log.error('Update download page open request failed:', error);
    if (isCurrentMainWindow(mainWin)) {
      await showUpdateDialog(mainWin, texts, 'update_download_open_failed_message');
    }
  }
}

async function checkForUpdates({ manual = false } = {}) {
  let mainWin;
  let texts;
  let versions;
  try {
    mainWin = mainWinRef();
    if (!isCurrentMainWindow(mainWin)) return { disposition: 'suppressed' };
    const language = currentLanguageRef() || DEFAULT_LANG;
    texts = menuBuilder.getDialogTexts(language);
    versions = await readUpdateVersions();
  } catch (error) {
    log.error('Update check failed before a native result could be requested:', error);
    return { disposition: 'request-failed' };
  }

  if (!isCurrentMainWindow(mainWin) || (!manual && !versions?.newer)) {
    return { disposition: 'suppressed' };
  }

  if (versions?.newer) {
    const result = await showUpdateDialog(mainWin, texts, 'update_message', versions);
    if (result?.response === 0) await openDownloadPage(mainWin, texts);
  } else {
    const messageKey = versions ? 'update_up_to_date_message' : 'update_failed_message';
    await showUpdateDialog(mainWin, texts, messageKey, versions);
  }
  // Native presentation is owned here even if the dialog could not be shown.
  return { disposition: 'native-owner' };
}

// =============================================================================
// App lifecycle / bootstrapping
// =============================================================================
function scheduleInitialCheck() {
  if (updateCheckDone) return;
  updateCheckDone = true;
  // we do not check manual: if it fails, the user is not informed
  checkForUpdates({ manual: false }).catch((error) => {
    log.warn('initial checkForUpdates failed:', error);
  });
}

// =============================================================================
// IPC registration / handlers
// =============================================================================
function registerIpc(ipcMain, { mainWinRef: mainRef, currentLanguageRef: langRef } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[updater] registerIpc requires ipcMain');
  }

  if (typeof mainRef === 'function') {
    mainWinRef = mainRef;
  }
  if (typeof langRef === 'function') {
    currentLanguageRef = langRef;
  }

  ipcMain.handle('check-for-updates', (_event, payload = {}) =>
    checkForUpdates({ manual: payload?.manual === true }));
}

// =============================================================================
// Exports / module surface
// =============================================================================
module.exports = {
  registerIpc,
  scheduleInitialCheck,
};

// =============================================================================
// End of electron/updater.js
// =============================================================================
