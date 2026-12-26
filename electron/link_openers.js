// electron/link_openers.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Gate external URL opens to a strict allowlist.
// - Resolve and open app documentation files by docKey.
// - Handle dev vs packaged doc locations and copy-to-temp cases.
// - Register IPC handlers that return { ok: true } or { ok: false, reason }.

// =============================================================================
// Imports
// =============================================================================

const fs = require('fs');
const path = require('path');
const Log = require('./log');
const {
  resolveRuntimeTempFilePath,
} = require('./app_temp_paths');

// =============================================================================
// Constants / config
// =============================================================================

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'github.com',
  'www.github.com',
  'api.github.com',
  'raw.githubusercontent.com',
  'doi.org',
  'ko-fi.com',
  'www.ko-fi.com',
  'chromewebstore.google.com',
  'totapp.org',
  'www.totapp.org',
  'drive.google.com',
]);
const ALLOWED_MAILTO_ADDRESS = 'cibersino@gmail.com';
const APP_DOC_FILES = Object.freeze({
  'license-app': 'LICENSE',
  'license-electron': 'LICENSE.electron.txt',
  'licenses-chromium': 'LICENSES.chromium.html',
  'privacy-policy': 'PRIVACY.md',
});
const APP_DOC_PUBLIC_FILES = Object.freeze({
  'third-party-license-index': {
    relativePath: path.join('public', 'third_party_licenses', 'INDEX.txt'),
    tempName: 'tot_INDEX.txt',
  },
  'license-baskervville': {
    relativePath: path.join('public', 'third_party_licenses', 'LICENSE_Baskervville_OFL.txt'),
    tempName: 'tot_LICENSE_Baskervville_OFL.txt',
  },
  'license-text-extraction-google-apis': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_googleapis_171.4.0.txt'
    ),
    tempName: 'tot_LICENSE_googleapis_171.4.0.txt',
  },
  'license-qs': {
    relativePath: path.join('public', 'third_party_licenses', 'LICENSE_qs_6.17.2.txt'),
    tempName: 'tot_LICENSE_qs_6.17.2.txt',
  },
  'license-text-extraction-docx': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_mammoth_1.13.1.txt'
    ),
    tempName: 'tot_LICENSE_mammoth_1.13.1.txt',
  },
  'license-text-extraction-pdf': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_pdfjs-dist_6.4.299.txt'
    ),
    tempName: 'tot_LICENSE_pdfjs-dist_6.4.299.txt',
  },
  'notice-text-extraction-pdf-resources': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'NOTICE_pdfjs-dist_6.4.299_bundled_resources.txt'
    ),
    tempName: 'tot_NOTICE_pdfjs-dist_6.4.299_bundled_resources.txt',
  },
  'license-text-extraction-pdf-canvas': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_@napi-rs_canvas_1.0.11.txt'
    ),
    tempName: 'tot_LICENSE_@napi-rs_canvas_1.0.11.txt',
  },
  'license-text-extraction-pdf-materialization': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_pdf-lib_1.17.1.txt'
    ),
    tempName: 'tot_LICENSE_pdf-lib_1.17.1.txt',
  },
  'license-text-extraction-image-processing': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_sharp_0.35.6.txt'
    ),
    tempName: 'tot_LICENSE_sharp_0.35.6.txt',
  },
  'license-semver': {
    relativePath: path.join('public', 'third_party_licenses', 'LICENSE_semver_7.8.6.txt'),
    tempName: 'tot_LICENSE_semver_7.8.6.txt',
  },
  'license-libvips-lgpl': {
    relativePath: path.join('public', 'third_party_licenses', 'LICENSE_libvips_LGPL-3.0.txt'),
    tempName: 'tot_LICENSE_libvips_LGPL-3.0.txt',
  },
  'license-libvips-gpl': {
    relativePath: path.join('public', 'third_party_licenses', 'LICENSE_libvips_GPL-3.0.txt'),
    tempName: 'tot_LICENSE_libvips_GPL-3.0.txt',
  },
  'license-text-extraction-jp2-decoder': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_@abasb75_jpeg2000-decoder_2.5.4-f.txt'
    ),
    tempName: 'tot_LICENSE_@abasb75_jpeg2000-decoder_2.5.4-f.txt',
  },
  'license-text-extraction-jp2-runtime': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_openjpeg_wasm_runtime.txt'
    ),
    tempName: 'tot_LICENSE_openjpeg_wasm_runtime.txt',
  },
  'license-text-extraction-jp2-vendor-provenance': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'PROVENANCE_openjpeg_wasm_runtime_vendor.txt'
    ),
    tempName: 'tot_PROVENANCE_openjpeg_wasm_runtime_vendor.txt',
  },
  'license-text-extraction-epub': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_@xmldom_xmldom.txt'
    ),
    tempName: 'tot_LICENSE_@xmldom_xmldom.txt',
  },
  'license-reading-test-zip-import': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'LICENSE_adm-zip_0.6.1.txt'
    ),
    tempName: 'tot_LICENSE_adm-zip_0.6.1.txt',
  },
});
const IMAGE_PROCESSING_RUNTIME_TARGETS = new Set(['win32:x64', 'darwin:x64', 'darwin:arm64', 'linux:x64']);
const IMAGE_PROCESSING_RUNTIME_DOCS = Object.freeze({
  'license-text-extraction-image-processing-runtime': APP_DOC_PUBLIC_FILES['license-text-extraction-image-processing'],
  'license-text-extraction-image-processing-win32': APP_DOC_PUBLIC_FILES['license-text-extraction-image-processing'],
  'notice-text-extraction-image-processing-runtime': {
    relativePath: path.join(
      'public',
      'third_party_licenses',
      'NOTICE_sharp_0.35.6_bundled_components.txt'
    ),
    tempName: 'tot_NOTICE_sharp_0.35.6_bundled_components.txt',
  },
});

