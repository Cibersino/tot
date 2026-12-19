// public/js/presets.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Renderer presets utilities (browser context).
// Responsibilities:
// - Merge default presets with user presets per language.
// - Populate the presets combobox.
// - Apply a resolved preset selection to preset UI elements.
// - Load defaults from main via electronAPI and build the final list.
// - Resolve and persist the active preset selection.

(() => {
  // =============================================================================
  // Logger / renderer dependencies
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[presets] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('presets');
  const { RendererI18n } = window;
  if (
    !RendererI18n
    || typeof RendererI18n.getPreferenceScope !== 'function'
    || typeof RendererI18n.resolveUserTextDirection !== 'function'
  ) {
    throw new Error('[presets] RendererI18n direction helpers unavailable; cannot continue');
  }
  const { getPreferenceScope, resolveUserTextDirection } = RendererI18n;

  // =============================================================================
  // Helpers (merge + DOM utilities)
  // =============================================================================
  function requirePresetSettings(settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new Error('[presets] settings aggregate is required for preset resolution');
    }
    const language = typeof settings.language === 'string' ? settings.language.trim() : '';
    if (!language) {
      throw new Error('[presets] selected language is required for preset resolution');
    }
    return settings;
  }

  function findPresetByName(list, presetName) {
    const normalizedName = typeof presetName === 'string' ? presetName.trim() : '';
    return normalizedName
      ? list.find((preset) => preset.name === normalizedName) || null
      : null;
  }

  function combinePresets({ settings, defaults = {} }) {
    const settingsSnapshot = requirePresetSettings(settings);
    const preferenceScopeId = getPreferenceScope(settingsSnapshot.language);
    const presetsByScope = settingsSnapshot.presetsByScope || {};
    const disabledPresetsByScope = settingsSnapshot.disabledDefaultPresetsByScope || {};
    const defaultPresetsByScope = defaults.defaultPresetsByScope || {};

    const userPresets = Array.isArray(presetsByScope[preferenceScopeId])
      ? presetsByScope[preferenceScopeId].slice()
      : [];
    const generalDefaults = Array.isArray(defaults.general) ? defaults.general.slice() : [];
    const scopePresets = Array.isArray(defaultPresetsByScope[preferenceScopeId])
      ? defaultPresetsByScope[preferenceScopeId]
      : [];

    let combined = generalDefaults.concat(scopePresets);

    const disabledByUser = Array.isArray(disabledPresetsByScope[preferenceScopeId])
      ? disabledPresetsByScope[preferenceScopeId]
      : [];
    if (disabledByUser.length) {
      combined = combined.filter(p => !disabledByUser.includes(p.name));
    }

    const map = new Map();
    combined.forEach(p => map.set(p.name, Object.assign({}, p)));
    userPresets.forEach(up => map.set(up.name, Object.assign({}, up)));

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  function getCatalogFailure(resources, scope) {
    if (resources === null) {
      return { kind: 'complete', scope, failedResources: ['catalog'] };
    }
    const relevant = ['general', `scope:${scope}`].filter((key) => Object.hasOwn(resources, key));
    const failedResources = relevant.filter((key) => resources[key] === false);
    if (!failedResources.length) return null;
    return { kind: failedResources.length === relevant.length ? 'complete' : 'partial', scope, failedResources };
  }

  function setPresetOptions(list = [], combobox) {
    if (!combobox) return;
    combobox.update({
      options: list.map((preset) => ({
        value: preset.name,
        label: preset.name,
      })),
    });
  }

  function applyPresetDescriptionText(presetDescription, descriptionText = '') {
    if (!presetDescription) return;
    const normalizedText = typeof descriptionText === 'string'
      ? descriptionText
      : descriptionText === null || typeof descriptionText === 'undefined'
        ? ''
        : String(descriptionText);
    presetDescription.textContent = normalizedText;
    presetDescription.setAttribute('dir', resolveUserTextDirection(normalizedText));
  }

  function applyPresetSelection(preset, domRefs = {}) {
    if (!preset) return;
    const { combobox, presetDescription } = domRefs;
    if (combobox) combobox.update({ value: preset.name });
    applyPresetDescriptionText(presetDescription, preset.description || '');
  }

  // =============================================================================
  // Async flows (load + selection resolution)
  // =============================================================================
  async function loadPresetsIntoCombobox({
    electronAPI,
    settings = null,
    combobox
  }) {
    const settingsSnapshot = requirePresetSettings(settings);
    let defaults = { general: [], defaultPresetsByScope: {} };
    const scope = getPreferenceScope(settingsSnapshot.language);
    const deliveryFailure = { kind: 'complete', scope, failedResources: ['delivery'] };
    let catalogFailure = deliveryFailure;
    if (!electronAPI || typeof electronAPI.getDefaultPresets !== 'function') {
      log.warn(
        '[presets] electronAPI.getDefaultPresets unavailable; using settings-only presets'
      );
    } else {
      try {
        const catalog = await electronAPI.getDefaultPresets();
        if (!catalog || typeof catalog !== 'object'
          || (catalog.catalogResources !== null
            && (typeof catalog.catalogResources !== 'object' || Array.isArray(catalog.catalogResources)))) {
          log.warn('Default presets delivery returned an invalid catalog; using settings-only presets.');
        } else {
          defaults = catalog;
          catalogFailure = getCatalogFailure(catalog.catalogResources, scope);
        }
      } catch (error) {
        log.warn('Default presets fetch failed; using settings-only presets.', error);
      }
    }

    const finalList = combinePresets({ settings: settingsSnapshot, defaults });
    setPresetOptions(finalList, combobox);
    return { catalogFailure, list: finalList };
  }

  async function resolvePresetSelection({
    list = [],
    settings,
    currentPresetName = null,
    previousPresetName = null,
    combobox,
    presetDescription,
    electronAPI
  }) {
    const settingsSnapshot = requirePresetSettings(settings);
    const preferenceScopeId = getPreferenceScope(settingsSnapshot.language);
    const selectedByScope = settingsSnapshot.selectedPresetByScope || {};

    const persisted =
      typeof selectedByScope[preferenceScopeId] === 'string'
        ? selectedByScope[preferenceScopeId].trim()
        : '';
    const persistedSelection = findPresetByName(list, persisted);
    const rollbackSelection =
      findPresetByName(list, previousPresetName)
      || persistedSelection;
    const selectedName = persisted || (typeof currentPresetName === 'string' ? currentPresetName.trim() : '');
    const namedSelection = findPresetByName(list, selectedName);
    const selected = namedSelection || list.find(p => p.name === 'default') || list[0] || null;

    if (!selected) {
      if (combobox) combobox.update({ value: '' });
      applyPresetDescriptionText(presetDescription, '');
      if (selectedName && !namedSelection) {
        log.warn(
          'Selected preset was not found and no replacement is available; visible preset selection cleared (NOTE: may be normal; configured presets can change independently of a saved selection).',
          { requested: selectedName, preferenceScopeId }
        );
      }
      return { preset: selected, persistenceFailure: null };
    }

    applyPresetSelection(selected, { combobox, presetDescription });
    if (!selectedName) {
      log.warn(
        'No persisted preset selection for langKey; selected an available preset (NOTE: may be normal; no preset has been selected for this language).',
        { preferenceScopeId, selected: selected.name }
      );
    } else if (!namedSelection) {
      log.warn(
        'Selected preset was not found; selected an available replacement (NOTE: may be normal; configured presets can change independently of a saved selection).',
        { requested: selectedName, selected: selected.name, preferenceScopeId }
      );
    }
    if (!selected.name || selected.name === persisted) {
      return { preset: selected, persistenceFailure: null };
    }

    try {
      if (electronAPI && typeof electronAPI.setSelectedPreset === 'function') {
        const persistResult = await electronAPI.setSelectedPreset(selected.name);
        if (persistResult?.ok !== true) {
          throw new Error(
            persistResult?.error
              ? String(persistResult.error)
              : 'Selection persistence returned non-ok result.'
          );
        }
      } else {
        throw new Error('electronAPI.setSelectedPreset unavailable.');
      }
    } catch (error) {
      log.warn('Selection persistence failed:', error);
      if (rollbackSelection && rollbackSelection.name !== selected.name) {
        applyPresetSelection(rollbackSelection, { combobox, presetDescription });
        return { preset: rollbackSelection, persistenceFailure: 'restored' };
      }
      return { preset: selected, persistenceFailure: 'retained' };
    }

    return { preset: selected, persistenceFailure: null };
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================
  window.RendererPresets = {
    combinePresets,
    setPresetOptions,
    applyPresetDescriptionText,
    applyPresetSelection,
    loadPresetsIntoCombobox,
    resolvePresetSelection
  };
})();

// =============================================================================
// End of public/js/presets.js
// =============================================================================
