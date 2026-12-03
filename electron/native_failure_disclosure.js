// electron/native_failure_disclosure.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Present translated, synchronous Main-side failure notices.
// - Leave failure disposition, message selection, parent choice, and lifecycle actions to callers.
// - Use each request's owner-supplied logger for diagnostics and text resolution.

// =============================================================================
// Native failure disclosure factory
// =============================================================================
function create({ dialog, menuBuilder, getSelectedLanguage, isAliveWindow }) {
  return function showNativeFailureDisclosure({
    titleKey, messageKey, sourceWindow = null, getSourceWindow, language = null, parentMode = 'required',
    log, logContext, details,
  }) {
    let dialogTexts = null;
    try {
      const dialogLanguage = typeof language === 'string' && language.trim()
        ? language.trim()
        : getSelectedLanguage();
      dialogTexts = menuBuilder.getDialogTexts(dialogLanguage);
    } catch (error) {
      log.error(`${logContext} native dialog translations unavailable:`, error);
    }

    if (!dialogTexts) {
      if (details) log.error(`${logContext} native dialog copy unavailable:`, details);
      else log.error(`${logContext} native dialog copy unavailable.`);
      return;
    }

    const title = menuBuilder.resolveDialogText(dialogTexts, titleKey, { log });
    const message = menuBuilder.resolveDialogText(dialogTexts, messageKey, { log });
    const ok = menuBuilder.resolveDialogText(dialogTexts, 'ok', { log });
    const options = { type: 'error', title, message, buttons: [ok], defaultId: 0, noLink: true };
    try {
      const parentWindow = typeof getSourceWindow === 'function' ? getSourceWindow() : sourceWindow;
      if (parentMode === 'required' || (parentMode === 'optional' && isAliveWindow(parentWindow))) {
        dialog.showMessageBoxSync(parentWindow, options);
      } else {
        dialog.showMessageBoxSync(options);
      }
    } catch (error) {
      if (details) log.error(`${logContext} native dialog failed:`, details, error);
      else log.error(`${logContext} native dialog failed:`, error);
    }
  };
}

// =============================================================================
// Exports / module surface
// =============================================================================
module.exports = { create };

// =============================================================================
// End of electron/native_failure_disclosure.js
// =============================================================================
