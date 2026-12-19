// public/js/constants.js
'use strict';

(() => {
  const DEFAULTS = {
    DEFAULT_LANG: 'es', // Default language for the app. It must match 'electron/constants_main.js'. This can be overridden by user settings.
    MAX_TEXT_CHARS: 12_000_000, // Renderer fallback. Real limit from main (constants_main.js via IPC).
    PASTE_ALLOW_LIMIT: 10_000, // Max chars allowed in paste. This is a soft limit to prevent performance issues.
    SMALL_UPDATE_THRESHOLD: 200_000, // Small-document threshold for native whole-text and append-update paths.
    WPM_MIN: 10, // Minimum WPM for reading speed.
    WPM_MAX: 700, // Maximum WPM for reading speed.
    WPM_SLIDER_STEP: 0.1, // Internal slider resolution; displayed WPM remains integer.
    WPM_SLIDER_CURVE: 'exp', // WPM slider mapping curve ('linear' | 'exp').
    WPM_SLIDER_EXP_STRENGTH: 1.15, // Mild exponential strength for slider distribution.
    MAX_CLIPBOARD_REPEAT: 9_999, // Maximum allowed repetitions for clipboard overwrite/append actions.
    MAX_RESULTS_TIME_MULTIPLIER: 9_999, // Maximum allowed multiplier for the estimated reading time.
    PRESET_NAME_MAX: 20, // Max chars for preset names. Must match electron/constants_main.js.
    PRESET_DESC_MAX: 120, // Max chars for preset descriptions. Must match electron/constants_main.js.
    BATCH_UNIT_NAME_MAX: 25, // Max chars for Batch unit names. Must match electron/constants_main.js.
    SNAPSHOT_TAG_LABEL_MAX_CHARS: 36, // Max chars for custom snapshot tag labels. Must match electron/constants_main.js.
    SNAPSHOT_NAME_MAX_CHARS: 120, // Max chars for optional text snapshot names. Must match electron/constants_main.js.
    SNAPSHOT_SOURCE_COMMENT_MAX_CHARS: 65_536, // Max chars for optional text snapshot source comments. Must match electron/constants_main.js.
    TASK_NAME_MAX_CHARS: 50, // Max chars for task list name. Must match electron/constants_main.js.
    TASK_LIST_MAX_ROWS: 200, // Max rows in a task list. Must match electron/constants_main.js.
    TASK_ROW_TEXT_MAX_CHARS: 200, // Max chars for task row "text" (texto). Must match electron/constants_main.js.
    TASK_ROW_COMMENT_MAX_CHARS: 1200, // Max chars for task row "comment" (comentario). Must match electron/constants_main.js.
    TASK_ROW_LINK_MAX_CHARS: 1000, // Max chars for task row "link" (enlace). Must match electron/constants_main.js.
    EDITOR_FONT_SIZE_MIN_PX: 12, // Minimum font size for the Text Editor textarea.
    EDITOR_FONT_SIZE_MAX_PX: 36, // Maximum font size for the Text Editor textarea.
    EDITOR_FONT_SIZE_DEFAULT_PX: 20, // Default font size for the Text Editor textarea.
    EDITOR_FONT_SIZE_STEP_PX: 2, // Step used by Text Editor text-size controls and shortcuts.
    EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX: 480, // Minimum centered text-column width when the Text Editor is maximized.
    EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX: 1600, // Maximum centered text-column width when the Text Editor is maximized.
    EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX: 960, // Default centered text-column width when the Text Editor is maximized.
    EDITOR_MAXIMIZED_GUTTER_MIN_PX: 40, // Minimum visible gutter size on each side while maximized.
    EDITOR_FIND_INPUT_MAX_CHARS: 512, // Max chars for the Text Editor find input. Must match electron/constants_main.js.
    PREVIEW_INLINE_THRESHOLD: 1200, // If text is shorter than this, show it all in the preview.
    PREVIEW_START_CHARS: 275, // Number of chars to show at the start of the preview.
    PREVIEW_END_CHARS: 275, // Number of chars to show at the end of the preview.
  };

  const AppConstants = {
    ...DEFAULTS,
    // Pure: returns effective maxTextChars from cfg.maxTextChars without mutating AppConstants.
    applyConfig(cfg = {}) {
      const max = Number(cfg.maxTextChars);
      if (Number.isFinite(max) && max > 0) {
        return max;
      }
      return this.MAX_TEXT_CHARS;
    }
  };

  if (typeof window === 'undefined') {
    throw new Error('AppConstants requiere window; verifica el orden de carga de scripts.');
  }

  window.AppConstants = AppConstants;
})();
