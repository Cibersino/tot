// electron/presets_main.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Seed missing user-configured default-preset files from bundled JSON.
// - Resolve configured default catalogs without runtime bundled substitution.
// - Validate configured entries and preset payloads from IPC.
// - Persist preset changes into settings and broadcast updates.
// - Show native confirmation dialogs for preset delete, restore, and edit actions.
// - Register preset-related IPC handlers and emit preset-created notifications.

// =============================================================================
// Imports / logger
// =============================================================================
const fs = require('fs');
const path = require('path');
const { dialog, shell } = require('electron');
const Log = require('./log');

const log = Log.get('presets-main');
const {
  PRESET_NAME_MAX,
  PRESET_DESC_MAX,
  PRESET_WPM_MIN,
  PRESET_WPM_MAX
} = require('./constants_main');
const { getConfigPresetsDir, ensureConfigPresetsDir } = require('./fs_storage');
const settingsState = require('./settings');
const { getPreferenceScope, getValidLanguageId } = settingsState;
const menuBuilder = require('./menu_builder');

// =============================================================================
// Constants / config
// =============================================================================
// Bundled source used only to seed missing user configuration files.
const PRESETS_SOURCE_DIR = path.join(__dirname, 'presets');

// =============================================================================
// Validation, dialog, and configured-catalog helpers
// =============================================================================
function isAuthorizedSender(event, expectedWin, channelName) {
  try {
    const senderWin = event && event.sender
      ? require('electron').BrowserWindow.fromWebContents(event.sender)
      : null;
    if (!expectedWin) {
      log.warn(
        `${channelName} rejected (ignored): expected owner window unavailable.`
      );
      return false;
    }
    if (!senderWin) {
      log.warn(
        `${channelName} rejected (ignored): sender window could not be resolved.`
      );
      return false;
    }
    if (senderWin !== expectedWin) {
      log.warn(`${channelName} unauthorized (ignored).`);
      return false;
    }
    return true;
  } catch (error) {
    log.warn('Preset sender validation failed:', error);
    return false;
  }
}

const resolveDialogText = (dialogTexts, key) =>
  menuBuilder.resolveDialogText(dialogTexts, key, {
    log
  });

function isPlainObject(x) {
  if (!x || typeof x !== 'object') return false;
  return Object.getPrototypeOf(x) === Object.prototype;
}

function samePreset(left, right) {
  return left?.name === right?.name && left?.wpm === right?.wpm && left?.description === right?.description;
}

function storeUserPreset(userPresets, preset) {
  const index = userPresets.findIndex((entry) => entry.name === preset.name);
  if (index >= 0) userPresets[index] = preset;
  else userPresets.push(preset);
}

function sanitizePresetInput(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'invalid preset payload', code: 'INVALID_PRESET_SHAPE' };
  }

  const name = String(raw.name || '').trim();
  const description = String(raw.description || '').trim();
  const wpmNum = Number(raw.wpm);

  if (!name) {
    return { ok: false, error: 'invalid preset payload', code: 'INVALID_PRESET' };
  }

  if (name.length > PRESET_NAME_MAX) {
    return { ok: false, error: 'preset name too long', code: 'PRESET_NAME_TOO_LONG' };
  }

  if (description.length > PRESET_DESC_MAX) {
    return { ok: false, error: 'preset description too long', code: 'PRESET_DESCRIPTION_TOO_LONG' };
  }

  if (!Number.isFinite(wpmNum)) {
    return { ok: false, error: 'invalid preset payload', code: 'INVALID_PRESET' };
  }

  const roundedWpm = Math.round(wpmNum);
  if (roundedWpm < PRESET_WPM_MIN || roundedWpm > PRESET_WPM_MAX) {
    return { ok: false, error: 'invalid preset payload', code: 'INVALID_PRESET' };
  }

  return {
    ok: true,
    preset: {
      name,
      wpm: roundedWpm,
      description,
    },
  };
}

function sanitizePresetArray(entries, filePath) {
  const presets = [];
  let invalidCount = 0;

  entries.forEach((entry) => {
    const result = sanitizePresetInput(entry);
    if (result.ok) {
      presets.push(result.preset);
    } else {
      invalidCount += 1;
    }
  });

  if (invalidCount) {
    log.warn(
      '[presets_main] Preset JSON contains invalid entries; ignoring:',
      filePath,
      { invalidCount }
    );
  }

  return presets;
}

