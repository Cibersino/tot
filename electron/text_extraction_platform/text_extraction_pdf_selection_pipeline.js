// electron/text_extraction_platform/text_extraction_pdf_selection_pipeline.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Shared PDF page-selection helpers for text extraction.
// Responsibilities:
// - Inspect one PDF to obtain page-count metadata before prepare.
// - Canonicalize renderer-provided PDF selection and artifact-policy payloads.
// - Derive stable processing-input filenames for status/UI/reporting.
// - Materialize selected-page subset PDFs for execute-time native/OCR parity.

// =============================================================================
// Imports
// =============================================================================

const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const Log = require('../log');
const {
  cleanupRuntimeTempRunDir,
  createRuntimeTempRunDir,
} = require('../app_temp_paths');
const {
  isPdfPasswordProtectedError,
  isUnreadableOrCorruptPdfError,
} = require('./text_extraction_pdf_error_detection');

const log = Log.get('text-extraction-pdf-page-selection');

// =============================================================================
// Constants / config
// =============================================================================

function buildError(code, message, detailsSafeForLogs = {}) {
  return {
    code,
    message,
    detailsSafeForLogs,
  };
}

function buildPdfPageCountUnavailableError(stage, reason, detailsSafeForLogs = {}) {
  return buildError(
    'pdf_page_count_unavailable',
    'PDF page count could not be inspected.',
    {
      stage,
      reason,
      ...detailsSafeForLogs,
    }
  );
}

function buildPdfPageSelectionInvalidError(stage, reason, detailsSafeForLogs = {}) {
  return buildError(
    'pdf_page_selection_invalid',
    'Selected PDF page range is invalid.',
    {
      stage,
      reason,
      ...detailsSafeForLogs,
    }
  );
}

function toSafeFilePath(fileInfo) {
  return fileInfo && typeof fileInfo.filePath === 'string'
    ? fileInfo.filePath
    : '';
}

function toSafeFileName(fileInfo) {
  return fileInfo && typeof fileInfo.fileName === 'string'
    ? fileInfo.fileName
    : '';
}

function toPositiveIntegerOrNull(rawValue) {
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 1) return null;
  return value;
}

function classifyPdfLoadError(error, stage) {
  if (isPdfPasswordProtectedError(error)) {
    return buildError(
      'native_encrypted_or_password_protected',
      'Selected PDF is encrypted or password-protected.',
      {
        stage,
        errorName: String(error && error.name ? error.name : 'Error'),
        errorCode: String(error && error.code ? error.code : ''),
        errorMessage: String(error && error.message ? error.message : error || ''),
      }
    );
  }

  if (isUnreadableOrCorruptPdfError(error)) {
    return buildError(
      'unreadable_or_corrupt',
      'Selected PDF is unreadable or corrupt.',
      {
        stage,
        errorName: String(error && error.name ? error.name : 'Error'),
        errorCode: String(error && error.code ? error.code : ''),
        errorMessage: String(error && error.message ? error.message : error || ''),
      }
    );
  }

  return buildError(
    stage === 'inspect' ? 'pdf_page_count_unavailable' : 'pdf_subset_creation_failed',
    stage === 'inspect'
      ? 'PDF page count could not be inspected.'
      : 'Selected-page PDF subset could not be created.',
    {
      stage,
      errorName: String(error && error.name ? error.name : 'Error'),
      errorCode: String(error && error.code ? error.code : ''),
      errorMessage: String(error && error.message ? error.message : error || ''),
    }
  );
}

function sanitizePdfBaseName(rawFileName) {
  const original = String(rawFileName || '').trim();
  const parsed = path.parse(original);
  const candidate = (parsed.name || '').trim();
  const sanitized = candidate.replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_').replace(/\s+/g, ' ').trim();
  return sanitized || 'document';
}

// =============================================================================
// Inspect / canonical state helpers
// =============================================================================

