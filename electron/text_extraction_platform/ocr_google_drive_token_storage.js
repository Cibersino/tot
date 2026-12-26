// electron/text_extraction_platform/ocr_google_drive_token_storage.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Stores the Google Drive OCR sign-in token in the main process.
// Responsibilities:
// - Validate the on-disk envelope and decrypt its JSON payload for OCR callers.
// - Use async safeStorage and require verified Linux ciphertext on reads and writes.
// - Replace the encrypted envelope atomically and provide deletion for the disconnect flow after confirmed revocation.
// - Keep credential reads valid through rotation and prevent stale writes during connection changes or quit.

// =============================================================================
// Imports / logger
// =============================================================================

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('node:crypto');
const { safeStorage } = require('electron');
const Log = require('../log');
const ocrOperation = require('./ocr_google_drive_operation');

const log = Log.get('ocr-google-drive-token-storage');

// =============================================================================
// Record state and storage policy
// =============================================================================

// Activation and deletion change credential identity. Rotation changes only the record revision, so reads of the same credential can finish.
const revisionsByPath = new Map();

// Electron 45.8.2 uses v11 for Freedesktop-backed ciphertext. The Linux
// fixed-key POSIX provider and unverified provider formats are ineligible.
const LINUX_FREEDESKTOP_TAG = Buffer.from('v11');
// Electron 45.8.2 reports temporary decryption unavailability as a rejection message without an error code.
const TEMPORARILY_UNAVAILABLE =
  'safeStorage.decryptStringAsync is temporarily unavailable. Please try again.';

const INVALID_TOKEN_READ_CODES = new Set([
  'empty_file',
  'invalid_json',
  'invalid_token_format',
  'invalid_token_payload',
]);

// =============================================================================
// Storage errors and snapshot state
// =============================================================================

function storageError(code, message) {
  return Object.assign(new Error(message), { code });
}

function getRevisions(tokenPath) {
  if (typeof tokenPath !== 'string' || !tokenPath.trim()) {
    throw storageError('invalid_token_path', 'Token path is invalid.');
  }
  let revisions = revisionsByPath.get(tokenPath);
  if (!revisions) {
    revisions = { credential: 0, record: 0 };
    revisionsByPath.set(tokenPath, revisions);
  }
  return revisions;
}

// =============================================================================
// Token envelope and async cryptography
// =============================================================================