const log = Log.get('link-openers');

// =============================================================================
// Helpers
// =============================================================================

async function fileExists(filePath) {
  try {
    await fs.promises.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function copyToTemp(srcPath, tempName) {
  const tempPath = resolveRuntimeTempFilePath('app-docs', tempName);
  const data = await fs.promises.readFile(srcPath);
  await fs.promises.writeFile(tempPath, data);
  return tempPath;
}

async function openPathWithLog(shell, rawKey, filePath) {
  const openResult = await shell.openPath(filePath);
  if (openResult) {
    log.warn('open-app-doc open failed:', rawKey, openResult);
    return { ok: false, reason: 'open_failed' };
  }
  return { ok: true };
}

async function openBundledPublicDoc(app, shell, rawKey, relativePath, tempName) {
  const srcPath = path.join(app.getAppPath(), relativePath);
  if (!(await fileExists(srcPath))) {
    log.warn('open-app-doc not found:', rawKey);
    return { ok: false, reason: 'not_found' };
  }

  const tempPath = await copyToTemp(srcPath, tempName);
  return openPathWithLog(shell, rawKey, tempPath);
}

function isImageProcessingRuntimeTarget() {
  return IMAGE_PROCESSING_RUNTIME_TARGETS.has(`${process.platform}:${process.arch}`);
}

async function getAppDocAvailability(app, rawKey) {
  const normalizedKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!normalizedKey) {
    return { ok: false, available: false, reason: 'blocked' };
  }

  if (Object.hasOwn(IMAGE_PROCESSING_RUNTIME_DOCS, normalizedKey)) {
    if (!isImageProcessingRuntimeTarget()) {
      return { ok: true, available: false, reason: 'not_available_on_platform' };
    }
    const srcPath = path.join(app.getAppPath(), IMAGE_PROCESSING_RUNTIME_DOCS[normalizedKey].relativePath);
    const available = await fileExists(srcPath);
    return { ok: true, available, reason: available ? '' : 'not_found' };
  }

  return { ok: false, available: false, reason: 'unsupported_doc' };
}

// =============================================================================
// IPC registration / handlers
// =============================================================================

function registerLinkIpc({ ipcMain, app, shell }) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[link_openers] registerLinkIpc requires ipcMain');
  }

  ipcMain.handle('open-external-url', async (_e, url) => {
    try {
      const raw = typeof url === 'string' ? url.trim() : '';
      if (!raw) {
        log.warn('open-external-url blocked: empty or invalid URL:', url);
        return { ok: false, reason: 'blocked' };
      }

      let parsed;
      try {
        parsed = new URL(raw);
      } catch {
        log.warn('open-external-url blocked: invalid URL:', raw);
        return { ok: false, reason: 'blocked' };
      }

      const isAllowedHttps = parsed.protocol === 'https:' && ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname);

      const mailtoAddress = decodeURIComponent((parsed.pathname || '').trim()).toLowerCase();
      const isAllowedMailto = parsed.protocol === 'mailto:'
        && mailtoAddress === ALLOWED_MAILTO_ADDRESS
        && !parsed.search
        && !parsed.hash;

      if (!isAllowedHttps && !isAllowedMailto) {
        log.warn('open-external-url blocked: disallowed URL:', parsed.toString());
        return { ok: false, reason: 'blocked' };
      }

      await shell.openExternal(parsed.toString());
      return { ok: true };
    } catch (error) {
      log.error('Error processing open-external-url:', error);
      return { ok: false, reason: 'error' };
    }
  });

  ipcMain.handle('open-app-doc', async (_e, docKey) => {
    try {
      const rawKey = typeof docKey === 'string' ? docKey.trim() : '';
      if (!rawKey) {
        log.warn('open-app-doc blocked: empty or invalid docKey:', docKey);
        return { ok: false, reason: 'blocked' };
      }

      if (!app.isPackaged && (rawKey === 'license-electron' || rawKey === 'licenses-chromium')) {
        log.warn('open-app-doc not available in dev; requires packaged build:', rawKey);
        return { ok: false, reason: 'not_available_in_dev' };
      }

      if (!app.isPackaged && (rawKey === 'license-app' || rawKey === 'privacy-policy')) {
        const fileName = APP_DOC_FILES[rawKey];
        if (!fileName) {
          log.warn('open-app-doc blocked: unknown doc key:', rawKey);
          return { ok: false, reason: 'blocked' };
        }

        const devCandidates = [
          path.join(process.cwd(), fileName),
          path.join(app.getAppPath(), fileName),
        ];

        for (const candidate of devCandidates) {
          if (!(await fileExists(candidate))) continue;
          return openPathWithLog(shell, rawKey, candidate);
        }

        log.warn('open-app-doc not found (dev doc):', rawKey, fileName);
        return { ok: false, reason: 'not_found' };
      }

      if (Object.hasOwn(IMAGE_PROCESSING_RUNTIME_DOCS, rawKey)) {
        if (!isImageProcessingRuntimeTarget()) {
          log.warn('open-app-doc not available on current platform:', rawKey, process.platform);
          return { ok: false, reason: 'not_available_on_platform' };
        }

        const runtimeDoc = IMAGE_PROCESSING_RUNTIME_DOCS[rawKey];
        return openBundledPublicDoc(
          app,
          shell,
          rawKey,
          runtimeDoc.relativePath,
          runtimeDoc.tempName
        );
      }

      if (Object.prototype.hasOwnProperty.call(APP_DOC_PUBLIC_FILES, rawKey)) {
        const publicDoc = APP_DOC_PUBLIC_FILES[rawKey];
        return openBundledPublicDoc(
          app,
          shell,
          rawKey,
          publicDoc.relativePath,
          publicDoc.tempName
        );
      }

      if (!Object.prototype.hasOwnProperty.call(APP_DOC_FILES, rawKey)) {
        log.warn('open-app-doc blocked: unknown doc key:', rawKey);
        return { ok: false, reason: 'blocked' };
      }

      const fileName = APP_DOC_FILES[rawKey];
      const candidates = [];
      if (process.resourcesPath) {
        candidates.push(path.join(process.resourcesPath, '..', fileName));
        candidates.push(path.join(process.resourcesPath, fileName));
      }

      for (const candidate of candidates) {
        if (!(await fileExists(candidate))) continue;
        return openPathWithLog(shell, rawKey, candidate);
      }

      const fallbackPath = path.join(app.getAppPath(), fileName);
      if (!(await fileExists(fallbackPath))) {
        log.warn('open-app-doc not found:', rawKey);
        return { ok: false, reason: 'not_found' };
      }

      const tempPath = await copyToTemp(fallbackPath, `tot_${fileName}`);
      return openPathWithLog(shell, rawKey, tempPath);
    } catch (error) {
      log.error('Error processing open-app-doc:', error);
      return { ok: false, reason: 'error' };
    }
  });

  ipcMain.handle('get-app-doc-availability', async (_e, docKey) => {
    try {
      return await getAppDocAvailability(app, docKey);
    } catch (error) {
      log.error('Error processing get-app-doc-availability:', error);
      return { ok: false, available: false, reason: 'error' };
    }
  });
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = { registerLinkIpc };

// =============================================================================
// End of electron/link_openers.js
// =============================================================================
