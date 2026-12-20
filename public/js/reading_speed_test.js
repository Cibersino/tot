// public/js/reading_speed_test.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Host the reading-speed-test intro/config modal in the main renderer.
// - Track main-owned session state and coordinate interaction locks.
// - Render selection filters from reading-test pool metadata.
// - Manage pool actions and request either reading-test mode.

(() => {
  // =============================================================================
  // Imports / logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[reading-speed-test] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('reading-speed-test');
  if (!window.RendererI18n || typeof window.RendererI18n.tRenderer !== 'function') {
    throw new Error('[reading-speed-test] RendererI18n unavailable; cannot continue');
  }
  const { tRenderer, msgRenderer } = window.RendererI18n;

  const filtersCore = window.ReadingTestFiltersCore || null;
  if (!filtersCore
    || typeof filtersCore.computeFilterState !== 'function'
    || typeof filtersCore.normalizeSelection !== 'function') {
    throw new Error('[reading-speed-test] ReadingTestFiltersCore unavailable; cannot continue');
  }

  const snapshotTagCatalog = window.SnapshotTagCatalog || null;
  if (!snapshotTagCatalog
    || !Array.isArray(snapshotTagCatalog.LANGUAGE_OPTIONS)
    || !Array.isArray(snapshotTagCatalog.TYPE_OPTIONS)
    || !Array.isArray(snapshotTagCatalog.DIFFICULTY_OPTIONS)
    || typeof snapshotTagCatalog.resolveTagLabel !== 'function') {
    throw new Error('[reading-speed-test] SnapshotTagCatalog unavailable; cannot continue');
  }

  // =============================================================================
  // DOM references
  // =============================================================================
  const modal = document.getElementById('readingTestEntryModal');
  const backdrop = document.getElementById('readingTestEntryModalBackdrop');
  const title = document.getElementById('readingTestEntryModalTitle');
  const introToggle = document.getElementById('readingTestEntryModalIntroToggle');
  const intro = document.getElementById('readingTestEntryModalIntro');
  const warningBox = document.getElementById('readingTestEntryModalWarning');
  const eligibleCount = document.getElementById('readingTestEntryModalEligibleCount');
  const eligibleCountLabel = document.getElementById('readingTestEntryModalEligibleCountLabel');
  const eligibleCountNumber = document.getElementById('readingTestEntryModalEligibleCountNumber');
  const showBundledLabel = document.getElementById('readingTestEntryModalShowBundledLabel');
  const showBundledCheckbox = document.getElementById('readingTestEntryModalShowBundled');
  const showBundledText = document.getElementById('readingTestEntryModalShowBundledText');
  const showBundledDescription = document.getElementById('readingTestEntryModalShowBundledDescription');
  const getMoreFilesLink = document.getElementById('readingTestEntryModalGetMoreFiles');
  const getMoreFilesDescription = document.getElementById('readingTestEntryModalGetMoreFilesDescription');
  const importButton = document.getElementById('readingTestEntryModalImport');
  const importDescription = document.getElementById('readingTestEntryModalImportDescription');
  const resetButton = document.getElementById('readingTestEntryModalReset');
  const btnStart = document.getElementById('readingTestEntryModalStart');
  const btnStartDescription = document.getElementById('readingTestEntryModalStartDescription');
  const btnStartCurrentText = document.getElementById('readingTestEntryModalStartCurrentText');
  const btnStartCurrentTextDescription = document.getElementById(
    'readingTestEntryModalStartCurrentTextDescription'
  );
  const btnClose = document.getElementById('readingTestEntryModalClose');
  const languageSection = document.getElementById('readingTestEntryLanguageSection');
  const languageHeading = document.getElementById('readingTestEntryLanguageHeading');
  const languageOptions = document.getElementById('readingTestEntryLanguageOptions');
  const typeSection = document.getElementById('readingTestEntryTypeSection');
  const typeHeading = document.getElementById('readingTestEntryTypeHeading');
  const typeOptions = document.getElementById('readingTestEntryTypeOptions');
  const difficultySection = document.getElementById('readingTestEntryDifficultySection');
  const difficultyHeading = document.getElementById('readingTestEntryDifficultyHeading');
  const difficultyOptions = document.getElementById('readingTestEntryDifficultyOptions');

  function hasRequiredElements() {
    return !!(modal
      && backdrop
      && title
      && introToggle
      && intro
      && warningBox
      && eligibleCount
      && eligibleCountLabel
      && eligibleCountNumber
      && showBundledLabel
      && showBundledCheckbox
      && showBundledText
      && showBundledDescription
      && getMoreFilesLink
      && getMoreFilesDescription
      && importButton
      && importDescription
      && resetButton
      && btnStart
      && btnStartDescription
      && btnStartCurrentText
      && btnStartCurrentTextDescription
      && btnClose
      && languageSection
      && languageHeading
      && languageOptions
      && typeSection
      && typeHeading
      && typeOptions
      && difficultySection
      && difficultyHeading
      && difficultyOptions);
  }

  if (!hasRequiredElements()) {
    throw new Error('[reading-speed-test] required modal DOM missing; cannot continue');
  }

  // =============================================================================
  // Shared state and configuration
  // =============================================================================
  let onInteractionStateChanged = () => { };
  let getSettingsCache = () => ({});
  let canOpenEntry = null;
  let sessionActive = false;
  let stateSubscriptionEstablished = false;
  let noticeSubscriptionEstablished = false;
  let stateSubscriptionFailed = false;
  let stateChangeObservedActive = false;
  let poolEntries = [];
  let selection = filtersCore.normalizeSelection({});
  let filterState = filtersCore.computeFilterState(poolEntries, selection);
  let poolExhausted = false;
  let entryEmptyState = 'none';
  let currentTextAvailable = false;
  let showBundledEntries = null;
  let poolAvailability = 'unavailable';
  let stabilizing = false;
  let introExpanded = false;
  let initialized = false;
  let translationsEstablished = false;

  // =============================================================================
  // Helpers
  // =============================================================================
  function readElectronMethod(name) {
    return window.electronAPI && typeof window.electronAPI[name] === 'function'
      ? window.electronAPI[name]
      : null;
  }

  function isPayloadObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function isModalOpen() {
    return modal.getAttribute('aria-hidden') === 'false';
  }

  function isSessionActive() {
    return sessionActive;
  }

  function isUiInteractionLocked() {
    return isSessionActive() || isModalOpen();
  }

  function syncLockState() {
    try {
      onInteractionStateChanged();
    } catch (error) {
      log.error('Reading-test interaction lock sync failed:', error);
    }
  }

  function setModalVisible(visible) {
    modal.setAttribute('aria-hidden', visible ? 'false' : 'true');
    if (visible) {
      introExpanded = false;
      const panel = modal.querySelector('.reading-test-entry-modal-panel');
      if (panel) panel.scrollTop = 0;
      renderIntroVisibility();
    }
    syncLockState();
  }

  function closeModal() {
    if (!isModalOpen()) return;
    setModalVisible(false);
    window.Notify.deactivateModalFocus(modal);
  }

  function getCategoryDisplayLabel(category) {
    const key = `renderer.snapshots.labels.${category}`;
    return tRenderer(key);
  }

  function getOptionLabel(category, value) {
    const settingsSnapshot = typeof getSettingsCache === 'function' ? getSettingsCache() : null;
    const snapshotTagPreferences = settingsSnapshot && typeof settingsSnapshot === 'object'
      ? (settingsSnapshot.snapshotTags || {})
      : {};
    return snapshotTagCatalog.resolveTagLabel(
      category,
      value,
      snapshotTagPreferences,
      { getDefaultLabel: (option) => tRenderer(option.labelKey) }
    );
  }

  function sortOptionsForDisplay(category, options) {
    if (category === 'difficulty') {
      const order = new Map(
        snapshotTagCatalog.DIFFICULTY_OPTIONS.map((option, index) => [option.value, index])
      );
      return [...options].sort((left, right) => {
        const leftIndex = order.has(left.value) ? order.get(left.value) : Number.MAX_SAFE_INTEGER;
        const rightIndex = order.has(right.value) ? order.get(right.value) : Number.MAX_SAFE_INTEGER;
        return leftIndex - rightIndex;
      });
    }

    return [...options].sort((left, right) => {
      const leftLabel = getOptionLabel(category, left.value);
      const rightLabel = getOptionLabel(category, right.value);
      return leftLabel.localeCompare(rightLabel, undefined, { sensitivity: 'base' });
    });
  }

  function rebuildFilterState() {
    filterState = filtersCore.computeFilterState(poolEntries, selection);
    selection = filtersCore.normalizeSelection(filterState.selection);
  }

  function setStabilizing(nextValue) {
    stabilizing = nextValue;
    render();
  }

  async function stabilizeSelection(nextSelection) {
    setStabilizing(true);
    selection = filtersCore.normalizeSelection(nextSelection);

    await Promise.resolve();

    rebuildFilterState();
    setStabilizing(false);
  }

  function collectNextSelection(category, value, checked) {
    const nextSelection = filtersCore.normalizeSelection(selection);
    const currentValues = Array.isArray(nextSelection[category]) ? nextSelection[category].slice() : [];
    const filteredValues = currentValues.filter((item) => item !== value);
    nextSelection[category] = checked
      ? [...filteredValues, value]
      : filteredValues;
    return nextSelection;
  }

  // =============================================================================
  // Filter and modal rendering
  // =============================================================================
  function createCheckboxOption(category, optionState) {
    const row = document.createElement('label');
    row.className = 'reading-test-entry-modal-option native-checkbox-option';
    row.dataset.category = category;
    row.dataset.value = optionState.value;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = !!optionState.checked;
    checkbox.disabled = stabilizing || !optionState.enabled || isSessionActive();
    checkbox.addEventListener('change', () => {
      if (stabilizing || isSessionActive() || poolAvailability !== 'available') return;
      const nextSelection = collectNextSelection(category, optionState.value, checkbox.checked);
      void stabilizeSelection(nextSelection);
    });

    const text = document.createElement('span');
    text.textContent = getOptionLabel(category, optionState.value);

    row.appendChild(checkbox);
    row.appendChild(text);
    return row;
  }

  function renderCategorySection(category, sectionEl, headingEl, optionsEl) {
    const optionStates = poolAvailability === 'available'
      ? sortOptionsForDisplay(category, filterState.options[category] || [])
      : [];
    headingEl.textContent = getCategoryDisplayLabel(category);
    optionsEl.innerHTML = '';

    if (!optionStates.length) {
      sectionEl.hidden = true;
      return;
    }

    sectionEl.hidden = false;
    optionStates.forEach((optionState) => {
      optionsEl.appendChild(createCheckboxOption(category, optionState));
    });
  }

  function renderEligibleCount() {
    eligibleCount.hidden = poolAvailability !== 'available';
    eligibleCountLabel.textContent = tRenderer('renderer.reading_test.entry.eligible_count');
    eligibleCountNumber.textContent = eligibleCount.hidden ? '' : String(filterState.eligibleCount);
  }

  function renderWarningBox() {
    if (poolAvailability !== 'available') {
      warningBox.hidden = false;
      warningBox.textContent = tRenderer(poolAvailability === 'refreshing'
        ? 'renderer.reading_test.entry.pool_refreshing'
        : 'renderer.reading_test.entry.pool_unavailable');
      return;
    }
    if (entryEmptyState === 'pool_exhausted' && poolExhausted) {
      warningBox.hidden = false;
      warningBox.textContent = tRenderer('renderer.reading_test.entry.pool_exhausted_message');
      return;
    }

    if (entryEmptyState === 'visible_empty_bundled_hidden') {
      warningBox.hidden = false;
      warningBox.textContent = tRenderer('renderer.reading_test.entry.visible_empty_bundled_hidden_message');
      return;
    }

    warningBox.hidden = true;
    warningBox.textContent = '';
  }

  function renderIntroVisibility() {
    intro.hidden = !introExpanded;
    introToggle.setAttribute('aria-expanded', introExpanded ? 'true' : 'false');
    introToggle.textContent = tRenderer(
      introExpanded
        ? 'renderer.reading_test.entry.hide_instructions'
        : 'renderer.reading_test.entry.show_instructions'
    );
  }

  function render() {
    title.textContent = tRenderer('renderer.reading_test.entry.title');
    intro.textContent = tRenderer('renderer.reading_test.entry.intro');
    renderIntroVisibility();
    btnClose.setAttribute(
      'aria-label',
      tRenderer('renderer.reading_test.entry.close_aria')
    );
    showBundledText.textContent = tRenderer('renderer.reading_test.entry.show_bundled_entries');
    const showBundledHelp = tRenderer('renderer.reading_test.entry.help.show_bundled_entries');
    showBundledDescription.textContent = showBundledHelp;
    showBundledLabel.setAttribute('data-tot-tooltip', showBundledHelp);
    showBundledCheckbox.checked = showBundledEntries === true;
    showBundledCheckbox.indeterminate = showBundledEntries === null;
    getMoreFilesLink.textContent = tRenderer('renderer.reading_test.entry.get_more_files');
    const getMoreFilesHelp = tRenderer('renderer.reading_test.entry.help.get_more_files');
    getMoreFilesDescription.textContent = getMoreFilesHelp;
    getMoreFilesLink.setAttribute('data-tot-tooltip', getMoreFilesHelp);
    importButton.textContent = tRenderer('renderer.reading_test.entry.import_files_button');
    const importHelp = tRenderer('renderer.reading_test.entry.help.import_files');
    importDescription.textContent = importHelp;
    importButton.setAttribute('data-tot-tooltip', importHelp);
    const resetName = tRenderer('renderer.reading_test.entry.names.reset_pool');
    resetButton.setAttribute('aria-label', resetName);
    resetButton.setAttribute('data-tot-tooltip', resetName);
    btnStart.textContent = tRenderer('renderer.reading_test.entry.start_random_text_button');
    const startHelp = tRenderer('renderer.reading_test.entry.help.start_random_text');
    btnStartDescription.textContent = startHelp;
    btnStart.setAttribute('data-tot-tooltip', startHelp);
    btnStartCurrentText.textContent = tRenderer('renderer.reading_test.entry.start_current_text_button');
    const startCurrentTextHelp = tRenderer('renderer.reading_test.entry.help.start_current_text');
    btnStartCurrentTextDescription.textContent = startCurrentTextHelp;
    btnStartCurrentText.setAttribute('data-tot-tooltip', startCurrentTextHelp);

    renderEligibleCount();
    renderWarningBox();
    renderCategorySection('language', languageSection, languageHeading, languageOptions);
    renderCategorySection('type', typeSection, typeHeading, typeOptions);
    renderCategorySection('difficulty', difficultySection, difficultyHeading, difficultyOptions);

    const entryActionsDisabled = stabilizing || isSessionActive();
    showBundledCheckbox.disabled = entryActionsDisabled || showBundledEntries === null;
    importButton.disabled = entryActionsDisabled;
    resetButton.disabled = entryActionsDisabled;
    btnStart.disabled = entryActionsDisabled || poolAvailability !== 'available' || filterState.eligibleCount < 1;
    btnStartCurrentText.disabled = entryActionsDisabled || !currentTextAvailable;

    modal.dataset.stabilizing = stabilizing ? 'true' : 'false';
  }

  // =============================================================================
  // Entry data and initial session state
  // =============================================================================
  function refreshPoolEntriesFromResult(result) {
    if (result?.ok !== true || result.canOpen !== true) return false;
    if (!Array.isArray(result.entries)
      || typeof result.poolExhausted !== 'boolean'
      || typeof result.currentTextAvailable !== 'boolean'
      || typeof result.showBundledEntries !== 'boolean'
      || typeof result.entryEmptyState !== 'string') {
      log.error('Reading-test entry-flow success payload invalid:', result);
      return false;
    }
    poolExhausted = result.poolExhausted;
    entryEmptyState = result.entryEmptyState;
    currentTextAvailable = result.currentTextAvailable;
    showBundledEntries = result.showBundledEntries;
    poolEntries = result.entries;
    rebuildFilterState();
    return true;
  }

  async function requestResult(request, action) {
    try {
      const result = await request();
      if (isPayloadObject(result) && typeof result.ok === 'boolean') return result;
      log.error('Reading-test request returned an invalid result:', action, result);
    } catch (error) {
      log.error('Reading-test request failed:', action, error);
    }
    return null;
  }

  const entryDenialCodes = new Set([
    'TERMINATION_ACTIVE', 'SESSION_ACTIVE', 'PROCESSING_ACTIVE', 'PRECONDITION_BLOCKED', 'STOPWATCH_NOT_READY',
    'NO_MATCHING_FILES', 'VISIBLE_EMPTY_BUNDLED_HIDDEN', 'CURRENT_TEXT_EMPTY',
  ]);

  function reportEntryFailure(result, failureKey) {
    const guidanceKey = typeof result?.guidanceKey === 'string' ? result.guidanceKey : null;
    if (entryDenialCodes.has(result?.code)) {
      window.Notify.toast(guidanceKey || 'renderer.reading_test.alerts.precondition_blocked', { duration: 'long' });
    } else {
      window.Notify.alert(guidanceKey || failureKey);
    }
  }

  function reportUnavailable(method) {
    log.warn('Reading-test action unavailable; bridge method missing:', method);
    window.Notify.toast('renderer.reading_test.alerts.unavailable', { duration: 'long' });
  }

  async function syncInitialSessionState() {
    const getState = readElectronMethod('getReadingTestState');
    if (!getState) {
      log.warn(
        'getReadingTestState unavailable; initial reading-test state query skipped.'
      );
      return;
    }

    try {
      const nextState = await getState();
      if (!isPayloadObject(nextState) || typeof nextState.active !== 'boolean') {
        log.warn('Reading-test initial session state invalid; session state unchanged.', nextState);
        return;
      }
      // A failed subscription cannot reliably order an active event against the initial snapshot.
      if (stateSubscriptionFailed && !nextState.active && stateChangeObservedActive) return;
      sessionActive = nextState.active;
      syncLockState();
    } catch (error) {
      log.warn('Reading-test initial session-state fetch failed (ignored):', error);
    }
  }

  async function openEntryFlow() {
    if (stabilizing || isSessionActive() || isModalOpen()) return;
    if (!stateSubscriptionEstablished || !noticeSubscriptionEstablished) {
      window.Notify.toast('renderer.reading_test.alerts.unavailable', { duration: 'long' });
      return;
    }
    const getEntryData = readElectronMethod('getReadingTestEntryData');
    if (!getEntryData) {
      reportUnavailable('getReadingTestEntryData');
      return;
    }

    setStabilizing(true);
    let result;
    try {
      result = await requestResult(getEntryData, 'open entry');
    } finally {
      setStabilizing(false);
    }
    if (isSessionActive() || !canOpenEntry()) {
      window.Notify.toast('renderer.main.alerts.modal_action_blocked', { duration: 'long' });
      return;
    }

    selection = filtersCore.normalizeSelection({});
    if (!refreshPoolEntriesFromResult(result)) {
      reportEntryFailure(result, 'renderer.reading_test.alerts.pool_error');
      return;
    }

    poolAvailability = 'available';
    render();
    setModalVisible(true);
    window.Notify.activateModalFocus(modal, {
      initialFocus: introToggle,
      fallbackFocus: btnClose,
    });
  }

  // =============================================================================
  // Pool management and session start actions
  // =============================================================================
  async function refreshEntryAfterMutation() {
    if (!isModalOpen()) return null;
    const getEntryData = readElectronMethod('getReadingTestEntryData');
    if (!getEntryData) {
      log.warn('Reading-test pool refresh unavailable; getReadingTestEntryData missing.');
      return 'unavailable';
    }
    const result = await requestResult(getEntryData, 'refresh pool');
    if (!isModalOpen()) return null;
    if (typeof result?.currentTextAvailable === 'boolean') {
      currentTextAvailable = result.currentTextAvailable;
    }
    try {
      if (refreshPoolEntriesFromResult(result)) return 'available';
    } catch (error) {
      log.error('Reading-test pool presentation could not apply the refreshed data:', error);
    }
    log.warn('Reading-test pool refresh did not establish availability:', result?.code);
    return 'unavailable';
  }

  async function performPoolMutation(request, action) {
    const previousAvailability = poolAvailability;
    poolAvailability = 'refreshing';
    setStabilizing(true);
    try {
      const result = await requestResult(request, action);
      if (result?.ok === true && result.canceled === true) {
        poolAvailability = previousAvailability;
        return { result, refresh: null };
      }
      // Keep pool-dependent actions closed until the separate read settles.
      const refresh = await refreshEntryAfterMutation();
      if (refresh !== 'available') {
        showBundledEntries = result?.ok === true && typeof result.showBundledEntries === 'boolean'
          ? result.showBundledEntries
          : null;
      }
      poolAvailability = refresh || 'unavailable';
      return { result, refresh };
    } finally {
      setStabilizing(false);
    }
  }

  async function handleResetPool() {
    if (!isModalOpen() || stabilizing || isSessionActive()) return;
    const resetPool = readElectronMethod('resetReadingTestPool');
    if (!resetPool) {
      reportUnavailable('resetReadingTestPool');
      return;
    }
    if (!window.Notify.confirm('renderer.reading_test.entry.reset_confirm')) return;

    const { result } = await performPoolMutation(resetPool, 'reset pool');
    if (result?.ok === true) {
      window.Notify.toast('renderer.reading_test.alerts.pool_reset_success');
    } else {
      window.Notify.alert(result?.ok === false
        ? 'renderer.reading_test.alerts.pool_reset_failed'
        : 'renderer.reading_test.alerts.pool_reset_unconfirmed');
    }
  }

  const importCountFields = ['imported', 'skippedDuplicates', 'failedValidation', 'failedArchiveEntries', 'failedWrites'];

  function notifyImportSummary(result, refresh) {
    const params = Object.fromEntries(importCountFields.map((field) => [field, result?.[field]]));
    if (result?.ok !== true || !Object.values(params).every((count) => Number.isInteger(count) && count >= 0)) {
      window.Notify.alert(result?.ok === false
        ? 'renderer.reading_test.alerts.pool_import_failed'
        : 'renderer.reading_test.alerts.pool_import_unconfirmed');
      return;
    }

    const summaryKey = 'renderer.reading_test.entry.import.import_summary';
    const filesFailed = params.failedValidation > 0 || params.failedArchiveEntries > 0 || params.failedWrites > 0;
    if (!filesFailed && result.stateCleanupFailed !== true) {
      window.Notify.toast(summaryKey, { duration: 'long', params });
      return;
    }

    const details = [];
    if (result.stateCleanupFailed === true) {
      details.push(tRenderer('renderer.reading_test.alerts.pool_import_state_cleanup_failed'));
    }
    if (refresh === 'unavailable') {
      details.push(tRenderer('renderer.reading_test.entry.import.pool_refresh_failed'));
    }
    if (details.length) {
      window.Notify.alert('renderer.reading_test.entry.import.summary_with_details', {
        summary: msgRenderer(summaryKey, params),
        details: details.join('\n'),
      });
    } else {
      window.Notify.alert(summaryKey, params);
    }
  }

  async function handleImportFiles() {
    if (!isModalOpen() || stabilizing || isSessionActive()) return;
    const importFiles = readElectronMethod('importReadingTestPoolFiles');
    if (!importFiles) {
      reportUnavailable('importReadingTestPoolFiles');
      return;
    }

    const { result, refresh } = await performPoolMutation(importFiles, 'import pool files');
    if (result?.ok === true && result.canceled === true) return;
    notifyImportSummary(result, refresh);
  }

  async function handleShowBundledEntriesChanged() {
    if (!isModalOpen() || stabilizing || isSessionActive() || showBundledEntries === null) return;
    const setShowBundledEntries = readElectronMethod('setReadingTestShowBundledEntries');
    if (!setShowBundledEntries) {
      render();
      reportUnavailable('setReadingTestShowBundledEntries');
      return;
    }

    const previous = showBundledEntries;
    const next = showBundledCheckbox.checked;
    showBundledEntries = null;
    const { result, refresh } = await performPoolMutation(() => setShowBundledEntries(next), 'set bundled visibility');
    if (result?.ok === true && typeof result.showBundledEntries === 'boolean') return;

    if (result?.ok === false && refresh === 'available' && showBundledEntries === previous) {
      window.Notify.toast('renderer.reading_test.alerts.bundled_visibility_restored');
    } else {
      window.Notify.toast('renderer.reading_test.alerts.bundled_visibility_unconfirmed', { duration: 'long' });
    }
  }

  async function handleOpenDriveFolder(event) {
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    const result = await window.ResourceOpeners.openExternalUrl(window.electronAPI, getMoreFilesLink.href);
    if (!result.ok) window.Notify.toast(result.notificationKey, { duration: 'long' });
  }

  async function runStartReadingTest(startReadingTest, payload) {
    setStabilizing(true);
    let result;
    let poolFailureShown = false;
    try {
      result = await requestResult(() => startReadingTest(payload), 'start test');
      if (payload.sourceMode === 'pool' && result?.ok === false && result.poolUnavailable === true && isModalOpen()) {
        poolAvailability = 'unavailable';
        showBundledEntries = null;
        poolFailureShown = true;
      }
    } finally {
      setStabilizing(false);
    }
    if (result?.ok === true) {
      closeModal();
    } else if (!poolFailureShown) {
      reportEntryFailure(result, 'renderer.reading_test.alerts.start_failed');
    }
  }

  async function handleStart() {
    if (!isModalOpen() || !stateSubscriptionEstablished || !noticeSubscriptionEstablished) return;
    if (stabilizing || isSessionActive() || poolAvailability !== 'available' || filterState.eligibleCount < 1) return;

    const startReadingTest = readElectronMethod('startReadingTest');
    if (!startReadingTest) {
      reportUnavailable('startReadingTest');
      return;
    }
    if (currentTextAvailable && !window.Notify.confirm('renderer.reading_test.entry.start_random_confirm')) return;

    await runStartReadingTest(startReadingTest, { sourceMode: 'pool', selection });
  }

  async function handleStartCurrentText() {
    if (!isModalOpen() || !stateSubscriptionEstablished || !noticeSubscriptionEstablished) return;
    if (stabilizing || isSessionActive() || !currentTextAvailable) return;

    const startReadingTest = readElectronMethod('startReadingTest');
    if (!startReadingTest) {
      reportUnavailable('startReadingTest');
      return;
    }

    await runStartReadingTest(startReadingTest, { sourceMode: 'current_text' });
  }

  // =============================================================================
  // UI listeners and bridge subscriptions
  // =============================================================================
  function bindStaticListeners() {
    btnClose.addEventListener('click', closeModal);
    backdrop.addEventListener('click', closeModal);
    introToggle.addEventListener('click', () => {
      introExpanded = !introExpanded;
      renderIntroVisibility();
    });
    getMoreFilesLink.addEventListener('auxclick', (event) => { if (event.button === 1) event.preventDefault(); });
    getMoreFilesLink.addEventListener('click', handleOpenDriveFolder);
    importButton.addEventListener('click', () => {
      void handleImportFiles();
    });
    showBundledCheckbox.addEventListener('change', () => {
      void handleShowBundledEntriesChanged();
    });
    resetButton.addEventListener('click', () => {
      void handleResetPool();
    });
    btnStart.addEventListener('click', () => {
      void handleStart();
    });
    btnStartCurrentText.addEventListener('click', () => {
      void handleStartCurrentText();
    });
    window.addEventListener('keydown', (event) => {
      if (!isModalOpen()) return;
      if (!window.Notify.claimModalEscape(event, modal)) return;
      closeModal();
    });
  }

  function handleReadingTestNotice(notice) {
    if (!isPayloadObject(notice) || typeof notice.key !== 'string' || notice.key.length < 1) {
      log.warn(
        'Reading-test notice payload invalid (ignored):',
        notice
      );
      return;
    }
    const type = typeof notice.type === 'string' ? notice.type : 'info';
    const params = isPayloadObject(notice.params) ? notice.params : {};
    if (type === 'info') {
      window.Notify.toast(notice.key, { duration: notice.duration === 'short' ? 'short' : 'long', params });
      return;
    }
    window.Notify.alert(notice.key, params);
  }

  function installIpcSubscriptions() {
    const onStateChanged = readElectronMethod('onReadingTestStateChanged');
    if (onStateChanged) {
      try {
        onStateChanged((nextState) => {
          if (!isPayloadObject(nextState) || typeof nextState.active !== 'boolean') {
            log.warn('Reading-test state-changed payload invalid; session state unchanged.', nextState);
            return;
          }
          if (nextState.active) stateChangeObservedActive = true;
          if (stateSubscriptionFailed && !nextState.active) return;
          sessionActive = nextState.active;
          if (sessionActive && isModalOpen()) {
            closeModal();
            return;
          }
          if (translationsEstablished) {
            render();
          }
          syncLockState();
        });
        stateSubscriptionEstablished = true;
      } catch (error) {
        log.warn(
          'onReadingTestStateChanged registration failed; reading speed test disabled.',
          error
        );
      }
    } else {
      log.warn(
        'onReadingTestStateChanged unavailable; reading speed test disabled.'
      );
    }

    stateSubscriptionFailed = !stateSubscriptionEstablished;

    const onNotice = readElectronMethod('onReadingTestNotice');
    if (onNotice) {
      try {
        onNotice((notice) => {
          try {
            handleReadingTestNotice(notice);
          } catch (error) {
            log.error('Reading-test notice handler failed:', error);
          }
        });
        noticeSubscriptionEstablished = true;
      } catch (error) {
        log.warn(
          'onReadingTestNotice registration failed; reading speed test disabled.',
          error
        );
      }
    } else {
      log.warn(
        'onReadingTestNotice unavailable; reading speed test disabled.'
      );
    }
  }

  // =============================================================================
  // Public API
  // =============================================================================
  function configure({ onLockChange, getSettingsCache: nextGetSettingsCache, canOpenEntry: nextCanOpenEntry } = {}) {
    if (typeof nextCanOpenEntry !== 'function') {
      throw new Error('[reading-speed-test] configure requires canOpenEntry');
    }
    onInteractionStateChanged = typeof onLockChange === 'function' ? onLockChange : () => { };
    getSettingsCache = typeof nextGetSettingsCache === 'function' ? nextGetSettingsCache : () => ({});
    canOpenEntry = nextCanOpenEntry;

    if (!initialized) {
      initialized = true;
      bindStaticListeners();
      installIpcSubscriptions();
      void syncInitialSessionState();
    }

    // Main owns first translated presentation through its initial renderer-i18n transition. Configure may run before that state exists, so it only wires callbacks and accepts nonlocalized session state.
    syncLockState();
  }

  function applyTranslations() {
    render();
    translationsEstablished = true;
  }

  window.ReadingSpeedTestUi = {
    applyTranslations,
    configure,
    hasBlockingModalOpen: isModalOpen,
    isInteractionLocked: isUiInteractionLocked,
    isSessionActive,
    openEntryFlow,
  };
})();

// =============================================================================
// End of public/js/reading_speed_test.js
// =============================================================================