function readCiphertext(tokenPath) {
  let raw;
  try {
    raw = fs.readFileSync(tokenPath, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    if (error?.code === 'ENOENT') throw storageError('missing_file', 'Token file is missing.');
    throw storageError('read_failed', 'Token file read failed.');
  }
  if (!raw.trim()) throw storageError('empty_file', 'Token file is empty.');

  let envelope;
  try {
    envelope = JSON.parse(raw);
  } catch {
    throw storageError('invalid_json', 'Token file is not valid JSON.');
  }
  const encoded = typeof envelope?.enc === 'string' ? envelope.enc.trim() : '';
  const ciphertext = Buffer.from(encoded, 'base64');
  if (!ciphertext.length || ciphertext.toString('base64') !== encoded) {
    throw storageError('invalid_token_format', 'Token envelope has no valid encrypted payload.');
  }
  return ciphertext;
}

function requireEligibleCiphertext(ciphertext) {
  if (process.platform === 'linux'
    && !ciphertext.subarray(0, LINUX_FREEDESKTOP_TAG.length).equals(LINUX_FREEDESKTOP_TAG)) {
    throw storageError('storage_protection_unavailable', 'Linux token protection is unavailable or unverified.');
  }
}

async function decryptToken(ciphertext) {
  if (typeof safeStorage?.decryptStringAsync !== 'function') {
    throw storageError('encryption_unavailable', 'Electron async token storage is unavailable.');
  }
  let decrypted;
  try {
    decrypted = await safeStorage.decryptStringAsync(ciphertext);
  } catch (error) {
    if (error?.message === TEMPORARILY_UNAVAILABLE) {
      throw storageError('storage_temporarily_unavailable', 'Token storage is temporarily unavailable.');
    }
    throw storageError('decryption_unavailable', 'Saved token could not be decrypted by OS storage.');
  }
  if (typeof decrypted?.result !== 'string') {
    throw storageError('decryption_unavailable', 'OS token storage returned an invalid result.');
  }
  return decrypted;
}

async function encryptToken(plaintext) {
  if (typeof safeStorage?.encryptStringAsync !== 'function') {
    throw storageError('encryption_unavailable', 'Electron async token storage is unavailable.');
  }
  let ciphertext;
  try {
    ciphertext = await safeStorage.encryptStringAsync(plaintext);
  } catch {
    throw storageError('encrypt_failed', 'Token encryption failed.');
  }
  if (!Buffer.isBuffer(ciphertext) || !ciphertext.length) {
    throw storageError('encrypt_failed', 'OS token storage returned an invalid ciphertext.');
  }
  requireEligibleCiphertext(ciphertext);
  return ciphertext;
}

// =============================================================================
// Atomic replacement and rotation
// =============================================================================

function verifyReplacementTarget(tokenPath) {
  try {
    const stats = fs.lstatSync(tokenPath);
    if (!stats.isFile() || stats.nlink !== 1) {
      throw storageError('write_failed', 'Token destination is not a private regular file.');
    }
    fs.accessSync(tokenPath, fs.constants.W_OK);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

function replaceTokenRecord(tokenPath, ciphertext) {
  // Finish and close a private sibling before renaming it over the saved envelope.
  const temporaryPath = path.join(path.dirname(tokenPath), `.tot-ocr-${randomUUID()}.tmp`);
  let created = false;
  try {
    verifyReplacementTarget(tokenPath);
    const fd = fs.openSync(temporaryPath, 'wx', 0o600);
    created = true;
    try {
      fs.writeFileSync(fd, JSON.stringify({ enc: ciphertext.toString('base64') }, null, 2), 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temporaryPath, tokenPath);
    created = false;
  } catch {
    throw storageError('write_failed', 'Token file replacement failed.');
  } finally {
    if (created) {
      try {
        fs.unlinkSync(temporaryPath);
      } catch {
        log.warn('OCR token temporary file cleanup failed (ignored).');
      }
    }
  }
}

async function rotateTokenRecord({
  tokenPath, plaintext, revisions, recordRevision, terminationSignal, cancellationSignal,
}) {
  const canCommit = () => revisions.record === recordRevision
    && !terminationSignal.aborted && !cancellationSignal?.aborted && !ocrOperation.isActive();
  if (!canCommit()) return;
  try {
    const ciphertext = await encryptToken(plaintext);
    // Recheck after encryption and commit in the same turn so a late rotation cannot replace a newer record.
    if (!canCommit()) return;
    replaceTokenRecord(tokenPath, ciphertext);
    revisions.record += 1;
  } catch (error) {
    if (canCommit()) {
      log.warn('OCR token protection update failed (ignored):', { storageCode: error.code });
    }
  }
}

// =============================================================================
// Read / write entrypoints
// =============================================================================

async function readEncryptedTokenFile(tokenPath) {
  const revisions = getRevisions(tokenPath);
  const credentialGeneration = revisions.credential;
  const recordRevision = revisions.record;
  const terminationSignal = ocrOperation.getTerminationSignal();
  const assertCurrent = () => {
    if (revisions.credential !== credentialGeneration) {
      throw storageError('token_read_stale', 'Saved token changed during the read.');
    }
  };
  const ciphertext = readCiphertext(tokenPath);
  requireEligibleCiphertext(ciphertext);
  let decrypted;
  try {
    decrypted = await decryptToken(ciphertext);
  } finally {
    // A newer credential takes precedence over any result from this suspended read.
    assertCurrent();
  }
  const { result: plaintext, shouldReEncrypt } = decrypted;

  let tokenPayload;
  try {
    tokenPayload = JSON.parse(plaintext);
  } catch {
    throw storageError('invalid_token_payload', 'Decrypted token payload is invalid JSON.');
  }
  if (!tokenPayload || typeof tokenPayload !== 'object' || Array.isArray(tokenPayload)) {
    throw storageError('invalid_token_payload', 'Decrypted token payload is not an object.');
  }

  return {
    tokenPayload,
    assertCurrent,
    requestRotation: shouldReEncrypt ? (cancellationSignal) => {
      void rotateTokenRecord({
        tokenPath, plaintext, revisions, recordRevision, terminationSignal, cancellationSignal,
      });
    } : undefined,
  };
}

async function writeEncryptedTokenFile({ tokenPath, tokenPayload, terminationSignal }) {
  const revisions = getRevisions(tokenPath);
  if (!tokenPayload || typeof tokenPayload !== 'object' || Array.isArray(tokenPayload)) {
    throw storageError('invalid_token_payload', 'Token payload is invalid.');
  }
  let plaintext;
  try {
    plaintext = JSON.stringify(tokenPayload);
  } catch {
    throw storageError('invalid_token_payload', 'Token payload cannot be serialized as JSON.');
  }
  const signal = terminationSignal ?? ocrOperation.getTerminationSignal();
  if (signal.aborted) throw storageError('storage_cancelled', 'Token write was cancelled.');
  const ciphertext = await encryptToken(plaintext);
  if (signal.aborted) throw storageError('storage_cancelled', 'Token write was cancelled.');
  replaceTokenRecord(tokenPath, ciphertext);
  revisions.credential += 1;
  revisions.record += 1;
}

function deleteEncryptedTokenFile(tokenPath) {
  const revisions = getRevisions(tokenPath);
  try {
    fs.unlinkSync(tokenPath);
  } catch (error) {
    if (error?.code === 'ENOENT') throw storageError('missing_file', 'Token file is missing.');
    throw storageError('delete_failed', 'Token file delete failed.');
  }
  revisions.credential += 1;
  revisions.record += 1;
}

function classifyTokenReadFailure(code) {
  if (code === 'missing_file') return 'ocr_activation_required';
  if (INVALID_TOKEN_READ_CODES.has(code)) return 'ocr_token_state_invalid';
  return 'platform_runtime_failed';
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  classifyTokenReadFailure,
  deleteEncryptedTokenFile,
  readEncryptedTokenFile,
  writeEncryptedTokenFile,
};

// =============================================================================
// End of electron/text_extraction_platform/ocr_google_drive_token_storage.js
// =============================================================================

