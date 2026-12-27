'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  createTestTempDir,
} = require('../../helpers/test_temp_paths');

function createIpcMainDouble() {
  const handlers = new Map();

  return {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
    async invoke(channel, event, ...args) {
      if (!handlers.has(channel)) {
        throw new Error(`Missing IPC handler: ${channel}`);
      }
      return handlers.get(channel)(event, ...args);
    },
  };
}

function loadLinkOpenersWithMockedTmpdir(mockTmpdir) {
  const linkOpenersModulePath = path.resolve(__dirname, '../../../electron/link_openers.js');
  const appTempPathsModulePath = path.resolve(__dirname, '../../../electron/app_temp_paths.js');
  const osModulePath = require.resolve('os');
  const originalLinkOpenersModule = require.cache[linkOpenersModulePath];
  const originalAppTempPathsModule = require.cache[appTempPathsModulePath];
  const originalOsModule = require.cache[osModulePath];
  const realOs = require('os');

  require.cache[osModulePath] = {
    id: osModulePath,
    filename: osModulePath,
    loaded: true,
    exports: {
      ...realOs,
      tmpdir() {
        return mockTmpdir;
      },
    },
  };

  delete require.cache[appTempPathsModulePath];
  const appTempPaths = require(appTempPathsModulePath);
  delete require.cache[linkOpenersModulePath];
  const linkOpeners = require(linkOpenersModulePath);

  function restore() {
    delete require.cache[linkOpenersModulePath];
    delete require.cache[appTempPathsModulePath];
    if (originalLinkOpenersModule) {
      require.cache[linkOpenersModulePath] = originalLinkOpenersModule;
    } else {
      delete require.cache[linkOpenersModulePath];
    }
    if (originalAppTempPathsModule) {
      require.cache[appTempPathsModulePath] = originalAppTempPathsModule;
    } else {
      delete require.cache[appTempPathsModulePath];
    }
    if (originalOsModule) {
      require.cache[osModulePath] = originalOsModule;
    } else {
      delete require.cache[osModulePath];
    }
  }

  return {
    appTempPaths,
    linkOpeners,
    restore,
  };
}

test('open-app-doc copies bundled public docs into the runtime temp root', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  const sourceLicensePath = path.join(licenseDir, 'LICENSE_pdfjs-dist_6.4.299.txt');
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(sourceLicensePath, 'fixture license');

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const result = await ipcMain.invoke('open-app-doc', {}, 'license-text-extraction-pdf');

  assert.deepEqual(result, { ok: true });
  assert.equal(openedPaths.length, 1);
  assert.equal(appTempPaths.isInsideRuntimeTempRoot(openedPaths[0]), true);
  assert.notEqual(openedPaths[0], sourceLicensePath);
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'fixture license');
});

test('open-app-doc resolves the PDF.js resource and canvas license docs', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-pdfjs-license-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-pdfjs-license-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(
    path.join(licenseDir, 'NOTICE_pdfjs-dist_6.4.299_bundled_resources.txt'),
    'pdfjs resources license'
  );
  fs.writeFileSync(
    path.join(licenseDir, 'LICENSE_@napi-rs_canvas_1.0.11.txt'),
    'canvas license'
  );

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const resourceResult = await ipcMain.invoke(
    'open-app-doc',
    {},
    'notice-text-extraction-pdf-resources'
  );
  const canvasResult = await ipcMain.invoke(
    'open-app-doc',
    {},
    'license-text-extraction-pdf-canvas'
  );

  assert.deepEqual(resourceResult, { ok: true });
  assert.deepEqual(canvasResult, { ok: true });
  assert.equal(openedPaths.length, 2);
  assert.ok(openedPaths.every((filePath) => appTempPaths.isInsideRuntimeTempRoot(filePath)));
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'pdfjs resources license');
  assert.equal(fs.readFileSync(openedPaths[1], 'utf8'), 'canvas license');
});

