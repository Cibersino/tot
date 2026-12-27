'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const {
  createTestTempDir,
} = require('../../helpers/test_temp_paths');

const afterAllArtifactBuild = require('../../../build-resources/after-all-artifact-build.js').default;
const skipWindowsZip = process.platform !== 'win32' && 'Uses the Windows system tar.exe';

function createArtifactZip(zipPath, entries) {
  const zip = new AdmZip();
  for (const entry of entries) {
    zip.addFile(entry.name, Buffer.from(entry.contents, 'utf8'));
  }
  zip.writeZip(zipPath);
}

function readZipEntryNames(zipPath) {
  return new AdmZip(zipPath)
    .getEntries()
    .map((entry) => entry.entryName)
    .sort();
}

function readZipFileEntryNames(zipPath) {
  return new AdmZip(zipPath)
    .getEntries()
    .filter((entry) => !entry.isDirectory)
    .map((entry) => entry.entryName)
    .sort();
}

function readZipText(zipPath, entryName) {
  const entry = new AdmZip(zipPath).getEntry(entryName);
  assert.ok(entry, `Missing zip entry: ${entryName}`);
  return entry.getData().toString('utf8');
}

test('afterAllArtifactBuild wraps Windows zip contents under toT-app and adds INSTALL.txt', { skip: skipWindowsZip }, async (t) => {
  const tempDir = createTestTempDir('after-all-artifact-build');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const zipPath = path.join(tempDir, 'toT-9.9.9-win-x64.zip');
  createArtifactZip(zipPath, [
    { name: 'toT.exe', contents: 'exe' },
    { name: 'LICENSE.electron.txt', contents: 'license' },
    { name: 'resources/app.asar', contents: 'asar' },
    { name: 'resources/España con espacios.txt', contents: 'contenido' },
  ]);

  await afterAllArtifactBuild({
    configuration: {
      productName: 'toT',
      extraMetadata: { version: '9.9.9' },
    },
    artifactPaths: [zipPath],
  });

  const entryNames = readZipEntryNames(zipPath);
  assert.deepEqual(readZipFileEntryNames(zipPath), [
    'toT-9.9.9/INSTALL.txt',
    'toT-9.9.9/toT-app/LICENSE.electron.txt',
    'toT-9.9.9/toT-app/resources/España con espacios.txt',
    'toT-9.9.9/toT-app/resources/app.asar',
    'toT-9.9.9/toT-app/toT.exe',
  ]);
  assert.equal(entryNames.includes('toT-9.9.9/'), true);
  assert.equal(entryNames.includes('toT-9.9.9/toT-app/'), true);

  const installText = readZipText(zipPath, 'toT-9.9.9/INSTALL.txt');
  assert.match(installText, /toT-app/);
  assert.match(installText, /Applications/);
  assert.equal(readZipText(zipPath, 'toT-9.9.9/toT-app/resources/España con espacios.txt'), 'contenido');
});

test('afterAllArtifactBuild keeps an already transformed Windows zip stable', { skip: skipWindowsZip }, async (t) => {
  const tempDir = createTestTempDir('after-all-artifact-build-idempotent');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

  const zipPath = path.join(tempDir, 'toT-9.9.9-win-x64.zip');
  createArtifactZip(zipPath, [
    { name: 'toT-9.9.9/INSTALL.txt', contents: 'existing install note' },
    { name: 'toT-9.9.9/toT-app/toT.exe', contents: 'exe' },
    { name: 'toT-9.9.9/toT-app/resources/app.asar', contents: 'asar' },
  ]);
  const originalZip = fs.readFileSync(zipPath);

  await afterAllArtifactBuild({
    configuration: {
      productName: 'toT',
      extraMetadata: { version: '9.9.9' },
    },
    artifactPaths: [zipPath],
  });

  const entryNames = readZipEntryNames(zipPath);
  assert.deepEqual(readZipFileEntryNames(zipPath), [
    'toT-9.9.9/INSTALL.txt',
    'toT-9.9.9/toT-app/resources/app.asar',
    'toT-9.9.9/toT-app/toT.exe',
  ]);
  assert.equal(entryNames.some((name) => name.includes('/toT-app/toT-app/')), false);
  assert.equal(readZipText(zipPath, 'toT-9.9.9/INSTALL.txt'), 'existing install note');
  assert.deepEqual(fs.readFileSync(zipPath), originalZip);
});

test('afterAllArtifactBuild preserves the source when the Windows ZIP cannot be opened', { skip: skipWindowsZip }, async (t) => {
  const tempDir = createTestTempDir('after-all-artifact-build-invalid-zip');
  t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));
  const zipPath = path.join(tempDir, 'toT-win-x64.zip');
  fs.writeFileSync(zipPath, 'not an archive');

  await assert.rejects(afterAllArtifactBuild({ artifactPaths: [zipPath] }));
  assert.equal(fs.readFileSync(zipPath, 'utf8'), 'not an archive');
  assert.deepEqual(fs.readdirSync(tempDir), [path.basename(zipPath)]);
});

test('afterAllArtifactBuild leaves AppImage and DMG artifacts alone', async () => {
  assert.deepEqual(await afterAllArtifactBuild({ artifactPaths: ['toT.AppImage', 'toT.dmg'] }), []);
});
