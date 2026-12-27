// electron/text_extraction_platform/text_extraction_ocr_activation_ipc.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-process OCR activation IPC for Google Drive OCR setup and token bootstrap.
// Responsibilities:
// - Authorize OCR activation requests to the main window sender.
// - Prepare bundled credentials readiness without launching the OAuth browser flow.
// - Launch the OAuth browser flow only after renderer-side disclosure consent.
// - Persist encrypted token material for later OCR setup validation.
// - Return structured readiness/activation results for OCR recovery and setup flows.

// =============================================================================
// Imports / logger
// =============================================================================

const fs = require('fs');
const path = require('path');
const { BrowserWindow, shell } = require('electron');
const Log = require('../log');
const { PROVIDER_API_DISABLED_CODE } = require('./ocr_google_drive_provider_failure');
const { readGoogleOAuthCredentialsFile } = require('./ocr_google_drive_credentials_file');
const { describePersistedGoogleToken } = require('./ocr_google_drive_oauth_client');
const { authenticateGoogleLoopback } = require('./ocr_google_drive_secure_oauth');
const { validateGoogleDriveOcrSetup } = require('./ocr_google_drive_setup_validation');
const { writeEncryptedTokenFile } = require('./ocr_google_drive_token_storage');
const ocrOperation = require('./ocr_google_drive_operation');

const log = Log.get('text-extraction-ocr-activation');

// =============================================================================
// Constants / config
// =============================================================================

const OCR_SCOPES = Object.freeze(['https://www.googleapis.com/auth/drive.file']);
const PREPARE_CHANNEL = 'text-extraction-prepare-ocr-activation';
const LAUNCH_CHANNEL = 'text-extraction-launch-ocr-activation';
const CHECK_AVAILABILITY_CHANNEL = 'text-extraction-check-ocr-availability';

// =============================================================================
// Helpers
// =============================================================================

function safeErrorName(error) {
  return String(error && error.name ? error.name : 'Error');
}

function safeErrorMessage(error) {
  return String(error && error.message ? error.message : error || '');
}

function ensureParentDir(filePath) {
  const parent = path.dirname(filePath);
  if (!fs.existsSync(parent)) fs.mkdirSync(parent, { recursive: true });
}

function mapCodeToAlertKey(code) {
  if (code === 'credentials_missing') {
    return 'renderer.text_extraction.alerts.ocr.setup_missing_credentials';
  }
  if (code === 'credentials_invalid') {
    return 'renderer.text_extraction.alerts.ocr.setup_invalid_credentials';
  }
  if (code === PROVIDER_API_DISABLED_CODE) {
    return 'renderer.text_extraction.alerts.ocr.unavailable';
  }
  if (code === 'ocr_activation_cancelled') {
    return 'renderer.text_extraction.alerts.ocr.activation_cancelled';
  }
  if (code === 'ocr_activation_required') {
    return 'renderer.text_extraction.alerts.ocr.activation_required';
  }
  if (code === 'ocr_token_state_invalid') {
    return 'renderer.text_extraction.alerts.ocr.token_state_invalid';
  }
  if (code === 'connectivity_failed') {
    return 'renderer.text_extraction.alerts.ocr.connectivity_failed';
  }
  if (code === 'quota_or_rate_limited') {
    return 'renderer.text_extraction.alerts.ocr.quota_or_rate_limited';
  }
  return 'renderer.text_extraction.alerts.ocr.activation_failed';
}

function mapValidationToActivationResult(validationResult) {
  if (validationResult && validationResult.ok === true) {
    return {
      ok: true,
      state: 'ready',
      code: '',
      alertKey: 'renderer.text_extraction.alerts.ocr.activation_success',
      detailsSafeForLogs: {},
    };
  }

  const code = validationResult
    && validationResult.error
    && typeof validationResult.error.code === 'string'
    ? validationResult.error.code
    : 'platform_runtime_failed';
  const state = validationResult && typeof validationResult.state === 'string'
    ? validationResult.state
    : 'failure';

  const tokenReadCode = validationResult?.error?.detailsSafeForLogs?.tokenReadCode;
  return {
    ok: false,
    state,
    code,
    alertKey: code === 'platform_runtime_failed' && tokenReadCode
      ? 'renderer.text_extraction.alerts.ocr.unavailable'
      : mapCodeToAlertKey(code),
    detailsSafeForLogs: tokenReadCode ? { tokenReadCode } : {},
  };
}

