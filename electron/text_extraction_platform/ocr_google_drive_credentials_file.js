// electron/text_extraction_platform/ocr_google_drive_credentials_file.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Reads the app's bundled Google OAuth client configuration.
// Responsibilities:
// - Read credentials.json with BOM-safe UTF-8 parsing.
// - Validate the supported Google desktop/web OAuth credentials shape.
// - Return normalized low-level read/shape results for caller-specific mapping.

// =============================================================================
// Imports
// =============================================================================

const fs = require('fs');
const Log = require('../log');

const log = Log.get('ocr-google-drive-credentials');

// =============================================================================
// Helpers
// =============================================================================

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function credentialReadFailure(code) {
  // A batch can recheck the same bundled file for each input.
  log.warnOnce(`ocrGoogleDriveCredentials.${code}`, 'Bundled Google OCR credentials are unavailable:', { code });
  return { ok: false, code };
}

function hasValidCredentialsShape(parsedCredentials) {
  if (!parsedCredentials || typeof parsedCredentials !== 'object') return false;

  const candidate = parsedCredentials.installed || parsedCredentials.web;
  if (!candidate || typeof candidate !== 'object') return false;
  if (!hasNonEmptyString(candidate.client_id)) return false;
  if (!hasNonEmptyString(candidate.client_secret)) return false;
  if (!Array.isArray(candidate.redirect_uris)) return false;
  return candidate.redirect_uris.some(hasNonEmptyString);
}

function readGoogleOAuthCredentialsFile(filePath) {
  if (!hasNonEmptyString(filePath)) {
    return credentialReadFailure('missing_file');
  }

  let raw = '';
  try {
    raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    return credentialReadFailure(error?.code === 'ENOENT' ? 'missing_file' : 'read_failed');
  }

  if (!raw.trim()) {
    return credentialReadFailure('empty_file');
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return credentialReadFailure('invalid_json');
  }

  if (!hasValidCredentialsShape(parsed)) {
    return credentialReadFailure('invalid_shape');
  }

  return { ok: true, parsed };
}

// =============================================================================
// Exports
// =============================================================================

module.exports = {
  readGoogleOAuthCredentialsFile,
};

// =============================================================================
// End of electron/text_extraction_platform/ocr_google_drive_credentials_file.js
// =============================================================================

