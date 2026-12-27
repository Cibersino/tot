// electron/text_extraction_platform/ocr_google_drive_setup_validation.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Google Drive OCR setup validator for main-process consumers.
// Responsibilities:
// - Check credentials/token file presence before deeper validation runs.
// - Validate credentials and token payload shapes needed for Google OCR use.
// - Optionally probe the Drive API path with a bounded timeout.
// - Classify validation failures into stable setup/auth/quota/connectivity codes.
// - Return a structured validation surface shared by IPC and prepare/activation flows.

// =============================================================================
// Imports
// =============================================================================

const fs = require('fs');
const { google } = require('googleapis');

const { readGoogleOAuthCredentialsFile } = require('./ocr_google_drive_credentials_file');
const {
  PROVIDER_API_DISABLED_CODE,
  parseGoogleProviderFailure,
} = require('./ocr_google_drive_provider_failure');
const {
  classifyCommonGoogleProviderFailure,
} = require('./ocr_google_drive_provider_failure_classification');
const {
  buildGoogleOAuthClient,
  describePersistedGoogleToken,
} = require('./ocr_google_drive_oauth_client');
const { classifyTokenReadFailure, readEncryptedTokenFile } = require('./ocr_google_drive_token_storage');
const { getTerminationSignal } = require('./ocr_google_drive_operation');

// =============================================================================
// Constants / config
// =============================================================================

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_TIMEOUT_MS = 20000;
const MIN_TIMEOUT_MS = 1000;

const ERROR_SURFACE = Object.freeze({
  credentials_missing: true,
  credentials_invalid: true,
  [PROVIDER_API_DISABLED_CODE]: true,
  ocr_activation_required: true,
  ocr_token_state_invalid: true,
  auth_failed: true,
  quota_or_rate_limited: true,
  connectivity_failed: true,
  platform_runtime_failed: true,
  unknown: true,
});

// =============================================================================
// Helpers
// =============================================================================

function clampTimeoutMs(input) {
  const parsed = Number(input);
  if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
  return Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.trunc(parsed)));
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function safeErrorName(error) {
  if (!error || typeof error !== 'object') return 'Error';
  const candidate = String(error.name || '').trim();
  return candidate || 'Error';
}

function safeErrorMessage(error) {
  if (!error || typeof error !== 'object') return String(error || '');
  const candidate = String(error.message || '').trim();
  return candidate || '';
}

function parseProbeFailure(error) {
  return parseGoogleProviderFailure(error, safeErrorMessage(error));
}

function classifyApiFailure(parsedFailure) {
  const classification = classifyCommonGoogleProviderFailure(parsedFailure);

  if (classification.code === 'connectivity_failed') {
    return {
      code: 'connectivity_failed',
      issueSubtype: classification.matchedBy === 'http_5xx'
        ? 'provider_unavailable'
        : 'network',
    };
  }

  if (classification.code === PROVIDER_API_DISABLED_CODE) {
    return {
      code: PROVIDER_API_DISABLED_CODE,
      issueSubtype: 'provider_api_disabled',
    };
  }

  if (classification.code === 'quota_or_rate_limited') {
    let issueSubtype = 'rate_limit';
    if (classification.matchedBy === 'billing_reason') {
      issueSubtype = 'billing';
    } else if (classification.matchedBy === 'quota_reason') {
      issueSubtype = 'quota';
    }
    return {
      code: 'quota_or_rate_limited',
      issueSubtype,
    };
  }

  if (classification.code === 'auth_failed') {
    if (classification.matchedBy === 'oauth_invalid_grant') {
      return {
        code: 'auth_failed',
        issueSubtype: 'refresh_token_rejected',
        reasonCode: classification.reasonCode,
      };
    }
    return {
      code: 'auth_failed',
      issueSubtype: classification.matchedBy === 'http_401'
        ? 'invalid_token'
        : 'permission',
    };
  }

  if (classification.code === 'platform_runtime_failed') {
    return {
      code: 'platform_runtime_failed',
      issueSubtype: 'provider_reason_conflict',
    };
  }

  const statusCode = Number(parsedFailure && parsedFailure.statusCode || 0);
  if (statusCode >= 400) {
    return {
      code: 'platform_runtime_failed',
      issueSubtype: 'http_failure',
    };
  }

  return {
    code: 'unknown',
    issueSubtype: 'unknown',
  };
}