function buildFailure({
  state = 'failure',
  code = 'platform_runtime_failed',
  alertKey = '',
  detailsSafeForLogs = {},
} = {}) {
  return {
    ok: false,
    state,
    code,
    alertKey: alertKey || mapCodeToAlertKey(code),
    detailsSafeForLogs,
  };
}

function buildPrepareFailure({
  code = 'platform_runtime_failed',
  alertKey = '',
  detailsSafeForLogs = {},
} = {}) {
  return {
    ok: false,
    ready: false,
    code,
    alertKey: alertKey || mapCodeToAlertKey(code),
    detailsSafeForLogs,
  };
}

function buildPrepareSuccess() {
  return {
    ok: true,
    ready: true,
    code: '',
    alertKey: '',
    detailsSafeForLogs: {},
  };
}

function buildAvailabilityResult({
  available = false,
  state = 'failure',
  code = '',
  detailsSafeForLogs = {},
} = {}) {
  return {
    ok: true,
    available: available === true,
    state: typeof state === 'string' ? state : 'failure',
    code: typeof code === 'string' ? code : '',
    detailsSafeForLogs:
      detailsSafeForLogs && typeof detailsSafeForLogs === 'object'
        ? detailsSafeForLogs
        : {},
  };
}

function toPrepareFailure(failure) {
  if (!failure || failure.ok === true) {
    return buildPrepareFailure();
  }
  return buildPrepareFailure({
    code: failure.code || 'platform_runtime_failed',
    alertKey: failure.alertKey || '',
    detailsSafeForLogs: failure.detailsSafeForLogs || {},
  });
}

function mapValidationToAvailabilityResult(validationResult) {
  if (validationResult && validationResult.ok === true) {
    return buildAvailabilityResult({
      available: true,
      state: 'ready',
      code: '',
      detailsSafeForLogs: {},
    });
  }

  const code = validationResult
    && validationResult.error
    && typeof validationResult.error.code === 'string'
    ? validationResult.error.code
    : 'platform_runtime_failed';
  const state = validationResult && typeof validationResult.state === 'string'
    ? validationResult.state
    : 'failure';

  return buildAvailabilityResult({
    available: false,
    state,
    code,
    detailsSafeForLogs: {},
  });
}

function mapAuthenticateError(error) {
  const name = safeErrorName(error);
  const message = safeErrorMessage(error);
  const lowered = `${name} ${message}`.toLowerCase();

  if (String(error && error.code ? error.code : '') === 'oauth_state_invalid') {
    return buildFailure({
      state: 'failure',
      code: 'auth_failed',
      detailsSafeForLogs: {
        stage: 'oauth_authenticate',
        reason: 'oauth_state_invalid',
      },
    });
  }

  if (String(error && error.code ? error.code : '') === 'oauth_timeout') {
    return buildFailure({
      state: 'failure',
      code: 'platform_runtime_failed',
      detailsSafeForLogs: {
        stage: 'oauth_authenticate',
        reason: 'oauth_timeout',
      },
    });
  }

  if (lowered.includes('access_denied')
    || lowered.includes('cancel')
    || lowered.includes('canceled')
    || lowered.includes('denied')
    || lowered.includes('consent')) {
    return buildFailure({
      state: 'cancelled',
      code: 'ocr_activation_cancelled',
      alertKey: 'renderer.text_extraction.alerts.ocr.activation_cancelled',
      detailsSafeForLogs: {
        stage: 'oauth_authenticate',
      },
    });
  }

  if (lowered.includes('invalid_grant')
    || lowered.includes('invalid_client')
    || lowered.includes('unauthorized')
    || lowered.includes('auth')) {
    return buildFailure({
      state: 'failure',
      code: 'auth_failed',
      detailsSafeForLogs: {
        stage: 'oauth_authenticate',
      },
    });
  }

  if (lowered.includes('econn')
    || lowered.includes('timedout')
    || lowered.includes('enotfound')
    || lowered.includes('socket')
    || lowered.includes('network')) {
    return buildFailure({
      state: 'failure',
      code: 'connectivity_failed',
      detailsSafeForLogs: {
        stage: 'oauth_authenticate',
      },
    });
  }

  return buildFailure({
    state: 'failure',
    code: 'platform_runtime_failed',
    detailsSafeForLogs: {
      stage: 'oauth_authenticate',
    },
  });
}

