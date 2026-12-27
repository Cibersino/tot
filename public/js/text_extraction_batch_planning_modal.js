// public/js/text_extraction_batch_planning_modal.js
'use strict';

// =============================================================================
// Overview
// =============================================================================
// Responsibilities:
// - Render the planner controller's view model and forward user actions to it.
// - Own modal DOM, local page-selection drafts, event wiring, and rerender state.
// - Register the public prompt through window.Notify and refresh an active prompt
//   when renderer translations change.

(() => {

  // =============================================================================
  // Dependencies / logger
  // =============================================================================

  if (typeof window.getLogger !== 'function') {
    throw new Error('[text-extraction-batch-planning-modal] window.getLogger unavailable; cannot continue');
  }
  const log = window.getLogger('text-extraction-batch-planning-modal');
  const { AppConstants } = window;
  if (!AppConstants) {
    throw new Error('[text-extraction-batch-planning-modal] AppConstants unavailable; verify constants.js load order');
  }
  const { BATCH_UNIT_NAME_MAX } = AppConstants;
  const rendererIcons = window.RendererIcons || null;
  if (!rendererIcons || typeof rendererIcons.createIconButton !== 'function') {
    throw new Error('[text-extraction-batch-planning-modal] RendererIcons unavailable; cannot continue');
  }
  if (!window.RendererI18n
    || typeof window.RendererI18n.tRenderer !== 'function'
    || typeof window.RendererI18n.msgRenderer !== 'function') {
    throw new Error('[text-extraction-batch-planning-modal] RendererI18n unavailable; cannot continue');
  }
  const { tRenderer, msgRenderer } = window.RendererI18n;
  const rendererCombobox = window.RendererCombobox || null;
  if (!rendererCombobox || typeof rendererCombobox.create !== 'function') {
    throw new Error('[text-extraction-batch-planning-modal] RendererCombobox unavailable; cannot continue');
  }
  const pdfPageSelectionHelper = window.TextExtractionPdfPageSelection || null;
  if (!pdfPageSelectionHelper
    || typeof pdfPageSelectionHelper.buildAllPagesSelection !== 'function'
    || typeof pdfPageSelectionHelper.buildPageSelectionDraft !== 'function'
    || typeof pdfPageSelectionHelper.getPageSelectionUiState !== 'function') {
    throw new Error('[text-extraction-batch-planning-modal] TextExtractionPdfPageSelection dependencies unavailable; cannot continue');
  }

  // =============================================================================
  // DOM references / shared state
  // =============================================================================

  const modal = document.getElementById('textExtractionBatchPlanModal');
  const backdrop = document.getElementById('textExtractionBatchPlanModalBackdrop');
  const panel = document.getElementById('textExtractionBatchPlanModalPanel');
  const title = document.getElementById('textExtractionBatchPlanModalTitle');
  const body = document.getElementById('textExtractionBatchPlanUnits');
  const btnPresetAll = document.getElementById('textExtractionBatchPlanPresetAll');
  const btnPresetSeparate = document.getElementById('textExtractionBatchPlanPresetSeparate');
  const failureLegend = document.getElementById('textExtractionBatchPlanFailureLegend');
  const failurePolicyDefault = document.getElementById('textExtractionBatchPlanFailureDefault');
  const failurePolicyContinue = document.getElementById('textExtractionBatchPlanFailureContinue');
  const failurePolicyDefaultLabel = document.getElementById('textExtractionBatchPlanFailureDefaultLabel');
  const failurePolicyContinueLabel = document.getElementById('textExtractionBatchPlanFailureContinueLabel');
  const btnStart = document.getElementById('textExtractionBatchPlanStart');
  const btnCancel = document.getElementById('textExtractionBatchPlanCancel');
  const btnClose = document.getElementById('textExtractionBatchPlanClose');
  let activePromptTranslations = null;

  // =============================================================================
  // DOM and focus helpers
  // =============================================================================

  function hasRequiredElements() {
    return !!(modal
      && backdrop
      && title
      && body
      && btnPresetAll
      && btnPresetSeparate
      && failureLegend
      && failurePolicyDefault
      && failurePolicyContinue
      && failurePolicyDefaultLabel
      && failurePolicyContinueLabel
      && btnStart
      && btnCancel
      && btnClose);
  }

  function buildPageSelectionDraft(input) {
    return pdfPageSelectionHelper.buildPageSelectionDraft({
      pdfPageSelection: input && input.pdfPageSelection ? input.pdfPageSelection : null,
      totalPages: input && input.pdfTotalPages,
    });
  }

  function createDomElement(tagName, options = {}) {
    const element = document.createElement(tagName);
    if (options.className) {
      element.className = options.className;
    }
    if (Object.prototype.hasOwnProperty.call(options, 'textContent')) {
      element.textContent = String(options.textContent);
    }
    if (options.type) {
      element.type = options.type;
    }
    if (Object.prototype.hasOwnProperty.call(options, 'value')) {
      element.value = String(options.value);
    }
    if (options.name) {
      element.name = options.name;
    }
    if (Object.prototype.hasOwnProperty.call(options, 'checked')) {
      element.checked = options.checked === true;
    }
    if (Object.prototype.hasOwnProperty.call(options, 'disabled')) {
      element.disabled = options.disabled === true;
    }
    if (Object.prototype.hasOwnProperty.call(options, 'hidden')) {
      element.hidden = options.hidden === true;
    }
    if (options.attributes && typeof options.attributes === 'object') {
      Object.keys(options.attributes).forEach((name) => {
        const value = options.attributes[name];
        if (value === undefined || value === null) return;
        element.setAttribute(name, String(value));
      });
    }
    return element;
  }

  function appendChildren(parent, children) {
    children.forEach((child) => {
      if (!child) return;
      parent.appendChild(child);
    });
    return parent;
  }

  function getElementChildren(element) {
    if (!element) return [];
    if (element.children && typeof element.children.length === 'number') {
      return Array.from(element.children);
    }
    if (element.childNodes && typeof element.childNodes.length === 'number') {
      return Array.from(element.childNodes).filter((node) => node && node.nodeType === 1);
    }
    return [];
  }

  function findDescendantByDescriptor(root, descriptor) {
    if (!root || !descriptor) return null;
    const pending = [root];
    while (pending.length) {
      const element = pending.shift();
      if (!element || typeof element.getAttribute !== 'function') {
        continue;
      }
      const id = descriptor.id || '';
      const action = descriptor.action || '';
      const inputId = descriptor.inputId || '';
      const unitKey = descriptor.unitKey || '';
      const matches = id
        ? element.id === id
        : (
          (element.getAttribute('data-action') || '') === action
          && (element.getAttribute('data-input-id') || '') === inputId
          && (element.getAttribute('data-unit-key') || '') === unitKey
          && (descriptor.radioValue === null || (element.type === 'radio' && element.value === descriptor.radioValue))
        );
      if (matches) {
        return element;
      }
      pending.push(...getElementChildren(element));
    }
    return null;
  }

  function captureFocusableDescriptor(element) {
    if (!element || typeof element.getAttribute !== 'function') {
      return null;
    }
    const action = element.getAttribute('data-action') || '';
    const inputId = element.getAttribute('data-input-id') || '';
    const unitKey = element.getAttribute('data-unit-key') || '';
    const id = action ? '' : (typeof element.id === 'string' ? element.id : '');
    if (!id && !action) {
      return null;
    }
    return {
      id,
      action,
      inputId,
      unitKey,
      radioValue: element.type === 'radio' ? element.value : null,
      selectionStart: typeof element.selectionStart === 'number' ? element.selectionStart : null,
      selectionEnd: typeof element.selectionEnd === 'number' ? element.selectionEnd : null,
    };
  }

  function restoreFocusFromDescriptor(descriptor) {
    if (!descriptor) return false;
    const target = descriptor.id
      ? document.getElementById(descriptor.id)
      : findDescendantByDescriptor(body, descriptor);
    if (!target || !modal.contains(target) || !window.Notify.focusWithoutScroll(target)
      || !window.Notify.isTopModal(modal)) return false;
    if (typeof target.setSelectionRange === 'function'
      && typeof descriptor.selectionStart === 'number'
      && typeof descriptor.selectionEnd === 'number') {
      try {
        target.setSelectionRange(descriptor.selectionStart, descriptor.selectionEnd);
      } catch (error) {
        log.warn('Batch planning selection restoration failed (ignored):', error);
      }
    }
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' });
    return true;
  }

  // =============================================================================
  // Input and unit rendering
  // =============================================================================

  function createActionButton({
    labelKey,
    action,
    inputId = '',
    unitKey = '',
    iconName = '',
    className = 'btn-standard',
  }) {
    const accessibleLabel = tRenderer(labelKey);
    const button = iconName
      ? rendererIcons.createIconButton({
        iconName,
        className,
        ariaLabel: accessibleLabel,
        type: 'button',
      })
      : createDomElement('button', {
        className,
        textContent: accessibleLabel,
        type: 'button',
      });
    if (iconName) button.setAttribute('data-tot-tooltip', accessibleLabel);
    button.setAttribute('data-action', action);
    if (inputId) {
      button.setAttribute('data-input-id', inputId);
    }
    if (unitKey) {
      button.setAttribute('data-unit-key', unitKey);
    }
    return button;
  }

  function syncPageSelectionControls(root, pageSelectionDraft, { preserveTypedValues = false } = {}) {
    if (!root) return;
    const safeDraft = pageSelectionDraft || {
      mode: 'all',
      fromPage: '1',
      toPage: String(root._totalPages || 1),
      totalPages: root._totalPages || 1,
    };
    const uiState = pdfPageSelectionHelper.getPageSelectionUiState(safeDraft);

    root._allRadio.checked = uiState.showRange !== true;
    root._rangeRadio.checked = uiState.showRange === true;
    root._fromInput.max = String(root._totalPages || 1);
    root._toInput.max = String(root._totalPages || 1);
    if (!preserveTypedValues) {
      root._fromInput.value = safeDraft.fromPage == null ? '1' : String(safeDraft.fromPage);
      root._toInput.value = safeDraft.toPage == null
        ? String(root._totalPages || 1)
        : String(safeDraft.toPage);
    }
    root._rangeGrid.hidden = uiState.showRange !== true;
    root._countEl.textContent = uiState.selectedCountText === null ? '' : uiState.selectedCountText;
    root._countEl.hidden = uiState.selectedCountText === null;
    root._validationEl.textContent = uiState.validationText === null ? '' : uiState.validationText;
    root._validationEl.hidden = uiState.validationText === null;
  }

  function createPageSelectionControls(input, pageSelectionDraft, pageSelectionRoots) {
    const safeDraft = pageSelectionDraft || buildPageSelectionDraft(input);
    const totalPages = Number(safeDraft.totalPages) || 1;
    const root = createDomElement('div', {
      className: 'text-extraction-batch-plan-page-scope',
    });
    root.setAttribute('data-page-selection-root', 'true');
    root.setAttribute('data-input-id', input.inputId);

    const options = createDomElement('div', {
      className: 'text-extraction-batch-plan-page-scope-options',
    });
    const modeName = `textExtractionBatchPlanPageMode_${input.inputId}`;
    const allLabel = createDomElement('label', {
      className: 'text-extraction-batch-plan-page-scope-option',
    });
    const allRadio = createDomElement('input', {
      type: 'radio',
      name: modeName,
      value: 'all',
    });
    allRadio.setAttribute('data-action', 'set-page-mode');
    allRadio.setAttribute('data-input-id', input.inputId);
    const allText = createDomElement('span', {
      textContent: tRenderer('renderer.text_extraction.pdf_options.all_pages_label'),
    });
    appendChildren(allLabel, [allRadio, allText]);

    const rangeLabel = createDomElement('label', {
      className: 'text-extraction-batch-plan-page-scope-option',
    });
    const rangeRadio = createDomElement('input', {
      type: 'radio',
      name: modeName,
      value: 'range',
    });
    rangeRadio.setAttribute('data-action', 'set-page-mode');
    rangeRadio.setAttribute('data-input-id', input.inputId);
    const rangeText = createDomElement('span', {
      textContent: tRenderer('renderer.text_extraction.pdf_options.range_label'),
    });
    appendChildren(rangeLabel, [rangeRadio, rangeText]);
    appendChildren(options, [allLabel, rangeLabel]);

    const rangeGrid = createDomElement('div', {
      className: 'text-extraction-batch-plan-page-scope-range-grid',
    });
    const fromField = createDomElement('label', {
      className: 'text-extraction-batch-plan-page-scope-field',
    });
    const fromText = createDomElement('span', {
      textContent: tRenderer('renderer.text_extraction.pdf_options.from_page_label'),
    });
    const fromInput = createDomElement('input', {
      className: 'text-extraction-batch-plan-page-scope-input',
      type: 'number',
      value: safeDraft.fromPage,
    });
    fromInput.min = '1';
    fromInput.max = String(totalPages);
    fromInput.step = '1';
    fromInput.setAttribute('data-action', 'set-page-from');
    fromInput.setAttribute('data-input-id', input.inputId);
    appendChildren(fromField, [fromText, fromInput]);

    const toField = createDomElement('label', {
      className: 'text-extraction-batch-plan-page-scope-field',
    });
    const toText = createDomElement('span', {
      textContent: tRenderer('renderer.text_extraction.pdf_options.to_page_label'),
    });
    const toInput = createDomElement('input', {
      className: 'text-extraction-batch-plan-page-scope-input',
      type: 'number',
      value: safeDraft.toPage,
    });
    toInput.min = '1';
    toInput.max = String(totalPages);
    toInput.step = '1';
    toInput.setAttribute('data-action', 'set-page-to');
    toInput.setAttribute('data-input-id', input.inputId);
    appendChildren(toField, [toText, toInput]);
    appendChildren(rangeGrid, [fromField, toField]);

    const countEl = createDomElement('div', {
      className: 'text-extraction-batch-plan-page-scope-count',
      hidden: true,
    });
    const validationEl = createDomElement('div', {
      className: 'text-extraction-batch-plan-page-scope-validation',
      hidden: true,
    });

    appendChildren(root, [options, rangeGrid, countEl, validationEl]);
    root._totalPages = totalPages;
    root._allRadio = allRadio;
    root._rangeRadio = rangeRadio;
    root._rangeGrid = rangeGrid;
    root._fromInput = fromInput;
    root._toInput = toInput;
    root._countEl = countEl;
    root._validationEl = validationEl;
    pageSelectionRoots.set(input.inputId, root);
    syncPageSelectionControls(root, safeDraft);
    return root;
  }

  function markComboboxTrigger(combobox, action, inputId) {
    const trigger = combobox.input;
    if (!trigger) return;
    trigger.setAttribute('data-action', action);
    trigger.setAttribute('data-input-id', inputId);
  }

  function createRouteControl(input, comboboxContext) {
    const routeOptions = Array.isArray(input.routeOptions) ? input.routeOptions : [];
    if (routeOptions.length <= 1) {
      return createDomElement('span', {
        className: 'text-extraction-batch-plan-route-fixed',
        textContent: (input.activeRoute || routeOptions[0] || '').toUpperCase(),
      });
    }

    const host = createDomElement('div', {
      className: 'text-extraction-batch-plan-route-combobox',
    });
    const combobox = rendererCombobox.create({
      host,
      mode: 'select',
      options: routeOptions.map((route) => ({ value: route, label: route.toUpperCase() })),
      value: input.activeRoute,
      ariaLabel: msgRenderer('renderer.text_extraction.batch_plan.aria.route', {
        file: `\u2068${input.fileName}\u2069`,
      }),
      onChange: (route) => comboboxContext.onRouteChange(input.inputId, route),
    });
    comboboxContext.instances.push(combobox);
    markComboboxTrigger(combobox, 'set-input-route', input.inputId);
    return host;
  }

  function buildUnitOptions(input) {
    const options = (Array.isArray(input.groupOptions) ? input.groupOptions : []).map((option) => ({
      value: option.unitKey,
      label: option.label,
    }));
    options.push({
      value: '__new__',
      label: tRenderer('renderer.text_extraction.batch_plan.new_unit_option'),
    });
    return options;
  }

  function createUnitCombobox(input, comboboxContext) {
    const host = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-combobox',
    });
    const combobox = rendererCombobox.create({
      host,
      mode: 'select',
      options: buildUnitOptions(input),
      value: input.groupKey,
      ariaLabel: msgRenderer('renderer.text_extraction.batch_plan.aria.unit_assignment', {
        file: `\u2068${input.fileName}\u2069`,
      }),
      onChange: (groupKey) => comboboxContext.onUnitChange(input.inputId, groupKey),
    });
    comboboxContext.instances.push(combobox);
    markComboboxTrigger(combobox, 'assign-input-group', input.inputId);
    return { host, combobox };
  }

  function createKeepControl(input) {
    if (input.canToggleKeep !== true) {
      return null;
    }

    const label = createDomElement('label', {
      className: 'text-extraction-batch-plan-keep-toggle native-checkbox-option',
    });
    const checkbox = createDomElement('input', {
      type: 'checkbox',
      checked: input.keepGeneratedPdf === true,
    });
    checkbox.setAttribute('data-action', 'toggle-keep');
    checkbox.setAttribute('data-input-id', input.inputId);
    const text = createDomElement('span', {
      textContent: tRenderer('renderer.text_extraction.batch_plan.keep_generated_pdf'),
    });
    appendChildren(label, [checkbox, text]);
    return label;
  }

  function createHeavySplitPreview(input) {
    if (!input.heavySplitActive
      || !Array.isArray(input.generatedInputsPreview)
      || !input.generatedInputsPreview.length) {
      return null;
    }

    const previewWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-heavy-preview',
    });
    previewWrap.appendChild(createDomElement('p', {
      className: 'text-extraction-batch-plan-heavy-preview-label',
      textContent: tRenderer('renderer.text_extraction.batch_plan.generated_inputs_preview'),
    }));
    const previewList = createDomElement('ul', {
      className: 'text-extraction-batch-plan-heavy-preview-list',
    });
    input.generatedInputsPreview.forEach((generatedInput) => {
      previewList.appendChild(createDomElement('li', {
        textContent: generatedInput.processingInputFileName,
      }));
    });
    previewWrap.appendChild(previewList);
    return previewWrap;
  }

  function renderInputRow(input, pageSelectionDraft = null, pageSelectionRoots, keepControlRoots, unitSelectRoots, comboboxContext) {
    const row = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-row',
      attributes: { 'data-input-id': input.inputId },
    });
    const middleRow = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-row-middle',
    });
    const bottomRow = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-row-bottom',
    });
    const bottomControls = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-row-bottom-controls',
    });

    const main = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-main',
    });
    main.appendChild(createDomElement('strong', { textContent: input.fileName }));
    if (input.heavySplitActive) {
      main.appendChild(createDomElement('span', {
        className: 'text-extraction-batch-plan-heavy-badge',
        textContent: tRenderer('renderer.text_extraction.batch_plan.heavy_pdf_badge'),
      }));
    }
    if (input.failureDescriptionKey) {
      main.appendChild(createDomElement('span', {
        className: 'text-extraction-batch-plan-input-code',
        textContent: `(${tRenderer(input.failureDescriptionKey)})`,
      }));
    }

    const routeWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-route',
    });
    routeWrap.appendChild(createRouteControl(input, comboboxContext));

    const pagesWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-pages',
    });
    if (input.canEditPages === true) {
      pagesWrap.appendChild(createPageSelectionControls(input, pageSelectionDraft, pageSelectionRoots));
    } else if (input.pagesSummary) {
      pagesWrap.appendChild(createDomElement('span', {
        className: 'text-extraction-batch-plan-pages-summary',
        textContent: input.pagesSummary,
      }));
    }

    const keepWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-keep',
    });
    keepControlRoots.set(input.inputId, keepWrap);
    const keepControl = createKeepControl(input);
    if (keepControl) {
      keepWrap.appendChild(keepControl);
    }

    const unitWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-unit',
    });
    const unitControl = createUnitCombobox(input, comboboxContext);
    if (unitControl) {
      unitSelectRoots.set(input.inputId, unitControl.combobox);
      unitWrap.appendChild(unitControl.host);
    }

    const actionsWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-input-actions',
    });
    appendChildren(actionsWrap, [
      createActionButton({
        labelKey: 'renderer.text_extraction.batch_plan.move_up',
        action: 'move-input-up',
        inputId: input.inputId,
        iconName: 'arrow-up-strong',
        className: 'btn-standard btn-standard--square',
      }),
      createActionButton({
        labelKey: 'renderer.text_extraction.batch_plan.move_down',
        action: 'move-input-down',
        inputId: input.inputId,
        iconName: 'arrow-down-strong',
        className: 'btn-standard btn-standard--square',
      }),
      createActionButton({
        labelKey: 'renderer.text_extraction.batch_plan.remove_input',
        action: 'remove-input',
        inputId: input.inputId,
        iconName: 'trash',
        className: 'btn-standard btn-standard--square',
      }),
    ]);

    appendChildren(middleRow, [routeWrap, pagesWrap]);
    appendChildren(bottomControls, [unitWrap, actionsWrap]);
    appendChildren(bottomRow, [keepWrap, bottomControls]);
    appendChildren(row, [main, middleRow, bottomRow, createHeavySplitPreview(input)]);
    return row;
  }

  function renderUnit(unit, unitIndex, unitCount, pageSelectionDrafts, pageSelectionRoots, keepControlRoots, unitSelectRoots, comboboxContext) {
    const section = createDomElement('section', {
      className: 'text-extraction-batch-plan-unit',
    });

    const header = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-header',
    });
    const headingWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-heading',
    });
    const unitHeading = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-heading-label',
      textContent: unit.displayLabel || tRenderer('renderer.text_extraction.batch_plan.unit_counter')
        .replace('{index}', String(unitIndex + 1))
        .replace('{count}', String(unitCount)),
    });
    const unitNameInput = createDomElement('input', {
      className: 'text-extraction-batch-plan-unit-name',
      value: typeof unit.customName === 'string' ? unit.customName : '',
      type: 'text',
    });
    unitNameInput.setAttribute('data-action', 'rename-unit');
    unitNameInput.setAttribute('data-unit-key', unit.unitKey);
    unitNameInput.maxLength = BATCH_UNIT_NAME_MAX;
    unitNameInput.setAttribute('placeholder', tRenderer('renderer.text_extraction.batch_plan.unit_name_placeholder'));
    unitNameInput.setAttribute('aria-label', msgRenderer(
      'renderer.text_extraction.batch_plan.aria.unit_name',
      { index: unitIndex + 1, count: unitCount }
    ));
    appendChildren(headingWrap, [unitHeading, unitNameInput]);
    const headerActions = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-actions',
    });
    appendChildren(headerActions, [
      createActionButton({
        labelKey: 'renderer.text_extraction.batch_plan.move_up',
        action: 'move-unit-up',
        unitKey: unit.unitKey,
        iconName: 'arrow-up-strong',
        className: 'btn-standard btn-standard--square',
      }),
      createActionButton({
        labelKey: 'renderer.text_extraction.batch_plan.move_down',
        action: 'move-unit-down',
        unitKey: unit.unitKey,
        iconName: 'arrow-down-strong',
        className: 'btn-standard btn-standard--square',
      }),
    ]);
    appendChildren(header, [headingWrap, headerActions]);

    const inputsWrap = createDomElement('div', {
      className: 'text-extraction-batch-plan-unit-inputs',
    });
    (Array.isArray(unit.inputs) ? unit.inputs : []).forEach((input) => {
      inputsWrap.appendChild(renderInputRow(
        input,
        pageSelectionDrafts.get(input.inputId) || null,
        pageSelectionRoots,
        keepControlRoots,
        unitSelectRoots,
        comboboxContext
      ));
    });

    section.appendChild(header);
    section.appendChild(inputsWrap);

    if (unit.canConfigureTags) {
      const tagsRow = createDomElement('div', {
        className: 'text-extraction-batch-plan-unit-tags',
      });
      appendChildren(tagsRow, [
        createDomElement('span', { textContent: unit.tagsSummary }),
        createActionButton({
          labelKey: 'renderer.text_extraction.batch_plan.edit_tags',
          action: 'edit-tags',
          unitKey: unit.unitKey,
          className: 'btn-standard',
        }),
      ]);
      section.appendChild(tagsRow);
    } else {
      section.appendChild(createDomElement('div', {
        className: 'text-extraction-batch-plan-unit-tags text-extraction-batch-plan-unit-tags--disabled',
        textContent: tRenderer('renderer.text_extraction.batch_plan.single_unit_no_snapshot'),
      }));
    }

    return section;
  }

  function replaceBodyUnits(units, unitCount, pageSelectionDrafts, pageSelectionRoots, keepControlRoots, unitSelectRoots, comboboxContext) {
    const unitNodes = (Array.isArray(units) ? units : []).map((unit, unitIndex) => renderUnit(
      unit,
      unitIndex,
      unitCount,
      pageSelectionDrafts,
      pageSelectionRoots,
      keepControlRoots,
      unitSelectRoots,
      comboboxContext
    ));
    if (typeof body.replaceChildren === 'function') {
      body.replaceChildren(...unitNodes);
      return;
    }
    log.warnOnce(
      'text-extraction.batch-planning.replace-children-body-unavailable',
      'Batch planning body: replaceChildren unavailable; using DOM fallback.'
    );
    body.innerHTML = '';
    unitNodes.forEach((node) => body.appendChild(node));
  }

  // =============================================================================
  // Translation updates
  // =============================================================================

  function renderCopy(model) {
    title.textContent = model.flowKind === 'single_file_split'
      ? tRenderer('renderer.text_extraction.batch_plan.single_file_title')
      : tRenderer('renderer.text_extraction.batch_plan.title');
    btnPresetAll.textContent = tRenderer('renderer.text_extraction.batch_plan.preset_all');
    btnPresetSeparate.textContent = tRenderer('renderer.text_extraction.batch_plan.preset_separate');
    failureLegend.textContent = tRenderer('renderer.text_extraction.batch_plan.failure_legend');
    failurePolicyDefaultLabel.textContent = tRenderer('renderer.text_extraction.batch_plan.failure_default');
    failurePolicyContinueLabel.textContent = tRenderer('renderer.text_extraction.batch_plan.failure_continue');
    btnStart.textContent = tRenderer('renderer.text_extraction.batch_plan.start_button');
    btnCancel.textContent = tRenderer('renderer.text_extraction.batch_plan.cancel_button');
    btnClose.setAttribute('aria-label', tRenderer('renderer.text_extraction.batch_plan.close_aria'));
  }

  function applyTranslations() {
    if (activePromptTranslations) activePromptTranslations();
  }

  // =============================================================================
  // Public prompt
  // =============================================================================

  async function promptBatchPlan({ controller } = {}) {
    if (!hasRequiredElements()) {
      throw new Error('Batch planning modal DOM elements missing.');
    }
    if (!controller || typeof controller.getViewModel !== 'function' || typeof controller.applyAction !== 'function') {
      throw new Error('Batch planning modal controller missing.');
    }

    return new Promise((resolve) => {
      let settled = false;
      let currentModel = controller.getViewModel();
      let rootListenerBound = false;
      let startValidationInFlight = false;
      let pendingTagEdit = null;
      let pendingOcrRecovery = null;
      let terminationRequested = false;
      let tagEditInvoker = null;
      // Preserve incomplete page-range edits across rerenders until they resolve.
      const pageSelectionDrafts = new Map();
      const pageSelectionRoots = new Map();
      const keepControlRoots = new Map();
      const unitSelectRoots = new Map();
      const comboboxInstances = [];

      const findInputById = (inputId) => {
        for (const unit of Array.isArray(currentModel.units) ? currentModel.units : []) {
          const input = Array.isArray(unit.inputs)
            ? unit.inputs.find((candidate) => candidate.inputId === inputId)
            : null;
          if (input) return input;
        }
        return null;
      };

      const syncPageSelectionDrafts = () => {
        for (const inputId of [...pageSelectionDrafts.keys()]) {
          const input = findInputById(inputId);
          if (!input || input.canEditPages !== true) {
            pageSelectionDrafts.delete(inputId);
            continue;
          }
          const draft = pageSelectionDrafts.get(inputId) || {};
          pageSelectionDrafts.set(inputId, {
            ...buildPageSelectionDraft(input),
            ...draft,
          });
        }
      };

      const refreshPageSelectionControl = (inputId, options = {}) => {
        const root = pageSelectionRoots.get(inputId);
        if (!root) return;
        const input = findInputById(inputId);
        if (!input || input.canEditPages !== true) return;
        const draft = pageSelectionDrafts.get(inputId) || buildPageSelectionDraft(input);
        syncPageSelectionControls(root, draft, {
          preserveTypedValues: options.preserveTypedValues === true,
        });
      };

      const refreshKeepControl = (inputId) => {
        const root = keepControlRoots.get(inputId);
        if (!root) return;
        const input = findInputById(inputId);
        if (!input) return;
        const keepControl = createKeepControl(input);
        if (typeof root.replaceChildren === 'function') {
          if (keepControl) {
            root.replaceChildren(keepControl);
          } else {
            root.replaceChildren();
          }
          return;
        }
        log.warnOnce(
          'text-extraction.batch-planning.replace-children-keep-control-unavailable',
          'Batch planning keep control: replaceChildren unavailable; using DOM fallback.'
        );
        root.innerHTML = '';
        if (keepControl) {
          root.appendChild(keepControl);
        }
      };

      const refreshAllUnitSelectControls = () => {
        for (const [inputId, combobox] of unitSelectRoots.entries()) {
          const input = findInputById(inputId);
          if (!input || !combobox) continue;
          combobox.update({
            options: buildUnitOptions(input),
            value: input.groupKey,
          });
        }
      };

      const hasInvalidPageSelectionDrafts = () => {
        for (const [inputId, draft] of pageSelectionDrafts.entries()) {
          const input = findInputById(inputId);
          if (!input || input.canEditPages !== true) continue;
          const uiState = pdfPageSelectionHelper.getPageSelectionUiState(draft);
          if (uiState.showRange === true && uiState.isValid !== true) {
            return true;
          }
        }
        return false;
      };

      const getFirstInvalidPageSelectionTarget = () => {
        for (const [inputId, draft] of pageSelectionDrafts.entries()) {
          const input = findInputById(inputId);
          const root = pageSelectionRoots.get(inputId);
          if (!input || input.canEditPages !== true || !root) continue;
          const uiState = pdfPageSelectionHelper.getPageSelectionUiState(draft);
          if (uiState.showRange !== true || uiState.isValid === true) continue;
          if (uiState.invalidInputKey === 'fromPage') {
            return root._fromInput || null;
          }
          if (uiState.invalidInputKey === 'toPage') {
            return root._toInput || root._fromInput || null;
          }
        }
        return null;
      };

      const isCurrent = () => !settled && !terminationRequested;
      const isBusy = () => pendingTagEdit !== null || startValidationInFlight;
      const moveFocusBeforeDisabling = (control) => {
        if (document.activeElement !== control || !window.Notify.isTopModal(modal)) return;
        if (!window.Notify.focusWithoutScroll(btnCancel) && !window.Notify.focusWithoutScroll(btnClose)) {
          log.error('Batch planning availability focus recovery failed.');
        }
      };
      const setControlDisabled = (control, disabled) => {
        if (disabled) moveFocusBeforeDisabling(control);
        control.disabled = disabled;
      };
      const syncStartButtonState = () => {
        setControlDisabled(btnStart, (!settled && isBusy())
          || currentModel.startDisabled === true
          || hasInvalidPageSelectionDrafts());
      };
      const syncAvailability = () => {
        const busy = !settled && isBusy();
        const terminating = !settled && terminationRequested;
        const units = Array.isArray(currentModel.units) ? currentModel.units : [];
        const unitsByKey = new Map(units.map((unit) => [unit.unitKey, unit]));
        const inputsById = new Map(units.flatMap((unit) => (unit.inputs || []).map((input) => [input.inputId, input])));

        [btnPresetAll, btnPresetSeparate, failurePolicyDefault, failurePolicyContinue]
          .forEach((control) => setControlDisabled(control, busy));
        for (const combobox of comboboxInstances) {
          if (busy) moveFocusBeforeDisabling(combobox.input);
          combobox.update({ disabled: busy });
        }
        for (const control of body.querySelectorAll('[data-action]')) {
          const action = control.getAttribute('data-action');
          if (!['move-unit-up', 'move-unit-down', 'move-input-up', 'move-input-down',
            'remove-input', 'edit-tags', 'rename-unit', 'toggle-keep', 'set-page-mode',
            'set-page-from', 'set-page-to'].includes(action)) continue;
          const unit = unitsByKey.get(control.getAttribute('data-unit-key'));
          const input = inputsById.get(control.getAttribute('data-input-id'));
          let disabled = busy;
          if (action === 'move-unit-up') disabled ||= !unit || unit.canMoveUp !== true;
          else if (action === 'move-unit-down') disabled ||= !unit || unit.canMoveDown !== true;
          else if (action === 'move-input-up') disabled ||= !input || input.canMoveUp !== true;
          else if (action === 'move-input-down') disabled ||= !input || input.canMoveDown !== true;
          if (action === 'edit-tags') {
            const isInvoker = busy && control === tagEditInvoker;
            if (isInvoker) control.parentNode.setAttribute('aria-disabled', 'true');
            else control.parentNode.removeAttribute('aria-disabled');
            disabled = busy && !isInvoker;
          }
          setControlDisabled(control, disabled);
        }
        for (const control of [btnCancel, btnClose]) {
          if (terminating) control.parentNode.setAttribute('aria-disabled', 'true');
          else control.parentNode.removeAttribute('aria-disabled');
        }
        syncStartButtonState();
      };

      const captureRerenderUiState = () => ({
        scrollTop: panel && typeof panel.scrollTop === 'number'
          ? panel.scrollTop
          : (body && typeof body.scrollTop === 'number' ? body.scrollTop : 0),
        focusedElement: captureFocusableDescriptor(document.activeElement),
      });

      const setScrollTop = (value) => {
        if (panel && typeof panel.scrollTop === 'number') {
          panel.scrollTop = value;
          return;
        }
        if (body && typeof body.scrollTop === 'number') {
          body.scrollTop = value;
        }
      };

      const comboboxContext = {
        instances: comboboxInstances,
        onRouteChange(inputId, route) {
          if (!isCurrent() || isBusy()) return;
          controller.applyAction({ type: 'set_input_route', inputId, route });
          rerender();
        },
        onUnitChange(inputId, groupKey) {
          if (!isCurrent() || isBusy()) return;
          controller.applyAction({ type: 'assign_input_group', inputId, groupKey });
          rerender();
        },
      };

      const rerender = ({ restoreFocusedElement = true } = {}) => {
        const uiState = captureRerenderUiState();
        const focusedNodeWillBeReplaced = !!(document.activeElement && body.contains(document.activeElement));
        comboboxInstances.splice(0).forEach((combobox) => combobox.destroy());
        currentModel = controller.getViewModel();
        syncPageSelectionDrafts();
        renderCopy(currentModel);
        pageSelectionRoots.clear();
        keepControlRoots.clear();
        unitSelectRoots.clear();
        replaceBodyUnits(
          currentModel.units,
          currentModel.unitCount,
          pageSelectionDrafts,
          pageSelectionRoots,
          keepControlRoots,
          unitSelectRoots,
          comboboxContext
        );
        failurePolicyDefault.checked = currentModel.failurePolicy !== 'omit_failed_and_continue';
        failurePolicyContinue.checked = currentModel.failurePolicy === 'omit_failed_and_continue';
        syncAvailability();
        setScrollTop(uiState.scrollTop);
        if (focusedNodeWillBeReplaced && window.Notify.isTopModal(modal)) {
          const restored = restoreFocusedElement && restoreFocusFromDescriptor(uiState.focusedElement);
          if (!restored && window.Notify.isTopModal(modal) && !window.Notify.focusWithoutScroll(btnClose)) {
            log.error('Batch planning focus recovery failed.');
          }
        }
      };

      const applyResolvedPageSelection = (inputId, pdfPageSelection) => {
        controller.applyAction({
          type: 'set_pdf_page_selection',
          inputId,
          pdfPageSelection,
        });
        currentModel = controller.getViewModel();
        refreshKeepControl(inputId);
      };

      const applyDraftPageSelectionIfValid = (inputId, draft) => {
        const uiState = pdfPageSelectionHelper.getPageSelectionUiState(draft);
        if (!uiState.pdfPageSelection) {
          return;
        }
        applyResolvedPageSelection(inputId, uiState.pdfPageSelection);
      };

      const finish = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        // A user may close the planner while the browser is open. Keep the extraction owner
        // admitted until its recovery settles, even though the planner has been dismissed.
        if (pendingOcrRecovery) {
          void pendingOcrRecovery.then(() => resolve(result), () => resolve(result));
        } else {
          resolve(result);
        }
      };

      const cleanup = () => {
        syncAvailability();
        activePromptTranslations = null;
        comboboxInstances.splice(0).forEach((combobox) => combobox.destroy());
        if (rootListenerBound) {
          body.removeEventListener('click', onBodyClick);
          body.removeEventListener('change', onBodyChange);
          body.removeEventListener('input', onBodyInput);
          rootListenerBound = false;
        }
        btnPresetAll.removeEventListener('click', onPresetAll);
        btnPresetSeparate.removeEventListener('click', onPresetSeparate);
        failurePolicyDefault.removeEventListener('change', onFailurePolicyChanged);
        failurePolicyContinue.removeEventListener('change', onFailurePolicyChanged);
        btnStart.removeEventListener('click', onStart);
        btnCancel.removeEventListener('click', onCancel);
        btnClose.removeEventListener('click', onCancel);
        backdrop.removeEventListener('click', onCancel);
        window.removeEventListener('keydown', onWindowKeyDown);
        window.removeEventListener('text-extraction-termination-attempt', onTermination);
        modal.setAttribute('aria-hidden', 'true');
        window.Notify.deactivateModalFocus(modal);
      };

      const onPresetAll = () => {
        if (!isCurrent() || isBusy()) return;
        controller.applyAction({ type: 'apply_preset_all' });
        rerender();
      };
      const onPresetSeparate = () => {
        if (!isCurrent() || isBusy()) return;
        controller.applyAction({ type: 'apply_preset_separate' });
        rerender();
      };
      const onFailurePolicyChanged = () => {
        if (!isCurrent() || isBusy()) return;
        controller.applyAction({
          type: 'set_failure_policy',
          failurePolicy: failurePolicyContinue.checked === true
            ? 'omit_failed_and_continue'
            : 'finish_unit_after_last_success',
        });
        currentModel = controller.getViewModel();
        syncStartButtonState();
      };
      const runOcrRecovery = async (work) => {
        const recovery = Promise.resolve().then(() => work(() => isCurrent() && window.Notify.isTopModal(modal)));
        pendingOcrRecovery = recovery;
        try {
          return await recovery;
        } finally {
          pendingOcrRecovery = null;
        }
      };
      const onStart = async () => {
        if (!isCurrent() || isBusy()) return;
        if (hasInvalidPageSelectionDrafts()) {
          syncStartButtonState();
          const invalidTarget = getFirstInvalidPageSelectionTarget();
          if (invalidTarget && typeof invalidTarget.focus === 'function') {
            invalidTarget.focus();
          }
          return;
        }

        if (typeof controller.validateStart === 'function') {
          startValidationInFlight = true;
          syncAvailability();
          let canStart = false;
          try {
            canStart = await controller.validateStart(isCurrent, {
              runOcrRecovery,
              onPlanRefreshed(resetPageSelectionDraftIds) {
                if (!isCurrent()) return;
                resetPageSelectionDraftIds.forEach((inputId) => pageSelectionDrafts.delete(inputId));
                rerender();
              },
            });
          } catch (error) {
            log.error('Batch planning start validation failed unexpectedly:', error);
            if (isCurrent() && !window.TextExtractionEntry.isTerminationAttempt()) {
              window.Notify.alert('renderer.text_extraction.alerts.start_error');
            }
            canStart = false;
          } finally {
            startValidationInFlight = false;
            if (!settled) {
              currentModel = controller.getViewModel();
              syncAvailability();
            }
          }
          if (canStart !== true || !isCurrent() || pendingTagEdit) {
            return;
          }
        }

        finish({ action: 'start' });
      };
      const onCancel = () => {
        if (!terminationRequested && window.Notify.isTopModal(modal)) finish(null);
      };
      const onTermination = () => {
        terminationRequested = true;
        const pendingOperation = pendingTagEdit || pendingOcrRecovery;
        if (pendingOperation) {
          syncAvailability();
          void pendingOperation.then(() => finish(null), () => finish(null));
        } else {
          finish(null);
        }
      };
      const onWindowKeyDown = (event) => {
        if (modal.getAttribute('aria-hidden') !== 'false') return;
        if (!window.Notify.claimModalEscape(event, modal)) return;
        if (!terminationRequested) finish(null);
      };

      // Delegate body events because rerender replaces all unit nodes.
      const onBodyClick = async (event) => {
        if (!isCurrent() || isBusy()) return;
        const target = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
        if (!target) return;
        const action = target.getAttribute('data-action') || '';
        const inputId = target.getAttribute('data-input-id') || '';
        const unitKey = target.getAttribute('data-unit-key') || '';
        if (action === 'move-unit-up') {
          controller.applyAction({ type: 'move_unit', unitKey, direction: 'up' });
          rerender();
          return;
        }
        if (action === 'move-unit-down') {
          controller.applyAction({ type: 'move_unit', unitKey, direction: 'down' });
          rerender();
          return;
        }
        if (action === 'move-input-up') {
          controller.applyAction({ type: 'move_input', inputId, direction: 'up' });
          rerender();
          return;
        }
        if (action === 'move-input-down') {
          controller.applyAction({ type: 'move_input', inputId, direction: 'down' });
          rerender();
          return;
        }
        if (action === 'remove-input') {
          controller.applyAction({ type: 'remove_input', inputId });
          rerender();
          return;
        }
        if (action === 'edit-tags') {
          if (typeof controller.editUnitTags !== 'function') {
            log.warn('Batch planning edit-tags action ignored: controller.editUnitTags unavailable.');
            return;
          }
          tagEditInvoker = target;
          const edit = Promise.resolve().then(() => controller.editUnitTags(
            unitKey,
            () => isCurrent() && pendingTagEdit === edit
          ));
          pendingTagEdit = edit;
          syncAvailability();
          try {
            await edit;
          } finally {
            if (pendingTagEdit === edit) pendingTagEdit = null;
            tagEditInvoker = null;
            if (isCurrent()) rerender();
          }
        }
      };

      const onBodyChange = (event) => {
        if (!isCurrent() || isBusy()) return;
        const target = event.target;
        if (!target || !target.getAttribute) return;
        const action = target.getAttribute('data-action') || '';
        const inputId = target.getAttribute('data-input-id') || '';
        if (action === 'toggle-keep') {
          controller.applyAction({
            type: 'set_generated_pdf_policy',
            inputId,
            keepGeneratedPdf: target.checked === true,
          });
          currentModel = controller.getViewModel();
          syncStartButtonState();
          return;
        }
        if (action === 'set-page-mode') {
          const input = findInputById(inputId);
          if (!input || input.canEditPages !== true) return;
          if (target.value === 'all') {
            pageSelectionDrafts.delete(inputId);
            applyResolvedPageSelection(
              inputId,
              pdfPageSelectionHelper.buildAllPagesSelection(input.pdfTotalPages)
            );
            refreshPageSelectionControl(inputId, { preserveTypedValues: false });
            syncStartButtonState();
            return;
          }
          const nextDraft = pageSelectionDrafts.get(inputId) || buildPageSelectionDraft(input);
          nextDraft.mode = 'range';
          pageSelectionDrafts.set(inputId, nextDraft);
          applyDraftPageSelectionIfValid(inputId, nextDraft);
          refreshPageSelectionControl(inputId, { preserveTypedValues: false });
          syncStartButtonState();
        }
      };

      const onBodyInput = (event) => {
        if (!isCurrent() || isBusy()) return;
        const target = event.target;
        if (!target || !target.getAttribute) return;
        const action = target.getAttribute('data-action') || '';
        if (action === 'rename-unit') {
          controller.applyAction({
            type: 'rename_unit',
            unitKey: target.getAttribute('data-unit-key') || '',
            name: target.value,
          });
          currentModel = controller.getViewModel();
          refreshAllUnitSelectControls();
          return;
        }
        if (action === 'set-page-from' || action === 'set-page-to') {
          const inputId = target.getAttribute('data-input-id') || '';
          const input = findInputById(inputId);
          if (!input || input.canEditPages !== true) return;
          const nextDraft = pageSelectionDrafts.get(inputId) || buildPageSelectionDraft(input);
          nextDraft.mode = 'range';
          nextDraft[action === 'set-page-from' ? 'fromPage' : 'toPage'] = String(target.value || '');
          pageSelectionDrafts.set(inputId, nextDraft);
          applyDraftPageSelectionIfValid(inputId, nextDraft);
          refreshPageSelectionControl(inputId, { preserveTypedValues: true });
          syncStartButtonState();
        }
      };

      btnPresetAll.addEventListener('click', onPresetAll);
      btnPresetSeparate.addEventListener('click', onPresetSeparate);
      failurePolicyDefault.addEventListener('change', onFailurePolicyChanged);
      failurePolicyContinue.addEventListener('change', onFailurePolicyChanged);
      btnStart.addEventListener('click', onStart);
      btnCancel.addEventListener('click', onCancel);
      btnClose.addEventListener('click', onCancel);
      backdrop.addEventListener('click', onCancel);
      window.addEventListener('keydown', onWindowKeyDown);
      window.addEventListener('text-extraction-termination-attempt', onTermination);
      body.addEventListener('click', onBodyClick);
      body.addEventListener('change', onBodyChange);
      body.addEventListener('input', onBodyInput);
      rootListenerBound = true;

      rerender();
      activePromptTranslations = () => rerender({ restoreFocusedElement: false });
      modal.setAttribute('aria-hidden', 'false');
      setScrollTop(0);
      window.Notify.activateModalFocus(modal, {
        initialFocus: btnClose,
        fallbackFocus: btnClose,
      });
    });
  }

  // =============================================================================
  // Exports / module surface
  // =============================================================================

  window.Notify.registerCustomPrompt('promptTextExtractionBatchPlan', promptBatchPlan);
  window.TextExtractionBatchPlanningModal = { applyTranslations };
})();

// =============================================================================
// End of public/js/text_extraction_batch_planning_modal.js
// =============================================================================