async function inspectPdfFile({ fileInfo } = {}) {
  const safeFileInfo = fileInfo && typeof fileInfo === 'object' ? fileInfo : {};
  if (safeFileInfo.sourceFileKind !== 'pdf') {
    return {
      ok: true,
      isPdf: false,
      totalPages: null,
      error: null,
    };
  }

  const sourceFilePath = toSafeFilePath(safeFileInfo);
  const resolvedPath = path.resolve(sourceFilePath || '');

  try {
    const stats = fs.statSync(resolvedPath);
    if (!stats.isFile()) {
      return {
        ok: true,
        isPdf: true,
        totalPages: null,
        error: buildError(
          'unreadable_or_corrupt',
          'Selected PDF path is not a readable file.',
          {
            stage: 'inspect_preflight',
            reason: 'not_a_file',
          }
        ),
      };
    }
  } catch (error) {
    return {
      ok: true,
      isPdf: true,
      totalPages: null,
      error: buildError(
        'unreadable_or_corrupt',
        'Selected PDF is missing or unreadable.',
        {
          stage: 'inspect_preflight',
          reason: 'stat_failed',
          errorName: String(error && error.name ? error.name : 'Error'),
          errorCode: String(error && error.code ? error.code : ''),
        }
      ),
    };
  }

  try {
    const pdfBytes = fs.readFileSync(resolvedPath);
    const pdfDocument = await PDFDocument.load(pdfBytes, { ignoreEncryption: false });
    const totalPages = pdfDocument.getPageCount();
    if (!Number.isInteger(totalPages) || totalPages < 1) {
      return {
        ok: true,
        isPdf: true,
        totalPages: null,
        error: buildPdfPageCountUnavailableError('inspect', 'invalid_page_count'),
      };
    }

    return {
      ok: true,
      isPdf: true,
      totalPages,
      error: null,
    };
  } catch (error) {
    return {
      ok: true,
      isPdf: true,
      totalPages: null,
      error: classifyPdfLoadError(error, 'inspect'),
    };
  }
}

function validatePdfPageSelectionRequest(requestedSelection) {
  const rawSelection = requestedSelection && typeof requestedSelection === 'object'
    ? requestedSelection
    : {};
  const requestedMode = typeof rawSelection.mode === 'string'
    ? rawSelection.mode.trim().toLowerCase()
    : '';

  if (!requestedMode || requestedMode === 'all') {
    return { ok: true, selection: { mode: 'all' } };
  }

  if (requestedMode !== 'range') {
    return {
      ok: false,
      error: buildPdfPageSelectionInvalidError('prepare', 'invalid_mode', {
        requestedMode,
      }),
    };
  }

  const fromPage = toPositiveIntegerOrNull(rawSelection.fromPage);
  const toPage = toPositiveIntegerOrNull(rawSelection.toPage);
  if (!fromPage || !toPage) {
    return {
      ok: false,
      error: buildPdfPageSelectionInvalidError('prepare', 'non_integer_bounds', {
        fromPage: rawSelection.fromPage,
        toPage: rawSelection.toPage,
      }),
    };
  }

  if (fromPage > toPage) {
    return {
      ok: false,
      error: buildPdfPageSelectionInvalidError('prepare', 'from_page_after_to_page', {
        fromPage,
        toPage,
      }),
    };
  }

  return { ok: true, selection: { mode: 'range', fromPage, toPage } };
}

function canonicalizePdfPageSelection(requestedSelection, { totalPages } = {}) {
  const safeTotalPages = toPositiveIntegerOrNull(totalPages);
  if (!safeTotalPages) {
    return {
      ok: false,
      error: buildPdfPageCountUnavailableError('prepare', 'missing_total_pages'),
    };
  }

  const validated = validatePdfPageSelectionRequest(requestedSelection);
  if (!validated.ok) return validated;
  const { mode, fromPage = 1, toPage = safeTotalPages } = validated.selection;
  if (toPage > safeTotalPages) {
    return {
      ok: false,
      error: buildPdfPageSelectionInvalidError('prepare', 'bounds_out_of_range', {
        fromPage,
        toPage,
        totalPages: safeTotalPages,
      }),
    };
  }

  return {
    ok: true,
    pdfPageSelection: {
      mode,
      fromPage,
      toPage,
      selectedPageCount: (toPage - fromPage) + 1,
      totalPages: safeTotalPages,
    },
  };
}

function canonicalizeGeneratedPdfArtifactPolicy(requestedPolicy) {
  const rawPolicy = requestedPolicy && typeof requestedPolicy === 'object'
    ? requestedPolicy
    : {};
  const requestedMode = typeof rawPolicy.mode === 'string'
    ? rawPolicy.mode.trim().toLowerCase()
    : '';

  return {
    mode: requestedMode === 'keep' ? 'keep' : 'delete',
  };
}