function validateStoredCredentialsFile({
  credentialsPath,
  bundledCredentialsFailureCode = '',
  bundledCredentialsFailureReason = '',
  bundledCredentialsFailureDetailsSafeForLogs = {},
  stage = 'credentials_validate',
} = {}) {
  if (bundledCredentialsFailureCode) {
    return buildFailure({
      state: 'failure',
      code: bundledCredentialsFailureCode,
      detailsSafeForLogs: {
        stage,
        reason: bundledCredentialsFailureReason || 'bundled_credentials_unavailable',
        ...bundledCredentialsFailureDetailsSafeForLogs,
      },
    });
  }

  const credentialsRead = readGoogleOAuthCredentialsFile(credentialsPath);
  if (!credentialsRead.ok && credentialsRead.code === 'missing_file') {
    return buildFailure({
      state: 'failure',
      code: 'credentials_missing',
      detailsSafeForLogs: {
        stage,
        reason: 'credentials_missing',
      },
    });
  }

  if (!credentialsRead.ok && credentialsRead.code !== 'invalid_shape') {
    return buildFailure({
      state: 'failure',
      code: 'credentials_invalid',
      alertKey: 'renderer.text_extraction.alerts.ocr.setup_invalid_credentials',
      detailsSafeForLogs: {
        stage,
        reason: 'read_failed',
        errorName: credentialsRead.errorName || '',
      },
    });
  }

  if (!credentialsRead.ok) {
    return buildFailure({
      state: 'failure',
      code: 'credentials_invalid',
      alertKey: 'renderer.text_extraction.alerts.ocr.setup_invalid_credentials',
      detailsSafeForLogs: {
        stage,
        reason: 'invalid_credentials_shape',
      },
    });
  }

  return {
    ok: true,
    parsed: credentialsRead.parsed,
  };
}

function isAuthorizedSender(event, mainWin, {
  warnKey,
  unauthorizedMessage,
  senderValidationMessage,
} = {}) {
  try {
    const senderWin = event && event.sender
      ? BrowserWindow.fromWebContents(event.sender)
      : null;
    if (!mainWin || senderWin !== mainWin) {
      log.warnOnce(
        warnKey,
        unauthorizedMessage
      );
      return false;
    }
    return true;
  } catch (error) {
    log.warn(senderValidationMessage, error);
    return false;
  }
}

function extractSerializableCredentials(authClient) {
  const candidate = authClient && typeof authClient === 'object'
    ? authClient.credentials
    : null;
  if (!candidate || typeof candidate !== 'object') return null;

  const tokenState = describePersistedGoogleToken(candidate);
  if (!tokenState.acceptablePersistedTokenShape) return null;

  return { ...candidate };
}

function resolveRuntimePaths(resolvePaths) {
  const paths = resolvePaths();
  return {
    credentialsPath: String(paths && paths.credentialsPath ? paths.credentialsPath : ''),
    tokenPath: String(paths && paths.tokenPath ? paths.tokenPath : ''),
    bundledCredentialsFailureCode: String(
      paths && paths.bundledCredentialsFailureCode ? paths.bundledCredentialsFailureCode : ''
    ),
    bundledCredentialsFailureReason: String(
      paths && paths.bundledCredentialsFailureReason ? paths.bundledCredentialsFailureReason : ''
    ),
    bundledCredentialsFailureDetailsSafeForLogs:
      paths
      && paths.bundledCredentialsFailureDetailsSafeForLogs
      && typeof paths.bundledCredentialsFailureDetailsSafeForLogs === 'object'
        ? paths.bundledCredentialsFailureDetailsSafeForLogs
        : {},
  };
}

