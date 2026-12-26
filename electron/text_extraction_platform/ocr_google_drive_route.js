// electron/text_extraction_platform/ocr_google_drive_route.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Google Drive-backed extraction execution route for text extraction.
// Responsibilities:
// - Read source-file metadata and reject unsupported Google-backed inputs.
// - Build Google OAuth and Drive clients from stored credentials and token data.
// - Upload/convert source files, export extracted text, and retry rate-limited steps.
// - Classify provider/runtime failures into stable route result codes.
// - Clean up temporary provider and local normalization artifacts after execution.

// =============================================================================
// Imports
// =============================================================================

const fs = require('fs');
const path = require('path');
const Log = require('../log');
const {
  OCR_IMAGE_UPLOAD_LIMIT_MB,
  OCR_CANCEL_CREATE_GRACE_MS,
  OCR_CANCEL_DELETE_GRACE_MS,
} = require('../constants_main');
const { google } = require('googleapis');
const {
  PROVIDER_API_DISABLED_CODE,
  parseGoogleProviderFailure,
} = require('./ocr_google_drive_provider_failure');
const {
  classifyCommonGoogleProviderFailure,
  isRetryableGoogleProviderRateLimit,
} = require('./ocr_google_drive_provider_failure_classification');
const { readGoogleOAuthCredentialsFile } = require('./ocr_google_drive_credentials_file');
const { classifyTokenReadFailure, readEncryptedTokenFile } = require('./ocr_google_drive_token_storage');
const { getTerminationSignal } = require('./ocr_google_drive_operation');
const { normalizeImageForOcrUpload } = require('./ocr_image_normalization');
const {
  buildGoogleOAuthClient,
  describePersistedGoogleToken,
} = require('./ocr_google_drive_oauth_client');
const {
  OCR_PROVIDER_LIMIT_BYTES,
  OCR_PROVIDER_LIMIT_MB,
  bytesToMegabytes,
} = require('./text_extraction_heavy_pdf_split_core');
const { getOcrSourceMimeTypeForExt } = require('./text_extraction_supported_formats');

// =============================================================================
// Constants / config
// =============================================================================

const MAX_RATE_LIMIT_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 300;
const MAX_RETRY_DELAY_MS = 1500;
const OCR_IMAGE_UPLOAD_LIMIT_BYTES = OCR_IMAGE_UPLOAD_LIMIT_MB * 1024 * 1024;

const log = Log.get('text-extraction-ocr-google-drive-route');

// =============================================================================
// Helpers
// =============================================================================

function toSafeErrorMessage(error) {
  return String(error && error.message ? error.message : error || '');
}

function toSafeErrorName(error) {
  return String(error && error.name ? error.name : 'Error');
}

function getFileInfo(filePath) {
  const absoluteFilePath = path.resolve(String(filePath || ''));
  const extWithDot = path.extname(absoluteFilePath).toLowerCase();
  const sourceMimeType = getOcrSourceMimeTypeForExt(extWithDot);
  const sourceFileKind = extWithDot === '.pdf'
    ? 'pdf'
    : (sourceMimeType.startsWith('image/') ? 'image' : (sourceMimeType ? 'text_document' : 'unknown'));

  return {
    absoluteFilePath,
    sourceFileExt: extWithDot.startsWith('.') ? extWithDot.slice(1) : extWithDot,
    sourceFileName: path.basename(absoluteFilePath),
    sourceMimeType,
    sourceFileKind,
  };
}

function buildError(code, message, detailsSafeForLogs = {}) {
  return {
    code,
    message,
    detailsSafeForLogs,
  };
}

function buildResult({
  state,
  provenance,
  text = '',
  warnings = [],
  summary = '',
  error = null,
}) {
  return {
    state,
    executedRoute: state === 'precondition_rejected' ? null : 'ocr',
    text,
    warnings,
    summary,
    provenance,
    error,
  };
}

function buildResultWithError({
  state = 'failure',
  summary = '',
  provenance,
  code,
  message,
  detailsSafeForLogs = {},
}) {
  return buildResult({
    state,
    summary,
    provenance,
    error: buildError(code, message, detailsSafeForLogs),
  });
}