function isRangePdfPageSelection(pdfPageSelection) {
  return !!(pdfPageSelection
    && pdfPageSelection.mode === 'range'
    && Number.isInteger(pdfPageSelection.fromPage)
    && Number.isInteger(pdfPageSelection.toPage)
    && pdfPageSelection.fromPage >= 1
    && pdfPageSelection.toPage >= pdfPageSelection.fromPage);
}

function formatGeneratedSubsetPageBound(pageNumber, totalPages) {
  const safeTotalPages = toPositiveIntegerOrNull(totalPages);
  if (!safeTotalPages) return String(pageNumber);
  const width = String(safeTotalPages).length;
  return String(pageNumber).padStart(width, '0');
}

function buildGeneratedSubsetFileName(fileInfo, pdfPageSelection) {
  const safeBaseName = sanitizePdfBaseName(toSafeFileName(fileInfo));
  const fromPage = formatGeneratedSubsetPageBound(
    pdfPageSelection.fromPage,
    pdfPageSelection.totalPages
  );
  const toPage = formatGeneratedSubsetPageBound(
    pdfPageSelection.toPage,
    pdfPageSelection.totalPages
  );
  return `${safeBaseName}_pages_${fromPage}_${toPage}.pdf`;
}

function resolveProcessingInputFileName({ fileInfo, pdfPageSelection } = {}) {
  if (isRangePdfPageSelection(pdfPageSelection)) {
    return buildGeneratedSubsetFileName(fileInfo, pdfPageSelection);
  }
  return toSafeFileName(fileInfo);
}

// =============================================================================
// Execute-time subset materialization
// =============================================================================

function cleanupMaterializationFailure(runDir, policyMode) {
  let cleanupDetails;
  if (policyMode === 'keep') {
    try {
      fs.rmSync(runDir, { recursive: true, force: true });
      return null;
    } catch (error) {
      cleanupDetails = {
        errorName: String(error?.name ?? ''),
        errorCode: String(error?.code ?? ''),
        errorMessage: String(error?.message ?? ''),
      };
    }
  } else {
    const cleanupWarning = cleanupRuntimeTempRunDir(runDir, { force: true });
    if (!cleanupWarning) return null;
    cleanupDetails = cleanupWarning.detailsSafeForLogs;
  }
  const cleanupFailure = {
    ...cleanupDetails,
    stage: 'cleanup_materialization_failure',
    runDir,
  };
  log.warn('Generated PDF materialization cleanup failed (ignored):', cleanupFailure);
  return cleanupFailure;
}