function readConfiguredPresetArray(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) {
      log.warn(
        '[presets_main] Preset JSON is not an array; no usable presets from configured file:',
        filePath
      );
      return { presets: [], failed: true };
    }
    return { presets: sanitizePresetArray(arr, filePath), failed: false };
  } catch (error) {
    log.warn(
      '[presets_main] Preset JSON load failed; no usable presets from configured file:',
      filePath,
      error
    );
    return { presets: [], failed: true };
  }
}

/**
 * Loads the configured default-preset catalog. When a preference scope is supplied,
 * only that scope's configured defaults are read. Bundled files seed
 * missing configuration files at startup, but do not substitute for runtime
 * reads.
 */
function loadConfiguredDefaultPresetCatalog(lang) {
  const unavailableCatalog = {
    available: false,
    catalogResources: null,
    general: [],
    defaultPresetsByScope: {},
  };
  let entries;
  let presetsDir;

  try {
    ensureConfigPresetsDir();
    presetsDir = getConfigPresetsDir();
    entries = fs.readdirSync(presetsDir);
  } catch (error) {
    log.error(
      '[presets_main] Configured default-preset catalog is unavailable:',
      error
    );
    return unavailableCatalog;
  }

  const generalFile = entries.find(
    (name) => name.toLowerCase() === 'defaults_presets.json'
  );
  const generalResource = generalFile
    ? readConfiguredPresetArray(path.join(presetsDir, generalFile))
    : null;
  const general = generalResource ? generalResource.presets : [];
  const catalogResources = generalResource ? { general: !generalResource.failed } : {};
  const defaultPresetsByScope = {};
  const preferenceScopeId = typeof lang === 'undefined'
    ? null
    : typeof lang === 'string' ? lang.trim() : '';

  entries
    .filter((name) => /^defaults_presets_([a-z0-9-]+)\.json$/i.test(name))
    .forEach((name) => {
      const match = /^defaults_presets_([a-z0-9-]+)\.json$/i.exec(name);
      if (!match || !match[1]) return;
      const fileScopeId = match[1];
      if (preferenceScopeId && fileScopeId !== preferenceScopeId) return;
      const scopeResource = readConfiguredPresetArray(
        path.join(presetsDir, name)
      );
      defaultPresetsByScope[fileScopeId] = scopeResource.presets;
      catalogResources[`scope:${fileScopeId}`] = !scopeResource.failed;
    });

  return {
    available: true,
    catalogResources,
    general,
    defaultPresetsByScope,
  };
}

/**
 * Resolves the effective configured defaults for one scope using the same
 * general-then-scope precedence as the renderer.
 */
function loadDefaultPresetsCombined(preferenceScopeId) {
  const scopeId = typeof preferenceScopeId === 'string' ? preferenceScopeId.trim() : '';
  const catalog = loadConfiguredDefaultPresetCatalog(scopeId);
  if (!catalog.available) {
    return { available: false, presets: [] };
  }

  const { general, defaultPresetsByScope } = catalog;
  const combinedByName = new Map();

  general.forEach((preset) => combinedByName.set(preset.name, preset));

  const scopeDefaults = scopeId ? defaultPresetsByScope[scopeId] : [];
  if (Array.isArray(scopeDefaults)) {
    scopeDefaults.forEach((preset) => combinedByName.set(preset.name, preset));
  }

  return { available: true, presets: Array.from(combinedByName.values()) };
}

// =============================================================================
// Startup default-preset seeding
// =============================================================================
/**
 * Seeds missing user default-preset files from bundled JSON.
 * Existing configured files remain authoritative for runtime reads.
 */