function buildPreflightResultWithError({
  summary = '',
  provenance,
  code,
  message,
  detailsSafeForLogs = {},
}) {
  return buildResultWithError({
    summary,
    provenance,
    code,
    message,
    detailsSafeForLogs: {
      stage: 'preflight',
      ...detailsSafeForLogs,
    },
  });
}

function classifyPersistedTokenReadFailure(tokenReadCode) {
  const code = classifyTokenReadFailure(tokenReadCode);
  if (code === 'ocr_activation_required') {
    return {
      code: 'ocr_activation_required',
      summary: 'OCR route failed before upload: activation is required.',
      message: 'OCR activation is required before running extraction.',
    };
  }
  if (code === 'ocr_token_state_invalid') {
    return {
      code: 'ocr_token_state_invalid',
      summary: 'OCR route failed before upload: saved token state is invalid.',
      message: 'Saved Google OCR sign-in state is invalid. Reconnect and try again.',
    };
  }
  return {
    code: 'platform_runtime_failed',
    summary: 'OCR route failed before upload: token state could not be read.',
    message: 'Google OCR token state could not be read due to a runtime/platform error.',
  };
}

function parseProviderFailure(error) {
  return parseGoogleProviderFailure(error, toSafeErrorMessage(error));
}

function classifyCommonFailure(parsedFailure) {
  return classifyCommonGoogleProviderFailure(parsedFailure).code;
}

function isRetryableRateLimit(parsedFailure) {
  return isRetryableGoogleProviderRateLimit(parsedFailure);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isAbortFailure(error) {
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (current.name === 'AbortError' || current.code === 'ABORT_ERR' || current.code === 'AbortError') return true;
    current = current.cause;
  }
  return false;
}

async function runCancellationAwareStage({ oauthClient, cancellationSignal, graceMs, onInterrupt, run }) {
  if (!cancellationSignal) return run(undefined);

  const stageController = new AbortController();
  const originalTransporter = oauthClient.transporter;
  let timer = null;
  const interrupt = () => {
    if (onInterrupt) onInterrupt();
    stageController.abort();
  };
  const onCancel = () => {
    if (graceMs === 0) interrupt();
    else timer = setTimeout(interrupt, graceMs);
  };
  if (originalTransporter && typeof originalTransporter.request === 'function') {
    const transporter = Object.create(originalTransporter);
    transporter.request = (options = {}) => originalTransporter.request.call(originalTransporter, {
      ...options,
      signal: options.signal && options.signal !== stageController.signal
        ? AbortSignal.any([options.signal, stageController.signal])
        : stageController.signal,
    });
    oauthClient.transporter = transporter;
  }
  cancellationSignal.addEventListener('abort', onCancel, { once: true });
  if (cancellationSignal.aborted) onCancel();
  try {
    return await run(stageController.signal);
  } finally {
    cancellationSignal.removeEventListener('abort', onCancel);
    if (timer) clearTimeout(timer);
    if (originalTransporter) oauthClient.transporter = originalTransporter;
  }
}

function ensureNotAborted(isAborted) {
  if (typeof isAborted === 'function' && isAborted()) {
    const abortError = new Error('Extraction cancelled by user.');
    abortError.code = 'aborted_by_user';
    throw abortError;
  }
}

function getErrorCode(error) {
  return String(error && error.code ? error.code : '');
}

function getErrorDetailsSafeForLogs(error) {
  return error && error.detailsSafeForLogs && typeof error.detailsSafeForLogs === 'object'
    ? error.detailsSafeForLogs
    : {};
}

function buildFailureLogDetails(fileInfo, result) {
  const safeResult = result && typeof result === 'object' ? result : {};
  const safeError = safeResult.error && typeof safeResult.error === 'object'
    ? safeResult.error
    : {};
  const safeDetails = safeError.detailsSafeForLogs && typeof safeError.detailsSafeForLogs === 'object'
    ? safeError.detailsSafeForLogs
    : {};
  const safeProvenance = safeResult.provenance && typeof safeResult.provenance === 'object'
    ? safeResult.provenance
    : {};
  const safeMetadata = safeProvenance.metadataSafeForLogs
    && typeof safeProvenance.metadataSafeForLogs === 'object'
      ? safeProvenance.metadataSafeForLogs
      : {};

  return {
    sourceFileExt: fileInfo.sourceFileExt,
    sourceFileKind: fileInfo.sourceFileKind,
    errorCode: String(safeError.code || ''),
    summary: String(safeResult.summary || ''),
    ...safeMetadata,
    ...safeDetails,
  };
}

