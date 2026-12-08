'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const snapshotTagCatalog = require('../../../public/js/lib/snapshot_tag_catalog');

test('snapshot language defaults match the shipped-language manifest and default renderer labels', () => {
  const manifest = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, '../../../i18n/languages.json'),
    'utf8'
  ));

  assert.deepEqual(
    snapshotTagCatalog.LANGUAGE_OPTIONS.map((option) => option.value),
    manifest.languages
      .filter(({ kind }) => kind === 'root')
      .map(({ localeTag }) => localeTag)
  );
  assert.deepEqual(
    manifest.languages.find(({ id }) => id === 'sw'),
    {
      id: 'sw',
      kind: 'root',
      parentId: null,
      resourceDirectory: 'sw',
      localeTag: 'sw',
      ocrLocaleTag: 'sw',
      preferenceScopeId: 'sw',
      selectable: true,
      label: 'Kiswahili',
      aliases: [],
      searchTerms: ['suajili'],
    }
  );
  const swRenderer = JSON.parse(fs.readFileSync(
    path.resolve(__dirname, '../../../i18n/sw/renderer.json'),
    'utf8'
  ));
  assert.equal(swRenderer.renderer.snapshots.options.language.sw, 'Kiswahili');

  ['es', 'en'].forEach((language) => {
    const renderer = JSON.parse(fs.readFileSync(
      path.resolve(__dirname, `../../../i18n/${language}/renderer.json`),
      'utf8'
    ));
    const labels = renderer.renderer.snapshots.options.language;

    snapshotTagCatalog.LANGUAGE_OPTIONS.forEach((option) => {
      const labelKey = option.labelKey.split('.').at(-1);
      assert.equal(typeof labels[labelKey], 'string', `${language} label missing for ${option.value}`);
      assert.ok(labels[labelKey].trim(), `${language} label empty for ${option.value}`);
    });
  });
});

function getDefaultLabel(option) {
  const labels = {
    'renderer.snapshots.options.language.en': 'Zulu',
    'renderer.snapshots.options.language.es': 'Alpha',
    'renderer.snapshots.options.language.mi': 'Mike',
    'renderer.snapshots.options.type.fiction': 'Ficción',
    'renderer.snapshots.options.type.non_fiction': 'No ficción',
    'renderer.snapshots.options.difficulty.easy': 'Easy',
    'renderer.snapshots.options.difficulty.normal': 'Normal',
    'renderer.snapshots.options.difficulty.hard': 'Hard',
  };
  return labels[option.labelKey] || option.value;
}

test('explicit empty default labels are preserved while absent resolver keeps technical labels', () => {
  const blank = { getDefaultLabel: () => '' };
  assert.equal(snapshotTagCatalog.resolveTagLabel('type', 'fiction', {}, blank), '');
  assert.equal(snapshotTagCatalog.resolveTagLabel('type', 'fiction', {}), 'fiction');
  const catalog = snapshotTagCatalog.resolveCategoryCatalog('type', {}, blank);
  assert.equal(catalog.defaultOptions.find((item) => item.value === 'fiction').label, '');
  assert.equal(snapshotTagCatalog.resolveTagLabel('type', 'unknown', {}, blank), 'unknown');
});

test('buildCustomTagValue uses a category namespace and normalized slug', () => {
  assert.equal(
    snapshotTagCatalog.buildCustomTagValue('type', '  Short   story  '),
    'custom:type:short-story'
  );
});

test('custom tag label resolution avoids throws from malformed encoded scalars', () => {
  const generatedValue = snapshotTagCatalog.buildCustomTagValue('type', 'Cafe 😀');
  const malformedValue = 'custom:type:_110000_';

  assert.equal(snapshotTagCatalog.decodeCustomTagValueToLabel(generatedValue), 'cafe 😀');
  assert.deepEqual(snapshotTagCatalog.normalizeTags({ type: [malformedValue] }), {
    type: [malformedValue],
  });
  assert.equal(snapshotTagCatalog.decodeCustomTagValueToLabel(malformedValue), '');
  assert.equal(snapshotTagCatalog.resolveTagLabel('type', malformedValue, {}), malformedValue);
});

test('custom tag labels use the shared 36-character cap', () => {
  assert.equal(snapshotTagCatalog.MAX_CUSTOM_LABEL_LENGTH, 36);
  assert.equal(snapshotTagCatalog.validateCustomLabel('a'.repeat(36)).ok, true);
  assert.equal(snapshotTagCatalog.validateCustomLabel('a'.repeat(37)).code, 'too_long');
});

test('normalizeLanguageTag keeps valid non-catalog language tags open', () => {
  const customLanguage = snapshotTagCatalog.buildCustomTagValue('language', 'Plain text');

  assert.equal(snapshotTagCatalog.normalizeLanguageTag('es-cl'), 'es-cl');
  assert.equal(snapshotTagCatalog.normalizeLanguageTag('fr_CA'), 'fr-CA');
  assert.equal(snapshotTagCatalog.normalizeLanguageTag('zh-hans'), 'zh-Hans');
  assert.equal(snapshotTagCatalog.normalizeLanguageTag(customLanguage), customLanguage);
});