// =============================================================================
// IPC registration / handler
// =============================================================================

function registerIpc(
  ipcMain,
  {
    getWindows,
    resolvePaths,
    launchSecureGoogleOAuth = authenticateGoogleLoopback,
  } = {}
) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[text_extraction_ocr_activation] registerIpc requires ipcMain');
  }
  if (typeof getWindows !== 'function') {
    throw new Error('[text_extraction_ocr_activation] registerIpc requires getWindows()');
  }
  if (typeof resolvePaths !== 'function') {
    throw new Error('[text_extraction_ocr_activation] registerIpc requires resolvePaths()');
  }
  if (typeof launchSecureGoogleOAuth !== 'function') {
    throw new Error('[text_extraction_ocr_activation] registerIpc requires launchSecureGoogleOAuth()');
  }

  const resolveMainWin = () => {
    const windows = getWindows() || {};
    return windows.mainWin || null;
  };
  let recoveryAbortController = null;

  ipcMain.handle(PREPARE_CHANNEL, async (event) => {
    const mainWin = resolveMainWin();
    try {
      if (!isAuthorizedSender(event, mainWin, {
        warnKey: 'text_extraction_ocr_activation.prepare.unauthorized',
        unauthorizedMessage: `${PREPARE_CHANNEL} unauthorized (ignored).`,
        senderValidationMessage: `${PREPARE_CHANNEL} sender validation failed:`,
      })) {
        return buildPrepareFailure({
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'authorization',
            reason: 'unauthorized_sender',
          },
        });
      }

      const {
        credentialsPath,
        tokenPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
      } = resolveRuntimePaths(resolvePaths);
      if (!credentialsPath || !tokenPath) {
        log.error('text extraction OCR activation prepare runtime paths unavailable:', {
          stage: 'resolve_paths',
          credentialsPathPresent: !!credentialsPath,
          tokenPathPresent: !!tokenPath,
        });
        return buildPrepareFailure({
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'resolve_paths',
            reason: 'missing_runtime_paths',
          },
        });
      }

      const readiness = validateStoredCredentialsFile({
        credentialsPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
        stage: 'credentials_prepare_validate',
      });
      if (!readiness.ok) {
        const safeFailure = toPrepareFailure(readiness);
        log.warn('text extraction OCR activation prepare blocked during bundled credentials readiness:', {
          code: safeFailure.code,
          detailsSafeForLogs: safeFailure.detailsSafeForLogs,
        });
        return safeFailure;
      }

      const result = buildPrepareSuccess();
      log.info('text extraction OCR activation prepare completed:', {
        ok: result.ok,
        ready: result.ready,
        bundledCredentialsReady: true,
      });
      return result;
    } catch (error) {
      const failure = buildPrepareFailure({
        code: 'platform_runtime_failed',
        detailsSafeForLogs: {
          stage: 'ipc_prepare_handler_failure',
          errorName: safeErrorName(error),
        },
      });
      log.error(`${PREPARE_CHANNEL} failed unexpectedly:`, failure.detailsSafeForLogs);
      return failure;
    }
  });

  ipcMain.handle(CHECK_AVAILABILITY_CHANNEL, async (event) => {
    const mainWin = resolveMainWin();
    try {
      if (!isAuthorizedSender(event, mainWin, {
        warnKey: 'text_extraction_ocr_activation.check_availability.unauthorized',
        unauthorizedMessage: `${CHECK_AVAILABILITY_CHANNEL} unauthorized (ignored).`,
        senderValidationMessage: `${CHECK_AVAILABILITY_CHANNEL} sender validation failed:`,
      })) {
        return {
          ok: false,
          available: false,
          state: 'failure',
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'authorization',
            reason: 'unauthorized_sender',
          },
        };
      }

      const {
        credentialsPath,
        tokenPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
      } = resolveRuntimePaths(resolvePaths);
      if (!credentialsPath || !tokenPath) {
        log.error('text extraction OCR availability check runtime paths unavailable:', {
          stage: 'resolve_paths',
          credentialsPathPresent: !!credentialsPath,
          tokenPathPresent: !!tokenPath,
        });
        return {
          ok: false,
          available: false,
          state: 'failure',
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'resolve_paths',
            reason: 'missing_runtime_paths',
          },
        };
      }

      const validation = await validateGoogleDriveOcrSetup({
        credentialsPath,
        tokenPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
        probeApiPath: true,
      });
      const result = mapValidationToAvailabilityResult(validation);
      const telemetry = {
        available: result.available,
        state: result.state,
        code: result.code,
      };

      if (result.available) {
        log.info('text extraction OCR availability check completed:', telemetry);
      } else {
        log.warn('text extraction OCR availability check blocked batch OCR start:', telemetry);
      }

      return result;
    } catch (error) {
      log.error(`${CHECK_AVAILABILITY_CHANNEL} failed unexpectedly:`, {
        errorName: safeErrorName(error),
      });
      return {
        ok: false,
        available: false,
        state: 'failure',
        code: 'platform_runtime_failed',
        detailsSafeForLogs: {
          stage: 'ipc_check_availability_handler_failure',
          errorName: safeErrorName(error),
        },
      };
    }
  });

  ipcMain.handle(LAUNCH_CHANNEL, async (event, payload = {}) => {
    const mainWin = resolveMainWin();
    let releaseOperation = null;
    let currentRecoveryController = null;
    try {
      if (!isAuthorizedSender(event, mainWin, {
        warnKey: 'text_extraction_ocr_activation.launch.unauthorized',
        unauthorizedMessage: `${LAUNCH_CHANNEL} unauthorized (ignored).`,
        senderValidationMessage: `${LAUNCH_CHANNEL} sender validation failed:`,
      })) {
        return buildFailure({
          state: 'failure',
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'authorization',
            reason: 'unauthorized_sender',
          },
        });
      }

      const terminationSignal = ocrOperation.getTerminationSignal();
      const isRecovery = payload && payload.source === 'text_extraction_recovery';
      if (terminationSignal.aborted) {
        return buildFailure({ state: 'cancelled', code: 'ocr_activation_cancelled' });
      }

      releaseOperation = ocrOperation.begin();
      if (!releaseOperation) {
        log.warn('Google OCR activation ignored because another operation is in progress.');
        return buildFailure({
          code: 'ocr_operation_in_progress',
          alertKey: 'renderer.text_extraction.alerts.ocr.operation_in_progress',
        });
      }
      if (isRecovery) {
        currentRecoveryController = new AbortController();
        recoveryAbortController = currentRecoveryController;
      }

      const {
        credentialsPath,
        tokenPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
      } = resolveRuntimePaths(resolvePaths);
      if (!credentialsPath || !tokenPath) {
        log.error('text extraction OCR activation launch runtime paths unavailable:', {
          stage: 'resolve_paths',
          credentialsPathPresent: !!credentialsPath,
          tokenPathPresent: !!tokenPath,
        });
        return buildFailure({
          state: 'failure',
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'resolve_paths',
            reason: 'missing_runtime_paths',
          },
        });
      }

      const credentialsValidation = validateStoredCredentialsFile({
        credentialsPath,
        bundledCredentialsFailureCode,
        bundledCredentialsFailureReason,
        bundledCredentialsFailureDetailsSafeForLogs,
        stage: 'credentials_launch_validate',
      });
      if (!credentialsValidation.ok) {
        log.warn('text extraction OCR activation launch blocked because credentials are not ready:', {
          state: credentialsValidation.state,
          code: credentialsValidation.code,
          detailsSafeForLogs: credentialsValidation.detailsSafeForLogs,
        });
        return credentialsValidation;
      }

      let authClient = null;
      if (!shell || typeof shell.openExternal !== 'function') {
        log.warn('text extraction OCR activation launch blocked: browser opener unavailable.', {
          stage: 'oauth_authenticate',
        });
        return buildFailure({
          state: 'failure',
          code: 'platform_runtime_failed',
          detailsSafeForLogs: {
            stage: 'oauth_authenticate',
            reason: 'browser_launcher_unavailable',
          },
        });
      }
      try {
        authClient = await launchSecureGoogleOAuth({
          credentialsJson: credentialsValidation.parsed,
          scopes: OCR_SCOPES,
          openExternal: (url) => shell.openExternal(url),
          ...(currentRecoveryController ? { signal: currentRecoveryController.signal } : {}),
        });
      } catch (error) {
        const authFailure = terminationSignal.aborted
          ? buildFailure({ state: 'cancelled', code: 'ocr_activation_cancelled' })
          : mapAuthenticateError(error);
        if (authFailure.code === 'ocr_activation_cancelled') {
          log.info('text extraction OCR activation cancelled during authentication:', {
            state: authFailure.state,
            code: authFailure.code,
            detailsSafeForLogs: authFailure.detailsSafeForLogs,
          });
        } else {
          log.warn('text extraction OCR activation blocked during authentication:', {
            state: authFailure.state,
            code: authFailure.code,
            detailsSafeForLogs: authFailure.detailsSafeForLogs,
          });
        }
        return authFailure;
      }

      if (terminationSignal.aborted) {
        return buildFailure({ state: 'cancelled', code: 'ocr_activation_cancelled' });
      }
      const serializableCredentials = extractSerializableCredentials(authClient);
      if (!serializableCredentials) {
        log.warn('text extraction OCR activation returned no serializable credentials:', {
          stage: 'token_serialize',
          reason: 'missing_access_and_refresh_token',
        });
        return buildFailure({
          state: 'failure',
          code: 'auth_failed',
          detailsSafeForLogs: {
            stage: 'token_serialize',
            reason: 'missing_access_and_refresh_token',
          },
        });
      }

      try {
        ensureParentDir(tokenPath);
        await writeEncryptedTokenFile({
          tokenPath,
          tokenPayload: serializableCredentials,
          terminationSignal,
        });
      } catch (error) {
        if (terminationSignal.aborted) {
          return buildFailure({ state: 'cancelled', code: 'ocr_activation_cancelled' });
        }
        const detailsSafeForLogs = { stage: 'token_write', tokenWriteCode: error?.code || 'write_failed' };
        log.warn('Google OCR activation could not save its token:', detailsSafeForLogs);
        return buildFailure({
          alertKey: 'renderer.text_extraction.alerts.ocr.unavailable',
          detailsSafeForLogs,
        });
      }

      const validation = await validateGoogleDriveOcrSetup({
        credentialsPath,
        tokenPath,
        probeApiPath: true,
        activationRevalidation: true,
      });
      const mapped = mapValidationToActivationResult(validation);
      const telemetry = {
        ok: mapped.ok,
        state: mapped.state,
        code: mapped.code,
      };

      if (mapped.ok) {
        log.info('text extraction OCR activation launch completed:', telemetry);
      } else {
        log.warn('text extraction OCR activation launch completed but setup is not ready:', telemetry);
      }

      return mapped;
    } catch (error) {
      const failure = buildFailure({
        state: 'failure',
        code: 'platform_runtime_failed',
        detailsSafeForLogs: {
          stage: 'ipc_launch_handler_failure',
          errorName: safeErrorName(error),
        },
      });
      log.error(`${LAUNCH_CHANNEL} failed unexpectedly:`, failure.detailsSafeForLogs);
      return failure;
    } finally {
      if (recoveryAbortController === currentRecoveryController) recoveryAbortController = null;
      if (releaseOperation) releaseOperation();
    }
  });

  return {
    admitTermination() {
      ocrOperation.admitTermination();
      if (recoveryAbortController) recoveryAbortController.abort();
    },
    releaseTermination() {
      ocrOperation.releaseTermination();
    },
  };
}

// =============================================================================
// Module surface
// =============================================================================

module.exports = {
  registerIpc,
};

// =============================================================================
// End of electron/text_extraction_platform/text_extraction_ocr_activation_ipc.js
// =============================================================================