function stripUtf8BomPrefix(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function readUploadInputStats(uploadInput, fileInfo) {
  const candidatePath = uploadInput && typeof uploadInput.uploadFilePath === 'string'
    ? uploadInput.uploadFilePath
    : fileInfo.absoluteFilePath;
  const candidateName = uploadInput && typeof uploadInput.uploadFileName === 'string'
    ? uploadInput.uploadFileName
    : fileInfo.sourceFileName;
  const resolvedPath = path.resolve(String(candidatePath || ''));
  const stats = fs.statSync(resolvedPath);
  return {
    absoluteFilePath: resolvedPath,
    fileName: String(candidateName || '').trim(),
    sizeBytes: Number.isFinite(stats.size) ? Math.floor(stats.size) : 0,
  };
}

function resolveOcrUploadLimit(fileInfo) {
  if (fileInfo && fileInfo.sourceFileKind === 'image') {
    return {
      limitBytes: OCR_IMAGE_UPLOAD_LIMIT_BYTES,
      limitMB: OCR_IMAGE_UPLOAD_LIMIT_MB,
      inclusive: true,
      failureCode: 'ocr_image_upload_too_large',
      failureReason: 'ocr_image_upload_too_large',
      summary: 'OCR route blocked before upload: image upload exceeds Google OCR size limit.',
      message: 'Effective image upload exceeds the size accepted by Google OCR and was not uploaded.',
    };
  }

  return {
    limitBytes: OCR_PROVIDER_LIMIT_BYTES,
    limitMB: OCR_PROVIDER_LIMIT_MB,
    inclusive: false,
    failureCode: 'ocr_input_too_large',
    failureReason: 'ocr_input_too_large',
    summary: 'OCR route blocked before upload: OCR input exceeds provider size limit.',
    message: 'Effective OCR input exceeds the provider size limit and was not uploaded.',
  };
}

function exceedsUploadLimit(sizeBytes, uploadLimit) {
  const safeSizeBytes = Number.isFinite(sizeBytes) ? Math.floor(sizeBytes) : 0;
  if (!uploadLimit || !Number.isFinite(uploadLimit.limitBytes)) return false;
  return uploadLimit.inclusive === true
    ? safeSizeBytes >= uploadLimit.limitBytes
    : safeSizeBytes > uploadLimit.limitBytes;
}

function isLeadingSeparatorOnlyLine(lineText) {
  return /^[ _-]{6,}$/.test(stripUtf8BomPrefix(lineText));
}

function sanitizeLeadingOcrSeparatorArtifact(rawText) {
  const normalizedText = String(rawText || '');
  if (!normalizedText) {
    return {
      text: normalizedText,
      strippedLeadingSeparator: false,
    };
  }

  const newlineMatch = normalizedText.match(/\r\n|\r|\n/);
  const newline = newlineMatch ? newlineMatch[0] : '\n';
  const normalizedNewlines = normalizedText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const lines = normalizedNewlines.split('\n');

  if (!isLeadingSeparatorOnlyLine(lines[0] || '')) {
    return {
      text: normalizedText,
      strippedLeadingSeparator: false,
    };
  }

  let startIndex = 1;
  if ((lines[1] || '') === '') {
    startIndex = 2;
  }

  return {
    text: lines.slice(startIndex).join(newline),
    strippedLeadingSeparator: true,
  };
}

async function runWithRateLimitRetry({ operationName, isAborted, isInterrupted, fn }) {
  let attempt = 0;

  while (attempt < MAX_RATE_LIMIT_ATTEMPTS) {
    attempt += 1;
    ensureNotAborted(isAborted);

    try {
      return await fn();
    } catch (error) {
      if ((typeof isAborted === 'function' && isAborted())
        || (typeof isInterrupted === 'function' && isInterrupted())) {
        throw error;
      }
      const parsedFailure = parseProviderFailure(error);
      const retryable = isRetryableRateLimit(parsedFailure);
      if (retryable && attempt < MAX_RATE_LIMIT_ATTEMPTS) {
        const waitMs = Math.min(MAX_RETRY_DELAY_MS, BASE_RETRY_DELAY_MS * (2 ** (attempt - 1)));
        log.warn('Retrying OCR operation after rate-limit response:', {
          operationName,
          attempt,
          nextAttemptInMs: waitMs,
          statusCode: parsedFailure.statusCode,
          reasonCode: String(parsedFailure.errorsReason || parsedFailure.errorInfoReason || ''),
        });
        await sleep(waitMs);
        continue;
      }
      throw error;
    }
  }

  throw new Error(`OCR operation retries exhausted: ${operationName}`);
}

function buildFailureResult({ stage, provenance, parsedFailure, error }) {
  const commonCode = classifyCommonFailure(parsedFailure);
  if (commonCode) {
    let message = 'OCR extraction failed due to auth/quota/connectivity constraints.';
    if (commonCode === PROVIDER_API_DISABLED_CODE) {
      message =
        'OCR extraction failed because the required Google API/service is disabled for the configured Google project.';
    } else if (parsedFailure.reasonConflict) {
      message = 'OCR extraction failed due to conflicting provider error signals.';
    }

    return buildResult({
      state: 'failure',
      summary: 'OCR route failed due to provider/runtime constraints.',
      provenance,
      error: buildError(
        commonCode,
        message,
        {
          stage,
          statusCode: parsedFailure.statusCode,
          reasonCode: String(parsedFailure.errorsReason || parsedFailure.errorInfoReason || ''),
          errorsReason: String(parsedFailure.errorsReason || ''),
          errorInfoReason: String(parsedFailure.errorInfoReason || ''),
          providerStatus: String(parsedFailure.providerStatus || ''),
          providerService: String(parsedFailure.providerService || ''),
          providerConsumer: String(parsedFailure.providerConsumer || ''),
          reasonConflict: !!parsedFailure.reasonConflict,
          networkErrorCode: parsedFailure.networkErrorCode,
          providerMessagePresent: !!parsedFailure.providerMessage,
        }
      ),
    });
  }

  return buildResult({
    state: 'failure',
    summary: 'OCR route failed during provider workflow.',
    provenance,
    error: buildError(
      stage === 'export' ? 'ocr_export_failed' : 'ocr_conversion_failed',
      stage === 'export'
        ? 'OCR failed while exporting converted text.'
        : 'OCR failed while uploading/converting source file.',
      {
        stage,
        errorName: toSafeErrorName(error),
        errorMessage: toSafeErrorMessage(error),
        statusCode: parsedFailure.statusCode,
        reasonCode: String(parsedFailure.errorsReason || parsedFailure.errorInfoReason || ''),
        errorsReason: String(parsedFailure.errorsReason || ''),
        errorInfoReason: String(parsedFailure.errorInfoReason || ''),
        providerStatus: String(parsedFailure.providerStatus || ''),
        providerService: String(parsedFailure.providerService || ''),
        providerConsumer: String(parsedFailure.providerConsumer || ''),
        providerMessage: String(parsedFailure.providerMessage || ''),
        networkErrorCode: parsedFailure.networkErrorCode,
      }
    ),
  });
}

// =============================================================================
// Route execution
// =============================================================================

async function runGoogleDriveOcrRoute({
  filePath,
  credentialsPath,
  tokenPath,
  bundledCredentialsFailureCode = '',
  bundledCredentialsFailureReason = '',
  bundledCredentialsFailureDetailsSafeForLogs = {},
  ocrLanguage = '',
  isAborted,
  cancellationSignal,
} = {}) {
  const fileInfo = getFileInfo(filePath);
  const provenance = {
    sourceFileName: fileInfo.sourceFileName,
    sourceFileExt: fileInfo.sourceFileExt,
    sourceFileKind: fileInfo.sourceFileKind,
    ocrProvider: 'google_drive_docs_conversion',
    metadataSafeForLogs: {},
  };

  if (!fileInfo.absoluteFilePath || !fs.existsSync(fileInfo.absoluteFilePath)) {
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: source file is missing.',
      provenance,
      code: 'unreadable_or_corrupt',
      message: 'Selected file is missing or unreadable.',
      detailsSafeForLogs: {
        reason: 'missing_source_file',
      },
    });
  }

  if (!fileInfo.sourceMimeType) {
    return buildPreflightResultWithError({
      summary: 'OCR route blocked: unsupported source format.',
      provenance,
      code: 'unsupported_format',
      message: 'Selected file format is not supported by OCR route.',
      detailsSafeForLogs: {
        reason: 'unsupported_extension',
        sourceFileExt: fileInfo.sourceFileExt,
      },
    });
  }

  if (bundledCredentialsFailureCode) {
    const message = bundledCredentialsFailureCode === 'credentials_missing'
      ? 'OCR credentials are missing.'
      : (bundledCredentialsFailureCode === 'credentials_invalid'
        ? 'OCR credentials are invalid.'
        : 'OCR credentials could not be prepared due to a runtime/platform error.');
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: bundled credentials are unavailable.',
      provenance,
      code: bundledCredentialsFailureCode,
      message,
      detailsSafeForLogs: {
        reason: bundledCredentialsFailureReason || 'bundled_credentials_unavailable',
        ...bundledCredentialsFailureDetailsSafeForLogs,
      },
    });
  }

  let credentialsJson = null;
  let snapshot;

  const credentialsRead = readGoogleOAuthCredentialsFile(credentialsPath);
  if (!credentialsRead.ok) {
    const credentialsCode = credentialsRead.code === 'missing_file'
      ? 'credentials_missing'
      : 'credentials_invalid';
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: credentials missing or invalid.',
      provenance,
      code: credentialsCode,
      message: 'OCR credentials are missing or invalid.',
      detailsSafeForLogs: {
        reason: credentialsCode,
        credentialsReadCode: credentialsRead.code || 'invalid_shape',
        errorName: credentialsRead.errorName || '',
      },
    });
  }
  credentialsJson = credentialsRead.parsed;

  const terminationSignal = getTerminationSignal();
  const preflightAborted = () => terminationSignal.aborted || cancellationSignal?.aborted
    || (typeof isAborted === 'function' && isAborted());
  try {
    ensureNotAborted(preflightAborted);
    snapshot = await readEncryptedTokenFile(tokenPath);
    ensureNotAborted(preflightAborted);
    snapshot.assertCurrent();
  } catch (error) {
    if (preflightAborted()) {
      return buildResultWithError({
        state: 'cancelled',
        summary: 'OCR route cancelled before upload.',
        provenance,
        code: 'aborted_by_user',
        message: 'OCR extraction was cancelled by user.',
        detailsSafeForLogs: { stage: 'preflight', reason: 'user_abort' },
      });
    }
    const tokenReadCode = error?.code || 'token_read_failed';
    const tokenFailure = classifyPersistedTokenReadFailure(tokenReadCode);
    return buildPreflightResultWithError({
      summary: tokenFailure.summary,
      provenance,
      code: tokenFailure.code,
      message: tokenFailure.message,
      detailsSafeForLogs: {
        reason: 'token_read_failed',
        tokenReadCode,
        errorName: toSafeErrorName(error),
      },
    });
  }

  const tokenState = describePersistedGoogleToken(snapshot.tokenPayload);
  if (!tokenState.acceptablePersistedTokenShape) {
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: saved token state is invalid.',
      provenance,
      code: 'ocr_token_state_invalid',
      message: 'Saved Google OCR sign-in state is invalid. Reconnect and try again.',
      detailsSafeForLogs: {
        reason: 'invalid_token_shape',
      },
    });
  }

  let oauthClient = null;
  try {
    oauthClient = buildGoogleOAuthClient(credentialsJson, snapshot.tokenPayload);
  } catch (error) {
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: OAuth client initialization failed.',
      provenance,
      code: 'auth_failed',
      message: 'OCR authentication is invalid. Reconnect your account.',
      detailsSafeForLogs: {
        reason: 'oauth_client_init_failed',
        errorName: toSafeErrorName(error),
      },
    });
  }

  snapshot.requestRotation?.(cancellationSignal);

  let drive = null;
  try {
    drive = google.drive({ version: 'v3', auth: oauthClient });
  } catch (error) {
    return buildPreflightResultWithError({
      summary: 'OCR route failed before upload: Drive client initialization failed.',
      provenance,
      code: 'platform_runtime_failed',
      message: 'Google Drive OCR runtime could not initialize the Drive client.',
      detailsSafeForLogs: {
        reason: 'drive_client_init_failed',
        errorName: toSafeErrorName(error),
      },
    });
  }
  let tempDocumentId = '';
  let result = null;
  const cleanupWarnings = [];
  let uploadInput = null;
  let createInterrupted = false;
  let createInFlight = false;
  let createAttempted = false;
  let createFailureAmbiguous = false;
  let createOutcomeUnknown = false;
  let exportInterrupted = false;
  let deleteInterrupted = false;

  try {
    ensureNotAborted(isAborted);
    uploadInput = await normalizeImageForOcrUpload({ fileInfo });
    if (uploadInput && uploadInput.metadataSafeForLogs && typeof uploadInput.metadataSafeForLogs === 'object') {
      provenance.metadataSafeForLogs = {
        ...provenance.metadataSafeForLogs,
        ...uploadInput.metadataSafeForLogs,
      };
    }

    const uploadInputStats = readUploadInputStats(uploadInput, fileInfo);
    const uploadLimit = resolveOcrUploadLimit(fileInfo);
    if (exceedsUploadLimit(uploadInputStats.sizeBytes, uploadLimit)) {
      result = buildPreflightResultWithError({
        summary: uploadLimit.summary,
        provenance,
        code: uploadLimit.failureCode,
        message: uploadLimit.message,
        detailsSafeForLogs: {
          reason: uploadLimit.failureReason,
          effectiveInputFileName: uploadInputStats.fileName,
          effectiveInputSizeBytes: uploadInputStats.sizeBytes,
          effectiveInputSizeMB: bytesToMegabytes(uploadInputStats.sizeBytes),
          providerLimitBytes: uploadLimit.limitBytes,
          providerLimitMB: uploadLimit.limitMB,
          uploadStatus: 'not_uploaded',
        },
      });
    } else {
      const createRequest = {
        requestBody: {
          name: uploadInput && uploadInput.uploadFileName
            ? uploadInput.uploadFileName
            : fileInfo.sourceFileName,
          mimeType: 'application/vnd.google-apps.document',
        },
        media: {
          mimeType: uploadInput && uploadInput.uploadMimeType
            ? uploadInput.uploadMimeType
            : fileInfo.sourceMimeType,
          body: fs.createReadStream(
            uploadInput && uploadInput.uploadFilePath
              ? uploadInput.uploadFilePath
              : fileInfo.absoluteFilePath
          ),
        },
        fields: 'id,name',
      };
      if (typeof ocrLanguage === 'string' && ocrLanguage.trim()) {
        createRequest.ocrLanguage = ocrLanguage.trim();
      }

      const uploadStream = createRequest.media.body;
      let createResponse;
      try {
        createResponse = await runCancellationAwareStage({
          oauthClient,
          cancellationSignal,
          graceMs: OCR_CANCEL_CREATE_GRACE_MS,
          onInterrupt: () => {
            createInterrupted = createInFlight;
            uploadStream.destroy();
          },
          run: (signal) => runWithRateLimitRetry({
            operationName: 'upload_convert',
            isAborted,
            fn: async () => {
              createAttempted = true;
              createInFlight = true;
              try {
                return await drive.files.create(createRequest, signal ? { signal } : undefined);
              } catch (error) {
                const status = Number(error && error.response && error.response.status);
                // A server error or timeout does not establish whether conversion completed.
                createFailureAmbiguous = !Number.isInteger(status)
                  || status < 400 || status >= 500 || status === 408;
                throw error;
              } finally {
                createInFlight = false;
              }
            },
          }),
        });
      } finally {
        if (cancellationSignal && cancellationSignal.aborted && !uploadStream.destroyed) {
          uploadStream.destroy();
        }
        if (cancellationSignal && cancellationSignal.aborted && !uploadStream.closed) {
          await new Promise((resolve) => uploadStream.once('close', resolve));
        }
      }

      tempDocumentId = createResponse && createResponse.data && createResponse.data.id
        ? String(createResponse.data.id)
        : '';
      if (!tempDocumentId) {
        throw new Error('Missing temporary converted document ID.');
      }

      ensureNotAborted(isAborted);

      const exportResponse = await runCancellationAwareStage({
        oauthClient,
        cancellationSignal,
        graceMs: 0,
        onInterrupt: () => { exportInterrupted = true; },
        run: (signal) => runWithRateLimitRetry({
          operationName: 'export_text',
          isAborted,
          fn: async () => drive.files.export(
            {
              fileId: tempDocumentId,
              mimeType: 'text/plain',
            },
            { responseType: 'arraybuffer', ...(signal ? { signal } : {}) }
          ),
        }),
      });

      ensureNotAborted(isAborted);

      const extractedText = Buffer.from(exportResponse.data || '').toString('utf8');
      const sanitizedExtraction = sanitizeLeadingOcrSeparatorArtifact(extractedText);
      const warnings = [];
      if (sanitizedExtraction.strippedLeadingSeparator) {
        warnings.push('ocr_leading_separator_artifact_stripped');
      }
      if (!sanitizedExtraction.text.trim()) {
        warnings.push('empty_extraction');
      }

      result = buildResult({
        state: 'success',
        text: sanitizedExtraction.text,
        warnings,
        summary: 'OCR route succeeded.',
        provenance,
        error: null,
      });
    }
  } catch (error) {
    if (error && error.cleanupWarning) {
      cleanupWarnings.push(error.cleanupWarning);
    }
    const errorCode = getErrorCode(error);
    const cancelledTransport = (createInterrupted || exportInterrupted) && isAbortFailure(error);
    if (!tempDocumentId && createAttempted && cancellationSignal && cancellationSignal.aborted
      && (createInterrupted || createFailureAmbiguous)) {
      createOutcomeUnknown = true;
    }

    if (errorCode === 'aborted_by_user' || (cancellationSignal && cancellationSignal.aborted)) {
      if (errorCode !== 'aborted_by_user' && !cancelledTransport) {
        const failure = parseProviderFailure(error);
        log.warn('OCR operation failed during cancellation:', {
          stage: tempDocumentId ? 'export' : 'upload_convert',
          errorCode,
          statusCode: failure.statusCode,
          reasonCode: String(failure.errorsReason || failure.errorInfoReason || ''),
          providerStatus: String(failure.providerStatus || ''),
          networkErrorCode: failure.networkErrorCode,
        });
      }
      result = buildResultWithError({
        state: 'cancelled',
        summary: 'OCR route cancelled by user.',
        provenance,
        code: 'aborted_by_user',
        message: 'OCR extraction was cancelled by user.',
        detailsSafeForLogs: {
          stage: 'runtime',
          reason: 'user_abort',
        },
      });
    } else if (errorCode === 'image_normalizer_unavailable') {
      result = buildPreflightResultWithError({
        summary: 'OCR route failed before upload: image normalizer is unavailable.',
        provenance,
        code: 'platform_runtime_failed',
        message: 'OCR preprocessing runtime is unavailable in this app build.',
        detailsSafeForLogs: {
          reason: 'image_normalizer_unavailable',
          errorName: toSafeErrorName(error),
          errorMessage: toSafeErrorMessage(error),
          ...getErrorDetailsSafeForLogs(error),
        },
      });
    } else if (errorCode === 'source_to_png_conversion_failed') {
      const sourceFileExtUpper = String(
        getErrorDetailsSafeForLogs(error).sourceFileExt || fileInfo.sourceFileExt || 'image'
      ).toUpperCase();
      result = buildPreflightResultWithError({
        summary: `OCR route failed before upload: ${sourceFileExtUpper}-to-PNG normalization failed.`,
        provenance,
        code: 'unreadable_or_corrupt',
        message: `Selected ${sourceFileExtUpper} file could not be converted for OCR upload.`,
        detailsSafeForLogs: {
          reason: 'source_to_png_conversion_failed',
          errorName: toSafeErrorName(error),
          errorMessage: toSafeErrorMessage(error),
          ...getErrorDetailsSafeForLogs(error),
        },
      });
    } else {
      const stage = tempDocumentId ? 'export' : 'upload_convert';
      const parsedFailure = parseProviderFailure(error);
      result = buildFailureResult({
        stage,
        provenance,
        parsedFailure,
        error,
      });
    }
  } finally {
    if ((createInterrupted || createOutcomeUnknown) && !tempDocumentId) {
      cleanupWarnings.push({ origin: 'remote', warningCode: 'cleanup:ocr_create_outcome_unknown' });
      log.warn('OCR create during cancellation has an unknown temporary document outcome.');
    }
    if (tempDocumentId) {
      try {
        await runCancellationAwareStage({
          oauthClient,
          cancellationSignal,
          graceMs: OCR_CANCEL_DELETE_GRACE_MS,
          onInterrupt: () => { deleteInterrupted = true; },
          run: (signal) => runWithRateLimitRetry({
            operationName: 'cleanup_delete_temp_doc',
            isAborted: () => false,
            isInterrupted: () => !!(signal && signal.aborted),
            fn: async () => {
              if (signal && signal.aborted) throw new Error('OCR cleanup interrupted.');
              return drive.files.delete({ fileId: tempDocumentId }, signal ? { signal } : undefined);
            },
          }),
        });
      } catch (error) {
        const parsedCleanupFailure = parseProviderFailure(error);
        const cleanupCode = deleteInterrupted
          ? 'ocr_delete_outcome_unknown'
          : (classifyCommonFailure(parsedCleanupFailure) || 'ocr_cleanup_failed');
        cleanupWarnings.push({ origin: 'remote', warningCode: `cleanup:${cleanupCode}` });
        log.warn('OCR cleanup delete temp document failed (ignored):', {
          tempDocumentId,
          warning: `cleanup:${cleanupCode}`,
          statusCode: parsedCleanupFailure.statusCode,
          reasonCode: String(parsedCleanupFailure.errorsReason || parsedCleanupFailure.errorInfoReason || ''),
          providerStatus: String(parsedCleanupFailure.providerStatus || ''),
          providerService: String(parsedCleanupFailure.providerService || ''),
          providerConsumer: String(parsedCleanupFailure.providerConsumer || ''),
          networkErrorCode: parsedCleanupFailure.networkErrorCode,
        });
      }
    }

    if (uploadInput && typeof uploadInput.cleanup === 'function') {
      const cleanupWarning = uploadInput.cleanup();
      if (cleanupWarning && typeof cleanupWarning.warningCode === 'string') {
        cleanupWarnings.push(cleanupWarning);
        log.warn('OCR upload cleanup failed (ignored):', {
          warningCode: cleanupWarning.warningCode,
          ...(cleanupWarning.detailsSafeForLogs && typeof cleanupWarning.detailsSafeForLogs === 'object'
            ? cleanupWarning.detailsSafeForLogs
            : {}),
        });
      }
    }
  }

  if (!result) {
    result = buildResultWithError({
      summary: 'OCR route failed unexpectedly.',
      provenance,
      code: 'unknown',
      message: 'OCR extraction failed due to an unknown runtime error.',
      detailsSafeForLogs: {
        stage: 'runtime',
        reason: 'missing_result',
      },
    });
  }

  if (cleanupWarnings.length > 0) {
    result.warnings = Array.isArray(result.warnings) ? result.warnings : [];
    result.warnings.push(...cleanupWarnings.map((warning) => warning.warningCode));
    result.cleanupWarnings = cleanupWarnings.map(({ origin, warningCode }) => ({ origin, warningCode }));
    if (result.state === 'success') {
      result.summary = 'OCR route succeeded with cleanup warning.';
    }
  }

  if (result.state !== 'success' && result.state !== 'cancelled') {
    log.warn('OCR route failed:', buildFailureLogDetails(fileInfo, result));
  }

  return result;
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  runGoogleDriveOcrRoute,
};

// =============================================================================
// End of electron/text_extraction_platform/ocr_google_drive_route.js
// =============================================================================
