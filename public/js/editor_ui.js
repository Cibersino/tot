// public/js/editor_ui.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Text Editor UI module for the renderer editor page.
// Responsibilities:
// - Apply Text Editor translations and keep editor element language attributes in sync.
// - Update local spellcheck, font size, and read-progress UI state.
// - Restore Text Editor focus after UI actions that temporarily move it elsewhere.
// - Control the reading-test prestart overlay and its related UI state.
// - Persist Text Editor text-size and maximized-width UI preferences through the editor bridge when available.

(() => {
  // =============================================================================
  // Logger
  // =============================================================================

  if (typeof window.getLogger !== 'function') {
    throw new Error('[editor-ui] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('editor-ui');

  // =============================================================================
  // Module Factory
  // =============================================================================

  function createEditorUI(ctx) {
    const { editorAPI, DEFAULT_LANG, dom, state } = ctx;
    const {
      editorWrap,
      editorLayout,
      editorLeftGutter,
      editorTextColumn,
      editorRightGutter,
      editorWidthDescription,
      editor,
      btnTrash,
      calcWhileTyping,
      spellcheckToggle,
      btnCalc,
      calcLabel,
      spellcheckLabel,
      applyDescription,
      autoApplyDescription,
      spellcheckDescription,
      textSizeControls,
      textSizeLabel,
      btnTextSizeDecrease,
      btnTextSizeIncrease,
      btnTextSizeReset,
      textSizeValue,
      readProgress,
      readProgressLabel,
      readProgressValue,
      bottomBar,
      readingTestPrestartOverlay,
      readingTestPrestartMessage,
    } = dom;

    const {
      tRenderer,
      resolveUserTextDirection,
      getLocaleTag,
    } = ctx.rendererI18n || {};
    if (!tRenderer || !resolveUserTextDirection || !getLocaleTag) {
      throw new Error('[editor] RendererI18n unavailable; cannot continue');
    }

    const tr = (path) => tRenderer(path);
    let normalInteractionAvailable = false;
    let readingTestPrestartActive = false;

    // =============================================================================
    // Translation And Document Helpers
    // =============================================================================

    function applyEditorLanguage(language = state.idiomaActual) {
      const langTag = getLocaleTag(language || DEFAULT_LANG);
      if (editor) {
        editor.setAttribute('lang', langTag);
      }
    }

    function updateEditorTextDirection() {
      if (!editor) return 'ltr';
      const direction = resolveUserTextDirection(editor.value || '');
      editor.setAttribute('dir', direction);
      return direction;
    }

    async function applyEditorTranslations(language) {
      applyEditorLanguage(language);
      document.title = tr('renderer.editor.title');
      if (editor) {
        editor.setAttribute('placeholder', tr('renderer.editor.placeholder'));
        editor.setAttribute('aria-label', tr('renderer.editor.textarea_aria'));
      }
      if (editorRightGutter) {
        editorRightGutter.setAttribute('aria-label', tr('renderer.editor.column_width_name'));
      }
      if (editorWidthDescription) {
        editorWidthDescription.textContent = tr('renderer.editor.column_width_instructions');
      }
      if (btnCalc) {
        const calcText = tr('renderer.editor.calc_button');
        btnCalc.setAttribute('data-label', calcText);
        btnCalc.setAttribute('aria-label', calcText);
        const applyHelp = tr('renderer.editor.help.apply');
        btnCalc.setAttribute('data-tot-tooltip', applyHelp);
        if (applyDescription) applyDescription.textContent = applyHelp;
      }
      if (calcLabel) {
        const calcWhileTypingText = tr('renderer.editor.calc_while_typing');
        calcLabel.setAttribute('data-label', calcWhileTypingText);
        const autoApplyHelp = tr('renderer.editor.help.auto_apply');
        calcLabel.setAttribute('data-tot-tooltip', autoApplyHelp);
        if (autoApplyDescription) autoApplyDescription.textContent = autoApplyHelp;
        if (calcWhileTyping) calcWhileTyping.setAttribute('aria-label', calcWhileTypingText);
      }
      if (spellcheckLabel) {
        const spellcheckText = tr('renderer.editor.spellcheck');
        spellcheckLabel.setAttribute('data-label', spellcheckText);
        const spellcheckHelp = tr('renderer.editor.help.spellcheck');
        spellcheckLabel.setAttribute('data-tot-tooltip', spellcheckHelp);
        if (spellcheckDescription) spellcheckDescription.textContent = spellcheckHelp;
        if (spellcheckToggle) spellcheckToggle.setAttribute('aria-label', spellcheckText);
      }
      if (textSizeControls) {
        const textSizeGroupText = tr('renderer.editor.text_size_label');
        textSizeControls.setAttribute('aria-label', textSizeGroupText);
        if (textSizeLabel) textSizeLabel.setAttribute('data-label', textSizeGroupText);
      }
      if (readProgress) {
        const readProgressText = tr('renderer.editor.read_progress_label');
        readProgress.setAttribute('aria-label', readProgressText);
        if (readProgressLabel) readProgressLabel.setAttribute('data-label', readProgressText);
      }
      if (readingTestPrestartMessage) {
        readingTestPrestartMessage.textContent = tr('renderer.reading_test.prestart.reminder');
      }
      if (readingTestPrestartOverlay) {
        readingTestPrestartOverlay.setAttribute('aria-label', tr('renderer.reading_test.prestart.title'));
      }
      if (btnTextSizeDecrease) {
        const decreaseText = tr('renderer.editor.decrease_text_size');
        btnTextSizeDecrease.setAttribute('aria-label', decreaseText);
        btnTextSizeDecrease.setAttribute('data-tot-tooltip', decreaseText);
      }
      if (btnTextSizeIncrease) {
        const increaseText = tr('renderer.editor.increase_text_size');
        btnTextSizeIncrease.setAttribute('aria-label', increaseText);
        btnTextSizeIncrease.setAttribute('data-tot-tooltip', increaseText);
      }
      if (btnTextSizeReset) {
        const resetText = tr('renderer.editor.reset_text_size');
        btnTextSizeReset.setAttribute('aria-label', resetText);
        btnTextSizeReset.setAttribute('data-tot-tooltip', resetText);
      }
      if (btnTrash) {
        const clearName = tr('renderer.editor.clear');
        btnTrash.setAttribute('aria-label', clearName);
        btnTrash.setAttribute('data-tot-tooltip', clearName);
      }
      if (bottomBar) {
        bottomBar.setAttribute('aria-label', tr('renderer.editor.title'));
      }
      syncCanonicalTextSyncControls();
      updateEditorTextSizeUi();
      updateReadProgressUi();
    }

    function syncCanonicalTextSyncControls() {
      if (state.canonicalTextSyncIsolated === true) {
        if (calcWhileTyping) {
          calcWhileTyping.checked = false;
          calcWhileTyping.disabled = true;
        }
        if (btnCalc) btnCalc.disabled = true;
        return;
      }

      if (calcWhileTyping) calcWhileTyping.disabled = false;
      if (btnCalc) btnCalc.disabled = !!(calcWhileTyping && calcWhileTyping.checked);
    }

    function syncInteractionRegions() {
      const interactionRegions = [editorWrap, bottomBar];
      interactionRegions.forEach((region) => {
        if (!region) return;
        region.inert = !normalInteractionAvailable || readingTestPrestartActive;
        region.setAttribute('aria-busy', normalInteractionAvailable ? 'false' : 'true');
      });
    }

    function setNormalInteractionAvailable(available) {
      normalInteractionAvailable = available === true;
      syncInteractionRegions();
      if (editor) {
        editor.disabled = !normalInteractionAvailable;
      }

      if (!normalInteractionAvailable) return;

      setLocalSpellcheckState({
        preferenceEnabled: state.spellcheckEnabled,
        available: state.spellcheckAvailable,
      });
      updateEditorTextSizeUi();
    }

    // =============================================================================
    // Local UI State Helpers
    // =============================================================================

    function setLocalSpellcheckState({
      preferenceEnabled,
      available,
    } = {}) {
      state.spellcheckEnabled = preferenceEnabled !== false;
      state.spellcheckAvailable = available !== false;
      if (spellcheckToggle) {
        spellcheckToggle.checked = state.spellcheckEnabled;
        spellcheckToggle.disabled = !state.spellcheckAvailable;
      }
      const effectiveSpellcheckEnabled = state.spellcheckEnabled && state.spellcheckAvailable;
      if (editor) {
        editor.spellcheck = effectiveSpellcheckEnabled;
        editor.setAttribute('spellcheck', effectiveSpellcheckEnabled ? 'true' : 'false');
      }
    }

    function clampEditorFontSizePx(value) {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return ctx.EDITOR_FONT_SIZE_DEFAULT_PX;
      const rounded = Math.round(parsed);
      return Math.min(
        ctx.EDITOR_FONT_SIZE_MAX_PX,
        Math.max(ctx.EDITOR_FONT_SIZE_MIN_PX, rounded)
      );
    }

    function setLocalEditorFontSizePx(value) {
      state.editorFontSizePx = clampEditorFontSizePx(value);
      if (document && document.documentElement) {
        document.documentElement.style.setProperty('--editor-font-size', `${state.editorFontSizePx}px`);
      }
      updateEditorTextSizeUi();
      scheduleReadProgressUiUpdate();
    }

    function clampEditorMaximizedTextWidthPx(value) {
      return ctx.editorMaximizedLayoutCore.clampPreferredTextWidthPx(value, {
        defaultPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX,
        minPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX,
        maxPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX,
      });
    }

    function getEditorMaximizedLayoutStageWidthPx() {
      if (!editorLayout) return 0;
      const width = Math.round(Number(editorLayout.clientWidth));
      return Number.isFinite(width) && width > 0 ? width : 0;
    }

    function syncEditorMaximizedLayout() {
      const maximized = !!state.editorWindowMaximized;
      document.body.classList.toggle('editor-maximized-layout', maximized);
      if (document && document.documentElement) {
        document.documentElement.style.setProperty(
          '--editor-maximized-text-width',
          `${state.maximizedTextWidthPx}px`
        );
      }
      if (editorWrap) {
        editorWrap.setAttribute('data-maximized-layout', maximized ? 'true' : 'false');
      }
      if (editorRightGutter) {
        editorRightGutter.tabIndex = maximized ? 0 : -1;
        if (maximized && editorTextColumn) {
          const visibleWidth = Math.round(Number(editorTextColumn.clientWidth)) || 0;
          const stageWidth = getEditorMaximizedLayoutStageWidthPx();
          const availableWidth = stageWidth > 0
            ? Math.max(0, stageWidth - ctx.EDITOR_MAXIMIZED_GUTTER_MIN_PX * 2)
            : ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX;
          const maximum = Math.max(visibleWidth, Math.min(ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX, availableWidth));
          const minimum = Math.min(visibleWidth, ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX);
          editorRightGutter.setAttribute('aria-valuemin', String(minimum));
          editorRightGutter.setAttribute('aria-valuemax', String(maximum));
          editorRightGutter.setAttribute('aria-valuenow', String(visibleWidth));
        }
      }
      scheduleReadProgressUiUpdate();
    }

    function setLocalEditorWindowMaximized(maximized) {
      state.editorWindowMaximized = !!maximized;
      syncEditorMaximizedLayout();
    }

    function setLocalEditorMaximizedTextWidthPx(value) {
      state.maximizedTextWidthPx = clampEditorMaximizedTextWidthPx(value);
      syncEditorMaximizedLayout();
    }

    function formatEditorTextSizeValue(value) {
      return String(value);
    }

    function updateEditorTextSizeUi() {
      if (textSizeValue) {
        const valueText = formatEditorTextSizeValue(state.editorFontSizePx);
        textSizeValue.setAttribute('data-label', valueText);
        textSizeValue.setAttribute('aria-label', valueText);
      }
      if (btnTextSizeDecrease) btnTextSizeDecrease.disabled = state.editorFontSizePx <= ctx.EDITOR_FONT_SIZE_MIN_PX;
      if (btnTextSizeIncrease) btnTextSizeIncrease.disabled = state.editorFontSizePx >= ctx.EDITOR_FONT_SIZE_MAX_PX;
      if (btnTextSizeReset) btnTextSizeReset.disabled = state.editorFontSizePx === ctx.EDITOR_FONT_SIZE_DEFAULT_PX;
    }

    function clampPercentage(value) {
      const numericValue = Number(value);
      if (!Number.isFinite(numericValue)) return 0;
      return Math.max(0, Math.min(100, Math.round(numericValue)));
    }

    function computeReadProgressPercent() {
      if (!editor) return 0;

      const scrollHeight = Number(editor.scrollHeight);
      const clientHeight = Number(editor.clientHeight);
      if (!Number.isFinite(scrollHeight) || !Number.isFinite(clientHeight) || scrollHeight <= 0 || clientHeight <= 0) {
        return 0;
      }

      if (scrollHeight <= (clientHeight + 1)) {
        return 100;
      }

      const scrollTop = Math.max(0, Number.isFinite(Number(editor.scrollTop)) ? Number(editor.scrollTop) : 0);
      const visibleBottom = Math.min(scrollHeight, scrollTop + clientHeight);
      return clampPercentage((visibleBottom / scrollHeight) * 100);
    }

    function updateReadProgressUi() {
      if (!readProgressValue) return;

      const readProgressPercent = computeReadProgressPercent();
      const percentValueText = `${readProgressPercent}%`;
      const ariaText = `${tr('renderer.editor.read_progress_label')}: ${percentValueText}`;

      readProgressValue.setAttribute('data-label', percentValueText);
      readProgressValue.setAttribute('aria-label', ariaText);
    }

    function scheduleReadProgressUiUpdate() {
      if (state.readProgressFramePending) return;

      if (typeof window.requestAnimationFrame !== 'function') {
        log.warnOnce(
          'editor-ui.read-progress.request-animation-frame-unavailable',
          'Read-progress update: requestAnimationFrame unavailable; updating immediately.'
        );
        updateReadProgressUi();
        return;
      }

      state.readProgressFramePending = true;
      window.requestAnimationFrame(() => {
        state.readProgressFramePending = false;
        updateReadProgressUi();
      });
    }

    // =============================================================================
    // Focus And Prestart Helpers
    // =============================================================================

    function restoreFocusToEditor(pos = null) {
      try {
        setTimeout(() => {
          try {
            if (!editor) return;
            editor.focus();
            if (ctx.engine && typeof ctx.engine.setCaretSafe === 'function') {
              ctx.engine.setCaretSafe(pos);
            }
          } catch (error) {
            log.warn('restoreFocusToEditor failed (ignored):', error);
          }
        }, 0);
      } catch (error) {
        log.warn('restoreFocusToEditor wrapper failed (ignored):', error);
      }
    }

    function positionEditorAtTop() {
      if (!editor) return;

      try {
        if (ctx.engine && typeof ctx.engine.setSelectionSafe === 'function') {
          ctx.engine.setSelectionSafe(0, 0);
        }
      } catch (error) {
        log.warn('Failed to set Text Editor selection to top (ignored):', error);
      }

      try {
        editor.scrollTop = 0;
        editor.scrollLeft = 0;
      } catch (error) {
        log.warn('Failed to scroll Text Editor to top (ignored):', error);
      }

      scheduleReadProgressUiUpdate();
    }

    function focusEditorAtTop() {
      if (!editor) return;

      try {
        if (!readingTestPrestartActive) editor.focus();
      } catch (error) {
        log.warn('Failed to focus Text Editor at startup (ignored):', error);
      }

      positionEditorAtTop();
    }

    function setReadingTestPrestartVisible(visible) {
      if (!readingTestPrestartOverlay) return;
      if (visible === readingTestPrestartActive) return;
      const overlayHasFocus = readingTestPrestartOverlay.contains(document.activeElement);
      readingTestPrestartActive = visible;
      document.body.classList.toggle('reading-test-prestart-active', !!visible);
      syncInteractionRegions();

      if (visible) {
        readingTestPrestartOverlay.setAttribute('aria-hidden', 'false');
        positionEditorAtTop();
        try {
          readingTestPrestartOverlay.focus();
        } catch (error) {
          log.warn(
            'Reading-test prestart focus failed (ignored):',
            error
          );
        }
        return;
      }
      if (overlayHasFocus) {
        const target = normalInteractionAvailable && editor ? editor : document.body;
        try {
          target.focus({ preventScroll: true });
        } catch (error) {
          log.warn('Failed to move focus from Reading-test prestart overlay:', error);
        }
        if (readingTestPrestartOverlay.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
      readingTestPrestartOverlay.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        positionEditorAtTop();
      }, 0);
    }

    function applyReadingTestPrestartState(payload = {}) {
      if (!readingTestPrestartOverlay) {
        log.warn(
          'Reading-test prestart DOM missing; overlay update skipped.'
        );
        return;
      }

      setReadingTestPrestartVisible(payload && payload.visible === true);
    }

    // =============================================================================
    // Persistence And Drag Helpers
    // =============================================================================

    function applyTextareaDefaults() {
      try {
        if (editor) {
          // Keep text entry direction content-driven while the window layout remains fixed LTR.
          editor.wrap = 'soft';
          editor.style.whiteSpace = 'pre-wrap';
          editor.style.wordBreak = 'break-word';
          updateEditorTextDirection();
        }
      } catch (error) {
        log.warn('Text Editor wrap styles failed (ignored):', error);
      }
    }

    async function persistEditorFontSizePx(nextFontSizePx) {
      const previousFontSizePx = state.editorFontSizePx;
      const normalizedNextFontSizePx = clampEditorFontSizePx(nextFontSizePx);

      if (!editorAPI || typeof editorAPI.setEditorFontSizePx !== 'function') {
        log.warn(
          'editorAPI.setEditorFontSizePx missing; Text Editor text-size update ignored.'
        );
        window.Notify.toast('renderer.editor.alerts.font_size_save_failed');
        return false;
      }

      if (normalizedNextFontSizePx === previousFontSizePx) {
        updateEditorTextSizeUi();
        return true;
      }

      setLocalEditorFontSizePx(normalizedNextFontSizePx);

      try {
        const result = await editorAPI.setEditorFontSizePx(normalizedNextFontSizePx);
        if (!result || result.ok !== true) {
          throw new Error(result && result.error ? String(result.error) : 'unknown');
        }
        return true;
      } catch (error) {
        log.error('Error updating Text Editor font size setting:', error);
        setLocalEditorFontSizePx(previousFontSizePx);
        window.Notify.toast('renderer.editor.alerts.font_size_save_failed');
        return false;
      }
    }

    async function persistEditorMaximizedTextWidthPx(nextTextWidthPx, options = {}) {
      const previousTextWidthPx = clampEditorMaximizedTextWidthPx(
        Object.prototype.hasOwnProperty.call(options, 'previousTextWidthPx')
          ? options.previousTextWidthPx
          : state.maximizedTextWidthPx
      );
      const normalizedNextTextWidthPx = clampEditorMaximizedTextWidthPx(nextTextWidthPx);
      const skipLocalApply = options && options.skipLocalApply === true;

      if (!editorAPI || typeof editorAPI.setMaximizedTextWidthPx !== 'function') {
        log.warn(
          'editorAPI.setMaximizedTextWidthPx missing; maximized Text Editor width update ignored.'
        );
        if (skipLocalApply) {
          setLocalEditorMaximizedTextWidthPx(previousTextWidthPx);
        }
        return false;
      }

      if (!skipLocalApply) {
        setLocalEditorMaximizedTextWidthPx(normalizedNextTextWidthPx);
      }

      try {
        const result = await editorAPI.setMaximizedTextWidthPx(normalizedNextTextWidthPx);
        if (!result || result.ok !== true) {
          throw new Error(result && result.error ? String(result.error) : 'unknown');
        }
        if (result.persisted === false) {
          try {
            window.Notify.toast('renderer.editor.alerts.maximized_text_width_not_persisted');
          } catch (error) {
            log.error('Text Editor width persistence notice failed:', error);
          }
        }
        return true;
      } catch (error) {
        log.error('Error updating Text Editor maximized text width setting:', error);
        setLocalEditorMaximizedTextWidthPx(previousTextWidthPx);
        return false;
      }
    }

    function decreaseEditorFontSize() {
      return persistEditorFontSizePx(state.editorFontSizePx - ctx.EDITOR_FONT_SIZE_STEP_PX);
    }

    function increaseEditorFontSize() {
      return persistEditorFontSizePx(state.editorFontSizePx + ctx.EDITOR_FONT_SIZE_STEP_PX);
    }

    function resetEditorFontSize() {
      return persistEditorFontSizePx(ctx.EDITOR_FONT_SIZE_DEFAULT_PX);
    }

    function endEditorMarginDrag({ persist = true } = {}) {
      if (!state.editorMarginDrag) return;

      const drag = state.editorMarginDrag;
      state.editorMarginDrag = null;
      document.body.classList.remove('editor-margin-dragging');

      if (typeof drag.cleanup === 'function') {
        drag.cleanup();
      }

      if (!persist) {
        setLocalEditorMaximizedTextWidthPx(drag.initialPreferredTextWidthPx);
        return;
      }

      const nextTextWidthPx = state.maximizedTextWidthPx;
      void persistEditorMaximizedTextWidthPx(nextTextWidthPx, {
        previousTextWidthPx: drag.initialPreferredTextWidthPx,
        skipLocalApply: true,
      });
    }

    function handleEditorMarginPointerDown(event, side) {
      if (!state.editorWindowMaximized || !editorTextColumn || !editorLayout) return;

      const pointerId = Number(event && event.pointerId);
      if (!Number.isFinite(pointerId)) return;

      if (state.editorMarginDrag) {
        endEditorMarginDrag({ persist: false });
      }

      event.preventDefault();
      if (editorRightGutter) editorRightGutter.focus();

      const target = side === 'right' ? editorRightGutter : editorLeftGutter;
      const initialRenderedTextWidthPx =
        Math.round(Number(editorTextColumn.clientWidth)) || state.maximizedTextWidthPx;
      const initialPreferredTextWidthPx = state.maximizedTextWidthPx;
      const stageWidthPx = getEditorMaximizedLayoutStageWidthPx();
      const dragOptions = {
        stageWidthPx,
        minPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX,
        maxPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX,
        defaultPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX,
        gutterMinPx: ctx.EDITOR_MAXIMIZED_GUTTER_MIN_PX,
      };

      document.body.classList.add('editor-margin-dragging');

      try {
        if (target && typeof target.setPointerCapture === 'function') {
          target.setPointerCapture(pointerId);
        }
      } catch (error) {
        log.warn('Text Editor gutter pointer capture failed (ignored):', error);
      }

      const onPointerMove = (moveEvent) => {
        if (!state.editorMarginDrag || moveEvent.pointerId !== pointerId) return;
        const nextTextWidthPx = ctx.editorMaximizedLayoutCore.computeNextPreferredTextWidthPxFromDrag(
          {
            initialTextWidthPx: initialRenderedTextWidthPx,
            pointerDeltaPx: moveEvent.clientX - state.editorMarginDrag.startClientX,
            side,
          },
          dragOptions
        );
        setLocalEditorMaximizedTextWidthPx(nextTextWidthPx);
      };

      const onPointerEnd = (endEvent) => {
        if (!state.editorMarginDrag || endEvent.pointerId !== pointerId) return;
        endEditorMarginDrag({ persist: endEvent.type !== 'pointercancel' });
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
        try {
          if (
            target
            && typeof target.releasePointerCapture === 'function'
            && typeof target.hasPointerCapture === 'function'
            && target.hasPointerCapture(pointerId)
          ) {
            target.releasePointerCapture(pointerId);
          }
        } catch (error) {
          log.warn('Text Editor gutter pointer release failed (ignored):', error);
        }
      };

      state.editorMarginDrag = {
        pointerId,
        startClientX: Number(event.clientX) || 0,
        initialPreferredTextWidthPx,
        cleanup,
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
    }

    function resetEditorMaximizedTextWidth() {
      return persistEditorMaximizedTextWidthPx(ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX);
    }

    function handleEditorMarginKeyDown(event) {
      if (!state.editorWindowMaximized || state.editorMarginDrag || !editorTextColumn) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void resetEditorMaximizedTextWidth();
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const visibleWidth = Math.round(Number(editorTextColumn.clientWidth)) || 0;
      const delta = (event.shiftKey ? 1 : 10) * (event.key === 'ArrowRight' ? 1 : -1);
      const nextWidth = ctx.editorMaximizedLayoutCore.clampRenderedTextWidthPx(visibleWidth + delta, {
        stageWidthPx: getEditorMaximizedLayoutStageWidthPx(),
        minPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MIN_PX,
        maxPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_MAX_PX,
        defaultPx: ctx.EDITOR_MAXIMIZED_TEXT_WIDTH_DEFAULT_PX,
        gutterMinPx: ctx.EDITOR_MAXIMIZED_GUTTER_MIN_PX,
      });
      if (nextWidth !== visibleWidth) void persistEditorMaximizedTextWidthPx(nextWidth);
    }

    // =============================================================================
    // Module Surface
    // =============================================================================

    return {
      applyEditorLanguage,
      updateEditorTextDirection,
      setLocalSpellcheckState,
      clampEditorFontSizePx,
      clampEditorMaximizedTextWidthPx,
      updateEditorTextSizeUi,
      updateReadProgressUi,
      scheduleReadProgressUiUpdate,
      setLocalEditorFontSizePx,
      syncEditorMaximizedLayout,
      setLocalEditorWindowMaximized,
      setLocalEditorMaximizedTextWidthPx,
      setNormalInteractionAvailable,
      applyEditorTranslations,
      syncCanonicalTextSyncControls,
      restoreFocusToEditor,
      focusEditorAtTop,
      applyReadingTestPrestartState,
      applyTextareaDefaults,
      persistEditorFontSizePx,
      decreaseEditorFontSize,
      increaseEditorFontSize,
      resetEditorFontSize,
      persistEditorMaximizedTextWidthPx,
      handleEditorMarginPointerDown,
      handleEditorMarginKeyDown,
      resetEditorMaximizedTextWidth,
    };
  }

  // =============================================================================
  // Exports
  // =============================================================================

  window.EditorUI = { createEditorUI };
})();

// =============================================================================
// End of public/js/editor_ui.js
// =============================================================================