function copyDefaultPresetsIfMissing() {
  try {
    ensureConfigPresetsDir();
    const presetsDir = getConfigPresetsDir();

    if (!fs.existsSync(PRESETS_SOURCE_DIR)) {
      log.warn(
        '[presets_main] Presets source dir missing; defaults copy skipped (ignored):',
        PRESETS_SOURCE_DIR
      );
      return;
    }

    const entries = fs.readdirSync(PRESETS_SOURCE_DIR);
    entries
      .filter((name) => /^defaults_presets.*\.json$/i.test(name))
      .forEach((fname) => {
        const src = path.join(PRESETS_SOURCE_DIR, fname);
        const dest = path.join(
          presetsDir,
          fname
        );

        // Seed user config without overwriting existing files.
        if (fs.existsSync(src) && !fs.existsSync(dest)) {
          try {
            const raw = fs.readFileSync(src, 'utf8');
            fs.writeFileSync(dest, raw, 'utf8');
            log.info(
              '[presets_main] Default preset copied to user config:',
              { src, dest }
            );
          } catch (error) {
            log.warn(
              '[presets_main] Copy default preset failed (ignored):',
              { src, dest },
              error
            );
          }
        }
      });
  } catch (error) {
    log.warn('[presets_main] copyDefaultPresetsIfMissing failed (ignored):', error);
  }
}

// =============================================================================
// IPC registration / handlers
// =============================================================================
/**
 * Registration of IPC handlers related to presets.
 *
 * @param {Electron.IpcMain} ipcMain
 * @param {Object} opts
 * @param {Function} opts.getWindows - Returns window references; this module reads mainWin and presetWin.
 */
