// public/js/text_extraction_batch_flow.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Turn selected files into a mutable batch plan and hand it to the planning modal.
// - Validate the approved plan, run each unit through the canonical
//   prepare/execute/apply flow, and assemble its final report.
// - Reuse the current-text, snapshot, and processing-session contracts instead
//   of owning parallel state.
// - Keep automatic heavy-PDF splitting attached to its logical source input for
//   planning, execution, and reporting.

(() => {
  // =============================================================================
  // Imports / logger
  // =============================================================================

  if (typeof window.getLogger !== 'function') {
    throw new Error('[text-extraction-batch-flow] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('text-extraction-batch-flow');
  if (!window.RendererI18n || typeof window.RendererI18n.tRenderer !== 'function') {
    throw new Error('[text-extraction-batch-flow] RendererI18n.tRenderer unavailable; cannot continue');
  }
  const { tRenderer } = window.RendererI18n;
  const pdfPageSelectionHelper = window.TextExtractionPdfPageSelection || null;
  if (!pdfPageSelectionHelper
    || typeof pdfPageSelectionHelper.buildAllPagesSelection !== 'function'
    || typeof pdfPageSelectionHelper.canonicalizePageSelection !== 'function') {
    throw new Error('[text-extraction-batch-flow] TextExtractionPdfPageSelection dependencies unavailable; cannot continue');
  }
  const snapshotTagCatalog = window.SnapshotTagCatalog || null;
  if (!snapshotTagCatalog
    || !Array.isArray(snapshotTagCatalog.LANGUAGE_OPTIONS)
    || typeof snapshotTagCatalog.normalizeTags !== 'function'
    || typeof snapshotTagCatalog.resolveTagLabel !== 'function') {
    throw new Error('[text-extraction-batch-flow] SnapshotTagCatalog unavailable; cannot continue');
  }
  const { AppConstants } = window;
  if (!AppConstants || !Number.isInteger(AppConstants.BATCH_UNIT_NAME_MAX)
    || AppConstants.BATCH_UNIT_NAME_MAX < 1) {
    throw new Error('[text-extraction-batch-flow] BATCH_UNIT_NAME_MAX unavailable; cannot continue');
  }

  // =============================================================================
  // Constants / config
  // =============================================================================

  const DEFAULT_FAILURE_POLICY = 'finish_unit_after_last_success';
  const ROUTE_NATIVE = 'native';
  const ROUTE_OCR = 'ocr';
  const GROUP_NEW_SENTINEL = '__new__';
  const { BATCH_UNIT_NAME_MAX } = AppConstants;
  const LTR_ISOLATE = '\u2066';
  const POP_DIRECTIONAL_ISOLATE = '\u2069';

  // =============================================================================
  // Shared state
  // =============================================================================

  let deps = null;
  let nextInputId = 1;
  let nextUnitId = 1;

  // =============================================================================
  // Dependency helpers
  // =============================================================================

  function configure(nextDeps = {}) {
    deps = {
      applyTextViaCanonicalPath: null,
      getOptionalElectronMethod: null,
      getOcrLanguage: null,
      getSettingsCache: null,
      guardUserAction: null,
      hasBlockingModalOpen: null,
      hasCurrentTextSubscription: null,
      isCurrentTextExtractionOperation: null,
      isTerminationAttempt: () => false,
      isTerminationAdmitted: () => false,
      ocrActivationRecovery: null,
      requestPreparedImport: null,
      syncMainInteractionLockUi: null,
      textExtractionStatusUi: null,
      ...nextDeps,
    };
  }

  function requireDeps() {
    if (!deps) {
      throw new Error('[text-extraction-batch-flow] configure() must run before batch usage');
    }
    return deps;
  }

  function isTerminationAttempt() {
    return requireDeps().isTerminationAttempt();
  }

  function isTerminationAdmitted() {
    return requireDeps().isTerminationAdmitted();
  }

  function getOptionalElectronMethod(methodName, options) {
    const { getOptionalElectronMethod: getter } = requireDeps();
    if (typeof getter !== 'function') {
      throw new Error('[text-extraction-batch-flow] getOptionalElectronMethod dependency missing');
    }
    return getter(methodName, options);
  }

  function getStatusUi() {
    const { textExtractionStatusUi } = requireDeps();
    if (!textExtractionStatusUi
      || typeof textExtractionStatusUi.endAbortFinalization !== 'function'
      || typeof textExtractionStatusUi.beginPrepare !== 'function'
      || typeof textExtractionStatusUi.endPrepare !== 'function'
      || typeof textExtractionStatusUi.isAbortFinalizationActive !== 'function'
      || typeof textExtractionStatusUi.setPendingExecutionContext !== 'function'
      || typeof textExtractionStatusUi.clearPendingExecutionContext !== 'function') {
      throw new Error('[text-extraction-batch-flow] textExtractionStatusUi dependency incomplete');
    }
    return textExtractionStatusUi;
  }

  function syncMainInteractionLockUi() {
    const { syncMainInteractionLockUi: syncUi } = requireDeps();
    if (typeof syncUi !== 'function') {
      log.warn('syncMainInteractionLockUi failed (ignored): dependency unavailable; main interaction lock UI sync skipped.');
      return;
    }
    syncUi();
  }

  function hasCurrentTextExtractionOperation(operation, { source, actionId }) {
    const { isCurrentTextExtractionOperation: predicate } = requireDeps();
    if (typeof predicate !== 'function') {
      log.error('isCurrentTextExtractionOperation dependency missing; batch continuation blocked.');
      return false;
    }
    try {
      if (predicate(operation) === true) {
        return true;
      }
    } catch (error) {
      log.error('isCurrentTextExtractionOperation dependency failed; batch continuation blocked:', error);
      return false;
    }
    log.warn('Batch continuation ignored because its text extraction operation is not active:', {
      actionId,
      source,
    });
    return false;
  }

  // =============================================================================
  // Input and planner model helpers
  // =============================================================================

  function normalizeFilePath(rawValue) {
    return typeof rawValue === 'string' ? rawValue.trim() : '';
  }

  function normalizeNonEmptyString(rawValue) {
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';
    return value || '';
  }

  function normalizeRoute(rawValue) {
    const value = normalizeNonEmptyString(rawValue).toLowerCase();
    return value === ROUTE_NATIVE || value === ROUTE_OCR ? value : '';
  }

  function normalizeRouteList(rawRoutes) {
    return Array.isArray(rawRoutes)
      ? rawRoutes.map((value) => normalizeRoute(value)).filter(Boolean)
      : [];
  }

  function constrainFileName(rawValue) {
    const value = normalizeNonEmptyString(rawValue);
    if (!value) return '';
    const segments = value.split(/[\\/]+/).filter(Boolean);
    return segments.length ? segments[segments.length - 1] : value;
  }

  function cloneTags(tags) {
    const normalizedTags = snapshotTagCatalog.normalizeTags(tags);
    if (!normalizedTags) {
      throw new Error('[text-extraction-batch-flow] unit tags must use the canonical snapshot structure');
    }
    return normalizedTags;
  }

  function cloneSelection(selection) {
    if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return null;
    return { ...selection };
  }

  function cloneArtifactPolicy(policy) {
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) return null;
    return { ...policy };
  }

  function deepClone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function makeInputId() {
    const inputId = `batch-input-${nextInputId}`;
    nextInputId += 1;
    return inputId;
  }

  function makeGroupKey() {
    const groupKey = `batch-unit-${nextUnitId}`;
    nextUnitId += 1;
    return groupKey;
  }

  function getSnapshotTagPreferences() {
    const { getSettingsCache } = requireDeps();
    if (typeof getSettingsCache !== 'function') {
      return snapshotTagCatalog.createEmptySnapshotTagPreferences
        ? snapshotTagCatalog.createEmptySnapshotTagPreferences()
        : {};
    }
    const settingsSnapshot = getSettingsCache();
    return settingsSnapshot && typeof settingsSnapshot === 'object'
      ? (settingsSnapshot.snapshotTags || {})
      : {};
  }

  function formatTagsSummary(tags) {
    const safeTags = cloneTags(tags);
    if (!Object.keys(safeTags).length) return tRenderer('renderer.text_extraction.batch_plan.tags_none');
    const snapshotTagPreferences = getSnapshotTagPreferences();
    const parts = [];
    ['language', 'type', 'difficulty'].forEach((category) => {
      const values = safeTags[category];
      if (!values || !values.length) return;
      const labels = values.map((value) => snapshotTagCatalog.resolveTagLabel(
        category,
        value,
        snapshotTagPreferences,
        { getDefaultLabel: (option) => tRenderer(option.labelKey) }
      ));
      parts.push(`${tRenderer(`renderer.snapshots.labels.${category}`)}: ${labels.join(', ')}`);
    });
    return parts.length
      ? parts.join(' · ')
      : tRenderer('renderer.text_extraction.batch_plan.tags_none');
  }

  function getInputAlertCode(input) {
    if (input.prepareOk === false) return input.prepareCode || 'prepare_ipc_failed';
    if (input.prepareFailed === true) {
      return input.prepareErrorCode || 'prepare_failed';
    }
    return '';
  }

  function getFailureDescriptionKey(code, { stage, route = '', ocrSetup = false }) {
    const normalized = typeof code === 'string' ? code.trim().toLowerCase() : '';
    if (stage === 'application' && (normalized === 'payload_too_large' || normalized === 'text_limit')) {
      return '';
    }
    const specific = {
      unsupported_format: 'unsupported_format',
      unreadable_or_corrupt: 'unreadable_or_corrupt',
      native_encrypted_or_password_protected: 'protected_pdf',
      pdf_page_count_unavailable: 'page_count_unavailable',
      pdf_page_selection_invalid: 'page_selection_invalid',
      pdf_subset_creation_failed: 'pdf_generation_failed',
      ocr_activation_required: 'ocr_activation_required',
      credentials_missing: 'credentials_missing',
      credentials_invalid: 'credentials_invalid',
      ocr_token_state_invalid: 'ocr_token_state_invalid',
      connectivity_failed: 'ocr_communication_failed',
      quota_or_rate_limited: 'ocr_usage_restricted',
      provider_api_disabled: 'ocr_unavailable',
      auth_failed: 'ocr_unavailable',
      ocr_unavailable: 'ocr_unavailable',
      route_choice_required: 'route_unresolved',
      route_resolution_failed: 'route_unresolved',
      ocr_image_upload_too_large: 'ocr_image_too_large',
      ocr_input_too_large: 'ocr_pdf_too_large',
    };
    let category;
    if (stage === 'application') category = 'application_error';
    else if (Object.hasOwn(specific, normalized)) category = specific[normalized];
    else if (stage === 'preparation') category = ocrSetup ? 'ocr_unavailable' : 'preparation_error';
    else if (normalized === 'prepared_id_invalid' || normalized === 'fingerprint_mismatch') {
      category = 'prepared_request_invalid';
    } else if (stage === 'mechanism' || normalized === 'heavy_split_plan_invalid') category = 'execution_error';
    else if (route === 'native') category = 'native_execution_error';
    else if (route === 'ocr') category = 'ocr_execution_error';
    else category = 'execution_error';
    return `renderer.text_extraction.failure_descriptions.${category}`;
  }

  function getPreparationFailureDescriptionKey(code, preparation) {
    const metadata = preparation && preparation.routeMetadata;
    const ocrSetup = !!(preparation && preparation.executionKind === 'google_drive'
      && metadata && metadata.ocrSetupState && metadata.ocrSetupState !== 'ready');
    return getFailureDescriptionKey((ocrSetup && metadata.ocrSetupCode) || code, {
      stage: 'preparation',
      ocrSetup,
    });
  }

  function isInputRemoved(input) {
    return !!(input && input.removed === true);
  }

  function isInputExecutable(input) {
    return !!(input && input.prepareReady === true);
  }

  function isPdfInput(input) {
    return !!(input && input.fileKind === 'pdf');
  }

  function isHeavySplitActive(input) {
    return !!(
      input
      && isInputExecutable(input)
      && isPdfInput(input)
      && input.heavySplitEligible === true
      && input.activeRoute === ROUTE_OCR
    );
  }

  function canEditPages(input) {
    return !!(input && isPdfInput(input) && !isHeavySplitActive(input));
  }

  function getPdfTotalPages(input) {
    const totalPages = input && input.pdfPageSelection && Number.isInteger(Number(input.pdfPageSelection.totalPages))
      && Number(input.pdfPageSelection.totalPages) > 0
      ? Number(input.pdfPageSelection.totalPages)
      : 1;
    return totalPages;
  }

  function canToggleGeneratedPdfPolicy(input) {
    if (!input || !input.generatedPdfArtifactPolicy || !isPdfInput(input)) {
      return false;
    }
    if (isHeavySplitActive(input)) {
      return true;
    }
    return !!(
      input.pdfPageSelection
      && input.pdfPageSelection.mode === 'range'
    );
  }

  function getInputDefaultRoute(preparation) {
    if (!preparation || preparation.ok !== true) return '';
    const chosenRoute = normalizeRoute(preparation.routeMetadata && preparation.routeMetadata.chosenRoute);
    if (chosenRoute) return chosenRoute;
    const routeOptions = normalizeRouteList(preparation.routeChoiceOptions);
    if (routeOptions.includes(ROUTE_NATIVE) && routeOptions.includes(ROUTE_OCR)) {
      return ROUTE_OCR;
    }
    if (routeOptions.length === 1) return routeOptions[0];
    const availableRoutes = normalizeRouteList(
      preparation.routeMetadata && preparation.routeMetadata.availableRoutes
    );
    if (availableRoutes.includes(ROUTE_NATIVE) && availableRoutes.includes(ROUTE_OCR)) {
      return ROUTE_OCR;
    }
    if (availableRoutes.length === 1) return availableRoutes[0];
    return '';
  }

  function formatUnitDisplayLabel(unitIndex) {
    return tRenderer('renderer.text_extraction.batch_plan.unit_label')
      .replace('{index}', String(unitIndex + 1));
  }

  function formatUnitOptionLabel(unitIndex, customName) {
    const displayLabel = formatUnitDisplayLabel(unitIndex);
    const safeCustomName = normalizeNonEmptyString(customName);
    if (!safeCustomName) {
      return displayLabel;
    }
    return `${displayLabel} - ${safeCustomName}`;
  }

  function formatSyntheticUnitTitle(unitIndex) {
    return `unit_${unitIndex + 1}`;
  }

  function removeFinalExtensionSegment(rawValue) {
    const value = normalizeNonEmptyString(rawValue);
    if (!value) return '';
    const lastDotIndex = value.lastIndexOf('.');
    if (lastDotIndex <= 0) {
      return value;
    }
    return value.slice(0, lastDotIndex);
  }

  function deriveVisibleUnitTitle({ customName, unitIndex }) {
    if (customName) {
      return customName;
    }
    return formatSyntheticUnitTitle(unitIndex);
  }

  function deriveUnitSnapshotFileBaseSource({ customName, inputs, unitIndex }) {
    if (customName) {
      return customName;
    }
    if (Array.isArray(inputs) && inputs.length === 1 && inputs[0]) {
      return removeFinalExtensionSegment(inputs[0].fileName);
    }
    return formatSyntheticUnitTitle(unitIndex);
  }

  function buildInputModel({ filePath, preparation, inputId = makeInputId() }) {
    const safePreparation = preparation && typeof preparation === 'object' ? preparation : null;
    const fileInfo = safePreparation && safePreparation.fileInfo && typeof safePreparation.fileInfo === 'object'
      ? safePreparation.fileInfo
      : {};
    const routeMetadata = safePreparation && safePreparation.routeMetadata && typeof safePreparation.routeMetadata === 'object'
      ? safePreparation.routeMetadata
      : {};
    const pdfPageSelection = cloneSelection(safePreparation && safePreparation.pdfPageSelection)
      || (isPdfInput({
        fileKind: routeMetadata.fileKind || fileInfo.sourceFileKind,
      })
        ? pdfPageSelectionHelper.buildAllPagesSelection(routeMetadata.pdfTotalPages || 1)
        : null);
    const generatedPdfArtifactPolicy = cloneArtifactPolicy(safePreparation && safePreparation.generatedPdfArtifactPolicy)
      || (isPdfInput({
        fileKind: routeMetadata.fileKind || fileInfo.sourceFileKind,
      })
        ? { mode: 'delete' }
        : null);
    const heavySplitPreview = routeMetadata.heavySplitPreview
      && typeof routeMetadata.heavySplitPreview === 'object'
      && Array.isArray(routeMetadata.heavySplitPreview.generatedInputs)
        ? deepClone(routeMetadata.heavySplitPreview.generatedInputs)
        : [];

    return {
      inputId,
      filePath: normalizeFilePath(filePath),
      fileName: constrainFileName(fileInfo.fileName || filePath),
      fileKind: normalizeNonEmptyString(routeMetadata.fileKind || fileInfo.sourceFileKind),
      prepareReady: !!(safePreparation && safePreparation.prepareReady === true),
      prepareFailed: !!(safePreparation && safePreparation.prepareFailed === true),
      prepareOk: !!(safePreparation && safePreparation.ok === true),
      prepareCode: normalizeNonEmptyString(safePreparation && safePreparation.code),
      prepareErrorCode: normalizeNonEmptyString(safePreparation && safePreparation.error && safePreparation.error.code),
      preparation: safePreparation,
      routeOptions: Array.isArray(safePreparation && safePreparation.routeChoiceOptions)
        ? normalizeRouteList(safePreparation.routeChoiceOptions)
        : normalizeRouteList(routeMetadata.availableRoutes),
      activeRoute: getInputDefaultRoute(safePreparation),
      pdfPageSelection,
      generatedPdfArtifactPolicy,
      heavySplitEligible: routeMetadata.heavySplitEligible === true,
      heavySplitPreview,
      removed: false,
      groupKey: null,
    };
  }

  // =============================================================================
  // Planner state and plan mutations
  // =============================================================================

  function syncUnitMetadata(state) {
    const visibleUnitKeys = [];
    state.inputs.forEach((input) => {
      if (isInputRemoved(input)) return;
      const unitKey = input.groupKey;
      if (!unitKey) return;
      if (!visibleUnitKeys.includes(unitKey)) {
        visibleUnitKeys.push(unitKey);
      }
      if (!state.unitMetaByKey[unitKey]) {
        state.unitMetaByKey[unitKey] = {
          customName: '',
          tags: {},
        };
      }
    });

    const nextUnitOrder = [];
    state.unitOrder.forEach((unitKey) => {
      if (visibleUnitKeys.includes(unitKey) && !nextUnitOrder.includes(unitKey)) {
        nextUnitOrder.push(unitKey);
      }
    });
    visibleUnitKeys.forEach((unitKey) => {
      if (!nextUnitOrder.includes(unitKey)) {
        nextUnitOrder.push(unitKey);
      }
    });
    state.unitOrder = nextUnitOrder;

    Object.keys(state.unitMetaByKey).forEach((unitKey) => {
      if (!visibleUnitKeys.includes(unitKey)) {
        delete state.unitMetaByKey[unitKey];
      }
    });
  }

  function createPlannerState(inputs, {
    flowKind = 'batch',
    source = 'picker',
    selectionId,
  } = {}) {
    const state = {
      flowKind,
      source,
      selectionId,
      inputs: inputs.map((input) => ({ ...input })),
      unitMetaByKey: {},
      unitOrder: [],
      failurePolicy: DEFAULT_FAILURE_POLICY,
    };

    state.inputs.forEach((input) => {
      if (isInputRemoved(input)) return;
      input.groupKey = makeGroupKey();
    });
    syncUnitMetadata(state);
    return state;
  }

  function getActiveInputs(state) {
    return state.inputs.filter((input) => !isInputRemoved(input));
  }

  function inputNeedsOcrSetupRecovery(input) {
    const { ocrActivationRecovery } = requireDeps();
    return input.activeRoute === ROUTE_OCR && ocrActivationRecovery?.needsSetupRecovery({
      preparation: input.preparation,
      routePreference: input.activeRoute,
    }) === true;
  }

  function getPlannedOcrInputs(state) {
    return getActiveInputs(state).filter((input) => (
      input.activeRoute === ROUTE_OCR
      && (isInputExecutable(input) || inputNeedsOcrSetupRecovery(input))
    ));
  }

  function getVisibleUnits(state) {
    return state.unitOrder
      .map((unitKey, unitIndex) => {
        const unitInputs = state.inputs.filter((input) => !isInputRemoved(input) && input.groupKey === unitKey);
        if (!unitInputs.length) return null;
        const unitMeta = state.unitMetaByKey[unitKey] || {};
        const customName = normalizeNonEmptyString(unitMeta.customName);
        const title = deriveVisibleUnitTitle({
          customName,
          unitIndex,
        });
        return {
          unitKey,
          title,
          customName,
          snapshotFileBaseSource: deriveUnitSnapshotFileBaseSource({
            customName,
            inputs: unitInputs,
            unitIndex,
          }),
          displayLabel: formatUnitDisplayLabel(unitIndex),
          optionLabel: formatUnitOptionLabel(unitIndex, customName),
          tags: cloneTags(unitMeta.tags),
          inputs: unitInputs,
          canConfigureTags: state.unitOrder.length > 1,
        };
      })
      .filter(Boolean);
  }

  function isStartDisabled(state) {
    const inputs = getActiveInputs(state);
    return !inputs.some((input) => isInputExecutable(input) || inputNeedsOcrSetupRecovery(input))
      || inputs.some((input) => isInputExecutable(input) && !normalizeRoute(input.activeRoute));
  }

  function applyPresetAllTogether(state) {
    const activeInputs = getActiveInputs(state);
    if (!activeInputs.length) return;
    const nextGroupKey = makeGroupKey();
    state.unitMetaByKey[nextGroupKey] = {
      customName: '',
      tags: {},
    };
    activeInputs.forEach((input) => {
      input.groupKey = nextGroupKey;
    });
    syncUnitMetadata(state);
  }

  function applyPresetEachSeparately(state) {
    getActiveInputs(state).forEach((input) => {
      const groupKey = makeGroupKey();
      input.groupKey = groupKey;
      state.unitMetaByKey[groupKey] = {
        customName: '',
        tags: {},
      };
    });
    syncUnitMetadata(state);
  }

  function setInputRoute(state, inputId, nextRoute) {
    const input = state.inputs.find((candidate) => candidate.inputId === inputId);
    if (!input) return;
    const normalizedRoute = normalizeRoute(nextRoute);
    if (!normalizedRoute) return;
    const wasHeavy = isHeavySplitActive(input);
    input.activeRoute = normalizedRoute;
    const isHeavy = isHeavySplitActive(input);
    if (wasHeavy !== isHeavy && isPdfInput(input)) {
      input.pdfPageSelection = pdfPageSelectionHelper.buildAllPagesSelection(
        input.pdfPageSelection && input.pdfPageSelection.totalPages
          ? input.pdfPageSelection.totalPages
          : (input.preparation
            && input.preparation.routeMetadata
            && input.preparation.routeMetadata.pdfTotalPages)
      );
    }
    syncUnitMetadata(state);
  }

  function moveUnit(state, unitKey, direction) {
    const currentIndex = state.unitOrder.indexOf(unitKey);
    if (currentIndex < 0) return;
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= state.unitOrder.length) return;
    const nextOrder = [...state.unitOrder];
    nextOrder.splice(currentIndex, 1);
    nextOrder.splice(targetIndex, 0, unitKey);
    state.unitOrder = nextOrder;
  }

  function moveInputWithinUnit(state, inputId, direction) {
    const currentIndex = state.inputs.findIndex((candidate) => candidate.inputId === inputId);
    if (currentIndex < 0) return;
    const input = state.inputs[currentIndex];
    const unitKey = input.groupKey;
    const unitIndexes = state.inputs
      .map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => !isInputRemoved(candidate) && candidate.groupKey === unitKey);
    const unitPosition = unitIndexes.findIndex(({ candidate }) => candidate.inputId === inputId);
    if (unitPosition < 0) return;
    const swapWithPosition = direction === 'up' ? unitPosition - 1 : unitPosition + 1;
    if (swapWithPosition < 0 || swapWithPosition >= unitIndexes.length) return;
    const swapIndex = unitIndexes[swapWithPosition].index;
    const nextInputs = [...state.inputs];
    const temp = nextInputs[currentIndex];
    nextInputs[currentIndex] = nextInputs[swapIndex];
    nextInputs[swapIndex] = temp;
    state.inputs = nextInputs;
  }

  function removeInput(state, inputId) {
    const input = state.inputs.find((candidate) => candidate.inputId === inputId);
    if (!input) return;
    input.removed = true;
    syncUnitMetadata(state);
  }

  function assignInputGroup(state, inputId, groupKey) {
    const input = state.inputs.find((candidate) => candidate.inputId === inputId);
    if (!input) return;
    let nextGroupKey = groupKey;
    if (groupKey === GROUP_NEW_SENTINEL) {
      nextGroupKey = makeGroupKey();
      state.unitMetaByKey[nextGroupKey] = {
        customName: '',
        tags: {},
      };
    }
    input.groupKey = nextGroupKey;
    syncUnitMetadata(state);
  }

  function renameUnit(state, unitKey, name) {
    if (!state.unitMetaByKey[unitKey]) return;
    const normalizedName = normalizeNonEmptyString(name);
    state.unitMetaByKey[unitKey].customName = normalizedName.length > BATCH_UNIT_NAME_MAX
      ? normalizedName.slice(0, BATCH_UNIT_NAME_MAX)
      : normalizedName;
  }

  function setUnitTags(state, unitKey, tags) {
    if (!state.unitMetaByKey[unitKey]) return;
    state.unitMetaByKey[unitKey].tags = cloneTags(tags);
  }

  function setFailurePolicy(state, failurePolicy) {
    state.failurePolicy = failurePolicy === 'omit_failed_and_continue'
      ? 'omit_failed_and_continue'
      : DEFAULT_FAILURE_POLICY;
  }

  function setGeneratedPdfPolicy(state, inputId, keepGeneratedPdf) {
    const input = state.inputs.find((candidate) => candidate.inputId === inputId);
    if (!input || !input.generatedPdfArtifactPolicy) return;
    input.generatedPdfArtifactPolicy = {
      mode: keepGeneratedPdf === true ? 'keep' : 'delete',
    };
  }

  function setPdfPageSelection(state, inputId, nextPdfPageSelection) {
    const input = state.inputs.find((candidate) => candidate.inputId === inputId);
    if (!input || !canEditPages(input) || !nextPdfPageSelection) return;
    const totalPages = getPdfTotalPages(input);
    const canonicalSelection = pdfPageSelectionHelper.canonicalizePageSelection(nextPdfPageSelection, {
      totalPages,
    });
    if (!canonicalSelection) {
      return;
    }
    input.pdfPageSelection = canonicalSelection;
  }

  // =============================================================================
  // Planner view model and modal controller
  // =============================================================================

  function buildPlannerViewModel(state) {
    syncUnitMetadata(state);
    const units = getVisibleUnits(state);
    const unitOptions = units
      .map((unit) => ({
        unitKey: unit.unitKey,
        label: unit.optionLabel,
      }));
    return {
      flowKind: state.flowKind,
      failurePolicy: state.failurePolicy,
      startDisabled: isStartDisabled(state),
      unitCount: units.length,
      units: units.map((unit, unitIndex) => ({
        unitKey: unit.unitKey,
        title: unit.title,
        customName: unit.customName,
        displayLabel: unit.displayLabel,
        tagsSummary: formatTagsSummary(unit.tags),
        canConfigureTags: unit.canConfigureTags,
        canMoveUp: unitIndex > 0,
        canMoveDown: unitIndex < (units.length - 1),
        inputs: unit.inputs.map((input, inputIndex) => ({
          inputId: input.inputId,
          fileName: input.fileName,
          failureDescriptionKey: getInputAlertCode(input)
            ? getPreparationFailureDescriptionKey(getInputAlertCode(input), input.preparation)
            : '',
          activeRoute: normalizeRoute(input.activeRoute),
          routeOptions: [...input.routeOptions],
          pagesSummary: !canEditPages(input) && isPdfInput(input)
            ? tRenderer('renderer.text_extraction.batch_plan.pages_all')
            : '',
          canEditPages: canEditPages(input),
          pdfPageSelection: cloneSelection(input.pdfPageSelection),
          pdfTotalPages: getPdfTotalPages(input),
          canToggleKeep: canToggleGeneratedPdfPolicy(input),
          keepGeneratedPdf: !!(input.generatedPdfArtifactPolicy && input.generatedPdfArtifactPolicy.mode === 'keep'),
          groupKey: input.groupKey,
          canMoveUp: inputIndex > 0,
          canMoveDown: inputIndex < (unit.inputs.length - 1),
          groupOptions: unitOptions,
          heavySplitActive: isHeavySplitActive(input),
          generatedInputsPreview: isHeavySplitActive(input)
            ? deepClone(input.heavySplitPreview)
            : [],
        })),
      })),
    };
  }

  function buildPlannerController(initialState) {
    const state = initialState;
    return {
      getViewModel() {
        return buildPlannerViewModel(state);
      },
      getFinalState() {
        syncUnitMetadata(state);
        return deepClone(state);
      },
      async validateStart(canContinue = () => true, recoveryOptions) {
        syncUnitMetadata(state);
        return validateBatchStart(state, canContinue, recoveryOptions);
      },
      applyAction(action = {}) {
        const type = normalizeNonEmptyString(action.type);
        if (type === 'apply_preset_all') {
          applyPresetAllTogether(state);
        } else if (type === 'apply_preset_separate') {
          applyPresetEachSeparately(state);
        } else if (type === 'set_failure_policy') {
          setFailurePolicy(state, action.failurePolicy);
        } else if (type === 'set_input_route') {
          setInputRoute(state, action.inputId, action.route);
        } else if (type === 'move_unit') {
          moveUnit(state, action.unitKey, action.direction);
        } else if (type === 'move_input') {
          moveInputWithinUnit(state, action.inputId, action.direction);
        } else if (type === 'remove_input') {
          removeInput(state, action.inputId);
        } else if (type === 'assign_input_group') {
          assignInputGroup(state, action.inputId, action.groupKey);
        } else if (type === 'rename_unit') {
          renameUnit(state, action.unitKey, action.name);
        } else if (type === 'set_generated_pdf_policy') {
          setGeneratedPdfPolicy(state, action.inputId, action.keepGeneratedPdf);
        } else if (type === 'set_pdf_page_selection') {
          setPdfPageSelection(state, action.inputId, action.pdfPageSelection);
        }
      },
      async editUnitTags(unitKey, canContinue = () => true) {
        const currentTags = state.unitMetaByKey[unitKey] ? state.unitMetaByKey[unitKey].tags : {};
        let nextTags = null;
        try {
          nextTags = await window.Notify.promptSnapshotTags({
            cancelOnExtractionTermination: true,
            canPresent: canContinue,
            initialTags: currentTags,
            copy: {
              titleKey: 'renderer.text_extraction.batch_plan.tags_modal.title',
              messageKey: 'renderer.text_extraction.batch_plan.tags_modal.message',
              confirmKey: 'renderer.text_extraction.batch_plan.tags_modal.confirm_button',
              cancelKey: 'renderer.snapshots.buttons.cancel',
              closeAriaKey: 'renderer.text_extraction.batch_plan.tags_modal.close_aria',
            },
          });
        } catch (error) {
          log.error('Batch unit tags dialog failed:', error);
          if (canContinue() && !isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.batch_tags_error');
          return;
        }
        if (!nextTags || !canContinue()) return;
        setUnitTags(state, unitKey, nextTags.tags);
      },
    };
  }

  // =============================================================================
  // Batch planning and start validation
  // =============================================================================

  async function preparePlanInputs(files, selectionId, canContinue = () => !isTerminationAdmitted()) {
    const {
      getOcrLanguage,
      requestPreparedImport,
    } = requireDeps();
    const prepareTextExtractionSelectedFile = getOptionalElectronMethod('prepareTextExtractionSelectedFile', {
      unavailableMessage: 'prepareTextExtractionSelectedFile unavailable; batch planning cannot continue.',
    });
    if (!prepareTextExtractionSelectedFile) {
      return null;
    }
    if (typeof requestPreparedImport !== 'function') {
      throw new Error('[text-extraction-batch-flow] requestPreparedImport dependency missing');
    }
    const hasOcrLanguageGetter = typeof getOcrLanguage === 'function';
    if (!hasOcrLanguageGetter) {
      log.warn('getOcrLanguage dependency unavailable; using empty OCR language fallback.');
    }

    const inputs = [];
    for (const { filePath, inputId } of files) {
      if (!canContinue()) return null;
      let preparationRun = null;
      try {
        preparationRun = await requestPreparedImport({
          prepareTextExtractionSelectedFile,
          preparationRequest: {
            selectionId,
            filePath,
            ocrLanguage: hasOcrLanguageGetter ? (getOcrLanguage() || '') : '',
            planningMode: 'batch',
            pdfPageSelection: null,
            generatedPdfArtifactPolicy: null,
          },
        });
      } catch (error) {
        log.error('Batch planning input preparation failed unexpectedly:', error);
        return null;
      }
      if (!canContinue() || preparationRun?.stale === true) return null;
      const preparation = preparationRun ? preparationRun.preparation : null;
      inputs.push(buildInputModel({
        filePath,
        preparation,
        inputId,
      }));
    }
    return inputs;
  }

  function resolvePreconditionFailure(preconditions) {
    if (!preconditions || preconditions.ok !== true || typeof preconditions.canStart !== 'boolean') {
      log.error('Batch precondition check failed:', preconditions);
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return true;
    }
    if (!preconditions.canStart) {
      if (!isTerminationAttempt()) window.Notify.toast(
        preconditions.guidanceKey || 'renderer.text_extraction.alerts.precondition_blocked',
        { duration: 'long' },
      );
      return true;
    }
    return false;
  }

  function mapBatchOcrBlockedAlertKey(availabilityResult) {
    const code = availabilityResult && typeof availabilityResult.code === 'string'
      ? availabilityResult.code
      : '';
    if (code === 'ocr_activation_required') {
      return 'renderer.text_extraction.alerts.ocr.batch_ocr.activation_required';
    }
    if (code === 'credentials_missing') return 'renderer.text_extraction.alerts.ocr.batch_ocr.credentials_missing';
    if (code === 'credentials_invalid') return 'renderer.text_extraction.alerts.ocr.batch_ocr.credentials_invalid';
    if (code === 'ocr_token_state_invalid') {
      return 'renderer.text_extraction.alerts.ocr.batch_ocr.token_state_invalid';
    }
    if (code === 'connectivity_failed') {
      return 'renderer.text_extraction.alerts.ocr.batch_ocr.connectivity_failed';
    }
    if (code === 'quota_or_rate_limited') {
      return 'renderer.text_extraction.alerts.ocr.batch_ocr.quota_or_rate_limited';
    }
    return 'renderer.text_extraction.alerts.ocr.batch_ocr.unavailable';
  }

  function reconcileOcrPreparation(input, refreshed) {
    refreshed.groupKey = input.groupKey;
    if (refreshed.routeOptions.includes(input.activeRoute)) {
      refreshed.activeRoute = input.activeRoute;
    }
    if (input.pdfPageSelection && canEditPages(refreshed)) {
      const selection = pdfPageSelectionHelper.canonicalizePageSelection(input.pdfPageSelection, {
        totalPages: getPdfTotalPages(refreshed),
      });
      if (selection) refreshed.pdfPageSelection = selection;
    }
    if (input.generatedPdfArtifactPolicy && refreshed.generatedPdfArtifactPolicy) {
      refreshed.generatedPdfArtifactPolicy = input.generatedPdfArtifactPolicy;
    }
    return refreshed;
  }

  async function refreshOcrPreparations(state, inputs, canContinue, onPlanRefreshed) {
    const refreshedInputs = await preparePlanInputs(inputs, state.selectionId, canContinue);
    if (!canContinue()) return false;
    if (!refreshedInputs) {
      window.Notify.alert('renderer.text_extraction.alerts.prepare_error');
      return false;
    }

    const resetPageSelectionDraftIds = [];
    let needsReview = false;
    const refreshedById = new Map();
    for (const [index, input] of inputs.entries()) {
      const refreshed = reconcileOcrPreparation(input, refreshedInputs[index]);
      refreshedById.set(input.inputId, refreshed);
      const changedPages = JSON.stringify(input.pdfPageSelection) !== JSON.stringify(refreshed.pdfPageSelection);
      if (changedPages) resetPageSelectionDraftIds.push(input.inputId);
      const wasHeavy = isHeavySplitActive(input);
      const isHeavy = isHeavySplitActive(refreshed);
      // Single-route controls display the selected route even when prepare supplies no choice array.
      const previousChoices = input.routeOptions.length > 1 ? input.routeOptions.join(',') : '';
      const refreshedChoices = refreshed.routeOptions.length > 1 ? refreshed.routeOptions.join(',') : '';
      needsReview ||= !isInputExecutable(refreshed)
        || changedPages
        || input.fileName !== refreshed.fileName
        || input.fileKind !== refreshed.fileKind
        || input.activeRoute !== refreshed.activeRoute
        || previousChoices !== refreshedChoices
        || wasHeavy !== isHeavy
        || (isHeavy && JSON.stringify(input.heavySplitPreview) !== JSON.stringify(refreshed.heavySplitPreview));
    }
    state.inputs = state.inputs.map((input) => refreshedById.get(input.inputId) || input);
    onPlanRefreshed(resetPageSelectionDraftIds);
    if (needsReview) {
      window.Notify.toast('renderer.text_extraction.alerts.ocr.batch_ocr.review_plan', { duration: 'long' });
    }
    return !needsReview;
  }

  function reportBatchOcrUnavailable(availability, inputCount, canContinue) {
    log.warn('Batch OCR start blocked because OCR is unavailable for the final plan:', {
      ocrInputCount: inputCount,
      code: availability?.code || '',
      state: availability?.state || '',
    });
    if (!canContinue()) return;
    if (availability?.ok !== true || availability.available !== false) {
      window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return;
    }
    const key = mapBatchOcrBlockedAlertKey(availability);
    if (key === 'renderer.text_extraction.alerts.ocr.batch_ocr.unavailable') window.Notify.alert(key);
    else window.Notify.toast(key, { duration: 'long' });
  }

  async function readOcrAvailability(checkAvailability) {
    try {
      return await checkAvailability();
    } catch (error) {
      log.error('Batch OCR availability check failed unexpectedly:', error);
      return null;
    }
  }

  async function validateBatchOcr(state, plannedOcrInputs, canContinue, { runOcrRecovery, onPlanRefreshed } = {}) {
    const checkTextExtractionOcrAvailability = getOptionalElectronMethod('checkTextExtractionOcrAvailability', {
      unavailableMessage: 'checkTextExtractionOcrAvailability unavailable; batch OCR start check cannot continue.',
    });
    if (!checkTextExtractionOcrAvailability) {
      if (canContinue()) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return false;
    }

    const availability = await readOcrAvailability(checkTextExtractionOcrAvailability);
    const available = availability?.ok === true && availability.available === true;
    const { ocrActivationRecovery } = requireDeps();
    if (!available && (!canContinue() || !ocrActivationRecovery?.needsSetupRecovery({ availability }))) {
      reportBatchOcrUnavailable(availability, plannedOcrInputs.length, canContinue);
      return false;
    }
    if (!canContinue()) return false;

    // A live availability check can already be ready while some rows still carry a setup failure.
    const inputsToRefresh = available ? plannedOcrInputs.filter(inputNeedsOcrSetupRecovery) : plannedOcrInputs;
    if (!inputsToRefresh.length) return true;

    return runOcrRecovery(async (canPresentDisclosure) => {
      if (!canContinue()) return false;
      if (!available) {
        const activation = await ocrActivationRecovery.activateForRecovery({
          canContinue: canPresentDisclosure,
          successKey: 'renderer.text_extraction.alerts.ocr.enable_success',
        });
        if (!activation.activated) {
          if (!activation.handled) reportBatchOcrUnavailable(availability, plannedOcrInputs.length, canContinue);
          return false;
        }
      }
      if (!canContinue() || !(await refreshOcrPreparations(state, inputsToRefresh, canContinue, onPlanRefreshed))
        || !canContinue()) return false;

      // OCR availability is checked for the final plan, after any reinspection.
      const refreshedAvailability = await readOcrAvailability(checkTextExtractionOcrAvailability);
      if (refreshedAvailability?.ok === true && refreshedAvailability.available === true) return canContinue();
      reportBatchOcrUnavailable(refreshedAvailability, plannedOcrInputs.length, canContinue);
      return false;
    });
  }

  async function validateBatchStart(state, canContinue, recoveryOptions) {
    const isCurrent = () => canContinue() && !isTerminationAttempt();
    if (!isCurrent() || isStartDisabled(state)) return false;
    const plannedOcrInputs = getPlannedOcrInputs(state);
    if (plannedOcrInputs.length
      && (!(await validateBatchOcr(state, plannedOcrInputs, isCurrent, recoveryOptions)) || !isCurrent())) {
      return false;
    }

    const getCurrentText = getOptionalElectronMethod('getCurrentText', {
      unavailableMessage: 'getCurrentText unavailable; batch overwrite confirmation check cannot continue.',
    });
    if (!getCurrentText) {
      if (canContinue() && !isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return false;
    }

    let currentText = '';
    try {
      currentText = String(await getCurrentText() || '');
    } catch (error) {
      log.error('Batch current-text check failed unexpectedly:', error);
      if (canContinue() && !isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return false;
    }

    if (!canContinue() || isTerminationAttempt()) return false;
    if (currentText.trim().length < 1) {
      return true;
    }
    return window.Notify.confirm('renderer.text_extraction.alerts.overwrite_confirm');
  }

  // =============================================================================
  // Execution results and final report helpers
  // =============================================================================

  function mapPreparedIdInvalidReason(execution) {
    if (!execution || execution.code !== 'PREPARED_ID_INVALID') {
      return 'prepared_id_invalid';
    }
    if (execution.invalidReason === 'fingerprint_mismatch') {
      return 'fingerprint_mismatch';
    }
    return 'prepared_id_invalid';
  }

  async function applyExecutionText(mode, textToApply) {
    const {
      applyTextViaCanonicalPath,
      hasCurrentTextSubscription,
    } = requireDeps();
    if (typeof applyTextViaCanonicalPath !== 'function') {
      log.error('Batch text apply blocked: applyTextViaCanonicalPath dependency unavailable.');
      return { ok: false, code: 'apply_unavailable' };
    }
    if (typeof hasCurrentTextSubscription !== 'function' || !hasCurrentTextSubscription()) {
      log.error('Batch text apply blocked: current-text-updated subscription unavailable.');
      return { ok: false, code: 'apply_unavailable' };
    }
    try {
      return await applyTextViaCanonicalPath({
        mode,
        textToApply,
        repeatCount: 1,
      });
    } catch (error) {
      log.error('Batch text apply failed unexpectedly:', error);
      return { ok: false, code: 'apply_failed' };
    }
  }

  function buildUnitSnapshotSourceComment(inputs) {
    if (!Array.isArray(inputs)) return '';
    return inputs
      .map((input) => normalizeNonEmptyString(input && input.fileName))
      .filter(Boolean)
      .join(', ');
  }

  async function autoSaveUnitSnapshot(fileBaseSource, tags, name, sourceComment) {
    const saveCurrentTextSnapshot = getOptionalElectronMethod('saveCurrentTextSnapshot', {
      unavailableMessage: 'saveCurrentTextSnapshot failed (ignored): method unavailable; batch snapshot auto-save skipped.',
    });
    if (!saveCurrentTextSnapshot) {
      return { ok: false, code: 'WRITE_FAILED' };
    }
    try {
      const payload = {
        nonInteractive: true,
        autoFileBaseName: fileBaseSource,
        tags: cloneTags(tags),
        includeCount: true,
        includeReading: false,
      };
      if (name) payload.name = name;
      if (sourceComment) payload.sourceComment = sourceComment;
      return await saveCurrentTextSnapshot(payload);
    } catch (error) {
      log.warn('saveCurrentTextSnapshot failed (ignored):', error);
      return { ok: false, code: 'WRITE_FAILED' };
    }
  }

  function formatSnapshotResultText(key, replacements = {}) {
    let text = tRenderer(key);
    Object.keys(replacements).forEach((name) => {
      text = text.replace(`{${name}}`, String(replacements[name]));
    });
    return text;
  }

  function buildUnitResultLine(unitSnapshotResult) {
    if (!unitSnapshotResult || unitSnapshotResult.required !== true) {
      return {
        state: 'not_created',
        text: formatSnapshotResultText('renderer.text_extraction.batch_report.snapshot_not_created'),
      };
    }
    const snapshotResult = unitSnapshotResult.result;
    if (snapshotResult && snapshotResult.ok === true) {
      return {
        state: 'saved',
        text: formatSnapshotResultText(
          'renderer.text_extraction.batch_report.snapshot_created',
          { filename: snapshotResult.filename }
        ),
      };
    }
    const failureCode = snapshotResult
      && snapshotResult.ok === false
      && typeof snapshotResult.code === 'string'
      && snapshotResult.code
      ? snapshotResult.code
      : null;
    if (!failureCode) {
      log.error('Batch snapshot save returned an invalid result:', snapshotResult);
    } else {
      log.warn('Batch snapshot save failed:', { code: failureCode });
    }
    return {
      state: 'failed',
    };
  }

  function formatIsolatedPageRangeToken(pdfPageSelection) {
    const totalPages = pdfPageSelection && Number.isInteger(Number(pdfPageSelection.totalPages))
      ? Number(pdfPageSelection.totalPages)
      : 0;
    const canonicalSelection = pdfPageSelectionHelper.canonicalizePageSelection(pdfPageSelection, {
      totalPages: totalPages > 0 ? totalPages : 1,
    });
    if (!canonicalSelection || canonicalSelection.mode !== 'range') {
      return '';
    }
    return `${LTR_ISOLATE}${canonicalSelection.fromPage}-${canonicalSelection.toPage}${POP_DIRECTIONAL_ISOLATE}`;
  }

  function formatReportInputDisplayName(fileName, pdfPageSelection) {
    const baseFileName = normalizeNonEmptyString(fileName);
    if (!baseFileName || !pdfPageSelection || pdfPageSelection.mode !== 'range') {
      return baseFileName;
    }
    const isolatedRangeToken = formatIsolatedPageRangeToken(pdfPageSelection);
    if (!isolatedRangeToken) {
      return baseFileName;
    }
    return `${baseFileName} (${isolatedRangeToken})`;
  }

  function buildInputReportRecord({
    fileName,
    displayName = '',
    state,
    code = '',
    applyTruncated = false,
    generatedInputs = [],
    generatedPdfArtifact = null,
    executionState = '',
    textApplicability = '',
    textApplication = '',
    failureDescriptionKey = '',
  }) {
    const record = {
      fileName,
      displayName: normalizeNonEmptyString(displayName) || normalizeNonEmptyString(fileName),
      state,
      code,
      generatedInputs,
      generatedPdfArtifact,
    };
    if (applyTruncated === true) {
      record.applyTruncated = true;
    }
    if (state === 'failed' && failureDescriptionKey) {
      record.failureDescriptionKey = failureDescriptionKey;
    }
    if (executionState) {
      record.executionState = executionState;
    }
    if (textApplicability === 'applicable' || textApplicability === 'no_text') {
      record.textApplicability = textApplicability;
    }
    if (textApplication === 'applied'
      || textApplication === 'not_applied_no_text'
      || textApplication === 'failed') {
      record.textApplication = textApplication;
    }
    return record;
  }

  function buildOriginalInputReportRecord(input, {
    state,
    code = '',
    applyTruncated = false,
    generatedInputs = [],
    generatedPdfArtifact = null,
    executionState = '',
    textApplicability = '',
    textApplication = '',
    failureDescriptionKey = '',
  } = {}) {
    return buildInputReportRecord({
      fileName: input.fileName,
      displayName: formatReportInputDisplayName(input.fileName, input.pdfPageSelection),
      state,
      code,
      applyTruncated,
      generatedInputs,
      generatedPdfArtifact,
      executionState,
      textApplicability,
      textApplication,
      failureDescriptionKey,
    });
  }

  function mapReportState(rawState) {
    const state = typeof rawState === 'string' ? rawState : '';
    if (state === 'success') return 'success';
    if (state === 'cancelled' || state.indexOf('cancelled') === 0) return 'cancelled';
    if (state === 'omitted') return 'omitted';
    return 'failed';
  }

  function mapExecutionResultStateToReportState(executionResult) {
    return mapReportState(executionResult && executionResult.state);
  }

  function mapGeneratedInputStateToReportState(generatedInputState) {
    return mapReportState(generatedInputState);
  }

  function getSuccessfulTextApplicability(executionResult) {
    if (!executionResult
      || executionResult.state !== 'success'
      || typeof executionResult.text !== 'string') {
      return '';
    }
    const textApplicability = executionResult.textApplicability;
    if (textApplicability !== 'applicable' && textApplicability !== 'no_text') {
      return '';
    }
    const expectedApplicability = executionResult.text.trim() === '' ? 'no_text' : 'applicable';
    return textApplicability === expectedApplicability ? textApplicability : '';
  }

  function getExecutionResultContractIssue(executionResult) {
    if (!executionResult || executionResult.state !== 'success') return '';
    if (!getSuccessfulTextApplicability(executionResult)) {
      return 'parent_success_applicability_invalid';
    }
    if (!Object.hasOwn(executionResult, 'heavySplitExecution')) return '';
    const heavySplitExecution = executionResult.heavySplitExecution;
    if (!heavySplitExecution
      || typeof heavySplitExecution !== 'object'
      || Array.isArray(heavySplitExecution)
      || !Array.isArray(heavySplitExecution.generatedInputs)
      || heavySplitExecution.generatedInputs.length < 1) {
      return 'heavy_split_execution_invalid';
    }
    const invalidGeneratedInput = heavySplitExecution.generatedInputs.find((generatedInput) => {
      if (!generatedInput || typeof generatedInput !== 'object' || Array.isArray(generatedInput)) {
        return true;
      }
      if (generatedInput.state !== 'success') {
        return true;
      }
      return generatedInput.textApplicability !== 'applicable'
        && generatedInput.textApplicability !== 'no_text';
    });
    return invalidGeneratedInput ? 'generated_child_success_contract_invalid' : '';
  }

  function mapHeavyGeneratedInputs(executionResult) {
    const generatedInputs = executionResult
      && executionResult.heavySplitExecution
      && Array.isArray(executionResult.heavySplitExecution.generatedInputs)
        ? executionResult.heavySplitExecution.generatedInputs
        : [];
    return generatedInputs.map((generatedInput) => {
      if (!generatedInput || typeof generatedInput !== 'object' || Array.isArray(generatedInput)) {
        return {
          fileName: '',
          state: 'failed',
          code: 'invalid_execution_result',
          failureDescriptionKey: getFailureDescriptionKey('invalid_execution_result', { stage: 'execution', route: 'ocr' }),
          generatedPdfArtifact: null,
        };
      }
      const invalidSuccess = generatedInput.state === 'success'
        && generatedInput.textApplicability !== 'applicable'
        && generatedInput.textApplicability !== 'no_text';
      const state = invalidSuccess ? 'failed' : mapGeneratedInputStateToReportState(generatedInput.state);
      const record = {
        fileName: generatedInput.fileName,
        state,
        code: invalidSuccess ? 'invalid_execution_result' : (generatedInput.errorCode || ''),
        generatedPdfArtifact: generatedInput.generatedPdfArtifact || null,
      };
      if (state === 'failed') {
        record.failureDescriptionKey = getFailureDescriptionKey(record.code, { stage: 'execution', route: 'ocr' });
      }
      if (state === 'success'
        && (generatedInput.textApplicability === 'applicable'
          || generatedInput.textApplicability === 'no_text')) {
        record.textApplicability = generatedInput.textApplicability;
      }
      return record;
    });
  }

  function appendExecutionResultToUnitReport({
    unitReport,
    input,
    executionResult,
    applyResult,
    heavyGeneratedInputs,
    finalState = '',
    finalCode = null,
    textApplicability = '',
    textApplication = '',
    failureStage = 'execution',
    executionRoute = '',
  }) {
    if (!unitReport || !input || !executionResult) {
      return;
    }

    // Generated PDFs are execution children of this logical source input; they
    // never become peer inputs or units in the user-facing report.
    const executionState = mapExecutionResultStateToReportState(executionResult);
    const failureCode = finalCode === null
      ? (executionResult.error && executionResult.error.code ? executionResult.error.code : '')
      : finalCode;
    const childFailure = finalState !== 'failed'
      && executionResult.heavySplitExecution
      && executionResult.heavySplitExecution.failureOrigin === 'children';
    unitReport.inputs.push(buildOriginalInputReportRecord(input, {
      state: finalState || executionState,
      code: failureCode,
      applyTruncated: !!(applyResult && applyResult.truncated),
      generatedInputs: heavyGeneratedInputs,
      generatedPdfArtifact: executionResult.generatedPdfArtifact || null,
      executionState,
      textApplicability,
      textApplication,
      failureDescriptionKey: (finalState || executionState) === 'failed' && !childFailure
        ? getFailureDescriptionKey(failureCode, { stage: failureStage, route: executionRoute || input.activeRoute })
        : '',
    }));
  }

  function buildBatchProcessingContext({
    unitIndex,
    unitCount,
    inputIndex,
    inputCount,
    selectedRoute,
    processingInputFileName,
    processingInputSource = 'original_selected_file',
  }) {
    return {
      unitIndex,
      unitCount,
      inputIndex,
      inputCount,
      selectedRoute,
      processingInputFileName,
      processingInputSource,
    };
  }

  function appendOmittedInputsToUnitReport(unitReport, unitInputs, startIndex) {
    for (let index = startIndex; index < unitInputs.length; index += 1) {
      unitReport.inputs.push(buildOriginalInputReportRecord(unitInputs[index], {
        state: 'omitted',
        code: 'omitted',
      }));
    }
  }

  function appendRemainingOmittedUnits(finalReport, units, startUnitIndex) {
    for (let unitIndex = startUnitIndex; unitIndex < units.length; unitIndex += 1) {
      const unit = units[unitIndex];
      finalReport.units.push({
        unitTitle: unit.title,
        inputs: unit.inputs.map((input) => buildOriginalInputReportRecord(input, {
          state: 'omitted',
          code: 'omitted',
        })),
        snapshotResult: buildUnitResultLine({
          required: false,
          result: null,
        }),
      });
    }
  }

  function getProcessingSessionFailureCode(result, fallbackCode) {
    const code = result && typeof result.code === 'string' ? result.code.trim() : '';
    return code ? code.toLowerCase() : fallbackCode;
  }

  function isUserCancelledProcessingSession(result) {
    return !!(
      result
      && result.code === 'NOT_ACTIVE'
      && result.state
      && result.state.active === false
    );
  }

  function getBatchProcessingSessionExitReason(batchTermination) {
    if (batchTermination === 'cancelled') return 'batch_execution_cancelled';
    if (batchTermination === 'failed') return 'batch_execution_failed';
    return 'batch_execution_completed';
  }

  async function getProcessingSessionStatus(getTextExtractionProcessingMode) {
    if (typeof getTextExtractionProcessingMode !== 'function') {
      log.error('Batch processing session state check unavailable.');
      return {
        status: 'failed',
        code: 'processing_session_state_unavailable',
      };
    }
    try {
      const stateResult = await getTextExtractionProcessingMode();
      if (!stateResult || stateResult.ok !== true) {
        log.error('Batch processing session state check failed:', stateResult);
        return {
          status: 'failed',
          code: getProcessingSessionFailureCode(
            stateResult,
            'processing_session_state_failed'
          ),
        };
      }
      if (stateResult.state && stateResult.state.active === true) {
        return { status: 'active' };
      }
      if (stateResult.state && stateResult.state.active === false) {
        return { status: 'cancelled', code: 'aborted_by_user' };
      }
      log.error('Batch processing session state returned an invalid successful result:', stateResult);
      return {
        status: 'failed',
        code: 'processing_session_state_invalid',
      };
    } catch (error) {
      log.error('Batch processing session state check failed unexpectedly:', error);
      return {
        status: 'failed',
        code: 'processing_session_state_failed',
      };
    }
  }

  // =============================================================================
  // Batch execution lifecycle
  // =============================================================================

  async function runBatchExecution(state) {
    const {
      getOcrLanguage,
      requestPreparedImport,
    } = requireDeps();
    const textExtractionStatusUi = getStatusUi();
    if (typeof requestPreparedImport !== 'function') {
      throw new Error('[text-extraction-batch-flow] requestPreparedImport dependency missing');
    }
    const hasOcrLanguageGetter = typeof getOcrLanguage === 'function';
    const prepareTextExtractionSelectedFile = getOptionalElectronMethod('prepareTextExtractionSelectedFile', {
      unavailableMessage: 'prepareTextExtractionSelectedFile unavailable; batch execution cannot continue.',
    });
    const executePreparedTextExtraction = getOptionalElectronMethod('executePreparedTextExtraction', {
      unavailableMessage: 'executePreparedTextExtraction unavailable; batch execution cannot continue.',
    });
    const getTextExtractionProcessingMode = getOptionalElectronMethod('getTextExtractionProcessingMode', {
      unavailableMessage: 'getTextExtractionProcessingMode unavailable; batch execution cannot continue.',
    });
    const enterTextExtractionProcessingSession = getOptionalElectronMethod('enterTextExtractionProcessingSession', {
      unavailableMessage: 'enterTextExtractionProcessingSession unavailable; batch execution cannot continue.',
    });
    const updateTextExtractionProcessingSession = getOptionalElectronMethod('updateTextExtractionProcessingSession', {
      unavailableMessage: 'updateTextExtractionProcessingSession unavailable; batch execution cannot continue.',
    });
    const exitTextExtractionProcessingSession = getOptionalElectronMethod('exitTextExtractionProcessingSession', {
      unavailableMessage: 'exitTextExtractionProcessingSession unavailable; batch execution cannot continue.',
    });
    if (!prepareTextExtractionSelectedFile
      || !executePreparedTextExtraction
      || !getTextExtractionProcessingMode
      || !enterTextExtractionProcessingSession
      || !updateTextExtractionProcessingSession
      || !exitTextExtractionProcessingSession) {
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return;
    }

    const units = getVisibleUnits(state);
    const finalReport = {
      flowKind: state.flowKind,
      units: [],
      hadOutput: false,
      cleanupWarnings: [],
    };
    const initialContext = units.length && units[0] && units[0].inputs.length
      ? buildBatchProcessingContext({
        unitIndex: 1,
        unitCount: units.length,
        inputIndex: 1,
        inputCount: units[0].inputs.length,
        selectedRoute: units[0].inputs[0].activeRoute,
        processingInputFileName: units[0].inputs[0].fileName,
      })
      : buildBatchProcessingContext({
        unitIndex: 1,
        unitCount: 1,
        inputIndex: 1,
        inputCount: 1,
        selectedRoute: '',
        processingInputFileName: '',
      });
    let sessionEnterResult = null;
    let sessionEnterThrew = false;
    try {
      sessionEnterResult = await enterTextExtractionProcessingSession({
        source: 'text_extraction_batch_execution',
        reason: 'batch_execution_session',
        ...initialContext,
      });
    } catch (error) {
      sessionEnterThrew = true;
      log.error('Batch processing session start failed unexpectedly:', error);
    }
    if (!sessionEnterResult || sessionEnterResult.ok !== true) {
      if (!sessionEnterThrew) {
        log.error('Batch processing session start failed:', sessionEnterResult);
      }
      if (!isTerminationAttempt()) {
        if (sessionEnterResult?.code === 'ALREADY_ACTIVE') {
          window.Notify.toast('renderer.text_extraction.alerts.operation_in_progress', { duration: 'long' });
        } else {
          window.Notify.alert('renderer.text_extraction.alerts.execution_error');
        }
      }
      return;
    }

    let batchTermination = 'completed';

    try {
      for (let unitIndex = 0; unitIndex < units.length; unitIndex += 1) {
        const unit = units[unitIndex];
        const unitReport = {
          unitTitle: unit.title,
          inputs: [],
          snapshotResult: null,
        };
        let unitProducedText = false;
        let closeUnitAfterFailure = false;

        for (let inputIndex = 0; inputIndex < unit.inputs.length; inputIndex += 1) {
          if (isTerminationAdmitted()) {
            batchTermination = 'cancelled';
            break;
          }
          const input = unit.inputs[inputIndex];
          if (closeUnitAfterFailure) {
            unitReport.inputs.push(buildOriginalInputReportRecord(input, {
              state: 'omitted',
              code: 'omitted',
            }));
            continue;
          }

          let sessionUpdateResult = null;
          let sessionUpdateThrew = false;
          try {
            sessionUpdateResult = await updateTextExtractionProcessingSession(buildBatchProcessingContext({
              unitIndex: unitIndex + 1,
              unitCount: units.length,
              inputIndex: inputIndex + 1,
              inputCount: unit.inputs.length,
              selectedRoute: input.activeRoute,
              processingInputFileName: input.fileName,
              processingInputSource: 'original_selected_file',
            }));
          } catch (error) {
            sessionUpdateThrew = true;
            log.error('Batch processing session update failed unexpectedly:', error);
          }
          if (!sessionUpdateResult || sessionUpdateResult.ok !== true) {
            const sessionCancelled = isUserCancelledProcessingSession(sessionUpdateResult);
            if (!sessionUpdateThrew && !sessionCancelled) {
              log.error('Batch processing session update failed:', sessionUpdateResult);
            }
            batchTermination = sessionCancelled ? 'cancelled' : 'failed';
            unitReport.inputs.push(buildOriginalInputReportRecord(input, {
              state: sessionCancelled ? 'cancelled' : 'failed',
              code: sessionCancelled
                ? 'aborted_by_user'
                : getProcessingSessionFailureCode(
                  sessionUpdateResult,
                  'processing_session_update_failed'
                ),
              failureDescriptionKey: sessionCancelled ? '' : getFailureDescriptionKey('', { stage: 'mechanism' }),
            }));
            appendOmittedInputsToUnitReport(unitReport, unit.inputs, inputIndex + 1);
            break;
          }

          if (isTerminationAdmitted()) {
            batchTermination = 'cancelled';
            break;
          }

          const executionSelection = isHeavySplitActive(input)
            ? pdfPageSelectionHelper.buildAllPagesSelection(input.pdfPageSelection && input.pdfPageSelection.totalPages)
            : cloneSelection(input.pdfPageSelection);
          if (!hasOcrLanguageGetter) {
            log.warn('getOcrLanguage dependency unavailable; using empty OCR language fallback.');
          }
          const preparationRequest = {
            selectionId: state.selectionId,
            filePath: input.filePath,
            ocrLanguage: hasOcrLanguageGetter ? (getOcrLanguage() || '') : '',
            planningMode: 'batch',
            forceHeavySplitFullSource: isHeavySplitActive(input),
            pdfPageSelection: executionSelection,
            generatedPdfArtifactPolicy: cloneArtifactPolicy(input.generatedPdfArtifactPolicy),
          };

          let preparationRun = null;
          try {
            preparationRun = await requestPreparedImport({
              prepareTextExtractionSelectedFile,
              preparationRequest,
            });
          } catch (error) {
            log.error('Batch execution preparation failed unexpectedly:', error);
          }
          const processingSessionStatus = await getProcessingSessionStatus(
            getTextExtractionProcessingMode
          );
          if (isTerminationAdmitted()) {
            batchTermination = 'cancelled';
            break;
          }
          if (processingSessionStatus.status !== 'active') {
            const sessionCancelled = processingSessionStatus.status === 'cancelled';
            batchTermination = sessionCancelled ? 'cancelled' : 'failed';
            unitReport.inputs.push(buildOriginalInputReportRecord(input, {
              state: sessionCancelled ? 'cancelled' : 'failed',
              code: processingSessionStatus.code,
              failureDescriptionKey: sessionCancelled ? '' : getFailureDescriptionKey('', { stage: 'mechanism' }),
            }));
            appendOmittedInputsToUnitReport(unitReport, unit.inputs, inputIndex + 1);
            break;
          }

          const executionPreparation = preparationRun ? preparationRun.preparation : null;
          if (!executionPreparation || executionPreparation.ok !== true || executionPreparation.prepareReady !== true) {
            const failureCode = executionPreparation && executionPreparation.prepareFailed === true
              ? (executionPreparation.error && executionPreparation.error.code ? executionPreparation.error.code : 'prepare_failed')
              : (executionPreparation && executionPreparation.code ? executionPreparation.code : 'prepare_failed');
            unitReport.inputs.push(buildOriginalInputReportRecord(input, {
              state: 'failed',
              code: failureCode,
              failureDescriptionKey: getPreparationFailureDescriptionKey(failureCode, executionPreparation),
            }));
            if (state.failurePolicy !== 'omit_failed_and_continue') {
              closeUnitAfterFailure = true;
            }
            continue;
          }

          textExtractionStatusUi.setPendingExecutionContext({
            preparation: executionPreparation,
            routePreference: input.activeRoute,
            fileName: input.fileName,
            processingInputFileName: executionPreparation.processingInputFileName,
          });
          let execution = null;
          try {
            execution = await executePreparedTextExtraction({
              prepareId: executionPreparation.prepareId,
              routePreference: input.activeRoute,
              reuseActiveProcessingLock: true,
              heavySplitFailurePolicy: state.failurePolicy,
              processingContext: buildBatchProcessingContext({
                unitIndex: unitIndex + 1,
                unitCount: units.length,
                inputIndex: inputIndex + 1,
                inputCount: unit.inputs.length,
                selectedRoute: input.activeRoute,
                processingInputFileName: executionPreparation.processingInputFileName || input.fileName,
                processingInputSource: 'original_selected_file',
              }),
            });
          } catch (error) {
            log.error('Batch execution run failed unexpectedly:', error);
          }
          textExtractionStatusUi.clearPendingExecutionContext();

          const cleanupWarnings = execution && execution.result && Array.isArray(execution.result.cleanupWarnings)
            ? execution.result.cleanupWarnings
            : [];
          cleanupWarnings.forEach((warning) => {
            if (warning && (warning.origin === 'local' || warning.origin === 'remote')
              && !finalReport.cleanupWarnings.includes(warning.origin)) {
              finalReport.cleanupWarnings.push(warning.origin);
            }
          });

          if (isTerminationAdmitted()) {
            batchTermination = 'cancelled';
            break;
          }

          if (!execution || execution.ok !== true || !execution.result) {
            const failureCode = execution && execution.code === 'PREPARED_ID_INVALID'
              ? mapPreparedIdInvalidReason(execution)
              : (execution && execution.code ? String(execution.code).toLowerCase() : 'execution_failed');
            unitReport.inputs.push(buildInputReportRecord({
              fileName: input.fileName,
              state: failureCode === 'active_session_required' ? 'cancelled' : 'failed',
              code: failureCode,
              failureDescriptionKey: failureCode === 'active_session_required'
                ? ''
                : getFailureDescriptionKey(failureCode, { stage: 'mechanism' }),
            }));
            if (failureCode === 'active_session_required') {
              batchTermination = 'cancelled';
              appendOmittedInputsToUnitReport(unitReport, unit.inputs, inputIndex + 1);
              break;
            }
            if (state.failurePolicy !== 'omit_failed_and_continue') {
              closeUnitAfterFailure = true;
            }
            continue;
          }

          const isCancelled = execution.result.state === 'cancelled';
          const isSuccess = execution.result.state === 'success';
          const contractIssue = getExecutionResultContractIssue(execution.result);
          const heavyGeneratedInputs = mapHeavyGeneratedInputs(execution.result);
          if (contractIssue) {
            log.error('Batch execution result violated success applicability contract; apply flow blocked.', {
              contractIssue,
              fileName: input.fileName,
            });
            appendExecutionResultToUnitReport({
              unitReport,
              input,
              executionResult: execution.result,
              heavyGeneratedInputs,
              finalState: 'failed',
              finalCode: 'invalid_execution_result',
              executionRoute: execution.result.executedRoute
                || (execution.routeMetadata && execution.routeMetadata.executedRoute),
            });
            if (state.failurePolicy !== 'omit_failed_and_continue') {
              closeUnitAfterFailure = true;
            }
            continue;
          }

          const textApplicability = getSuccessfulTextApplicability(execution.result);
          const isApplicable = textApplicability === 'applicable';
          let applyResult = null;
          if (isApplicable) {
            const applyMode = unitProducedText ? 'append' : 'overwrite';
            applyResult = await applyExecutionText(applyMode, execution.result.text);
            if (!applyResult || applyResult.ok !== true) {
              appendExecutionResultToUnitReport({
                unitReport,
                input,
                executionResult: execution.result,
                heavyGeneratedInputs,
                finalState: 'failed',
                finalCode: applyResult && applyResult.code ? applyResult.code : 'apply_failed',
                textApplicability,
                textApplication: 'failed',
                failureStage: 'application',
              });
              if (state.failurePolicy !== 'omit_failed_and_continue') {
                closeUnitAfterFailure = true;
              }
              continue;
            }
            unitProducedText = true;
            finalReport.hadOutput = true;
          }

          appendExecutionResultToUnitReport({
            unitReport,
            input,
            executionResult: execution.result,
            applyResult: isApplicable ? applyResult : null,
            heavyGeneratedInputs,
            textApplicability,
            textApplication: isSuccess
              ? (isApplicable ? 'applied' : 'not_applied_no_text')
              : '',
            executionRoute: execution.result.executedRoute
              || (execution.routeMetadata && execution.routeMetadata.executedRoute),
          });

          if (isCancelled) {
            batchTermination = 'cancelled';
            appendOmittedInputsToUnitReport(unitReport, unit.inputs, inputIndex + 1);
            break;
          }

          if (!isSuccess && state.failurePolicy !== 'omit_failed_and_continue') {
            closeUnitAfterFailure = true;
          }
        }

        // Automatic snapshot failures are reported per unit without stopping the batch. A later unit may overwrite unsaved text, requiring re-extraction.
        const snapshotRequired = units.length > 1 && unitProducedText;
        const snapshotResult = snapshotRequired
          ? await autoSaveUnitSnapshot(
            unit.snapshotFileBaseSource,
            unit.tags,
            unit.title,
            buildUnitSnapshotSourceComment(unit.inputs)
          )
          : null;
        unitReport.snapshotResult = buildUnitResultLine({
          required: snapshotRequired,
          result: snapshotResult,
        });
        finalReport.units.push(unitReport);

        if (isTerminationAdmitted()) batchTermination = 'cancelled';

        if (batchTermination !== 'completed') {
          appendRemainingOmittedUnits(finalReport, units, unitIndex + 1);
          break;
        }
      }
    } finally {
      textExtractionStatusUi.clearPendingExecutionContext();
      // Main owns the processing lock. A failed exit does not authorize the renderer to release it; NOT_ACTIVE may follow an abort. Final reporting proceeds without assuming the lock was released.
      try {
        await exitTextExtractionProcessingSession({
          source: 'text_extraction_batch_execution',
          reason: getBatchProcessingSessionExitReason(batchTermination),
        });
      } catch (error) {
        log.warn('Batch processing session exit failed (ignored):', error);
      }
    }

    if (isTerminationAttempt()) {
      textExtractionStatusUi.endAbortFinalization();
      syncMainInteractionLockUi();
      return;
    }
    try {
      const finalReportPrompt = window.Notify.promptTextExtractionBatchFinalReport({
        report: finalReport,
        elapsedValueText: textExtractionStatusUi.getFinalElapsedValueText(),
        onRevealGeneratedPdf: (artifactPath) => {
          const revealTextExtractionGeneratedPdf = getOptionalElectronMethod('revealTextExtractionGeneratedPdf', {
            unavailableMessage: 'revealTextExtractionGeneratedPdf unavailable; reveal action disabled.',
          });
          if (!revealTextExtractionGeneratedPdf) return { ok: false, code: 'METHOD_UNAVAILABLE' };
          return revealTextExtractionGeneratedPdf({ artifactPath });
        },
        onOpenSnapshotsFolder: () => {
          const openFolder = getOptionalElectronMethod('openCurrentTextSnapshotsFolder', {
            unavailableMessage: 'openCurrentTextSnapshotsFolder unavailable; folder request skipped.',
          });
          if (!openFolder) return { ok: false, code: 'METHOD_UNAVAILABLE' };
          return openFolder();
        },
      });
      textExtractionStatusUi.endAbortFinalization();
      syncMainInteractionLockUi();
      await finalReportPrompt;
    } catch (error) {
      textExtractionStatusUi.endAbortFinalization();
      syncMainInteractionLockUi();
      log.error('Batch final report prompt failed:', error);
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.final_report_error');
    }
  }

  // =============================================================================
  // Batch entrypoints
  // =============================================================================

  async function startFromSelectedFiles({
    filePaths = [],
    source = 'picker',
    actionId = 'text-extraction-entrypoint',
    flowKind = 'batch',
    skipGuard = false,
    operation,
  } = {}) {
    const {
      guardUserAction,
      hasBlockingModalOpen,
    } = requireDeps();
    if (!hasCurrentTextExtractionOperation(operation, { source, actionId })) {
      return;
    }
    const normalizedFilePaths = Array.isArray(filePaths)
      ? filePaths.map((filePath) => normalizeFilePath(filePath)).filter(Boolean)
      : [];
    if (!normalizedFilePaths.length) return;

    if (!skipGuard) {
      if (typeof guardUserAction !== 'function') {
        log.error('guardUserAction dependency missing; batch entrypoint blocked:', actionId);
        return;
      }
      if (!guardUserAction(actionId)) {
        return;
      }
    }
    if (typeof hasBlockingModalOpen !== 'function') {
      log.warn('hasBlockingModalOpen dependency unavailable; proceeding without modal-open guard.');
    } else if (hasBlockingModalOpen() === true) {
      log.info('Batch planning blocked because a main-window modal is open:', { source });
      return;
    }

    const checkTextExtractionPreconditions = getOptionalElectronMethod('checkTextExtractionPreconditions', {
      unavailableMessage: 'checkTextExtractionPreconditions unavailable; batch entrypoint skipped.',
    });
    if (!checkTextExtractionPreconditions) {
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return;
    }

    let preconditions = null;
    try {
      preconditions = await checkTextExtractionPreconditions();
    } catch (error) {
      log.error('Batch precondition check failed unexpectedly:', error);
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return;
    }
    if (resolvePreconditionFailure(preconditions)) {
      return;
    }

    if (isTerminationAdmitted()) return;

    const { selectionId } = operation;
    const inputs = await preparePlanInputs(normalizedFilePaths.map((filePath) => ({ filePath })), selectionId);
    if (!inputs) {
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.prepare_error');
      return;
    }

    if (isTerminationAttempt()) return;

    const plannerState = createPlannerState(inputs, { flowKind, source, selectionId });
    const plannerController = buildPlannerController(plannerState);
    let plannerDecision = null;
    try {
      plannerDecision = await window.Notify.promptTextExtractionBatchPlan({
        controller: plannerController,
      });
    } catch (error) {
      log.error('Batch planning prompt failed:', error);
      if (!isTerminationAttempt()) window.Notify.alert('renderer.text_extraction.alerts.planning_modal_error');
      return;
    }
    if (!plannerDecision || plannerDecision.action !== 'start') {
      return;
    }
    if (isTerminationAdmitted()) return;
    await runBatchExecution(plannerController.getFinalState());
  }

  async function startSyntheticSingleFileHeavySplit({
    filePath,
    source = 'single_file_heavy_split',
    operation,
  } = {}) {
    return startFromSelectedFiles({
      filePaths: [filePath],
      source,
      actionId: 'text-extraction-single-file-heavy-split',
      flowKind: 'single_file_split',
      skipGuard: true,
      operation,
    });
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================

  window.TextExtractionBatchFlow = {
    configure,
    startFromSelectedFiles,
    startSyntheticSingleFileHeavySplit,
  };
})();

// =============================================================================
// End of public/js/text_extraction_batch_flow.js
// =============================================================================
