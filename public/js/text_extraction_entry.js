// public/js/text_extraction_entry.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Own the shared main-window text extraction entry flow for picker and file-based starts.
// - Reuse one inspect/prepare/execute/apply pipeline across single-file entrypoints.
// - Coordinate single-file heavy-PDF decisions, including reruns and batch-flow handoff.
// - Keep renderer.js limited to dependency wiring and app-level orchestration.

(() => {
  // =============================================================================
  // Runtime dependencies / logger
  // =============================================================================
  if (typeof window.getLogger !== 'function') {
    throw new Error('[text-extraction-entry] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('text-extraction-entry');
  if (!window.RendererI18n || typeof window.RendererI18n.tRenderer !== 'function') {
    throw new Error('[text-extraction-entry] RendererI18n.tRenderer unavailable; cannot continue');
  }
  const { AppConstants } = window;
  if (!AppConstants) {
    throw new Error('[text-extraction-entry] AppConstants unavailable; cannot continue');
  }
  const { MAX_CLIPBOARD_REPEAT } = AppConstants;

  // =============================================================================
  // Shared state + configuration
  // =============================================================================
  let deps = null;
  let activeOperation = null;
  let terminationAttempt = false;
  let terminationAdmitted = false;
  let terminationFailure = null;

  function beginTerminationAttempt() {
    terminationAttempt = true;
    terminationFailure = null;
    window.dispatchEvent(new Event('text-extraction-termination-attempt'));
  }

  function admitTermination() {
    terminationAdmitted = true;
  }

  function releaseTerminationAttempt() {
    terminationAttempt = false;
    terminationAdmitted = false;
    terminationFailure = null;
  }

  async function waitForTerminationSettlement() {
    if (activeOperation) await activeOperation.settled;
    if (terminationFailure) throw terminationFailure;
  }

  function configure(nextDeps = {}) {
    deps = {
      applyTextViaCanonicalPath: null,
      getClipboardRepeatCount: null,
      getOcrLanguage: null,
      getOptionalElectronMethod: null,
      guardUserAction: null,
      hasBlockingModalOpen: null,
      hasCurrentTextSubscription: null,
      syncMainInteractionLockUi: null,
      textExtractionStatusUi: null,
      textExtractionBatchFlow: null,
      isLatestTextExtractionPrepareAttempt: null,
      maybeRecoverTextExtractionOcrSetupAndRetry: null,
      requestPreparedImport: null,
      ...nextDeps,
    };
  }

  // =============================================================================
  // Dependency + normalization helpers
  // =============================================================================
  function requireConfiguredDeps() {
    if (!deps) {
      throw new Error('[text-extraction-entry] configure() must run before using the shared entry flow');
    }
    return deps;
  }

  function normalizeFilePath(rawValue) {
    return typeof rawValue === 'string' ? rawValue.trim() : '';
  }

  function isCurrentOperation(operation) {
    return operation !== null
      && operation !== undefined
      && activeOperation === operation;
  }

  function isOperationActive() {
    return activeOperation !== null;
  }

  // Recursive reruns and batch handoffs reuse the same operation token. The admission remains active until all delegated work completes.
  async function runAdmittedOperation({ source, actionId }, work) {
    if (terminationAdmitted) return;
    if (isOperationActive()) {
      log.info('Text extraction entry ignored because another operation is active:', {
        actionId,
        source,
      });
      if (!terminationAttempt) window.Notify.toast('renderer.text_extraction.alerts.operation_in_progress', { duration: 'long' });
      return;
    }

    let resolveSettled;
    const operation = {
      selectionId: '',
      settled: new Promise((resolve) => { resolveSettled = resolve; }),
    };
    activeOperation = operation;
    try {
      await work(operation);
    } catch (error) {
      if (terminationAdmitted) terminationFailure = error;
      throw error;
    } finally {
      if (operation.selectionId) {
        try {
          const release = getOptionalElectronMethod('releaseTextExtractionSelection', {
            unavailableMessage: 'releaseTextExtractionSelection unavailable.',
          });
          if (release && (await release(operation.selectionId))?.ok !== true) {
            log.warn('Main did not acknowledge text extraction selection release.');
          }
        } catch (error) {
          log.warn('Text extraction selection release failed:', error);
        }
      }
      if (isCurrentOperation(operation)) {
        activeOperation = null;
      }
      resolveSettled();
    }
  }

  function hasBlockingModalOpen() {
    const { hasBlockingModalOpen: predicate } = requireConfiguredDeps();
    if (typeof predicate !== 'function') {
      log.warn('hasBlockingModalOpen dependency unavailable; proceeding without modal-open guard.');
      return false;
    }
    return predicate() === true;
  }

  function getOptionalElectronMethod(methodName, options) {
    const { getOptionalElectronMethod: getter } = requireConfiguredDeps();
    if (typeof getter !== 'function') {
      throw new Error('[text-extraction-entry] getOptionalElectronMethod dependency missing');
    }
    return getter(methodName, options);
  }

  function getStatusUi() {
    const { textExtractionStatusUi } = requireConfiguredDeps();
    if (!textExtractionStatusUi
      || typeof textExtractionStatusUi.applyProcessingModeState !== 'function'
      || typeof textExtractionStatusUi.endAbortFinalization !== 'function'
      || typeof textExtractionStatusUi.clearPendingExecutionContext !== 'function'
      || typeof textExtractionStatusUi.getFinalElapsedValueText !== 'function'
      || typeof textExtractionStatusUi.isAbortFinalizationActive !== 'function'
      || typeof textExtractionStatusUi.setPendingExecutionContext !== 'function') {
      throw new Error('[text-extraction-entry] textExtractionStatusUi dependency incomplete');
    }
    return textExtractionStatusUi;
  }

  function syncMainInteractionLockUi() {
    const { syncMainInteractionLockUi: syncUi } = requireConfiguredDeps();
    if (typeof syncUi !== 'function') {
      log.warn('syncMainInteractionLockUi dependency unavailable; main interaction lock UI sync skipped.');
      return;
    }
    syncUi();
  }

  function getBatchFlow() {
    const { textExtractionBatchFlow } = requireConfiguredDeps();
    if (!textExtractionBatchFlow
      || typeof textExtractionBatchFlow.startFromSelectedFiles !== 'function'
      || typeof textExtractionBatchFlow.startSyntheticSingleFileHeavySplit !== 'function') {
      throw new Error('[text-extraction-entry] textExtractionBatchFlow dependency incomplete');
    }
    return textExtractionBatchFlow;
  }

  function retainSelection(operation, result) {
    if (result?.ok === true && typeof result.selectionId === 'string') {
      operation.selectionId = result.selectionId;
    }
    return Boolean(operation.selectionId && Array.isArray(result.filePaths) && result.filePaths.length > 0);
  }

  // =============================================================================
  // Recovery + result helpers
  // =============================================================================
  function resolvePrimaryAlertKey(resultLike, fallbackKey = 'renderer.text_extraction.alerts.start_error') {
    return (resultLike && typeof resultLike.primaryAlertKey === 'string' && resultLike.primaryAlertKey.trim())
      ? resultLike.primaryAlertKey
      : fallbackKey;
  }

  const LONG_PREPARATION_NOTICE_KEYS = new Set([
    'renderer.text_extraction.alerts.unsupported_format',
    'renderer.text_extraction.alerts.unreadable_or_corrupt',
    'renderer.text_extraction.alerts.pdf.encrypted_or_password_protected',
    'renderer.text_extraction.alerts.pdf.page_count_unavailable',
    'renderer.text_extraction.alerts.pdf.page_selection_invalid',
  ]);

  function reportPreparationRejection(result) {
    if (terminationAttempt) return;
    const key = resolvePrimaryAlertKey(result, 'renderer.text_extraction.alerts.prepare_error');
    if (LONG_PREPARATION_NOTICE_KEYS.has(key)) window.Notify.toast(key, { duration: 'long' });
    else window.Notify.alert(key);
  }

  function hasOwn(resultLike, key) {
    return !!resultLike && Object.prototype.hasOwnProperty.call(resultLike, key);
  }

  function getSuccessfulTextApplicability(result) {
    if (!result || result.state !== 'success' || typeof result.text !== 'string') {
      return '';
    }
    const textApplicability = result.textApplicability;
    if (textApplicability !== 'applicable' && textApplicability !== 'no_text') {
      return '';
    }
    const expectedApplicability = result.text.trim() === '' ? 'no_text' : 'applicable';
    return textApplicability === expectedApplicability ? textApplicability : '';
  }

  function resolveRetainedGeneratedPdf(resultLike) {
    const generatedPdfArtifact = resultLike && typeof resultLike === 'object'
      ? resultLike.generatedPdfArtifact
      : null;
    if (generatedPdfArtifact === null || generatedPdfArtifact === undefined) {
      return null;
    }
    if (typeof generatedPdfArtifact !== 'object' || Array.isArray(generatedPdfArtifact)) {
      log.warn('Retained generated PDF reveal action omitted because its result contract is invalid:', {
        artifactType: Array.isArray(generatedPdfArtifact) ? 'array' : typeof generatedPdfArtifact,
      });
      return null;
    }
    if (generatedPdfArtifact.retained === false) return null;
    if (generatedPdfArtifact.retained !== true) {
      log.warn('Retained generated PDF reveal action omitted because its result contract is invalid:', {
        artifactType: 'object',
        retainedType: typeof generatedPdfArtifact.retained,
      });
      return null;
    }

    const fileName = typeof generatedPdfArtifact.fileName === 'string'
      ? generatedPdfArtifact.fileName.trim()
      : '';
    const artifactPath = typeof generatedPdfArtifact.retainedArtifactPath === 'string'
      ? generatedPdfArtifact.retainedArtifactPath.trim()
      : '';
    if (!fileName || !artifactPath) {
      log.warn('Retained generated PDF reveal action omitted because its result contract is invalid:', {
        artifactType: 'object',
        retained: true,
        hasFileName: !!fileName,
        hasRetainedArtifactPath: !!artifactPath,
      });
      return null;
    }

    return {
      fileName,
      artifactPath,
    };
  }

  async function revealRetainedGeneratedPdf(artifactPath) {
    const reveal = getOptionalElectronMethod('revealTextExtractionGeneratedPdf', {
      unavailableMessage: 'revealTextExtractionGeneratedPdf unavailable; retained generated PDF reveal action unavailable.',
    });
    if (!reveal) throw new Error('revealTextExtractionGeneratedPdf unavailable');
    const result = await reveal({ artifactPath });
    if (result?.ok !== true) {
      const error = new Error('text extraction generated PDF reveal failed');
      error.revealResult = result;
      throw error;
    }
  }

  function consumeRecoveryPreparationState({
    recovery,
    preparationRun,
    textExtractionStatusUi,
    staleMessage,
  }) {
    if (recovery && recovery.handled) {
      if (!recovery.preparationRun) {
        textExtractionStatusUi.clearPendingExecutionContext();
      }
      return {
        handled: true,
        preparationRun,
        preparation: preparationRun ? preparationRun.preparation : null,
      };
    }

    if (hasOwn(recovery, 'preparationRun')) {
      const nextPreparationRun = recovery.preparationRun;
      if (nextPreparationRun && nextPreparationRun.stale === true) {
        log.info(staleMessage);
        return {
          handled: false,
          stale: true,
          preparationRun: nextPreparationRun,
          preparation: null,
        };
      }
      return {
        handled: false,
        stale: false,
        preparationRun: nextPreparationRun,
        preparation: nextPreparationRun ? nextPreparationRun.preparation : null,
      };
    }

    if (hasOwn(recovery, 'preparation')) {
      return {
        handled: false,
        stale: false,
        preparationRun,
        preparation: recovery.preparation,
      };
    }

    return {
      handled: false,
      stale: false,
      preparationRun,
      preparation: preparationRun ? preparationRun.preparation : null,
    };
  }

  function getPreparationRouteOptions(preparation) {
    const routeChoiceOptions = Array.isArray(preparation && preparation.routeChoiceOptions)
      ? preparation.routeChoiceOptions
      : [];
    if (routeChoiceOptions.length) return routeChoiceOptions;
    return Array.isArray(preparation && preparation.routeMetadata && preparation.routeMetadata.availableRoutes)
      ? preparation.routeMetadata.availableRoutes
      : [];
  }

  function getResolvedOrPreferredRoute(preparation, routePreference) {
    const preferredRoute = typeof routePreference === 'string' ? routePreference.trim() : '';
    if (preferredRoute === 'native' || preferredRoute === 'ocr') return preferredRoute;
    const chosenRoute = preparation
      && preparation.routeMetadata
      && typeof preparation.routeMetadata.chosenRoute === 'string'
      ? preparation.routeMetadata.chosenRoute.trim()
      : '';
    if (chosenRoute === 'native' || chosenRoute === 'ocr') return chosenRoute;
    const availableRoutes = getPreparationRouteOptions(preparation);
    if (availableRoutes.includes('native') && availableRoutes.includes('ocr')) {
      return 'ocr';
    }
    if (availableRoutes.length === 1) return availableRoutes[0];
    return '';
  }

  function failPreparation(textExtractionStatusUi, preparation, logMessage) {
    textExtractionStatusUi.clearPendingExecutionContext();
    if (logMessage) {
      log.error(logMessage, preparation);
    }
    reportPreparationRejection(preparation);
  }

  function completeAbortFinalization({
    textExtractionStatusUi,
    notifyCompletion = false,
  }) {
    if (!textExtractionStatusUi.isAbortFinalizationActive()) {
      return false;
    }
    textExtractionStatusUi.endAbortFinalization();
    syncMainInteractionLockUi();
    if (notifyCompletion && !terminationAttempt) {
      window.Notify.toast('renderer.text_extraction.alerts.cancellation_complete', { duration: 'long' });
    }
    return true;
  }

  async function canStartTextExtraction() {
    const checkTextExtractionPreconditions = getOptionalElectronMethod('checkTextExtractionPreconditions', {
      unavailableMessage: 'checkTextExtractionPreconditions unavailable; text extraction precondition check skipped.'
    });
    if (!checkTextExtractionPreconditions) {
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return false;
    }

    let preconditions;
    try {
      preconditions = await checkTextExtractionPreconditions();
    } catch (error) {
      log.error('text extraction precondition request failed:', error);
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return false;
    }
    if (!preconditions || preconditions.ok !== true || typeof preconditions.canStart !== 'boolean') {
      log.error('text extraction precondition check failed:', preconditions);
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.precondition_error');
      return false;
    }
    if (!preconditions.canStart) {
      if (!terminationAttempt) window.Notify.toast(
        preconditions.guidanceKey || 'renderer.text_extraction.alerts.precondition_blocked',
        { duration: 'long' },
      );
      return false;
    }
    return true;
  }

  // =============================================================================
  // Shared entry flow
  // =============================================================================
  async function runSharedFlow({
    filePath,
    source = 'unknown',
    actionId = 'text-extraction-entrypoint',
    skipGuard = false,
    forcedPdfOptions = null,
    forcedRoutePreference = '',
    operation,
  } = {}) {
    if (!isCurrentOperation(operation)) {
      log.warn('Text extraction continuation ignored because its operation is no longer active:', {
        actionId,
        source,
      });
      return;
    }
    const {
      applyTextViaCanonicalPath,
      getClipboardRepeatCount,
      getOcrLanguage,
      guardUserAction,
      hasCurrentTextSubscription,
      isLatestTextExtractionPrepareAttempt,
      maybeRecoverTextExtractionOcrSetupAndRetry,
      requestPreparedImport,
    } = requireConfiguredDeps();
    const textExtractionStatusUi = getStatusUi();
    const normalizedFilePath = normalizeFilePath(filePath);

    if (!skipGuard) {
      if (typeof guardUserAction !== 'function') {
        log.error('guardUserAction dependency missing; text extraction action blocked:', actionId);
        return;
      }
      if (!guardUserAction(actionId)) return;
    }
    if (hasBlockingModalOpen()) {
      log.info('text extraction entry blocked because a main-window modal is open:', { source });
      return;
    }
    if (!normalizedFilePath) {
      log.warn('text extraction entry received an empty file path:', { source });
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return;
    }
    if (typeof requestPreparedImport !== 'function') {
      log.error('requestPreparedImport dependency missing; text extraction action blocked:', actionId);
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return;
    }
    if (typeof maybeRecoverTextExtractionOcrSetupAndRetry !== 'function') {
      log.error('maybeRecoverTextExtractionOcrSetupAndRetry dependency missing; text extraction action blocked:', actionId);
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      return;
    }

    try {
      if (!(await canStartTextExtraction())) return;
      if (terminationAdmitted) return;

      const prepareTextExtractionSelectedFile = getOptionalElectronMethod('prepareTextExtractionSelectedFile', {
        unavailableMessage: 'prepareTextExtractionSelectedFile unavailable; text extraction prepare cannot continue.'
      });
      const inspectTextExtractionSelectedFile = getOptionalElectronMethod('inspectTextExtractionSelectedFile', {
        unavailableMessage: 'inspectTextExtractionSelectedFile unavailable; PDF options cannot be resolved.'
      });
      const executePreparedTextExtraction = getOptionalElectronMethod('executePreparedTextExtraction', {
        unavailableMessage: 'executePreparedTextExtraction unavailable; text extraction execution cannot continue.'
      });
      if (!prepareTextExtractionSelectedFile || !inspectTextExtractionSelectedFile || !executePreparedTextExtraction) {
        if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
        return;
      }

      if (typeof getOcrLanguage !== 'function') {
        log.warn('getOcrLanguage dependency unavailable; using empty OCR language fallback.');
      }
      let inspection;
      try {
        inspection = await inspectTextExtractionSelectedFile({
          selectionId: operation.selectionId,
          filePath: normalizedFilePath,
        });
      } catch (error) {
        completeAbortFinalization({ textExtractionStatusUi });
        textExtractionStatusUi.clearPendingExecutionContext();
        log.error('text extraction inspect IPC failed unexpectedly:', error);
        if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.prepare_error');
        return;
      }
      if (!inspection || inspection.ok !== true) {
        log.error('text extraction inspect IPC failed:', inspection);
        if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.prepare_error');
        return;
      }
      if (terminationAdmitted) return;
      if (inspection.isPdf === true && inspection.error) {
        log.warn('text extraction PDF inspect failed:', inspection.error);
        reportPreparationRejection(inspection);
        return;
      }

      let pdfOptions = null;
      if (inspection.isPdf === true) {
        if (forcedPdfOptions) {
          pdfOptions = forcedPdfOptions;
        } else {
          if (terminationAttempt) return;
          try {
            pdfOptions = await window.Notify.promptTextExtractionPdfOptions({ inspection });
          } catch (error) {
            log.error('text extraction PDF options modal failed:', error);
            if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.pdf_options_error');
            return;
          }
          if (!pdfOptions) {
            log.info('text extraction PDF options cancelled by user.');
            return;
          }
        }
      }

      const preparationRequest = {
        selectionId: operation.selectionId,
        filePath: normalizedFilePath,
        ocrLanguage: typeof getOcrLanguage === 'function' ? (getOcrLanguage() || '') : '',
        pdfPageSelection: pdfOptions && pdfOptions.pdfPageSelection ? pdfOptions.pdfPageSelection : null,
        generatedPdfArtifactPolicy:
          pdfOptions && pdfOptions.generatedPdfArtifactPolicy
            ? pdfOptions.generatedPdfArtifactPolicy
            : null,
      };
      let preparationRun;
      try {
        preparationRun = await requestPreparedImport({ prepareTextExtractionSelectedFile, preparationRequest });
      } catch (error) {
        completeAbortFinalization({ textExtractionStatusUi });
        log.error('text extraction prepare IPC failed unexpectedly:', error);
        failPreparation(textExtractionStatusUi, null);
        return;
      }
      if (preparationRun && preparationRun.stale === true) {
        log.info('text extraction prepare result ignored because a newer prepare attempt exists.');
        return;
      }
      if (terminationAttempt) return;

      let preparation = preparationRun ? preparationRun.preparation : null;
      const recovery = await maybeRecoverTextExtractionOcrSetupAndRetry({
        preparation,
        preparationRequest,
        prepareTextExtractionSelectedFile,
      });
      if (terminationAdmitted) return;
      const recoveryResult = consumeRecoveryPreparationState({
        recovery,
        preparationRun,
        textExtractionStatusUi,
        staleMessage: 'text extraction prepare retry ignored because a newer prepare attempt exists.',
      });
      if (recoveryResult.handled) {
        return;
      }
      if (recoveryResult.stale === true) {
        return;
      }
      preparationRun = recoveryResult.preparationRun;
      preparation = recoveryResult.preparation;

      if (!preparation || preparation.ok !== true) {
        failPreparation(textExtractionStatusUi, preparation, 'text extraction prepare IPC failed:');
        return;
      }

      if (preparation.prepareFailed === true) {
        failPreparation(textExtractionStatusUi, preparation);
        return;
      }

      let latestAttemptId = preparationRun ? preparationRun.attemptId : 0;
      const hasAttemptFreshnessGuard = typeof isLatestTextExtractionPrepareAttempt === 'function';
      if (!hasAttemptFreshnessGuard) {
        log.warn('isLatestTextExtractionPrepareAttempt dependency unavailable; stale prepare protection disabled.');
      }
      if (hasAttemptFreshnessGuard && !isLatestTextExtractionPrepareAttempt(latestAttemptId)) {
        log.info('text extraction prepared result ignored because a newer prepare attempt exists.');
        return;
      }

      let routePreference = '';
      if (preparation.requiresRouteChoice === true) {
        if (forcedRoutePreference === 'native' || forcedRoutePreference === 'ocr') {
          routePreference = forcedRoutePreference;
        } else {
          if (terminationAttempt) return;
          try {
            routePreference = await window.Notify.promptTextExtractionRouteChoice({ preparation });
          } catch (error) {
            textExtractionStatusUi.clearPendingExecutionContext();
            log.error('text extraction route-choice modal failed:', error);
            if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.route_choice_error');
            return;
          }
          if (hasAttemptFreshnessGuard && !isLatestTextExtractionPrepareAttempt(latestAttemptId)) {
            log.info('text extraction route-choice result ignored because a newer prepare attempt exists.');
            return;
          }
          if (routePreference !== 'native' && routePreference !== 'ocr') {
            textExtractionStatusUi.clearPendingExecutionContext();
            log.info('text extraction route-choice cancelled by user.');
            return;
          }
        }
      }

      if (terminationAdmitted) return;

      if (routePreference === 'ocr') {
        const ocrRouteRecovery = await maybeRecoverTextExtractionOcrSetupAndRetry({
          preparation,
          preparationRequest,
          prepareTextExtractionSelectedFile,
          routePreference,
        });
        if (terminationAdmitted) return;
        const ocrRouteRecoveryResult = consumeRecoveryPreparationState({
          recovery: ocrRouteRecovery,
          preparationRun,
          textExtractionStatusUi,
          staleMessage: 'text extraction OCR route prepare retry ignored because a newer prepare attempt exists.',
        });
        if (ocrRouteRecoveryResult.handled) {
          return;
        }
        if (ocrRouteRecoveryResult.stale === true) {
          return;
        }
        preparationRun = ocrRouteRecoveryResult.preparationRun;
        preparation = ocrRouteRecoveryResult.preparation;

        if (!preparation || preparation.ok !== true) {
          failPreparation(textExtractionStatusUi, preparation, 'text extraction OCR route recovery prepare IPC failed:');
          return;
        }

        if (preparation.prepareFailed === true) {
          failPreparation(textExtractionStatusUi, preparation);
          return;
        }

        latestAttemptId = preparationRun ? preparationRun.attemptId : latestAttemptId;
        if (hasAttemptFreshnessGuard && !isLatestTextExtractionPrepareAttempt(latestAttemptId)) {
          log.info('text extraction OCR route preparation ignored because a newer prepare attempt exists.');
          return;
        }
      }

      // Case A handles eligible heavy full-PDF inputs before OCR execution. The user can revise the selection, split the work, or use native text.
      const resolvedRoute = getResolvedOrPreferredRoute(preparation, routePreference);
      if (inspection.isPdf === true
        && resolvedRoute === 'ocr'
        && pdfOptions
        && pdfOptions.pdfPageSelection
        && pdfOptions.pdfPageSelection.mode === 'all'
        && preparation.routeMetadata
        && preparation.routeMetadata.heavySplitEligible === true) {
        if (terminationAttempt) return;
        let singleFileHeavyAction;
        try {
          singleFileHeavyAction = await window.Notify.promptTextExtractionSingleFileHeavyPdf({
            caseKind: 'case_a',
            sourceFileName: preparation.fileInfo && preparation.fileInfo.fileName
              ? preparation.fileInfo.fileName
              : inspection.fileInfo.fileName,
            sourceFileSizeBytes: preparation.fileInfo && preparation.fileInfo.sourceFileSizeBytes
              ? preparation.fileInfo.sourceFileSizeBytes
              : 0,
            totalPages: preparation.routeMetadata.pdfTotalPages || inspection.totalPages || 0,
            providerLimitBytes:
              preparation.routeMetadata
              && preparation.routeMetadata.ocrProviderLimitBytes
                ? preparation.routeMetadata.ocrProviderLimitBytes
                : 0,
            canUseNative: getPreparationRouteOptions(preparation).includes('native'),
          });
        } catch (error) {
          completeAbortFinalization({ textExtractionStatusUi });
          textExtractionStatusUi.clearPendingExecutionContext();
          log.error('text extraction heavy-PDF recovery modal failed:', error);
          if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.heavy_pdf_recovery_error');
          return;
        }
        if (singleFileHeavyAction === 'return_to_pages') {
          await runSharedFlow({
            filePath: normalizedFilePath,
            source,
            actionId,
            skipGuard: true,
            operation,
          });
          return;
        }
        if (singleFileHeavyAction === 'split') {
          const batchFlow = getBatchFlow();
          await batchFlow.startSyntheticSingleFileHeavySplit({
            filePath: normalizedFilePath,
            source: 'single_file_case_a',
            operation,
          });
          return;
        }
        if (singleFileHeavyAction === 'use_native') {
          routePreference = 'native';
        } else {
          return;
        }
      }

      if (terminationAdmitted) return;
      textExtractionStatusUi.setPendingExecutionContext({
        preparation,
        routePreference,
      });
      let execution;
      try {
        execution = await executePreparedTextExtraction({ prepareId: preparation.prepareId, routePreference });
      } catch (error) {
        completeAbortFinalization({ textExtractionStatusUi });
        textExtractionStatusUi.clearPendingExecutionContext();
        log.error('text extraction execution IPC failed unexpectedly:', error);
        if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.execution_error');
        return;
      }
      if (!execution || execution.ok !== true || !execution.result) {
        if (execution?.code === 'ALREADY_ACTIVE') {
          // A rejected request can observe another execution still settling after abort.
          textExtractionStatusUi.clearPendingExecutionContext();
          if (execution.state) {
            textExtractionStatusUi.applyProcessingModeState(execution.state, { source: 'execute_already_active' });
            syncMainInteractionLockUi();
          }
          log.info('text extraction execution rejected because another operation is active.');
          if (!terminationAttempt) {
            window.Notify.toast('renderer.text_extraction.alerts.operation_in_progress', { duration: 'long' });
          }
          return;
        }
        completeAbortFinalization({ textExtractionStatusUi });
        textExtractionStatusUi.clearPendingExecutionContext();
        log.error('text extraction execution IPC failed:', execution);
        if (!terminationAttempt) {
          const key = resolvePrimaryAlertKey(execution, 'renderer.text_extraction.alerts.execution_error');
          if (execution?.code === 'PREPARED_ID_INVALID') {
            window.Notify.toast('renderer.text_extraction.alerts.prepare_invalid', { duration: 'long' });
          } else {
            window.Notify.alert(key);
          }
        }
        return;
      }

      const warningAlertKeys = Array.isArray(execution.warningAlertKeys)
        ? execution.warningAlertKeys
        : [];
      new Set(warningAlertKeys).forEach((alertKey) => {
        if (typeof alertKey === 'string' && alertKey.trim()) {
          if (!terminationAttempt) window.Notify.alert(alertKey);
        }
      });

      if (terminationAdmitted) {
        completeAbortFinalization({ textExtractionStatusUi });
        textExtractionStatusUi.clearPendingExecutionContext();
        return;
      }

      const resultState = execution.result && typeof execution.result.state === 'string'
        ? execution.result.state
        : 'failure';
      if (resultState !== 'cancelled') {
        completeAbortFinalization({ textExtractionStatusUi });
      }
      // Case B recovers after OCR execution rejects an oversized input. Unlike Case A, a retained generated PDF may be available to reveal.
      if (execution.result
        && execution.result.error
        && execution.result.error.code === 'ocr_input_too_large') {
        if (terminationAttempt) return;
        const retainedGeneratedPdf = resolveRetainedGeneratedPdf(execution.result);
        const pdfPageSelection = execution.result.pdfPageSelection
          && typeof execution.result.pdfPageSelection === 'object'
          && !Array.isArray(execution.result.pdfPageSelection)
            ? execution.result.pdfPageSelection
            : null;
        let singleFileHeavyAction;
        try {
          singleFileHeavyAction = await window.Notify.promptTextExtractionSingleFileHeavyPdf({
            caseKind: 'case_b',
            sourceFileName: preparation.fileInfo && preparation.fileInfo.fileName
              ? preparation.fileInfo.fileName
              : inspection.fileInfo.fileName,
            sourceFileSizeBytes: preparation.fileInfo && preparation.fileInfo.sourceFileSizeBytes
              ? preparation.fileInfo.sourceFileSizeBytes
              : 0,
            selectedRangeFromPage: pdfPageSelection && pdfPageSelection.mode === 'range'
              ? pdfPageSelection.fromPage
              : 0,
            selectedRangeToPage: pdfPageSelection && pdfPageSelection.mode === 'range'
              ? pdfPageSelection.toPage
              : 0,
            generatedPdfFileName: execution.result.processingInputFileName || '',
            generatedPdfSizeBytes:
              execution.result.error
              && execution.result.error.detailsSafeForLogs
              && execution.result.error.detailsSafeForLogs.effectiveInputSizeBytes
                ? execution.result.error.detailsSafeForLogs.effectiveInputSizeBytes
                : 0,
            providerLimitBytes:
              execution.result.error
              && execution.result.error.detailsSafeForLogs
              && execution.result.error.detailsSafeForLogs.providerLimitBytes
                ? execution.result.error.detailsSafeForLogs.providerLimitBytes
                : 0,
            canUseNative: getPreparationRouteOptions(preparation).includes('native'),
            retainedGeneratedPdf,
            onRevealGeneratedPdf: retainedGeneratedPdf
              ? () => revealRetainedGeneratedPdf(retainedGeneratedPdf.artifactPath)
              : null,
          });
        } catch (error) {
          log.error('text extraction heavy-PDF recovery modal failed:', error);
          if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.heavy_pdf_recovery_error');
          return;
        }
        if (singleFileHeavyAction === 'return_to_pages') {
          await runSharedFlow({
            filePath: normalizedFilePath,
            source,
            actionId,
            skipGuard: true,
            operation,
          });
          return;
        }
        if (singleFileHeavyAction === 'split') {
          const batchFlow = getBatchFlow();
          await batchFlow.startSyntheticSingleFileHeavySplit({
            filePath: normalizedFilePath,
            source: 'single_file_case_b',
            operation,
          });
          return;
        }
        if (singleFileHeavyAction === 'use_native') {
          await runSharedFlow({
            filePath: normalizedFilePath,
            source,
            actionId,
            skipGuard: true,
            forcedPdfOptions: pdfOptions,
            forcedRoutePreference: 'native',
            operation,
          });
        }
        return;
      }
      if (resultState === 'success') {
        const textApplicability = getSuccessfulTextApplicability(execution.result);
        if (!textApplicability) {
          log.error('Text extraction execution result violated success applicability contract; apply flow blocked.', {
            state: execution.result.state,
            textType: typeof execution.result.text,
            textApplicability: execution.result.textApplicability,
          });
          const executedRoute = execution.result.executedRoute
            || (execution.routeMetadata && execution.routeMetadata.executedRoute)
            || resolvedRoute;
          const alertKey = executedRoute === 'native'
            ? 'renderer.text_extraction.alerts.native.runtime_error'
            : executedRoute === 'ocr'
              ? 'renderer.text_extraction.alerts.ocr.runtime_error'
              : 'renderer.text_extraction.alerts.execution_error';
          if (!terminationAttempt) window.Notify.alert(alertKey);
          return;
        }
        if (typeof getClipboardRepeatCount !== 'function') {
          log.warn('getClipboardRepeatCount dependency unavailable; using default repeat count fallback.');
        }
        const defaultRepeat = typeof getClipboardRepeatCount === 'function'
          ? getClipboardRepeatCount()
          : 1;
        const retainedGeneratedPdf = resolveRetainedGeneratedPdf(execution.result);
        let applyChoice = null;
        if (terminationAttempt) return;
        try {
          applyChoice = await window.Notify.promptTextExtractionApplyChoice({
            defaultRepeat,
            elapsedValueText: textExtractionStatusUi.getFinalElapsedValueText(),
            maxRepeat: MAX_CLIPBOARD_REPEAT,
            textApplicability,
            retainedGeneratedPdf: retainedGeneratedPdf
              ? { fileName: retainedGeneratedPdf.fileName }
              : null,
            onRevealGeneratedPdf: retainedGeneratedPdf
              ? () => revealRetainedGeneratedPdf(retainedGeneratedPdf.artifactPath)
              : null,
          });
        } catch (error) {
          log.error('text extraction apply modal failed:', error);
          if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.result_modal_error');
          return;
        }
        if (!applyChoice) {
          if (textApplicability === 'applicable') {
            log.info('text extraction apply choice cancelled by user.');
          }
          return;
        }
        if (terminationAdmitted) return;

        if (textApplicability !== 'applicable') {
          return;
        }

        if (typeof applyTextViaCanonicalPath !== 'function') {
          textExtractionStatusUi.clearPendingExecutionContext();
          log.error('applyTextViaCanonicalPath dependency unavailable; apply flow blocked.');
          if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.apply_error');
          return;
        }
        if (typeof hasCurrentTextSubscription !== 'function' || !hasCurrentTextSubscription()) {
          textExtractionStatusUi.clearPendingExecutionContext();
          log.error('current-text-updated subscription unavailable; apply flow blocked.');
          if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.apply_error');
          return;
        }

        let applyResult;
        try {
          applyResult = await applyTextViaCanonicalPath({
            mode: applyChoice.mode,
            textToApply: execution.result.text,
            repeatCount: applyChoice.repetitions,
          });
        } catch (error) {
          completeAbortFinalization({ textExtractionStatusUi });
          textExtractionStatusUi.clearPendingExecutionContext();
          log.error('text extraction text application failed unexpectedly:', error);
        }
        if (!terminationAttempt) {
          try {
            if (!applyResult || applyResult.ok !== true) {
              const code = applyResult && applyResult.code;
              const noticeKey = code === 'PAYLOAD_TOO_LARGE'
                ? 'renderer.text_extraction.alerts.apply_result_too_large'
                : code === 'TEXT_LIMIT'
                  ? 'renderer.text_extraction.alerts.apply_result_append_limit'
                  : 'renderer.text_extraction.alerts.apply_error';
              window.Notify.alert(noticeKey);
            } else if (applyResult.truncated) {
              window.Notify.toast('renderer.main.alerts.apply_truncated', { duration: 'long' });
            }
          } catch (error) {
            log.error('Extraction text application notice failed:', error);
          }
        }
        return;
      }

      const primaryAlertKey = resolvePrimaryAlertKey(execution);
      if (primaryAlertKey === 'renderer.text_extraction.alerts.native.cancelled'
        || primaryAlertKey === 'renderer.text_extraction.alerts.ocr.cancelled') {
        completeAbortFinalization({
          textExtractionStatusUi,
          notifyCompletion: true,
        });
        return;
      }
      if (!terminationAttempt) window.Notify.alert(primaryAlertKey);
    } catch (error) {
      completeAbortFinalization({ textExtractionStatusUi });
      textExtractionStatusUi.clearPendingExecutionContext();
      log.error(`Error handling text extraction ${source} entrypoint:`, error);
      if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
    }
  }

  // =============================================================================
  // Public entrypoints
  // =============================================================================
  async function runFromFilePaths({
    filePaths,
    source,
    actionId,
    skipGuard = false,
    operation,
  }) {
    const normalizedFilePaths = Array.isArray(filePaths)
      ? filePaths.map((value) => normalizeFilePath(value)).filter(Boolean)
      : [];
    if (normalizedFilePaths.length > 1) {
      const batchFlow = getBatchFlow();
      await batchFlow.startFromSelectedFiles({
        filePaths: normalizedFilePaths,
        source,
        actionId,
        skipGuard,
        operation,
      });
      return;
    }

    await runSharedFlow({
      filePath: normalizedFilePaths[0] || '',
      source,
      actionId,
      skipGuard,
      operation,
    });
  }

  async function startFromPicker() {
    await runAdmittedOperation({
      source: 'picker',
      actionId: 'text-extraction-entrypoint',
    }, async (operation) => {
      const { guardUserAction } = requireConfiguredDeps();
      if (typeof guardUserAction !== 'function') {
        log.error('guardUserAction dependency missing; picker entrypoint blocked.');
        return;
      }
      if (!guardUserAction('text-extraction-entrypoint')) return;
      if (hasBlockingModalOpen()) {
        log.info('text extraction picker entry blocked because a main-window modal is open.');
        return;
      }

      try {
        if (!(await canStartTextExtraction())) return;
        if (terminationAdmitted) return;

        const openTextExtractionPicker = getOptionalElectronMethod('openTextExtractionPicker', {
          unavailableMessage: 'openTextExtractionPicker unavailable; text extraction entrypoint skipped.'
        });
        let picker;
        if (openTextExtractionPicker) {
          try {
            picker = await openTextExtractionPicker();
            if (picker?.ok !== true) log.error('text extraction picker failed:', picker);
          } catch (error) {
            log.error('text extraction picker request failed:', error);
          }
        }
        const hasSelection = retainSelection(operation, picker);
        if (terminationAdmitted || picker?.canceled === true) return;
        if (!hasSelection) {
          if (!terminationAttempt) window.Notify.toast('renderer.text_extraction.alerts.picker_error', { duration: 'long' });
          return;
        }
        await runFromFilePaths({
          filePaths: picker.filePaths,
          source: 'picker',
          actionId: 'text-extraction-entrypoint',
          skipGuard: true,
          operation,
        });
      } catch (error) {
        log.error('Error handling text extraction picker entrypoint:', error);
        if (!terminationAttempt) window.Notify.alert('renderer.text_extraction.alerts.start_error');
      }
    });
  }

  async function startFromDrop() {
    const source = 'drop';
    const actionId = 'text-extraction-drop';
    await runAdmittedOperation({ source, actionId }, async (operation) => {
      const claim = getOptionalElectronMethod('claimTextExtractionDrop', {
        unavailableMessage: 'claimTextExtractionDrop unavailable; dropped files cannot be admitted.',
      });
      let dropped;
      try {
        dropped = await claim?.();
      } catch (error) {
        log.warn('Dropped file selection failed:', error);
      }
      const hasSelection = retainSelection(operation, dropped);
      if (terminationAdmitted) return;
      if (!hasSelection) {
        if (!terminationAttempt) window.Notify.toast('renderer.text_extraction.alerts.drop_invalid_file');
        return;
      }
      await runFromFilePaths({
        filePaths: dropped.filePaths,
        source,
        actionId,
        operation,
      });
    });
  }

  // =============================================================================
  // Module surface
  // =============================================================================
  window.TextExtractionEntry = {
    configure,
    beginTerminationAttempt,
    admitTermination,
    releaseTerminationAttempt,
    waitForTerminationSettlement,
    isTerminationAttempt: () => terminationAttempt,
    isTerminationAdmitted: () => terminationAdmitted,
    startFromDrop,
    startFromPicker,
    isCurrentOperation,
    isOperationActive,
  };
})();

// =============================================================================
// End of public/js/text_extraction_entry.js
// =============================================================================