async function materializePdfPageSelectionInput({
  fileInfo,
  pdfPageSelection,
  generatedPdfArtifactPolicy,
  retainedArtifactsDir = '',
} = {}) {
  const safeFileInfo = fileInfo && typeof fileInfo === 'object' ? fileInfo : {};
  const safeSelection = pdfPageSelection && typeof pdfPageSelection === 'object'
    ? pdfPageSelection
    : null;
  const safePolicy = canonicalizeGeneratedPdfArtifactPolicy(generatedPdfArtifactPolicy);
  const processingInputFileName = resolveProcessingInputFileName({
    fileInfo: safeFileInfo,
    pdfPageSelection: safeSelection,
  });

  if (!isRangePdfPageSelection(safeSelection)) {
    return {
      ok: true,
      materialized: false,
      effectiveFilePath: toSafeFilePath(safeFileInfo),
      processingInputFileName,
      processingInputSource: 'original_selected_file',
      generatedPdfArtifact: null,
      retainedArtifactPath: '',
      cleanupGeneratedArtifact: () => null,
    };
  }

  const sourceFilePath = path.resolve(toSafeFilePath(safeFileInfo) || '');
  const retainedArtifactsDirRaw = String(retainedArtifactsDir || '').trim();
  if (safePolicy.mode === 'keep' && !retainedArtifactsDirRaw) {
    return {
      ok: false,
      error: buildError(
        'pdf_subset_creation_failed',
        'Selected-page PDF subset could not be created.',
        {
          stage: 'materialize_subset',
          reason: 'retained_artifacts_dir_missing',
          policyMode: safePolicy.mode,
        }
      ),
    };
  }

  const subsetFileName = processingInputFileName;
  let runDir = null;

  try {
    const sourceBytes = fs.readFileSync(sourceFilePath);
    const sourcePdf = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    const sourceTotalPages = sourcePdf.getPageCount();
    if (!Number.isInteger(sourceTotalPages)
      || sourceTotalPages < 1
      || safeSelection.toPage > sourceTotalPages) {
      return {
        ok: false,
        error: buildPdfPageSelectionInvalidError('materialize_subset', 'bounds_out_of_range', {
          fromPage: safeSelection.fromPage,
          toPage: safeSelection.toPage,
          totalPages: sourceTotalPages,
        }),
      };
    }

    const subsetPdf = await PDFDocument.create();
    const zeroBasedIndices = [];
    for (let pageNumber = safeSelection.fromPage; pageNumber <= safeSelection.toPage; pageNumber += 1) {
      zeroBasedIndices.push(pageNumber - 1);
    }

    const copiedPages = await subsetPdf.copyPages(sourcePdf, zeroBasedIndices);
    copiedPages.forEach((page) => {
      subsetPdf.addPage(page);
    });

    const subsetBytes = await subsetPdf.save();

    if (safePolicy.mode === 'keep') {
      const retainedRoot = path.resolve(retainedArtifactsDirRaw);
      fs.mkdirSync(retainedRoot, { recursive: true });
      runDir = fs.mkdtempSync(path.join(retainedRoot, 'run-'));
    } else {
      runDir = createRuntimeTempRunDir('generated-pdf-subsets');
    }
    const subsetFilePath = path.join(runDir, subsetFileName);
    fs.writeFileSync(subsetFilePath, subsetBytes);

    return {
      ok: true,
      materialized: true,
      effectiveFilePath: subsetFilePath,
      processingInputFileName: subsetFileName,
      processingInputSource: 'generated_pdf_subset',
      generatedPdfArtifact: {
        fileName: subsetFileName,
        policyMode: safePolicy.mode,
        retained: safePolicy.mode === 'keep',
        ...(safePolicy.mode === 'keep'
          ? { retainedArtifactPath: subsetFilePath }
          : {}),
      },
      retainedArtifactPath: safePolicy.mode === 'keep' ? subsetFilePath : '',
      cleanupGeneratedArtifact: () => {
        if (safePolicy.mode !== 'delete') return null;
        const cleanupWarning = cleanupRuntimeTempRunDir(runDir, { force: false });
        if (!cleanupWarning) {
          return null;
        }
        return {
          warningCode: 'cleanup:pdf_subset_cleanup_failed',
          origin: 'local',
          detailsSafeForLogs: {
            stage: 'cleanup_generated_subset',
            runDir,
            fileName: subsetFileName,
            cleanupWarningCode: cleanupWarning.warningCode,
            cleanupWarningDetails:
              cleanupWarning.detailsSafeForLogs && typeof cleanupWarning.detailsSafeForLogs === 'object'
                ? { ...cleanupWarning.detailsSafeForLogs }
                : {},
          },
        };
      },
    };
  } catch (error) {
    const cleanupFailure = runDir ? cleanupMaterializationFailure(runDir, safePolicy.mode) : null;
    const classifiedError = classifyPdfLoadError(error, 'materialize_subset');
    return {
      ok: false,
      ...(cleanupFailure ? { cleanupWarning: { origin: 'local', warningCode: 'cleanup:pdf_subset_cleanup_failed' } } : {}),
      error: {
        ...classifiedError,
        detailsSafeForLogs: {
          ...classifiedError.detailsSafeForLogs,
          policyMode: safePolicy.mode,
          fromPage: safeSelection.fromPage,
          toPage: safeSelection.toPage,
          processingInputFileName: subsetFileName,
          ...(cleanupFailure ? { cleanupFailure } : {}),
        },
      },
    };
  }
}

// =============================================================================
// Exports / module surface
// =============================================================================

module.exports = {
  canonicalizeGeneratedPdfArtifactPolicy,
  canonicalizePdfPageSelection,
  inspectPdfFile,
  materializePdfPageSelectionInput,
  resolveProcessingInputFileName,
  validatePdfPageSelectionRequest,
};

// =============================================================================
// End of electron/text_extraction_platform/text_extraction_pdf_selection_pipeline.js
// =============================================================================
