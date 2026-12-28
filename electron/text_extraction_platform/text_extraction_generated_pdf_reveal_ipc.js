// electron/text_extraction_platform/text_extraction_generated_pdf_reveal_ipc.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Main-process IPC wrapper for revealing retained generated PDF artifacts.
// Responsibilities:
// - Authorize the sender against the main window before revealing any file.
// - Require canonical containment within the app-owned generated-PDF root.
// - Reject missing or invalid retained-artifact paths with structured responses.
// - Delegate the actual reveal action to the injected shell API.

// =============================================================================
// Imports / logger
// =============================================================================

const fs = require('fs');
const path = require('path');
const Log = require('../log');
const {
  isAuthorizedSender,
} = require('./text_extraction_prepare_execute_core');

const log = Log.get('text-extraction-generated-pdf-reveal-ipc');

// =============================================================================
// Helpers
// =============================================================================

function resolveRevealPayload(rawPayload = {}) {
  const payload = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
    ? rawPayload
    : {};
  return {
    artifactPath: typeof payload.artifactPath === 'string' ? payload.artifactPath.trim() : '',
  };
}

function isPathInsideRoot(targetPath, rootPath) {
  const relativePath = path.relative(rootPath, targetPath);
  return !!relativePath
    && !relativePath.startsWith('..')
    && !path.isAbsolute(relativePath);
}

function rejectArtifactOutsideRoot(artifactPath, allowedRoot) {
  log.warn('Generated PDF reveal rejected for path outside allowed root:', { allowedRoot, artifactPath });
  return { ok: false, code: 'ARTIFACT_OUTSIDE_ALLOWED_ROOT' };
}

// =============================================================================
// IPC registration / handler
// =============================================================================

function registerIpc(ipcMain, { getWindows, retainedGeneratedPdfArtifactsDir, shellApi } = {}) {
  if (!ipcMain || typeof ipcMain.handle !== 'function') {
    throw new Error('[text_extraction_generated_pdf_reveal_ipc] registerIpc requires ipcMain');
  }
  if (typeof getWindows !== 'function') {
    throw new Error('[text_extraction_generated_pdf_reveal_ipc] registerIpc requires getWindows()');
  }
  if (typeof retainedGeneratedPdfArtifactsDir !== 'string' || !retainedGeneratedPdfArtifactsDir.trim()) {
    throw new Error('[text_extraction_generated_pdf_reveal_ipc] registerIpc requires retainedGeneratedPdfArtifactsDir');
  }
  if (!shellApi || typeof shellApi.showItemInFolder !== 'function') {
    throw new Error('[text_extraction_generated_pdf_reveal_ipc] registerIpc requires shellApi.showItemInFolder()');
  }

  const resolveMainWin = () => {
    const windows = getWindows() || {};
    return windows.mainWin || null;
  };

  ipcMain.handle('text-extraction-reveal-generated-pdf', async (event, rawPayload = {}) => {
    const payload = resolveRevealPayload(rawPayload);

    try {
      const mainWin = resolveMainWin();
      if (!isAuthorizedSender(event, mainWin, log, 'text-extraction-reveal-generated-pdf')) {
        return { ok: false, code: 'UNAUTHORIZED' };
      }

      if (!payload.artifactPath) {
        return { ok: false, code: 'INVALID_ARTIFACT_PATH' };
      }

      if (!isPathInsideRoot(payload.artifactPath, retainedGeneratedPdfArtifactsDir)) {
        return rejectArtifactOutsideRoot(payload.artifactPath, retainedGeneratedPdfArtifactsDir);
      }

      const resolvedAllowedRoot = fs.realpathSync(retainedGeneratedPdfArtifactsDir);
      let resolvedArtifactPath;
      try {
        resolvedArtifactPath = fs.realpathSync(payload.artifactPath);
      } catch (error) {
        if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error;
        log.warn('Generated PDF reveal rejected because artifact path is missing:', {
          artifactPath: payload.artifactPath,
          errorCode: error.code,
        });
        return { ok: false, code: 'ARTIFACT_MISSING' };
      }

      if (!isPathInsideRoot(resolvedArtifactPath, resolvedAllowedRoot)) {
        return rejectArtifactOutsideRoot(resolvedArtifactPath, resolvedAllowedRoot);
      }

      let artifactStats = null;
      try {
        artifactStats = fs.statSync(resolvedArtifactPath);
      } catch (error) {
        log.warn('Generated PDF reveal rejected because artifact is missing:', {
          artifactPath: resolvedArtifactPath,
          errorCode: error && error.code ? error.code : '',
        });
        return { ok: false, code: 'ARTIFACT_MISSING' };
      }
      if (!artifactStats.isFile()) {
        log.warn('Generated PDF reveal rejected because artifact is not a file:', {
          artifactPath: resolvedArtifactPath,
        });
        return { ok: false, code: 'ARTIFACT_MISSING' };
      }

      shellApi.showItemInFolder(resolvedArtifactPath);
      return { ok: true };
    } catch (error) {
      log.error('text-extraction-reveal-generated-pdf failed unexpectedly:', error);
      return { ok: false, code: 'REVEAL_GENERATED_PDF_FAILED' };
    }
  });
}

// =============================================================================
// Module surface
// =============================================================================

module.exports = {
  registerIpc,
};

// =============================================================================
// End of electron/text_extraction_platform/text_extraction_generated_pdf_reveal_ipc.js
// =============================================================================