test('normalizeTags requires non-empty canonical value arrays and preserves their order', () => {
  assert.deepEqual(
    snapshotTagCatalog.normalizeTags({
      language: [' es ', 'fr-CA'],
      type: ['custom:type:short-story'],
    }),
    {
      language: ['es', 'fr-CA'],
      type: ['custom:type:short-story'],
    }
  );
  assert.deepEqual(snapshotTagCatalog.normalizeTags({}), {});

  [
    { language: 'es' },
    { language: [] },
    { language: ['es', 'es'] },
    { type: ['fiction', 'invalid'] },
    { unknown: ['value'] },
  ].forEach((tags) => {
    assert.equal(snapshotTagCatalog.normalizeTags(tags), null);
  });
});

test('normalizeTags preserves valid assigned values independently of editable catalog visibility', () => {
  const hiddenEnglishPreferences = snapshotTagCatalog.createEmptySnapshotTagPreferences();
  hiddenEnglishPreferences.language.hiddenDefaults = ['en'];
  const unknownCustomType = 'custom:type:deleted-entry';

  assert.equal(
    snapshotTagCatalog.resolveCategoryCatalog(
      'language',
      hiddenEnglishPreferences,
      { getDefaultLabel }
    ).visibleOptions.some((option) => option.value === 'en'),
    false
  );
  assert.deepEqual(
    snapshotTagCatalog.normalizeTags({
      language: ['en', 'es-cl'],
      type: ['fiction', unknownCustomType],
    }),
    {
      language: ['en', 'es-cl'],
      type: ['fiction', unknownCustomType],
    }
  );
  assert.equal(snapshotTagCatalog.normalizeTags({ language: ['ES', 'es'] }), null);
});

test('createCustomTag rejects normalized duplicates against localized default labels', () => {
  const result = snapshotTagCatalog.createCustomTag(
    snapshotTagCatalog.createEmptySnapshotTagPreferences(),
    'type',
    'ficcion',
    { getDefaultLabel }
  );

  assert.equal(result.ok, false);
  assert.equal(result.code, 'duplicate');
  assert.equal(result.existingOption.value, 'fiction');
});

test('createCustomTag appends to the end and restored hidden defaults append in baseline order', () => {
  const createInfo = snapshotTagCatalog.createCustomTag(
    snapshotTagCatalog.createEmptySnapshotTagPreferences(),
    'type',
    'Essay',
    { getDefaultLabel }
  );
  assert.equal(createInfo.ok, true);

  const hideFictionInfo = snapshotTagCatalog.hideDefaultTag(
    createInfo.preferences,
    'type',
    'fiction',
    { getDefaultLabel }
  );
  assert.equal(hideFictionInfo.ok, true);

  const hideNonFictionInfo = snapshotTagCatalog.hideDefaultTag(
    hideFictionInfo.preferences,
    'type',
    'non_fiction',
    { getDefaultLabel }
  );
  assert.equal(hideNonFictionInfo.ok, true);

  const restoreInfo = snapshotTagCatalog.restoreHiddenDefaultTags(
    hideNonFictionInfo.preferences,
    'type',
    { getDefaultLabel }
  );
  assert.equal(restoreInfo.ok, true);

  const customValue = snapshotTagCatalog.buildCustomTagValue('type', 'Essay');
  assert.deepEqual(
    snapshotTagCatalog.resolveCategoryCatalog('type', restoreInfo.preferences, { getDefaultLabel })
      .visibleOptions
      .map((option) => option.value),
    [customValue, 'fiction', 'non_fiction']
  );
});

test('alphabetical sort uses the current labels when invoked and later label changes do not reshuffle saved order', () => {
  const hiddenDefaults = snapshotTagCatalog.LANGUAGE_OPTIONS
    .map((option) => option.value)
    .filter((value) => !['en', 'es', 'mi'].includes(value));
  const sortedInfo = snapshotTagCatalog.sortVisibleTagValuesAlphabetically(
    {
      language: {
        custom: [],
        hiddenDefaults,
        order: ['en', 'mi', 'es'],
      },
    },
    'language',
    { getDefaultLabel }
  );
  assert.equal(sortedInfo.ok, true);

  assert.deepEqual(
    sortedInfo.preferences.language.order.slice(0, 3),
    ['es', 'mi', 'en']
  );

  const resolvedWithDifferentLabels = snapshotTagCatalog.resolveCategoryCatalog(
    'language',
    sortedInfo.preferences,
    {
      getDefaultLabel(option) {
        const labels = {
          'renderer.snapshots.options.language.en': 'English',
          'renderer.snapshots.options.language.es': 'Spanish',
          'renderer.snapshots.options.language.mi': 'Māori',
        };
        return labels[option.labelKey] || option.value;
      },
    }
  );

  assert.deepEqual(
    resolvedWithDifferentLabels.visibleOptions.slice(0, 3).map((option) => option.value),
    ['es', 'mi', 'en']
  );
});