function registerIpc(ipcMain, { getWindows } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[presets_main] registerIpc requires ipcMain');
  }

  const resolveWindows =
    typeof getWindows === 'function'
      ? () => getWindows() || {}
      : () => getWindows || {};

  const resolveMainWin = () => resolveWindows().mainWin || null;
  const resolvePresetWin = () => resolveWindows().presetWin || null;

  // Best-effort seeding runs before handlers read the configured catalog.
  copyDefaultPresetsIfMissing();

  function broadcast(settings) {
    try {
      settingsState.publishSettingsUpdated(settings);
    } catch (error) {
      log.warn(
        '[presets_main] settings-updated notify failed (ignored):',
        error
      );
    }
  }

  // Best-effort after persistence: this refreshes Main's preset list and attempts auto-selection. If it is lost, the preset remains saved, but Main may stay stale; a later reload does not replay auto-selection.
  function notifyMainPresetCreated(preset, settingsSnapshot, preferenceScopeId) {
    try {
      const { mainWin } = resolveWindows();
      if (mainWin && !mainWin.isDestroyed()) {
        mainWin.webContents.send('preset-created', {
          preset,
          settingsSnapshot,
          preferenceScopeId,
        });
      } else {
        log.warn(
          '[presets_main] preset-created notify failed (ignored): main window unavailable.'
        );
      }
    } catch (error) {
      log.warn(
        '[presets_main] preset-created notify failed (ignored):',
        error
      );
    }
  }

  // Resolve the explicit preference scope for the selected application ID.
  function getEffectiveLang(settings) {
    const s = settings || settingsState.getSettings();
    const selectedLanguage =
      s.language && typeof s.language === 'string' && s.language.trim()
        ? s.language.trim()
        : '';
    const languageId = getValidLanguageId(selectedLanguage);
    if (!languageId) {
      throw new Error('[presets_main] preset operation requires a selected application language');
    }
    return getPreferenceScope(languageId);
  }

  function clonePresetSettings(settings, lang) {
    const presetsByScope = { ...settings.presetsByScope };
    const disabledDefaults = { ...settings.disabledDefaultPresetsByScope };
    if (Array.isArray(presetsByScope[lang])) {
      presetsByScope[lang] = presetsByScope[lang].slice();
    }
    if (Array.isArray(disabledDefaults[lang])) {
      disabledDefaults[lang] = disabledDefaults[lang].slice();
    }
    return {
      ...settings,
      presetsByScope,
      disabledDefaultPresetsByScope: disabledDefaults,
    };
  }

  function cloneCurrentSettingsForPresetMutation(lang) {
    // Confirmation awaits user input, so use the latest settings at the persistence boundary instead of overwriting changes made while waiting.
    return clonePresetSettings(settingsState.getSettings(), lang);
  }

  function getUserPresets(settings, preferenceScopeId) {
    const scopeId = typeof preferenceScopeId === 'string' ? preferenceScopeId.trim() : '';
    if (!scopeId) {
      throw new Error('[presets_main] preset operation requires a preference scope');
    }
    if (typeof settings.presetsByScope !== 'object' || settings.presetsByScope === null || Array.isArray(settings.presetsByScope)) {
      settings.presetsByScope = {};
    }
    if (!Array.isArray(settings.presetsByScope[scopeId])) {
      settings.presetsByScope[scopeId] = [];
    }
    return settings.presetsByScope[scopeId];
  }

  function ensureDisabledDefaultPresets(settings, lang) {
    settings.disabledDefaultPresetsByScope =
      settings.disabledDefaultPresetsByScope || {};
    if (!Array.isArray(settings.disabledDefaultPresetsByScope[lang])) {
      settings.disabledDefaultPresetsByScope[lang] = [];
    }
    return settings.disabledDefaultPresetsByScope[lang];
  }

  // Replace {placeholders} in i18n dialog strings. If a key is missing, keep the placeholder unchanged (useful for debugging).
  function interpolateDialogText(template, vars = {}) {
    return template.replace(/\{(\w+)\}/g, (m, key) => {
      if (!Object.prototype.hasOwnProperty.call(vars, key)) return m;
      const v = vars[key];
      return v === undefined || v === null ? m : String(v);
    });
  }

  function getDialogContext(settings) {
    const lang = getEffectiveLang(settings);
    const dialogLang = getValidLanguageId(settings && settings.language);
    if (!dialogLang) {
      throw new Error('[presets_main] preset dialog requires a selected application language');
    }
    const dialogTexts = menuBuilder.getDialogTexts(dialogLang);
    return { lang, dialogLang, dialogTexts };
  }

  function getConfirmButtonLabels(dialogTexts) {
    return {
      continueLabel: resolveDialogText(dialogTexts, 'continue_button'),
      cancelLabel: resolveDialogText(dialogTexts, 'cancel_button'),
    };
  }

  async function confirmPresetSave(parent, dialogTexts, key, params) {
    const { continueLabel, cancelLabel } = getConfirmButtonLabels(dialogTexts);
    const decision = await dialog.showMessageBox(parent, {
      type: 'none',
      buttons: [continueLabel, cancelLabel],
      defaultId: 1,
      cancelId: 1,
      message: interpolateDialogText(resolveDialogText(dialogTexts, key), params),
    });
    if (decision?.response === 0) return null;
    if (decision?.response === 1) return { ok: false, code: 'CANCELLED' };
    log.error('Preset confirmation returned an invalid decision:', key, decision);
    return { ok: false, code: 'INVALID_CONFIRMATION' };
  }

  function isCurrentPresetContext(presetWin, settings, scope) {
    return resolvePresetWin() === presetWin && !presetWin.isDestroyed() && getEffectiveLang(settings) === scope;
  }

  function readEditTargets(settings, scope, originalName, newName) {
    const defaults = loadDefaultPresetsCombined(scope);
    if (!defaults.available) return null;
    const customPresets = settings.presetsByScope[scope] || [];
    return {
      originalCustom: customPresets.find((preset) => preset.name === originalName),
      originalDefault: defaults.presets.find((preset) => preset.name === originalName),
      originalDefaultDisabled: settings.disabledDefaultPresetsByScope?.[scope]?.includes(originalName) === true,
      collision: newName !== originalName ? customPresets.find((preset) => preset.name === newName) : undefined,
    };
  }

  // Report configured resource outcomes so the renderer can describe failures in its effective scope.
  ipcMain.handle('get-default-presets', () => {
    try {
      const { catalogResources, general, defaultPresetsByScope } = loadConfiguredDefaultPresetCatalog();
      return { catalogResources, general, defaultPresetsByScope };
    } catch (error) {
      log.error(
        '[presets_main] Error providing default presets (get-default-presets):',
        error
      );
      return { catalogResources: null, general: [], defaultPresetsByScope: {} };
    }
  });

  // IPC: open the config presets folder in the OS file manager.
  ipcMain.handle('open-default-presets-folder', async () => {
    try {
      ensureConfigPresetsDir();
      const presetsDir = getConfigPresetsDir();
      // shell.openPath returns '' on success, or an error string
      const result = await shell.openPath(presetsDir);
      if (typeof result === 'string' && result.length > 0) {
        log.error(
          '[presets_main] shell.openPath() returned error:',
          result
        );
        return { ok: false, error: String(result) };
      }
      return { ok: true };
    } catch (error) {
      log.error(
        '[presets_main] Error opening presets_defaults folder:',
        error
      );
      return { ok: false, error: String(error) };
    }
  });

  // IPC: create or overwrite a user preset and broadcast changes.
  ipcMain.handle('create-preset', async (event, preset) => {
    try {
      const presetWin = resolvePresetWin();
      if (
        !isAuthorizedSender(
          event,
          presetWin,
          'create-preset'
        )
      ) return { ok: false, code: 'UNAUTHORIZED' };

      const sanitized = sanitizePresetInput(preset);
      if (!sanitized.ok) {
        log.warn(
          '[presets_main] create-preset invalid payload (ignored).'
        );
        return { ok: false, error: sanitized.error, code: sanitized.code };
      }

      const sanitizedPreset = sanitized.preset;
      let settings = settingsState.getSettings();
      const lang = getEffectiveLang(settings);
      settings = clonePresetSettings(settings, lang);
      let userPresets = getUserPresets(settings, lang);
      const collision = userPresets.find((entry) => entry.name === sanitizedPreset.name);
      if (collision) {
        const { dialogTexts } = getDialogContext(settings);
        const denied = await confirmPresetSave(presetWin, dialogTexts, 'create_preset_overwrite_confirm', { name: collision.name });
        if (denied) return denied;

        settings = cloneCurrentSettingsForPresetMutation(lang);
        userPresets = getUserPresets(settings, lang);
        const currentTarget = userPresets.find((entry) => entry.name === sanitizedPreset.name);
        if (!isCurrentPresetContext(presetWin, settings, lang) || !samePreset(collision, currentTarget)) {
          log.warn('Preset creation overwrite target or context changed during confirmation:', { scope: lang });
          return { ok: false, code: 'PRESET_CONTEXT_CHANGED' };
        }
      }
      storeUserPreset(userPresets, sanitizedPreset);

      settings = settingsState.saveSettingsStrict(settings);
      broadcast(settings);
      notifyMainPresetCreated(sanitizedPreset, settings, lang);

      return { ok: true };
    } catch (error) {
      log.error('[presets_main] Error creating preset:', error);
      return { ok: false, error: String(error) };
    }
  });

  // IPC: confirm deletion with a native dialog, then persist changes.
  ipcMain.handle('request-delete-preset', async (event, name) => {
    try {
      const mainWin = resolveMainWin();
      if (
        !isAuthorizedSender(
          event,
          mainWin,
          'request-delete-preset'
        )
      ) return { ok: false, code: 'UNAUTHORIZED' };

      if (typeof name !== 'undefined' && name !== null && typeof name !== 'string') {
        log.warn(
          '[presets_main] request-delete-preset invalid name (ignored).'
        );
        return { ok: false, error: 'invalid name', code: 'INVALID_NAME' };
      }
      if (typeof name === 'string') {
        const trimmed = name.trim();
        if (trimmed.length > PRESET_NAME_MAX) {
          log.warn(
            '[presets_main] request-delete-preset name too large (ignored).'
          );
          return { ok: false, error: 'invalid name', code: 'INVALID_NAME' };
        }
        name = trimmed;
      }

      // Bind the operation language and native text before awaiting confirmation.
      let settings = settingsState.getSettings();
      const { lang, dialogTexts } = getDialogContext(settings);
      const { continueLabel, cancelLabel } = getConfirmButtonLabels(dialogTexts);

      if (!name) {
        log.warn('[presets_main] request-delete-preset called without a preset name (ignored).');
        return { ok: false, error: 'invalid name', code: 'INVALID_NAME' };
      }

      const conf = await dialog.showMessageBox(mainWin || null, {
        type: 'none',
        buttons: [continueLabel, cancelLabel],
        defaultId: 1,
        cancelId: 1,
        message:
          interpolateDialogText(resolveDialogText(dialogTexts, 'delete_preset_confirm'), { name }),
      });
      if (conf.response === 1) {
        return { ok: false, code: 'CANCELLED' };
      }

      // Resolve defaults from the same configured catalog returned to the renderer.
      const defaultCatalog = loadDefaultPresetsCombined(lang);
      if (!defaultCatalog.available) {
        return { ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' };
      }
      const defaultsCombined = defaultCatalog.presets;
      settings = cloneCurrentSettingsForPresetMutation(lang);

      // Ensure per-language preset buckets exist before edits.
      const userPresets = getUserPresets(settings, lang);
      const idxUser = userPresets.findIndex((p) => p.name === name);
      const isDefault = defaultsCombined.find((p) => p.name === name);

      // Ensure disabled-default-preset bucket exists for this explicit preference scope.
      const disabledDefaults = ensureDisabledDefaultPresets(settings, lang);

      if (idxUser >= 0) {
        // Custom preset exists; if it shadows a default, also disable that default.
        if (isDefault) {
          userPresets.splice(idxUser, 1);
          if (!disabledDefaults.includes(name)) {
            disabledDefaults.push(name);
          }
          settings = settingsState.saveSettingsStrict(settings);
          broadcast(settings);

          return { ok: true, action: 'deleted_and_ignored', settingsSnapshot: settings, preferenceScopeId: lang };
        } else {
          // Custom-only entry; remove it and keep defaults intact.
          userPresets.splice(idxUser, 1);
          settings = settingsState.saveSettingsStrict(settings);
          broadcast(settings);

          return { ok: true, action: 'deleted_custom', settingsSnapshot: settings, preferenceScopeId: lang };
        }
      } else {
        // No custom preset; if a default exists, disable it for this language.
        if (isDefault) {
          if (!disabledDefaults.includes(name)) {
            disabledDefaults.push(name);
          }
          settings = settingsState.saveSettingsStrict(settings);
          broadcast(settings);

          return { ok: true, action: 'ignored_default', settingsSnapshot: settings, preferenceScopeId: lang };
        }
      }

      return { ok: false, code: 'NOT_FOUND' };
    } catch (error) {
      log.error('[presets_main] Error in request-delete-preset:', error);
      return { ok: false, error: String(error) };
    }
  });

  // IPC: confirm and restore defaults for the current language.
  ipcMain.handle('request-restore-defaults', async (event) => {
    try {
      const mainWin = resolveMainWin();
      if (
        !isAuthorizedSender(
          event,
          mainWin,
          'request-restore-defaults'
        )
      ) return { ok: false, code: 'UNAUTHORIZED' };

      // Bind the operation language and native text before awaiting confirmation.
      let settings = settingsState.getSettings();
      const { lang, dialogLang, dialogTexts } = getDialogContext(settings);
      const { continueLabel, cancelLabel } = getConfirmButtonLabels(dialogTexts);

      const conf = await dialog.showMessageBox(mainWin || null, {
        type: 'none',
        buttons: [continueLabel, cancelLabel],
        defaultId: 1,
        cancelId: 1,
        message:
          interpolateDialogText(resolveDialogText(dialogTexts, 'restore_defaults_confirm'), { lang: dialogLang }),
      });
      if (conf.response === 1) {
        return { ok: false, code: 'CANCELLED' };
      }

      const defaultCatalog = loadDefaultPresetsCombined(lang);
      if (!defaultCatalog.available) {
        return { ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' };
      }
      const defaultsCombined = defaultCatalog.presets;
      settings = cloneCurrentSettingsForPresetMutation(lang);
      const userPresets = getUserPresets(settings, lang);

      const defaultNames = new Set(
        defaultsCombined.map((p) => p && p.name).filter(Boolean)
      );
      const removedCustom = [];
      const unignored = [];

      // Remove or keep user presets depending on whether they shadow defaults
      settings.presetsByScope[lang] = userPresets.filter((p) => {
        if (!p || !p.name) return false;
        if (defaultNames.has(p.name)) {
          removedCustom.push(p.name);
          return false; // drop custom that shadows a default
        }
        return true; // keep non-shadowing custom presets
      });

      // Clear disabled-default-preset entries that match existing default names.
      const disabledDefaults = ensureDisabledDefaultPresets(settings, lang);

      settings.disabledDefaultPresetsByScope[lang] =
        disabledDefaults.filter((n) => {
          const keep = !defaultNames.has(n);
          if (!keep) {
            unignored.push(n);
          }
          return keep;
        });

      if (
        Array.isArray(settings.disabledDefaultPresetsByScope[lang]) &&
        settings.disabledDefaultPresetsByScope[lang].length === 0
      ) {
        delete settings.disabledDefaultPresetsByScope[lang];
      }
      if (
        settings.disabledDefaultPresetsByScope &&
        Object.keys(settings.disabledDefaultPresetsByScope).length === 0
      ) {
        delete settings.disabledDefaultPresetsByScope;
      }

      settings = settingsState.saveSettingsStrict(settings);
      broadcast(settings);

      return { ok: true, action: 'restored', removedCustom, unignored, settingsSnapshot: settings, preferenceScopeId: lang };
    } catch (error) {
      log.error(
        '[presets_main] Error restoring default presets:',
        error
      );
      return { ok: false, error: String(error) };
    }
  });

  // IPC: confirm edit, replace preset, and broadcast.
  ipcMain.handle('edit-preset', async (event, payload) => {
    try {
      const presetWin = resolvePresetWin();
      const mainWin = resolveMainWin();
      if (
        !isAuthorizedSender(
          event,
          presetWin,
          'edit-preset'
        )
      ) return { ok: false, code: 'UNAUTHORIZED' };

      const originalName =
        isPlainObject(payload) && Object.prototype.hasOwnProperty.call(payload, 'originalName')
          ? String(payload.originalName || '').trim()
          : '';
      if (!originalName) {
        log.warn('[presets_main] edit-preset missing originalName (ignored).');
        return { ok: false, code: 'NO_ORIGINAL_NAME', error: 'invalid originalName' };
      }

      const sanitized = sanitizePresetInput(
        isPlainObject(payload) ? payload.newPreset : null
      );
      if (!sanitized.ok) {
        log.warn(
          '[presets_main] edit-preset invalid payload (ignored).'
        );
        return { ok: false, error: sanitized.error, code: sanitized.code };
      }

      const sanitizedPreset = sanitized.preset;
      // Bind the operation language and native text before awaiting confirmation.
      let settings = settingsState.getSettings();
      const { lang, dialogTexts } = getDialogContext(settings);
      const targets = readEditTargets(settings, lang, originalName, sanitizedPreset.name);
      if (!targets) {
        return { ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' };
      }
      const denied = await confirmPresetSave(mainWin || null, dialogTexts,
        targets.collision ? 'edit_preset_overwrite_confirm' : 'edit_preset_confirm',
        { name: originalName, target: sanitizedPreset.name });
      if (denied) return denied;

      settings = cloneCurrentSettingsForPresetMutation(lang);
      if (!isCurrentPresetContext(presetWin, settings, lang)) {
        log.warn('Preset edit context changed during confirmation:', { scope: lang });
        return { ok: false, code: 'PRESET_CONTEXT_CHANGED' };
      }
      const currentTargets = readEditTargets(settings, lang, originalName, sanitizedPreset.name);
      if (!currentTargets) return { ok: false, code: 'DEFAULT_CATALOG_UNAVAILABLE' };
      if (!samePreset(targets.originalCustom, currentTargets.originalCustom)
        || !samePreset(targets.originalDefault, currentTargets.originalDefault)
        || targets.originalDefaultDisabled !== currentTargets.originalDefaultDisabled
        || !samePreset(targets.collision, currentTargets.collision)) {
        log.warn('Preset edit targets changed during confirmation:', { scope: lang });
        return { ok: false, code: 'PRESET_CONTEXT_CHANGED' };
      }
      const userPresets = getUserPresets(settings, lang);

      const idxUser = userPresets.findIndex(
        (p) => p.name === originalName
      );
      const isDefault = currentTargets.originalDefault;

      const disabledDefaults = ensureDisabledDefaultPresets(settings, lang);

      let deletedAction = null;

      if (idxUser >= 0) {
        if (isDefault) {
          userPresets.splice(idxUser, 1);
          if (
            !disabledDefaults.includes(originalName)
          ) {
            disabledDefaults.push(originalName);
          }
          deletedAction = 'deleted_and_ignored';
        } else {
          userPresets.splice(idxUser, 1);
          deletedAction = 'deleted_custom';
        }
      } else if (isDefault) {
        if (
          !disabledDefaults.includes(originalName)
        ) {
          disabledDefaults.push(originalName);
        }
        deletedAction = 'ignored_default';
      }

      storeUserPreset(userPresets, sanitizedPreset);

      settings = settingsState.saveSettingsStrict(settings);
      broadcast(settings);
      notifyMainPresetCreated(sanitizedPreset, settings, lang);

      return { ok: true, action: 'edited', deletedAction };
    } catch (error) {
      log.error('[presets_main] Error editing preset:', error);
      return { ok: false, error: String(error) };
    }
  });
}

// =============================================================================
// Exports
// =============================================================================
module.exports = {
  registerIpc,
  sanitizePresetInput,
};

// =============================================================================
// End of electron/presets_main.js
// =============================================================================
