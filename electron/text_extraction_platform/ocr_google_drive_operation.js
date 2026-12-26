// electron/text_extraction_platform/ocr_google_drive_operation.js

// Coordinates Google OCR operations that mutate the stored token.
'use strict';

let active = false;
let termination = new AbortController();

function begin() {
  if (active) return null;
  active = true;
  return () => { active = false; };
}

function getTerminationSignal() {
  return termination.signal;
}

function admitTermination() {
  termination.abort();
}

function releaseTermination() {
  if (termination.signal.aborted) termination = new AbortController();
}

module.exports = {
  begin,
  isActive: () => active,
  getTerminationSignal,
  admitTermination,
  releaseTermination,
};