test('open-app-doc resolves the EPUB parser bundled license doc key', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-epub-license-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-epub-license-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  const sourceLicensePath = path.join(licenseDir, 'LICENSE_@xmldom_xmldom.txt');
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(sourceLicensePath, 'epub parser license');

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const result = await ipcMain.invoke('open-app-doc', {}, 'license-text-extraction-epub');

  assert.deepEqual(result, { ok: true });
  assert.equal(openedPaths.length, 1);
  assert.equal(appTempPaths.isInsideRuntimeTempRoot(openedPaths[0]), true);
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'epub parser license');
});

test('About links open the shipped third-party index and additional license texts', async (t) => {
  const tempRoot = createTestTempDir('link-openers-third-party-documents');
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const { linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(tempRoot);
  t.after(restore);

  const appRoot = path.resolve(__dirname, '../../..');
  const aboutPage = fs.readFileSync(path.join(appRoot, 'public/info/acerca_de.es.html'), 'utf8');
  const aboutDocKeys = new Set(Array.from(aboutPage.matchAll(/href="appdoc:([^"]+)"/g), (match) => match[1]));
  const documents = {
    'third-party-license-index': 'INDEX.txt',
    'license-qs': 'LICENSE_qs_6.17.2.txt',
    'license-semver': 'LICENSE_semver_7.8.6.txt',
    'license-libvips-lgpl': 'LICENSE_libvips_LGPL-3.0.txt',
    'license-libvips-gpl': 'LICENSE_libvips_GPL-3.0.txt',
  };
  const ipcMain = createIpcMainDouble();
  const openedDocuments = [];
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: { isPackaged: true, getAppPath: () => appRoot },
    shell: {
      async openPath(filePath) {
        openedDocuments.push(fs.readFileSync(filePath));
        return '';
      },
    },
  });

  for (const [docKey, fileName] of Object.entries(documents)) {
    assert.ok(aboutDocKeys.has(docKey), docKey);
    assert.deepEqual(await ipcMain.invoke('open-app-doc', {}, docKey), { ok: true });
    assert.deepEqual(openedDocuments.at(-1), fs.readFileSync(path.join(appRoot, 'public/third_party_licenses', fileName)));
  }
  assert.equal(openedDocuments.length, Object.keys(documents).length);
});

test('shared Sharp documents preserve native platform eligibility and independent availability', async (t) => {
  const tempRoot = createTestTempDir('link-openers-sharp-documents');
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const { linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(tempRoot);
  t.after(restore);

  const docDirectory = path.join(tempRoot, 'public', 'third_party_licenses');
  fs.mkdirSync(docDirectory, { recursive: true });
  fs.writeFileSync(path.join(docDirectory, 'LICENSE_sharp_0.35.6.txt'), 'shared Sharp license');
  const noticePath = path.join(docDirectory, 'NOTICE_sharp_0.35.6_bundled_components.txt');
  fs.writeFileSync(noticePath, 'shared Sharp notice');

  let openedDocument = '';
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: { isPackaged: true, getAppPath: () => tempRoot },
    shell: {
      async openPath(filePath) {
        openedDocument = fs.readFileSync(filePath, 'utf8');
        return '';
      },
    },
  });

  const documents = {
    'license-text-extraction-image-processing-runtime': 'shared Sharp license',
    'license-text-extraction-image-processing-win32': 'shared Sharp license',
    'notice-text-extraction-image-processing-runtime': 'shared Sharp notice',
  };
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  const originalArch = Object.getOwnPropertyDescriptor(process, 'arch');
  try {
    for (const [platform, arch, supported] of [
      ['win32', 'x64', true], ['darwin', 'x64', true], ['darwin', 'arm64', true],
      ['linux', 'x64', true], ['linux', 'arm64', false], ['freebsd', 'x64', false],
    ]) {
      Object.defineProperty(process, 'platform', { ...originalPlatform, value: platform });
      Object.defineProperty(process, 'arch', { ...originalArch, value: arch });
      for (const [docKey, contents] of Object.entries(documents)) {
        const reason = supported ? '' : 'not_available_on_platform';
        assert.deepEqual(await ipcMain.invoke('get-app-doc-availability', {}, docKey), { ok: true, available: supported, reason });
        openedDocument = '';
        assert.deepEqual(await ipcMain.invoke('open-app-doc', {}, docKey), supported ? { ok: true } : { ok: false, reason });
        assert.equal(openedDocument, supported ? contents : '');
      }
    }

    Object.defineProperty(process, 'platform', { ...originalPlatform, value: 'win32' });
    Object.defineProperty(process, 'arch', { ...originalArch, value: 'x64' });
    fs.unlinkSync(noticePath);
    const noticeKey = 'notice-text-extraction-image-processing-runtime';
    assert.deepEqual(await ipcMain.invoke('get-app-doc-availability', {}, noticeKey), { ok: true, available: false, reason: 'not_found' });
    assert.deepEqual(await ipcMain.invoke('open-app-doc', {}, noticeKey), { ok: false, reason: 'not_found' });
    assert.deepEqual(await ipcMain.invoke('get-app-doc-availability', {}, 'license-text-extraction-image-processing-runtime'), { ok: true, available: true, reason: '' });
  } finally {
    Object.defineProperty(process, 'platform', originalPlatform);
    Object.defineProperty(process, 'arch', originalArch);
  }
});

