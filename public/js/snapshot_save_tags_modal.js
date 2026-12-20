// public/js/snapshot_save_tags_modal.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Host the snapshot-save tags modal behavior in the main renderer.
// - Persist editable snapshot-tag preferences through the settings-owned bridge.
// - Provide inline custom-tag creation inside the searchable selectors.
// - Host the shared snapshot-tag manager modal through window.Notify.
// - Return normalized snapshot tag sets or null on cancel.

(() => {
  // =============================================================================
  // Imports / logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[snapshot-save-tags-modal] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('snapshot-save-tags-modal');
  if (!window.RendererI18n
    || typeof window.RendererI18n.tRenderer !== 'function'
    || typeof window.RendererI18n.msgRenderer !== 'function') {
    throw new Error('[snapshot-save-tags-modal] RendererI18n unavailable; cannot continue');
  }
  const { tRenderer, msgRenderer } = window.RendererI18n;
  const { AppConstants } = window;
  if (!AppConstants || !Number.isInteger(AppConstants.SNAPSHOT_TAG_LABEL_MAX_CHARS)
    || AppConstants.SNAPSHOT_TAG_LABEL_MAX_CHARS < 1
    || !Number.isInteger(AppConstants.SNAPSHOT_NAME_MAX_CHARS)
    || AppConstants.SNAPSHOT_NAME_MAX_CHARS < 1
    || !Number.isInteger(AppConstants.SNAPSHOT_SOURCE_COMMENT_MAX_CHARS)
    || AppConstants.SNAPSHOT_SOURCE_COMMENT_MAX_CHARS < 1) {
    throw new Error('[snapshot-save-tags-modal] Snapshot field limits unavailable; verify constants.js load order');
  }
  const {
    SNAPSHOT_TAG_LABEL_MAX_CHARS,
    SNAPSHOT_NAME_MAX_CHARS,
    SNAPSHOT_SOURCE_COMMENT_MAX_CHARS,
  } = AppConstants;

  const snapshotTagCatalog = window.SnapshotTagCatalog || null;
  if (!snapshotTagCatalog
    || !Array.isArray(snapshotTagCatalog.TAG_KEYS)
    || typeof snapshotTagCatalog.createEmptySnapshotTagPreferences !== 'function'
    || typeof snapshotTagCatalog.buildCustomTagValue !== 'function'
    || typeof snapshotTagCatalog.createCustomTag !== 'function'
    || typeof snapshotTagCatalog.deleteCustomTag !== 'function'
    || typeof snapshotTagCatalog.findKnownOptionByNormalizedLabel !== 'function'
    || typeof snapshotTagCatalog.hideDefaultTag !== 'function'
    || typeof snapshotTagCatalog.isPlainObject !== 'function'
    || typeof snapshotTagCatalog.moveVisibleTagValue !== 'function'
    || typeof snapshotTagCatalog.normalizeLabelForComparison !== 'function'
    || typeof snapshotTagCatalog.normalizeSnapshotTagPreferences !== 'function'
    || typeof snapshotTagCatalog.normalizeTags !== 'function'
    || typeof snapshotTagCatalog.resolveCategoryCatalog !== 'function'
    || typeof snapshotTagCatalog.restoreHiddenDefaultTags !== 'function'
    || typeof snapshotTagCatalog.sortVisibleTagValuesAlphabetically !== 'function'
    || typeof snapshotTagCatalog.validateCustomLabel !== 'function') {
    throw new Error('[snapshot-save-tags-modal] SnapshotTagCatalog unavailable; cannot continue');
  }

  const rendererIcons = window.RendererIcons || null;
  if (!rendererIcons
    || typeof rendererIcons.applyIconToElement !== 'function'
    || typeof rendererIcons.createIconButton !== 'function') {
    throw new Error('[snapshot-save-tags-modal] RendererIcons unavailable; cannot continue');
  }
  const rendererCombobox = window.RendererCombobox || null;
  if (!rendererCombobox || typeof rendererCombobox.create !== 'function') {
    throw new Error('[snapshot-save-tags-modal] RendererCombobox unavailable; cannot continue');
  }

  const electronAPI = window.electronAPI || null;
  const getSnapshotTagPreferences = electronAPI
    && typeof electronAPI.getSnapshotTagPreferences === 'function'
    ? electronAPI.getSnapshotTagPreferences.bind(electronAPI)
    : null;
  const setSnapshotTagPreferences = electronAPI
    && typeof electronAPI.setSnapshotTagPreferences === 'function'
    ? electronAPI.setSnapshotTagPreferences.bind(electronAPI)
    : null;

  // =============================================================================
  // Constants / config
  // =============================================================================
  const DEFAULT_COPY = {
    titleKey: 'renderer.snapshots.title',
    messageKey: 'renderer.snapshots.message',
    confirmKey: 'renderer.snapshots.buttons.confirm',
    cancelKey: 'renderer.snapshots.buttons.cancel',
    closeAriaKey: 'renderer.snapshots.close_aria',
  };

  const SEARCH_PLACEHOLDER_KEY = 'renderer.snapshots.search.placeholder';
  const SEARCH_NO_RESULTS_KEY = 'renderer.snapshots.search.no_results';
  const SEARCH_CREATE_KEY = 'renderer.snapshots.search.create';
  const MANAGE_BUTTON_LABEL_KEY = 'renderer.snapshots.buttons.manage';
  const CHIP_REMOVE_ARIA_KEY = 'renderer.snapshots.chips.remove_aria';
  const INCLUDE_COUNT_LABEL_KEY = 'renderer.snapshots.metrics.include_count';
  const INCLUDE_READING_LABEL_KEY = 'renderer.snapshots.metrics.include_reading';
  const SNAPSHOT_NAME_LABEL_KEY = 'renderer.snapshots.labels.name';
  const SNAPSHOT_SOURCE_COMMENT_LABEL_KEY = 'renderer.snapshots.labels.source_comment';
  const SNAPSHOT_NAME_PLACEHOLDER_KEY = 'renderer.snapshots.placeholders.name';
  const SNAPSHOT_SOURCE_COMMENT_PLACEHOLDER_KEY = 'renderer.snapshots.placeholders.source_comment';
  const CATALOG_LOAD_ERROR_KEY = 'renderer.snapshots.alerts.catalog_load_error';
  const CATALOG_UPDATE_ERROR_KEY = 'renderer.snapshots.alerts.catalog_update_error';

  const FIELD_DEFS = [
    {
      key: 'language',
      labelKey: 'renderer.snapshots.labels.language',
      labelEl: document.getElementById('snapshotSaveTagsLanguageLabel'),
      selectedListEl: document.getElementById('snapshotSaveTagsLanguageSelected'),
      controlEl: document.getElementById('snapshotSaveTagsLanguageControl'),
      pickerEl: document.getElementById('snapshotSaveTagsLanguagePicker'),
    },
    {
      key: 'type',
      labelKey: 'renderer.snapshots.labels.type',
      labelEl: document.getElementById('snapshotSaveTagsTypeLabel'),
      selectedListEl: document.getElementById('snapshotSaveTagsTypeSelected'),
      controlEl: document.getElementById('snapshotSaveTagsTypeControl'),
      pickerEl: document.getElementById('snapshotSaveTagsTypePicker'),
    },
    {
      key: 'difficulty',
      labelKey: 'renderer.snapshots.labels.difficulty',
      labelEl: document.getElementById('snapshotSaveTagsDifficultyLabel'),
      selectedListEl: document.getElementById('snapshotSaveTagsDifficultySelected'),
      controlEl: document.getElementById('snapshotSaveTagsDifficultyControl'),
      pickerEl: document.getElementById('snapshotSaveTagsDifficultyPicker'),
    },
  ];

  // =============================================================================
  // DOM references
  // =============================================================================
  const modal = document.getElementById('snapshotSaveTagsModal');
  const backdrop = document.getElementById('snapshotSaveTagsModalBackdrop');
  const panel = document.getElementById('snapshotSaveTagsModalPanel');
  const title = document.getElementById('snapshotSaveTagsModalTitle');
  const message = document.getElementById('snapshotSaveTagsModalMessage');
  const btnManage = document.getElementById('snapshotSaveTagsManageButton');
  const btnConfirm = document.getElementById('snapshotSaveTagsModalConfirm');
  const btnCancel = document.getElementById('snapshotSaveTagsModalCancel');
  const btnClose = document.getElementById('snapshotSaveTagsModalClose');
  const snapshotMetadataFields = document.getElementById('snapshotSaveMetadataFields');
  const snapshotNameInput = document.getElementById('snapshotSaveName');
  const snapshotNameLabel = document.getElementById('snapshotSaveNameLabel');
  const snapshotSourceCommentInput = document.getElementById('snapshotSaveSourceComment');
  const snapshotSourceCommentLabel = document.getElementById('snapshotSaveSourceCommentLabel');
  const metricsOptions = document.getElementById('snapshotSaveMetricsOptions');
  const includeCountInput = document.getElementById('snapshotSaveIncludeCount');
  const includeCountLabel = document.getElementById('snapshotSaveIncludeCountLabel');
  const includeReadingInput = document.getElementById('snapshotSaveIncludeReading');
  const includeReadingLabel = document.getElementById('snapshotSaveIncludeReadingLabel');

  const managerModal = document.getElementById('snapshotTagManagerModal');
  const managerBackdrop = document.getElementById('snapshotTagManagerModalBackdrop');
  const managerTitle = document.getElementById('snapshotTagManagerModalTitle');
  const managerMessage = document.getElementById('snapshotTagManagerModalMessage');
  const managerContent = document.getElementById('snapshotTagManagerModalContent');
  const managerDoneButton = document.getElementById('snapshotTagManagerModalDone');
  const managerCloseButton = document.getElementById('snapshotTagManagerModalClose');

  const REQUIRED_MODAL_ELEMENTS = [
    modal,
    backdrop,
    panel,
    title,
    message,
    btnManage,
    btnConfirm,
    btnCancel,
    btnClose,
    snapshotMetadataFields,
    snapshotNameInput,
    snapshotNameLabel,
    snapshotSourceCommentInput,
    snapshotSourceCommentLabel,
    metricsOptions,
    includeCountInput,
    includeCountLabel,
    includeReadingInput,
    includeReadingLabel,
    managerModal,
    managerBackdrop,
    managerTitle,
    managerMessage,
    managerContent,
    managerDoneButton,
    managerCloseButton,
    ...FIELD_DEFS.flatMap((field) => [
      field.labelEl,
      field.selectedListEl,
      field.controlEl,
      field.pickerEl,
    ]),
  ];

  // =============================================================================
  // Shared state
  // =============================================================================
  const fieldStateByKey = new Map();
  let fieldComboboxesCreated = false;
  let metricChoiceEventsBound = false;
  let currentSnapshotTagPreferences = snapshotTagCatalog.createEmptySnapshotTagPreferences();
  let activePromptState = null;
  const activePromptTranslationRefreshers = new Set();

  // =============================================================================
  // Generic helpers
  // =============================================================================
  function hasRequiredElements() {
    return REQUIRED_MODAL_ELEMENTS.every(Boolean);
  }

  function getDefaultLabel(option) {
    return tRenderer(option.labelKey);
  }

  function normalizeOptionalString(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function buildOptionSearchIndex(label, value) {
    const normalizedLabel = snapshotTagCatalog.normalizeLabelForComparison(label);
    const normalizedValue = snapshotTagCatalog.normalizeLabelForComparison(value);
    const spacedValue = normalizedValue.replace(/[_:-]+/g, ' ');
    return `${normalizedLabel} ${normalizedValue} ${spacedValue}`.trim();
  }

  function getFieldDef(fieldKey) {
    return FIELD_DEFS.find((field) => field.key === fieldKey) || null;
  }

  function ensureFieldState(fieldKey) {
    if (!fieldStateByKey.has(fieldKey)) {
      fieldStateByKey.set(fieldKey, {
        selectedValues: [],
        allOptions: [],
        pendingCreateLabel: '',
        pendingCreateValues: new Set(),
        combobox: null,
      });
    }
    return fieldStateByKey.get(fieldKey);
  }

  function isManagerModalOpen() {
    return managerModal.getAttribute('aria-hidden') === 'false';
  }

  function getDraftValidationText(errorKey) {
    if (!errorKey) return '';
    if (errorKey === 'renderer.snapshots.manager.validation.too_long') {
      return msgRenderer(errorKey, { max: SNAPSHOT_TAG_LABEL_MAX_CHARS });
    }
    return tRenderer(errorKey);
  }

  // =============================================================================
  // Snapshot-tag preference bridge
  // =============================================================================
  function suppressExtractionCommunication(options) {
    return options && options.cancelOnExtractionTermination === true
      && window.TextExtractionEntry.isTerminationAttempt();
  }

  function canPresentSnapshot(options) {
    return typeof options.canPresent !== 'function' || options.canPresent();
  }

  async function loadSnapshotTagPreferences(initialPreferences = null, options = {}) {
    if (snapshotTagCatalog.isPlainObject(initialPreferences)) {
      return snapshotTagCatalog.normalizeSnapshotTagPreferences(initialPreferences);
    }

    if (!getSnapshotTagPreferences) {
      log.warn(
        'Snapshot-tag preference bridge unavailable; snapshot-tag prompt cancelled.'
      );
      if (canPresentSnapshot(options) && !suppressExtractionCommunication(options)) window.Notify.alert(CATALOG_LOAD_ERROR_KEY);
      return null;
    }

    try {
      const result = await getSnapshotTagPreferences();
      if (result && result.ok === true && snapshotTagCatalog.isPlainObject(result.snapshotTags)) {
        return snapshotTagCatalog.normalizeSnapshotTagPreferences(result.snapshotTags);
      }
      log.error('Snapshot-tag preferences load returned an unusable result; snapshot-tag prompt cancelled:', result);
    } catch (error) {
      log.error('Snapshot-tag preferences load failed; snapshot-tag prompt cancelled:', error);
    }

    if (canPresentSnapshot(options) && !suppressExtractionCommunication(options)) window.Notify.alert(CATALOG_LOAD_ERROR_KEY);
    return null;
  }

  async function persistSnapshotTagPreferences(nextPreferences, options = {}) {
    if (!setSnapshotTagPreferences) {
      log.warn(
        'Snapshot-tag preference bridge unavailable; cannot persist snapshot-tag preferences.'
      );
      if (!suppressExtractionCommunication(options)) window.Notify.alert(CATALOG_UPDATE_ERROR_KEY);
      return null;
    }

    try {
      const result = await setSnapshotTagPreferences(nextPreferences);
      if (result && result.ok === true) {
        return snapshotTagCatalog.normalizeSnapshotTagPreferences(result.snapshotTags);
      }
      log.warn('Snapshot-tag preferences save returned non-ok result:', result);
    } catch (error) {
      log.error('Snapshot-tag preferences save failed:', error);
    }

    if (!suppressExtractionCommunication(options)) window.Notify.alert(CATALOG_UPDATE_ERROR_KEY);
    return null;
  }

  // =============================================================================
  // Tag selector state and rendering
  // =============================================================================
  function buildFieldOptions(field) {
    const resolvedCategory = snapshotTagCatalog.resolveCategoryCatalog(
      field.key,
      currentSnapshotTagPreferences,
      { getDefaultLabel }
    );
    const selectedValues = new Set(ensureFieldState(field.key).selectedValues);
    return resolvedCategory.visibleOptions
      .filter((option) => !selectedValues.has(option.value))
      .map((option) => ({
        value: option.value,
        label: option.label,
        normalizedSearch: buildOptionSearchIndex(option.label, option.value),
        kind: 'value',
        origin: option.origin,
      }));
  }

  function buildCreateOption(fieldKey, queryText) {
    const labelInfo = snapshotTagCatalog.validateCustomLabel(queryText);
    if (!labelInfo.ok) return null;

    const existingOption = snapshotTagCatalog.findKnownOptionByNormalizedLabel(
      fieldKey,
      currentSnapshotTagPreferences,
      labelInfo.normalizedLabel,
      { getDefaultLabel }
    );
    if (existingOption) return null;

    return {
      value: '',
      label: msgRenderer(SEARCH_CREATE_KEY, { label: labelInfo.label }),
      normalizedSearch: '',
      kind: 'create',
      createLabel: labelInfo.label,
    };
  }

  function resolveFieldOptions(fieldKey, queryText) {
    const fieldState = ensureFieldState(fieldKey);
    const normalizedQuery = snapshotTagCatalog.normalizeLabelForComparison(queryText);
    const filteredOptions = normalizedQuery
      ? fieldState.allOptions.filter((option) => option.normalizedSearch.includes(normalizedQuery))
      : fieldState.allOptions.slice();
    const createOption = buildCreateOption(fieldKey, queryText);
    fieldState.pendingCreateLabel = createOption ? createOption.createLabel : '';
    if (createOption) {
      filteredOptions.unshift(createOption);
    }
    return filteredOptions.map((option) => (
      option.kind === 'create'
        ? { action: 'create', label: option.label, variant: 'create' }
        : {
          value: option.value,
          label: option.label,
        }
    ));
  }

  function closeAllFields() {
    FIELD_DEFS.forEach((field) => {
      const combobox = ensureFieldState(field.key).combobox;
      if (combobox) combobox.close();
    });
  }

  function isFieldOpen(fieldKey) {
    const combobox = ensureFieldState(fieldKey).combobox;
    return !!combobox && combobox.isOpen();
  }

  function isFieldPickerFocused(fieldKey) {
    const combobox = ensureFieldState(fieldKey).combobox;
    const input = combobox && combobox.input;
    return !!input && isFieldOpen(fieldKey) && document.activeElement === input;
  }

  function refreshAllFields() {
    FIELD_DEFS.forEach((field) => {
      renderSelectedValues(field);
      updateFieldPicker(field);
    });
  }

  function settlePendingCatalogSave(promptState) {
    promptState.pendingCatalogSaves -= 1;
    if (promptState.pendingCatalogSaves === 0 && promptState.processDeferredAction) {
      promptState.processDeferredAction();
    }
  }

  function recordDeferredConfirmSaveFailure(promptState) {
    if (promptState.deferredAction === 'confirm') {
      promptState.deferredConfirmSaveFailed = true;
    }
  }

  function enqueueCustomTagCreation(fieldKey, rawLabel) {
    const promptState = activePromptState;
    const fieldState = ensureFieldState(fieldKey);
    const labelInfo = snapshotTagCatalog.validateCustomLabel(rawLabel);
    const value = labelInfo.ok
      ? snapshotTagCatalog.buildCustomTagValue(fieldKey, labelInfo.label)
      : '';
    if (!promptState || !value || fieldState.pendingCreateValues.has(value)) return;

    fieldState.pendingCreateValues.add(value);
    promptState.pendingCatalogSaves += 1;
    const create = async () => {
      try {
        const createInfo = snapshotTagCatalog.createCustomTag(
          currentSnapshotTagPreferences,
          fieldKey,
          labelInfo.label,
          { getDefaultLabel }
        );
        if (!createInfo.ok) {
          recordDeferredConfirmSaveFailure(promptState);
          log.warn('Snapshot tag inline create rejected:', fieldKey, createInfo);
          return;
        }

        const persistedPreferences = await persistSnapshotTagPreferences(createInfo.preferences, promptState.options);
        if (!persistedPreferences) {
          recordDeferredConfirmSaveFailure(promptState);
          return;
        }

        currentSnapshotTagPreferences = persistedPreferences;
        if (!fieldState.selectedValues.includes(createInfo.createdTag.value)) {
          fieldState.selectedValues.push(createInfo.createdTag.value);
        }
        const keepPickerOpen = isFieldPickerFocused(fieldKey);
        refreshAllFields();
        updateFieldPicker(getFieldDef(fieldKey), { value: '' });
        if (keepPickerOpen) fieldState.combobox.open();
        scheduleOpenPickerVisibility(fieldKey);
      } catch (error) {
        recordDeferredConfirmSaveFailure(promptState);
        log.error('Snapshot tag inline create failed:', error);
      } finally {
        fieldState.pendingCreateValues.delete(value);
        settlePendingCatalogSave(promptState);
      }
    };

    promptState.catalogSaveChain = promptState.catalogSaveChain.then(create, create);
  }

  function onFieldValueChanged(fieldKey, value) {
    const fieldState = ensureFieldState(fieldKey);
    if (!fieldState.selectedValues.includes(value)) {
      fieldState.selectedValues.push(value);
    }
    const field = getFieldDef(fieldKey);
    renderSelectedValues(field);
    updateFieldPicker(field, { value: '' });
    fieldState.combobox.open();
    scheduleOpenPickerVisibility(fieldKey);
  }

  function onFieldAction(fieldKey, option) {
    if (!option || option.action !== 'create') return;
    const createLabel = ensureFieldState(fieldKey).pendingCreateLabel;
    if (createLabel) void enqueueCustomTagCreation(fieldKey, createLabel);
  }

  function getPickerOptions(fieldState) {
    return fieldState.allOptions.map((option) => ({
      value: option.value,
      label: option.label,
    }));
  }

  function updateFieldPicker(field, { value } = {}) {
    const fieldState = ensureFieldState(field.key);
    fieldState.allOptions = buildFieldOptions(field);
    const update = {
      options: getPickerOptions(fieldState),
      placeholder: tRenderer(SEARCH_PLACEHOLDER_KEY),
      noResultsLabel: tRenderer(SEARCH_NO_RESULTS_KEY),
    };
    if (typeof value === 'string') {
      update.value = value;
      update.resetQuery = true;
    }
    fieldState.combobox.update(update);
  }

  function renderSelectedValues(field) {
    const fieldState = ensureFieldState(field.key);
    field.selectedListEl.replaceChildren();
    field.selectedListEl.hidden = fieldState.selectedValues.length === 0;

    fieldState.selectedValues.forEach((value) => {
      const label = snapshotTagCatalog.resolveTagLabel(
        field.key,
        value,
        currentSnapshotTagPreferences,
        { getDefaultLabel }
      );
      const item = document.createElement('li');
      item.className = 'snapshot-save-tags-chip-item';
      const button = document.createElement('button');
      button.className = 'snapshot-save-tags-chip';
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', msgRenderer(CHIP_REMOVE_ARIA_KEY, { label }));
      rendererIcons.applyIconToElement(button, 'close', { preserveContent: true });
      button.addEventListener('click', () => removeSelectedValue(field.key, value));
      item.appendChild(button);
      field.selectedListEl.appendChild(item);
    });
  }

  function removeSelectedValue(fieldKey, value) {
    const field = getFieldDef(fieldKey);
    const fieldState = ensureFieldState(fieldKey);
    fieldState.selectedValues = fieldState.selectedValues.filter((candidate) => candidate !== value);
    renderSelectedValues(field);
    updateFieldPicker(field, { value: '' });
    window.Notify.focusWithoutScroll(fieldState.combobox.input);
  }

  function resetFields(initialTags) {
    const normalizedInitialTags = snapshotTagCatalog.normalizeTags(initialTags || {});
    if (!normalizedInitialTags) {
      throw new Error('[snapshot-save-tags-modal] invalid snapshot tag draft');
    }

    FIELD_DEFS.forEach((field) => {
      const fieldState = ensureFieldState(field.key);
      fieldState.selectedValues = normalizedInitialTags[field.key]
        ? normalizedInitialTags[field.key].slice()
        : [];
      fieldState.pendingCreateLabel = '';
      fieldState.pendingCreateValues.clear();
      field.labelEl.textContent = tRenderer(field.labelKey);
      renderSelectedValues(field);
      updateFieldPicker(field, { value: '' });
      fieldState.combobox.close();
    });
  }

  function collectTags() {
    const tags = {};

    FIELD_DEFS.forEach((field) => {
      const fieldState = ensureFieldState(field.key);
      if (fieldState.selectedValues.length) {
        tags[field.key] = fieldState.selectedValues.slice();
      }
    });

    return snapshotTagCatalog.normalizeTags(tags);
  }

  // =============================================================================
  // Prompt presentation and interaction
  // =============================================================================
  function scrollOpenPickerIntoView(fieldKey) {
    const field = getFieldDef(fieldKey);
    if (!field || !isFieldOpen(fieldKey) || typeof panel.getBoundingClientRect !== 'function') return;
    const popup = ensureFieldState(fieldKey).combobox.popup;
    if (!popup || typeof popup.getBoundingClientRect !== 'function') return;

    const panelRect = panel.getBoundingClientRect();
    const popupRect = popup.getBoundingClientRect();
    const bottomOverflow = popupRect.bottom - panelRect.bottom;
    if (bottomOverflow > 0) {
      panel.scrollTop += bottomOverflow;
    }
  }

  function scheduleOpenPickerVisibility(fieldKey) {
    window.setTimeout(() => scrollOpenPickerIntoView(fieldKey), 0);
  }

  function resolveCopy(copy = {}) {
    const titleKey = normalizeOptionalString(copy.titleKey);
    const messageKey = normalizeOptionalString(copy.messageKey);
    const confirmKey = normalizeOptionalString(copy.confirmKey);
    const cancelKey = normalizeOptionalString(copy.cancelKey);
    const closeAriaKey = normalizeOptionalString(copy.closeAriaKey);

    return {
      titleKey: titleKey || DEFAULT_COPY.titleKey,
      messageKey: messageKey || DEFAULT_COPY.messageKey,
      confirmKey: confirmKey || DEFAULT_COPY.confirmKey,
      cancelKey: cancelKey || DEFAULT_COPY.cancelKey,
      closeAriaKey: closeAriaKey || DEFAULT_COPY.closeAriaKey,
    };
  }

  function populateCopy(copy = {}) {
    const resolvedCopy = resolveCopy(copy);
    title.textContent = tRenderer(resolvedCopy.titleKey);
    message.textContent = tRenderer(resolvedCopy.messageKey);
    btnConfirm.textContent = tRenderer(resolvedCopy.confirmKey);
    btnCancel.textContent = tRenderer(resolvedCopy.cancelKey);
    btnClose.setAttribute('aria-label', tRenderer(resolvedCopy.closeAriaKey));
    btnManage.textContent = tRenderer(MANAGE_BUTTON_LABEL_KEY);
    btnManage.removeAttribute('aria-label');
    includeCountLabel.textContent = tRenderer(INCLUDE_COUNT_LABEL_KEY);
    includeReadingLabel.textContent = tRenderer(INCLUDE_READING_LABEL_KEY);
    snapshotNameLabel.textContent = tRenderer(SNAPSHOT_NAME_LABEL_KEY);
    snapshotNameInput.placeholder = tRenderer(SNAPSHOT_NAME_PLACEHOLDER_KEY);
    snapshotNameInput.maxLength = SNAPSHOT_NAME_MAX_CHARS;
    snapshotSourceCommentLabel.textContent = tRenderer(SNAPSHOT_SOURCE_COMMENT_LABEL_KEY);
    snapshotSourceCommentInput.placeholder = tRenderer(SNAPSHOT_SOURCE_COMMENT_PLACEHOLDER_KEY);
    snapshotSourceCommentInput.maxLength = SNAPSHOT_SOURCE_COMMENT_MAX_CHARS;
  }

  function refreshFieldTranslations() {
    FIELD_DEFS.forEach((field) => {
      field.labelEl.textContent = tRenderer(field.labelKey);
      renderSelectedValues(field);
      updateFieldPicker(field);
    });
  }

  function applyTranslations() {
    Array.from(activePromptTranslationRefreshers).forEach((refresh) => refresh());
  }

  function setSnapshotSaveFieldVisibility(showSaveFields) {
    snapshotMetadataFields.hidden = !showSaveFields;
    metricsOptions.hidden = !showSaveFields;
  }

  function resetSnapshotSaveFields() {
    snapshotNameInput.value = '';
    snapshotSourceCommentInput.value = '';
  }

  function collectOptionalInputValue(input) {
    return input && typeof input.value === 'string' && input.value.trim()
      ? input.value
      : '';
  }

  function syncMetricChoiceState() {
    if (!includeCountInput.checked) {
      includeReadingInput.checked = false;
    }
    includeReadingInput.disabled = !includeCountInput.checked;
  }

  function resetMetricChoices() {
    includeCountInput.checked = true;
    includeReadingInput.checked = true;
    syncMetricChoiceState();
  }

  function ensureMetricChoiceEventsBound() {
    if (metricChoiceEventsBound) return;
    includeCountInput.addEventListener('change', syncMetricChoiceState);
    metricChoiceEventsBound = true;
  }

  function ensureFieldEventsBound() {
    if (fieldComboboxesCreated) return;

    FIELD_DEFS.forEach((field) => {
      const fieldState = ensureFieldState(field.key);
      fieldState.combobox = rendererCombobox.create({
        host: field.pickerEl,
        mode: 'editable',
        options: [],
        value: '',
        ariaLabelledBy: field.labelEl.id,
        placeholder: tRenderer(SEARCH_PLACEHOLDER_KEY),
        noResultsLabel: tRenderer(SEARCH_NO_RESULTS_KEY),
        resolveOptions: (query) => resolveFieldOptions(field.key, query),
        onChange: (value) => onFieldValueChanged(field.key, value),
        onAction: (option) => onFieldAction(field.key, option),
      });
      const input = fieldState.combobox.input;
      input.addEventListener('click', () => scheduleOpenPickerVisibility(field.key));
      input.addEventListener('input', () => scheduleOpenPickerVisibility(field.key));
      input.addEventListener('keydown', () => scheduleOpenPickerVisibility(field.key));
    });

    fieldComboboxesCreated = true;
  }

  // =============================================================================
  // Tag manager prompt
  // =============================================================================
  async function promptSnapshotTagManager(options = {}) {
    if (!hasRequiredElements()) {
      log.error('Snapshot tag manager DOM elements missing.');
      throw new Error('Snapshot tag manager DOM elements missing.');
    }

    let cancelledDuringLoad = false;
    const cancelDuringLoad = () => { cancelledDuringLoad = true; };
    if (options.cancelOnExtractionTermination === true) {
      window.addEventListener('text-extraction-termination-attempt', cancelDuringLoad);
    }
    let managerPreferences;
    try {
      managerPreferences = await loadSnapshotTagPreferences(options.initialPreferences || null, options);
    } finally {
      window.removeEventListener('text-extraction-termination-attempt', cancelDuringLoad);
    }
    if (!managerPreferences) return null;
    if (cancelledDuringLoad || suppressExtractionCommunication(options)) return null;
    const draftStateByCategory = new Map();
    for (const category of snapshotTagCatalog.TAG_KEYS) {
      draftStateByCategory.set(category, {
        active: false,
        value: '',
        errorKey: '',
      });
    }

    return await new Promise((resolve) => {
      let settled = false;
      let pendingChanges = 0;
      let closeRequested = false;
      let changeChain = Promise.resolve();
      const draftInputsByCategory = new Map();
      const draftSubmitButtonsByCategory = new Map();
      const recoverManagerFocus = (preferred = null) => {
        if (!window.Notify.isTopModal(managerModal)) return;
        if (preferred && window.Notify.focusWithoutScroll(preferred)) return;
        if (!window.Notify.isTopModal(managerModal)) return;
        const active = document.activeElement;
        if (active && active.isConnected && managerModal.contains(active)
          && !(managerContent.inert && managerContent.contains(active))) return;
        for (const target of [managerCloseButton, managerDoneButton]) {
          if (target !== preferred && window.Notify.focusWithoutScroll(target)) return;
          if (!window.Notify.isTopModal(managerModal)) return;
        }
        log.error('Snapshot tag manager focus recovery failed.');
      };
      const refreshManagerContentPreservingFocus = ({ validationCategory = '', validationFromSubmit = false } = {}) => {
        const focusedNode = document.activeElement;
        const focusedNodeWillBeReplaced = !!(
          focusedNode
          && typeof managerContent.contains === 'function'
          && managerContent.contains(focusedNode)
        );
        const focusedDraft = Array.from(draftInputsByCategory.entries())
          .find(([, input]) => input === focusedNode);
        const focusedSubmit = Array.from(draftSubmitButtonsByCategory.entries())
          .find(([, button]) => button === focusedNode);
        const selectionStart = focusedDraft && focusedNode.selectionStart;
        const selectionEnd = focusedDraft && focusedNode.selectionEnd;
        const selectionDirection = focusedDraft && focusedNode.selectionDirection;
        const focusValidationInput = validationFromSubmit && focusedSubmit && focusedSubmit[0] === validationCategory;
        renderManagerContent({ focusNewDraft: false });
        if (!window.Notify.isTopModal(managerModal)) return;
        const restoredInput = draftInputsByCategory.get(focusedDraft ? focusedDraft[0] : validationCategory);
        if (restoredInput && (focusedDraft || focusValidationInput)) {
          const restored = window.Notify.focusWithoutScroll(restoredInput);
          if (!window.Notify.isTopModal(managerModal)) return;
          if (restored && focusedDraft && typeof restoredInput.setSelectionRange === 'function'
            && typeof selectionStart === 'number' && typeof selectionEnd === 'number') {
            try {
              restoredInput.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
            } catch (error) {
              log.warn('Snapshot tag manager draft selection restoration failed (ignored):', error);
            }
          }
          if (!restored && focusedNodeWillBeReplaced) recoverManagerFocus();
        } else if (focusedSubmit && draftSubmitButtonsByCategory.has(focusedSubmit[0])) {
          recoverManagerFocus(draftSubmitButtonsByCategory.get(focusedSubmit[0]));
        } else if (focusedNodeWillBeReplaced) {
          recoverManagerFocus();
        }
      };
      function getDraftState(category) {
        return draftStateByCategory.get(category);
      }

      function createManagerActionButton(textKey, onClick, {
        disabled = false,
        textParams = {},
      } = {}) {
        const button = document.createElement('button');
        button.className = 'btn-standard';
        button.type = 'button';
        button.textContent = msgRenderer(textKey, textParams);
        button.disabled = disabled;
        button.addEventListener('click', onClick);
        return button;
      }

      function createManagerIconButton({
        labelKey,
        labelParams = {},
        iconName,
        className = 'btn-standard btn-standard--square',
        count = null,
        disabled = false,
        onClick,
      }) {
        const text = msgRenderer(labelKey, labelParams);
        const countText = Number.isInteger(count) ? `(${count})` : '';
        const button = rendererIcons.createIconButton({
          iconName,
          className,
          ariaLabel: countText && !text.includes(countText) ? `${text} ${countText}` : text,
        });
        button.setAttribute('data-tot-tooltip', text);
        if (countText) {
          const countLabel = document.createElement('span');
          countLabel.className = 'snapshot-tag-manager-action-count';
          countLabel.setAttribute('aria-hidden', 'true');
          countLabel.textContent = countText;
          button.appendChild(countLabel);
        }
        button.disabled = disabled;
        button.addEventListener('click', onClick);
        return button;
      }

      async function commitManagerPreferences(nextPreferences) {
        const persistedPreferences = await persistSnapshotTagPreferences(nextPreferences, options);
        if (!persistedPreferences) return false;
        managerPreferences = persistedPreferences;
        return true;
      }

      function enqueueManagerChange(action) {
        if (settled || closeRequested) return;
        pendingChanges += 1;
        const run = async () => {
          try {
            await action();
          } catch (error) {
            log.error('Snapshot tag manager action failed:', error);
          } finally {
            pendingChanges -= 1;
            if (closeRequested && pendingChanges === 0) finish();
          }
        };
        changeChain = changeChain.then(run, run);
      }

      function applyManagerPreferencesChange(actionName, createChange) {
        enqueueManagerChange(async () => {
          const changeInfo = createChange();
          if (!changeInfo.ok) {
            log.warn('Snapshot tag manager action rejected:', actionName, changeInfo);
            return;
          }
          if (!await commitManagerPreferences(changeInfo.preferences)) return;
          if (!closeRequested) refreshManagerContentPreservingFocus();
        });
      }

      function resetDraftState(draftState) {
        draftState.active = false;
        draftState.value = '';
        draftState.errorKey = '';
      }

      function renderManagerContent({ focusNewDraft = '' } = {}) {
        managerTitle.textContent = tRenderer('renderer.snapshots.manager.title');
        managerMessage.textContent = tRenderer('renderer.snapshots.manager.message');
        managerDoneButton.textContent = tRenderer('renderer.snapshots.manager.done');
        managerCloseButton.setAttribute('aria-label', tRenderer('renderer.snapshots.manager.close_aria'));
        managerContent.innerHTML = '';
        draftInputsByCategory.clear();
        draftSubmitButtonsByCategory.clear();

        snapshotTagCatalog.TAG_KEYS.forEach((category) => {
          const categoryInfo = snapshotTagCatalog.resolveCategoryCatalog(category, managerPreferences, {
            getDefaultLabel,
          });
          const draftState = getDraftState(category);
          const section = document.createElement('section');
          let newDraftInput = null;
          section.className = 'snapshot-tag-manager-category';

          const headingRow = document.createElement('div');
          headingRow.className = 'snapshot-tag-manager-category-header';

          const heading = document.createElement('h2');
          heading.textContent = tRenderer(`renderer.snapshots.labels.${category}`);
          headingRow.appendChild(heading);

          const categoryActions = document.createElement('div');
          categoryActions.className = 'snapshot-tag-manager-category-actions';
          categoryActions.appendChild(createManagerActionButton(
            'renderer.snapshots.manager.new_tag',
            () => {
              draftState.active = true;
              draftState.errorKey = '';
              renderManagerContent({ focusNewDraft: category });
            }
          ));
          categoryActions.appendChild(createManagerActionButton(
            'renderer.snapshots.manager.sort_alphabetically',
            () => {
              applyManagerPreferencesChange('sort_alphabetically', () => snapshotTagCatalog.sortVisibleTagValuesAlphabetically(
                managerPreferences,
                category,
                { getDefaultLabel }
              ));
            },
            { disabled: categoryInfo.visibleOptions.length < 2 }
          ));
          categoryActions.appendChild(createManagerIconButton({
            labelKey: 'renderer.snapshots.manager.restore_hidden_defaults',
            iconName: 'reset-small',
            className: 'btn-standard snapshot-tag-manager-restore-button',
            labelParams: { count: categoryInfo.hiddenDefaultValues.length },
            count: categoryInfo.hiddenDefaultValues.length,
            onClick: () => {
              applyManagerPreferencesChange('restore_hidden_defaults', () => snapshotTagCatalog.restoreHiddenDefaultTags(
                managerPreferences,
                category,
                { getDefaultLabel }
              ));
            },
            disabled: categoryInfo.hiddenDefaultValues.length < 1,
          }));
          headingRow.appendChild(categoryActions);
          section.appendChild(headingRow);

          if (draftState.active) {
            const draftWrap = document.createElement('div');
            draftWrap.className = 'snapshot-tag-manager-draft';
            const draftInput = document.createElement('input');
            newDraftInput = draftInput;
            draftInput.className = 'snapshot-tag-manager-draft-input';
            draftInput.type = 'text';
            draftInput.value = draftState.value;
            draftInputsByCategory.set(category, draftInput);
            draftInput.maxLength = SNAPSHOT_TAG_LABEL_MAX_CHARS;
            draftInput.placeholder = tRenderer('renderer.snapshots.manager.new_tag_placeholder');
            draftInput.setAttribute(
              'aria-label',
              tRenderer('renderer.snapshots.manager.new_tag_input_aria')
            );
            draftInput.addEventListener('input', () => {
              draftState.value = draftInput.value;
              draftState.errorKey = '';
            });
            draftInput.addEventListener('keydown', (event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void attemptCreateDraftTag(category);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                if (typeof event.stopPropagation === 'function') {
                  event.stopPropagation();
                }
                const focusWillBeRemoved = managerContent.contains(document.activeElement);
                resetDraftState(draftState);
                renderManagerContent();
                if (focusWillBeRemoved) recoverManagerFocus();
              }
            });

            const draftActions = document.createElement('div');
            draftActions.className = 'snapshot-tag-manager-draft-actions';
            const addDraftButton = createManagerActionButton(
              'renderer.snapshots.manager.add_tag',
              () => {
                void attemptCreateDraftTag(category);
              }
            );
            draftSubmitButtonsByCategory.set(category, addDraftButton);
            draftActions.appendChild(addDraftButton);
            draftActions.appendChild(createManagerActionButton(
              'renderer.snapshots.manager.cancel_draft',
              () => {
                const focusWillBeRemoved = managerContent.contains(document.activeElement);
                resetDraftState(draftState);
                renderManagerContent();
                if (focusWillBeRemoved) recoverManagerFocus();
              }
            ));

            draftWrap.appendChild(draftInput);
            draftWrap.appendChild(draftActions);
            section.appendChild(draftWrap);

            const validation = document.createElement('div');
            validation.className = 'snapshot-tag-manager-validation';
            validation.setAttribute('aria-live', 'polite');
            validation.textContent = getDraftValidationText(draftState.errorKey);
            if (!draftState.errorKey) {
              validation.hidden = true;
            }
            section.appendChild(validation);

          }

          if (!categoryInfo.visibleOptions.length) {
            const emptyState = document.createElement('p');
            emptyState.className = 'snapshot-tag-manager-empty';
            emptyState.textContent = tRenderer('renderer.snapshots.manager.empty_category');
            section.appendChild(emptyState);
          } else {
            const list = document.createElement('div');
            list.className = 'snapshot-tag-manager-list';
            categoryInfo.visibleOptions.forEach((option, index) => {
              const row = document.createElement('div');
              row.className = 'snapshot-tag-manager-row';

              const label = document.createElement('span');
              label.className = 'snapshot-tag-manager-row-label';
              label.textContent = option.label;
              row.appendChild(label);

              const actions = document.createElement('div');
              actions.className = 'snapshot-tag-manager-row-actions';
              actions.appendChild(createManagerIconButton({
                labelKey: 'renderer.snapshots.manager.move_up',
                labelParams: { label: option.label },
                iconName: 'arrow-up',
                className: 'btn-standard btn-standard--half-width',
                disabled: index < 1,
                onClick: () => {
                  applyManagerPreferencesChange('move_up', () => snapshotTagCatalog.moveVisibleTagValue(
                    managerPreferences,
                    category,
                    option.value,
                    'up',
                    { getDefaultLabel }
                  ));
                },
              }));
              actions.appendChild(createManagerIconButton({
                labelKey: 'renderer.snapshots.manager.move_down',
                labelParams: { label: option.label },
                iconName: 'arrow-down',
                className: 'btn-standard btn-standard--half-width',
                disabled: index >= categoryInfo.visibleOptions.length - 1,
                onClick: () => {
                  applyManagerPreferencesChange('move_down', () => snapshotTagCatalog.moveVisibleTagValue(
                    managerPreferences,
                    category,
                    option.value,
                    'down',
                    { getDefaultLabel }
                  ));
                },
              }));
              actions.appendChild(createManagerIconButton({
                labelKey: option.origin === 'default'
                  ? 'renderer.snapshots.manager.hide_default'
                  : 'renderer.snapshots.manager.delete_custom',
                labelParams: { label: option.label },
                iconName: 'trash',
                onClick: () => {
                  if (option.origin === 'default') {
                    const confirmed = window.Notify.confirm(
                      'renderer.snapshots.manager.confirm_hide_default',
                      { label: option.label }
                    );
                    if (!confirmed) return;
                    applyManagerPreferencesChange('hide_default', () => snapshotTagCatalog.hideDefaultTag(
                      managerPreferences,
                      category,
                      option.value,
                      { getDefaultLabel }
                    ));
                    return;
                  }

                  const confirmed = window.Notify.confirm(
                    'renderer.snapshots.manager.confirm_delete_custom',
                    { label: option.label }
                  );
                  if (!confirmed) return;
                  applyManagerPreferencesChange('delete_custom', () => snapshotTagCatalog.deleteCustomTag(
                    managerPreferences,
                    category,
                    option.value,
                    { getDefaultLabel }
                  ));
                },
              }));
              row.appendChild(actions);
              list.appendChild(row);
            });
            section.appendChild(list);
          }

          managerContent.appendChild(section);
          if (focusNewDraft === category && newDraftInput) {
            const previousFocus = document.activeElement;
            setTimeout(() => {
              if (settled || closeRequested || !window.Notify.isTopModal(managerModal)) return;
              const active = document.activeElement;
              if (active !== previousFocus && active !== document.body) return;
              if (!newDraftInput.isConnected && active && managerModal.contains(active)) return;
              const currentDraft = draftInputsByCategory.get(category);
              recoverManagerFocus(currentDraft && currentDraft.isConnected ? currentDraft : null);
            }, 0);
          }
        });
      }

      function attemptCreateDraftTag(category) {
        const draftState = getDraftState(category);
        const draftValue = draftState.value;
        const validationFromSubmit = document.activeElement === draftSubmitButtonsByCategory.get(category);
        enqueueManagerChange(async () => {
          const createInfo = snapshotTagCatalog.createCustomTag(
            managerPreferences,
            category,
            draftValue,
            { getDefaultLabel }
          );
          if (!createInfo.ok) {
            if (draftState.value === draftValue) {
              if (createInfo.code === 'duplicate') {
                draftState.errorKey = 'renderer.snapshots.manager.validation.duplicate';
              } else if (createInfo.code === 'control_characters') {
                draftState.errorKey = 'renderer.snapshots.manager.validation.control_characters';
              } else if (createInfo.code === 'too_long') {
                draftState.errorKey = 'renderer.snapshots.manager.validation.too_long';
              } else {
                draftState.errorKey = 'renderer.snapshots.manager.validation.empty';
              }
              if (!closeRequested) refreshManagerContentPreservingFocus({ validationCategory: category, validationFromSubmit });
            }
            return;
          }

          if (!await commitManagerPreferences(createInfo.preferences)) return;
          if (draftState.value === draftValue) resetDraftState(draftState);
          if (!closeRequested) refreshManagerContentPreservingFocus();
        });
      }

      function cleanup() {
        managerContent.inert = false;
        activePromptTranslationRefreshers.delete(refreshManagerContentPreservingFocus);
        managerDoneButton.removeEventListener('click', onDone);
        managerCloseButton.removeEventListener('click', onCancel);
        managerBackdrop.removeEventListener('click', onCancel);
        window.removeEventListener('keydown', onWindowKeyDown);
        window.removeEventListener('text-extraction-termination-attempt', onTermination);
        managerModal.setAttribute('aria-hidden', 'true');
        window.Notify.deactivateModalFocus(managerModal);
      }

      function finish() {
        if (settled) return;
        if (pendingChanges > 0) {
          closeRequested = true;
          const focusInsideContent = managerContent.contains(document.activeElement);
          managerContent.inert = true;
          if (focusInsideContent) recoverManagerFocus(managerCloseButton);
          return;
        }
        settled = true;
        cleanup();
        resolve(managerPreferences);
      }

      function onDone() {
        finish();
      }

      function onCancel() {
        finish();
      }

      function onTermination() {
        if (options.cancelOnExtractionTermination === true) onCancel();
      }

      function onWindowKeyDown(event) {
        if (!isManagerModalOpen()) return;
        if (!window.Notify.claimModalEscape(event, managerModal)) return;
        finish();
      }

      managerDoneButton.addEventListener('click', onDone);
      managerCloseButton.addEventListener('click', onCancel);
      managerBackdrop.addEventListener('click', onCancel);
      window.addEventListener('keydown', onWindowKeyDown);
      window.addEventListener('text-extraction-termination-attempt', onTermination);

      renderManagerContent();
      activePromptTranslationRefreshers.add(refreshManagerContentPreservingFocus);
      managerModal.setAttribute('aria-hidden', 'false');
      window.Notify.activateModalFocus(managerModal, {
        initialFocus: managerCloseButton,
        fallbackFocus: managerCloseButton,
      });
    });
  }

  // =============================================================================
  // Snapshot prompts
  // =============================================================================
  async function promptSnapshot(options = {}, { includeSaveFields } = {}) {
    if (!canPresentSnapshot(options)) {
      return includeSaveFields ? { modalAdmissionBlocked: true } : null;
    }
    if (!hasRequiredElements()) {
      throw new Error('Snapshot prompt DOM elements missing.');
    }

    let cancelledDuringLoad = false;
    const cancelDuringLoad = () => { cancelledDuringLoad = true; };
    if (options.cancelOnExtractionTermination === true) {
      window.addEventListener('text-extraction-termination-attempt', cancelDuringLoad);
    }
    let loadedPreferences;
    try {
      loadedPreferences = await loadSnapshotTagPreferences(null, includeSaveFields
        ? { ...options, canPresent: undefined }
        : options);
    } finally {
      window.removeEventListener('text-extraction-termination-attempt', cancelDuringLoad);
    }
    if (!loadedPreferences) return null;
    if (cancelledDuringLoad || suppressExtractionCommunication(options)) return null;
    if (!canPresentSnapshot(options)) {
      return includeSaveFields ? { modalAdmissionBlocked: true } : null;
    }
    currentSnapshotTagPreferences = loadedPreferences;
    ensureFieldEventsBound();
    ensureMetricChoiceEventsBound();
    populateCopy(options.copy);
    setSnapshotSaveFieldVisibility(includeSaveFields);
    resetFields(options.initialTags);
    resetMetricChoices();
    resetSnapshotSaveFields();

    return await new Promise((resolve) => {
      let settled = false;
      const promptState = {
        options,
        catalogSaveChain: Promise.resolve(),
        deferredAction: '',
        deferredConfirmSaveFailed: false,
        pendingCatalogSaves: 0,
        managerPending: false,
        processDeferredAction: null,
      };
      activePromptState = promptState;
      const refreshSnapshotTranslations = () => {
        populateCopy(options.copy);
        refreshFieldTranslations();
      };
      function cleanup() {
        activePromptTranslationRefreshers.delete(refreshSnapshotTranslations);
        btnManage.removeEventListener('click', onManageClick);
        btnConfirm.removeEventListener('click', onConfirm);
        btnCancel.removeEventListener('click', onCancel);
        btnClose.removeEventListener('click', onCancel);
        backdrop.removeEventListener('click', onCancel);
        window.removeEventListener('keydown', onWindowKeyDown);
        window.removeEventListener('text-extraction-termination-attempt', onTermination);
        closeAllFields();
        modal.setAttribute('aria-hidden', 'true');
        window.Notify.deactivateModalFocus(modal);
        if (activePromptState === promptState) {
          activePromptState = null;
        }
      }

      function finish(result) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      }

      function completeConfirm() {
        const result = {
          tags: collectTags(),
        };
        if (includeSaveFields) {
          result.includeCount = includeCountInput.checked;
          result.includeReading = includeReadingInput.checked;
          const name = collectOptionalInputValue(snapshotNameInput);
          const sourceComment = collectOptionalInputValue(snapshotSourceCommentInput);
          if (name) result.name = name;
          if (sourceComment) result.sourceComment = sourceComment;
        }
        finish(result);
      }

      function completeCancel() {
        finish(null);
      }

      async function completeManage() {
        if (promptState.managerPending) return;
        promptState.managerPending = true;
        closeAllFields();
        const currentTags = collectTags();
        try {
          const nextPreferences = await promptSnapshotTagManager({
            initialPreferences: currentSnapshotTagPreferences,
            cancelOnExtractionTermination: options.cancelOnExtractionTermination === true,
          });
          if (settled || !nextPreferences) return;
          currentSnapshotTagPreferences = snapshotTagCatalog.normalizeSnapshotTagPreferences(nextPreferences);
          resetFields(currentTags);
        } finally {
          promptState.managerPending = false;
          processDeferredAction();
        }
      }

      function processDeferredAction() {
        if (settled || promptState.pendingCatalogSaves > 0 || promptState.managerPending || !promptState.deferredAction) return;
        const action = promptState.deferredAction;
        promptState.deferredAction = '';
        if (action === 'confirm' && promptState.deferredConfirmSaveFailed) {
          promptState.deferredConfirmSaveFailed = false;
          return;
        }
        if (action === 'confirm') {
          completeConfirm();
        } else if (action === 'cancel') {
          completeCancel();
        } else if (action === 'manage') {
          void completeManage();
        }
      }

      function requestAction(action) {
        if (settled) return;
        if (promptState.pendingCatalogSaves > 0) {
          promptState.deferredAction = action;
          return;
        }
        if (action === 'confirm') {
          completeConfirm();
        } else if (action === 'cancel') {
          completeCancel();
        } else if (action === 'manage') {
          void completeManage();
        }
      }

      promptState.processDeferredAction = processDeferredAction;

      function onConfirm() {
        requestAction('confirm');
      }

      function onCancel() {
        requestAction('cancel');
      }

      function onTermination() {
        if (options.cancelOnExtractionTermination !== true) return;
        if (promptState.managerPending) {
          promptState.deferredAction = 'cancel';
          return;
        }
        onCancel();
      }

      function onManageClick() {
        requestAction('manage');
      }

      function onWindowKeyDown(ev) {
        if (modal.getAttribute('aria-hidden') !== 'false') return;
        if (ev.key !== 'Escape') return;
        if (!window.Notify.isTopModal(modal)) return;

        const openFieldDef = FIELD_DEFS.find((field) => isFieldOpen(field.key));
        if (openFieldDef) {
          ev.preventDefault();
          ensureFieldState(openFieldDef.key).combobox.close();
          return;
        }

        if (!window.Notify.claimModalEscape(ev, modal)) return;
        requestAction('cancel');
      }

      btnManage.addEventListener('click', onManageClick);
      btnConfirm.addEventListener('click', onConfirm);
      btnCancel.addEventListener('click', onCancel);
      btnClose.addEventListener('click', onCancel);
      backdrop.addEventListener('click', onCancel);
      window.addEventListener('keydown', onWindowKeyDown);
      window.addEventListener('text-extraction-termination-attempt', onTermination);
      activePromptTranslationRefreshers.add(refreshSnapshotTranslations);

      modal.setAttribute('aria-hidden', 'false');
      panel.scrollTop = 0;
      const initialFocus = includeSaveFields
        ? snapshotNameInput
        : ensureFieldState(FIELD_DEFS[0].key).combobox.input;
      window.Notify.activateModalFocus(modal, {
        initialFocus,
        fallbackFocus: btnClose,
      });
    });
  }

  function promptSnapshotSave(options = {}) {
    return promptSnapshot(options, { includeSaveFields: true });
  }

  function promptSnapshotTags(options = {}) {
    return promptSnapshot(options, { includeSaveFields: false });
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================
  window.Notify.registerCustomPrompt('promptSnapshotTagManager', promptSnapshotTagManager);
  window.Notify.registerCustomPrompt('promptSnapshotSave', promptSnapshotSave);
  window.Notify.registerCustomPrompt('promptSnapshotTags', promptSnapshotTags);
  window.SnapshotSaveTagsModal = { applyTranslations };
})();

// =============================================================================
// End of public/js/snapshot_save_tags_modal.js
// =============================================================================