function buildErrorSurface(code, detailsSafeForLogs) {
  const normalizedCode = ERROR_SURFACE[code] ? code : 'unknown';

  return {
    code: normalizedCode,
    detailsSafeForLogs,
  };
}

function buildFailureResult({
  code,
  summary,
  checks,
  detailsSafeForLogs,
}) {
  const state = code === 'ocr_activation_required' ? 'ocr_activation_required' : 'failure';

  return {
    ok: false,
    state,
    summary,
    checks,
    error: buildErrorSurface(code, detailsSafeForLogs),
  };
}

// =============================================================================
// API probe helper
// =============================================================================

async function probeGoogleDriveApiPath({ oauthClient, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const effectiveTimeoutMs = clampTimeoutMs(timeoutMs);
  const abortController = new AbortController();
  const drive = google.drive({ version: 'v3', auth: oauthClient });
  const originalTransporter = oauthClient && typeof oauthClient === 'object'
    ? oauthClient.transporter
    : null;
  let timeoutTriggered = false;
  let timeoutHandle = null;

  if (!originalTransporter || typeof originalTransporter.request !== 'function') {
    return {
      ok: false,
      statusCode: 400,
      errorsReason: '',
      errorInfoReason: '',
      oauthErrorCode: '',
      normalizedCategory: '',
      reasonConflict: false,
      providerMessage: 'OAuth client transporter is unavailable.',
      providerStatus: '',
      providerService: '',
      providerConsumer: '',
      networkErrorCode: '',
    };
  }

  const wrappedTransporter = Object.create(originalTransporter);
  wrappedTransporter.request = (opts = {}) => originalTransporter.request.call(
    originalTransporter,
    {
      ...opts,
      signal: opts.signal || abortController.signal,
      timeout: Number.isFinite(opts.timeout) && opts.timeout > 0
        ? opts.timeout
        : effectiveTimeoutMs,
    }
  );

  oauthClient.transporter = wrappedTransporter;
  timeoutHandle = setTimeout(() => {
    timeoutTriggered = true;
    abortController.abort();
  }, effectiveTimeoutMs);

  try {
    const response = await drive.files.list(
      {
        pageSize: 1,
        fields: 'files(id)',
      },
      {
        signal: abortController.signal,
        timeout: effectiveTimeoutMs,
      }
    );
    const statusCode = Number(response && response.status ? response.status : 200) || 200;

    return {
      ok: true,
      statusCode,
      errorsReason: '',
      errorInfoReason: '',
      oauthErrorCode: '',
      normalizedCategory: '',
      reasonConflict: false,
      providerMessage: '',
      providerStatus: '',
      providerService: '',
      providerConsumer: '',
      networkErrorCode: '',
    };
  } catch (error) {
    if (timeoutTriggered) {
      return {
        ok: false,
        statusCode: 0,
        errorsReason: '',
        errorInfoReason: '',
        oauthErrorCode: '',
        normalizedCategory: '',
        reasonConflict: false,
        providerMessage: 'request_timeout',
        providerStatus: '',
        providerService: '',
        providerConsumer: '',
        networkErrorCode: 'request_timeout',
      };
    }

    const parsedFailure = parseProbeFailure(error);
    return {
      ok: false,
      statusCode: parsedFailure.statusCode,
      errorsReason: String(parsedFailure.errorsReason || ''),
      errorInfoReason: String(parsedFailure.errorInfoReason || ''),
      oauthErrorCode: parsedFailure.oauthErrorCode,
      normalizedCategory: String(parsedFailure.normalizedCategory || ''),
      reasonConflict: !!parsedFailure.reasonConflict,
      providerMessage: parsedFailure.providerMessage,
      providerStatus: parsedFailure.providerStatus,
      providerService: String(parsedFailure.providerService || ''),
      providerConsumer: String(parsedFailure.providerConsumer || ''),
      networkErrorCode: parsedFailure.networkErrorCode,
    };
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
    oauthClient.transporter = originalTransporter;
  }
}

// =============================================================================
// Validation entrypoint
// =============================================================================

async function validateGoogleDriveOcrSetup({
  credentialsPath,
  tokenPath,
  bundledCredentialsFailureCode = '',
  bundledCredentialsFailureReason = '',
  bundledCredentialsFailureDetailsSafeForLogs = {},
  probeApiPath = true,
  activationRevalidation = false,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  apiProbe = probeGoogleDriveApiPath,
} = {}) {
  const checks = {
    credentialsPresent: fs.existsSync(credentialsPath),
    tokenPresent: fs.existsSync(tokenPath),
    credentialsValid: false,
    tokenValid: false,
    tokenHasAccessToken: false,
    tokenHasRefreshToken: false,
    apiProbeAttempted: false,
    apiReachable: false,
    apiStatusCode: null,
    apiReasonCode: '',
    apiIssueSubtype: '',
  };

  if (bundledCredentialsFailureCode) {
    return buildFailureResult({
      code: bundledCredentialsFailureCode,
      summary: 'Google OCR setup validation blocked because bundled credentials are unavailable.',
      checks,
      detailsSafeForLogs: {
        reason: bundledCredentialsFailureReason || 'bundled_credentials_unavailable',
        ...bundledCredentialsFailureDetailsSafeForLogs,
      },
    });
  }

  if (!checks.credentialsPresent) {
    return buildFailureResult({
      code: 'credentials_missing',
      summary: 'Google OCR setup validation blocked before API probe.',
      checks,
      detailsSafeForLogs: {
        reason: 'credentials_missing',
      },
    });
  }

  const credentialsRead = readGoogleOAuthCredentialsFile(credentialsPath);
  if (!credentialsRead.ok) {
    const credentialsCode = credentialsRead.code === 'missing_file'
      ? 'credentials_missing'
      : 'credentials_invalid';
    return buildFailureResult({
      code: credentialsCode,
      summary: 'Google OCR credentials are missing or invalid.',
      checks,
      detailsSafeForLogs: {
        credentialsReadCode: credentialsRead.code || 'invalid_shape',
        credentialsErrorName: credentialsRead.code === 'read_failed'
          ? (credentialsRead.errorName || '')
          : '',
      },
    });
  }
  checks.credentialsValid = true;

  const terminationSignal = getTerminationSignal();
  let snapshot;
  try {
    if (activationRevalidation || !terminationSignal.aborted) {
      snapshot = await readEncryptedTokenFile(tokenPath);
      checks.tokenPresent = true;
    }
    if (!activationRevalidation && terminationSignal.aborted) {
      return buildFailureResult({
        code: 'platform_runtime_failed',
        summary: 'Google OCR setup validation was interrupted.',
        checks,
        detailsSafeForLogs: { tokenReadCode: 'storage_cancelled' },
      });
    }
    snapshot.assertCurrent();
  } catch (error) {
    const tokenReadCode = !activationRevalidation && terminationSignal.aborted
      ? 'storage_cancelled'
      : (error?.code || 'token_read_failed');
    const code = classifyTokenReadFailure(tokenReadCode);
    if (code === 'ocr_activation_required') checks.tokenPresent = false;
    return buildFailureResult({
      code,
      summary: 'Google OCR setup validation could not load saved sign-in state.',
      checks,
      detailsSafeForLogs: { tokenReadCode },
    });
  }
  const tokenState = describePersistedGoogleToken(snapshot.tokenPayload);
  if (!tokenState.acceptablePersistedTokenShape) {
    return buildFailureResult({
      code: 'ocr_token_state_invalid',
      summary: 'Google OCR token state is invalid.',
      checks,
      detailsSafeForLogs: { tokenReadCode: 'invalid_shape' },
    });
  }
  checks.tokenValid = true;
  checks.tokenHasAccessToken = tokenState.hasAccessToken;
  checks.tokenHasRefreshToken = tokenState.hasRefreshToken;

  if (!activationRevalidation) snapshot.requestRotation?.();

  if (!probeApiPath) {
    return {
      ok: true,
      state: 'ready',
      summary: 'Google OCR setup validated (API reachability probe skipped).',
      checks,
      error: null,
    };
  }

  let oauthClient = null;
  try {
    oauthClient = buildGoogleOAuthClient(credentialsRead.parsed, snapshot.tokenPayload);
  } catch (error) {
    return buildFailureResult({
      code: 'platform_runtime_failed',
      summary: 'Google OCR OAuth client initialization failed for setup validation.',
      checks,
      detailsSafeForLogs: {
        reason: 'oauth_client_init_failed',
        errorName: safeErrorName(error),
      },
    });
  }

  if (typeof apiProbe !== 'function') {
    return buildFailureResult({
      code: 'platform_runtime_failed',
      summary: 'Google OCR API probe is unavailable.',
      checks,
      detailsSafeForLogs: {
        reason: 'api_probe_missing',
      },
    });
  }

  checks.apiProbeAttempted = true;
  const probeResult = await apiProbe({
    oauthClient,
    timeoutMs,
  });

  checks.apiStatusCode = Number.isFinite(probeResult && probeResult.statusCode)
    ? Number(probeResult.statusCode)
    : null;
  checks.apiReasonCode = String(
    (probeResult && (probeResult.errorsReason || probeResult.errorInfoReason)) || ''
  );

  if (probeResult && probeResult.ok) {
    checks.apiReachable = true;
    return {
      ok: true,
      state: 'ready',
      summary: 'Google OCR setup validated and API path reachable through OAuth client.',
      checks,
      error: null,
    };
  }

  const classification = classifyApiFailure({
    statusCode: checks.apiStatusCode || 0,
    errorsReason: String((probeResult && probeResult.errorsReason) || ''),
    errorInfoReason: String((probeResult && probeResult.errorInfoReason) || ''),
    oauthErrorCode: probeResult?.oauthErrorCode,
    normalizedCategory: String((probeResult && probeResult.normalizedCategory) || ''),
    reasonConflict: !!(probeResult && probeResult.reasonConflict),
    networkErrorCode: String((probeResult && probeResult.networkErrorCode) || ''),
  });
  checks.apiIssueSubtype = classification.issueSubtype;
  if (classification.reasonCode) checks.apiReasonCode = classification.reasonCode;

  return buildFailureResult({
    code: classification.code,
    summary: 'Google OCR API reachability validation failed.',
    checks,
    detailsSafeForLogs: {
      statusCode: checks.apiStatusCode,
      reasonCode: checks.apiReasonCode,
      errorsReason: String((probeResult && probeResult.errorsReason) || ''),
      errorInfoReason: String((probeResult && probeResult.errorInfoReason) || ''),
      issueSubtype: classification.issueSubtype,
      providerStatus: String((probeResult && probeResult.providerStatus) || ''),
      providerService: String((probeResult && probeResult.providerService) || ''),
      providerConsumer: String((probeResult && probeResult.providerConsumer) || ''),
      reasonConflict: !!(probeResult && probeResult.reasonConflict),
      networkErrorCode: String((probeResult && probeResult.networkErrorCode) || ''),
      providerMessagePresent: hasNonEmptyString(probeResult && probeResult.providerMessage),
    },
  });
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  validateGoogleDriveOcrSetup,
};

// =============================================================================
// End of electron/text_extraction_platform/ocr_google_drive_setup_validation.js
// =============================================================================