test('open-app-doc resolves the JP2 source-package license provenance doc key', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-jp2-source-license-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-jp2-source-license-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  const sourceLicensePath = path.join(
    licenseDir,
    'LICENSE_@abasb75_jpeg2000-decoder_2.5.4-f.txt'
  );
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(sourceLicensePath, 'jp2 source package license');

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const result = await ipcMain.invoke('open-app-doc', {}, 'license-text-extraction-jp2-decoder');

  assert.deepEqual(result, { ok: true });
  assert.equal(openedPaths.length, 1);
  assert.equal(appTempPaths.isInsideRuntimeTempRoot(openedPaths[0]), true);
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'jp2 source package license');
});

test('open-app-doc resolves the JP2 runtime bundled license doc key', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-jp2-license-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-jp2-license-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  const sourceLicensePath = path.join(
    licenseDir,
    'LICENSE_openjpeg_wasm_runtime.txt'
  );
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(sourceLicensePath, 'jp2 runtime license');

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const result = await ipcMain.invoke('open-app-doc', {}, 'license-text-extraction-jp2-runtime');

  assert.deepEqual(result, { ok: true });
  assert.equal(openedPaths.length, 1);
  assert.equal(appTempPaths.isInsideRuntimeTempRoot(openedPaths[0]), true);
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'jp2 runtime license');
});

test('open-app-doc resolves the JP2 vendored-runtime provenance doc key', async (t) => {
  const mockedTmpdir = createTestTempDir('link-openers-jp2-provenance-mocked-tmpdir');
  const appRoot = createTestTempDir('link-openers-jp2-provenance-app-root');
  t.after(() => fs.rmSync(mockedTmpdir, { recursive: true, force: true }));
  t.after(() => fs.rmSync(appRoot, { recursive: true, force: true }));

  const { appTempPaths, linkOpeners, restore } = loadLinkOpenersWithMockedTmpdir(mockedTmpdir);
  t.after(restore);

  const licenseDir = path.join(appRoot, 'public', 'third_party_licenses');
  const sourceLicensePath = path.join(
    licenseDir,
    'PROVENANCE_openjpeg_wasm_runtime_vendor.txt'
  );
  fs.mkdirSync(licenseDir, { recursive: true });
  fs.writeFileSync(sourceLicensePath, 'jp2 runtime provenance');

  const openedPaths = [];
  const ipcMain = createIpcMainDouble();
  linkOpeners.registerLinkIpc({
    ipcMain,
    app: {
      isPackaged: true,
      getAppPath() {
        return appRoot;
      },
    },
    shell: {
      async openPath(filePath) {
        openedPaths.push(filePath);
        return '';
      },
    },
  });

  const result = await ipcMain.invoke(
    'open-app-doc',
    {},
    'license-text-extraction-jp2-vendor-provenance'
  );

  assert.deepEqual(result, { ok: true });
  assert.equal(openedPaths.length, 1);
  assert.equal(appTempPaths.isInsideRuntimeTempRoot(openedPaths[0]), true);
  assert.equal(fs.readFileSync(openedPaths[0], 'utf8'), 'jp2 runtime provenance');
});
