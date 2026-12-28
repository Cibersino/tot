'use strict';

process.env.TOT_LOG_LEVEL = 'silent';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  createTestTempDir,
} = require('../../helpers/test_temp_paths');
const {
  installElectronModuleMock,
} = require('../../helpers/electron_module_mock');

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

function loadRevealIpcWithElectronMock(senderWin) {
  const coreModulePath = path.resolve(
    __dirname,
    '../../../electron/text_extraction_platform/text_extraction_prepare_execute_core.js'
  );
  const revealIpcModulePath = path.resolve(
    __dirname,
    '../../../electron/text_extraction_platform/text_extraction_generated_pdf_reveal_ipc.js'
  );
  const originalCoreModule = require.cache[coreModulePath];
  const restoreElectronModule = installElectronModuleMock({
    BrowserWindow: {
      fromWebContents(webContents) {
        return webContents === senderWin.webContents ? senderWin : null;
      },
    },
  });

  delete require.cache[coreModulePath];
  delete require.cache[revealIpcModulePath];
  const revealIpc = require(revealIpcModulePath);

  function restore() {
    delete require.cache[revealIpcModulePath];
    if (originalCoreModule) {
      require.cache[coreModulePath] = originalCoreModule;
    } else {
      delete require.cache[coreModulePath];
    }
    restoreElectronModule();
  }

  return {
    revealIpc,
    restore,
  };
}

test('generated PDF reveal IPC reveals retained artifacts inside the allowed root', async (t) => {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {},
  };
  const { revealIpc, restore } = loadRevealIpcWithElectronMock(senderWin);
  t.after(restore);

  const retainedRoot = createTestTempDir('retained-generated-pdfs-root');
  t.after(() => fs.rmSync(retainedRoot, { recursive: true, force: true }));
  const runDir = path.join(retainedRoot, 'run-123');
  fs.mkdirSync(runDir, { recursive: true });
  const artifactPath = path.join(runDir, 'saved_subset.pdf');
  fs.writeFileSync(artifactPath, 'fixture');

  const revealedPaths = [];
  const ipcMain = createIpcMainDouble();
  revealIpc.registerIpc(ipcMain, {
    getWindows: () => ({ mainWin: senderWin }),
    retainedGeneratedPdfArtifactsDir: retainedRoot,
    shellApi: {
      showItemInFolder(filePath) {
        revealedPaths.push(filePath);
      },
    },
  });

  const result = await ipcMain.invoke(
    'text-extraction-reveal-generated-pdf',
    { sender: senderWin.webContents },
    { artifactPath }
  );

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(revealedPaths, [artifactPath]);
});

test('generated PDF reveal IPC rejects outside paths without probing their existence', async (t) => {
  const senderWin = {
    isDestroyed() {
      return false;
    },
    webContents: {},
  };
  const { revealIpc, restore } = loadRevealIpcWithElectronMock(senderWin);
  t.after(restore);

  const retainedRoot = createTestTempDir('retained-generated-pdfs-root');
  const outsideRoot = createTestTempDir('retained-generated-pdfs-outside');
  t.after(() => fs.rmSync(retainedRoot, { recursive: true, force: true }));
  t.after(() => fs.rmSync(outsideRoot, { recursive: true, force: true }));
  const outsideArtifactPath = path.join(outsideRoot, 'saved_subset.pdf');
  fs.writeFileSync(outsideArtifactPath, 'fixture');

  const revealedPaths = [];
  const ipcMain = createIpcMainDouble();
  revealIpc.registerIpc(ipcMain, {
    getWindows: () => ({ mainWin: senderWin }),
    retainedGeneratedPdfArtifactsDir: retainedRoot,
    shellApi: {
      showItemInFolder(filePath) {
        revealedPaths.push(filePath);
      },
    },
  });

  const realpathSync = t.mock.method(fs, 'realpathSync');
  const statSync = t.mock.method(fs, 'statSync');
  for (const artifactPath of [outsideArtifactPath, path.join(outsideRoot, 'missing.pdf')]) {
    const result = await ipcMain.invoke('text-extraction-reveal-generated-pdf', { sender: senderWin.webContents }, { artifactPath });
    assert.deepEqual(result, { ok: false, code: 'ARTIFACT_OUTSIDE_ALLOWED_ROOT' });
  }

  assert.equal(realpathSync.mock.callCount(), 0);
  assert.equal(statSync.mock.callCount(), 0);
  assert.deepEqual(revealedPaths, []);
});

test('generated PDF reveal IPC requires canonical root and artifact paths', async (t) => {
  const senderWin = { isDestroyed: () => false, webContents: {} };
  const { revealIpc, restore } = loadRevealIpcWithElectronMock(senderWin);
  t.after(restore);

  const retainedRoot = createTestTempDir('retained-generated-pdfs-canonical');
  t.after(() => fs.rmSync(retainedRoot, { recursive: true, force: true }));
  const artifactPath = path.join(retainedRoot, 'saved_subset.pdf');
  fs.writeFileSync(artifactPath, 'fixture');

  const revealedPaths = [];
  const ipcMain = createIpcMainDouble();
  revealIpc.registerIpc(ipcMain, {
    getWindows: () => ({ mainWin: senderWin }),
    retainedGeneratedPdfArtifactsDir: retainedRoot,
    shellApi: {
      showItemInFolder(filePath) {
        revealedPaths.push(filePath);
      },
    },
  });

  const invoke = (filePath) => ipcMain.invoke(
    'text-extraction-reveal-generated-pdf', { sender: senderWin.webContents }, { artifactPath: filePath }
  );
  assert.deepEqual(await invoke(path.join(retainedRoot, 'missing.pdf')), { ok: false, code: 'ARTIFACT_MISSING' });
  assert.deepEqual(revealedPaths, []);

  const realpathSync = fs.realpathSync;
  for (const [name, failedPath] of [['root', retainedRoot], ['artifact', artifactPath]]) {
    await t.test(`rejects when the ${name} cannot be canonicalized`, async (t) => {
      t.mock.method(fs, 'realpathSync', (filePath) => {
        if (filePath === failedPath) {
          throw Object.assign(new Error('Canonical path unavailable'), { code: 'EACCES' });
        }
        return realpathSync(filePath);
      });

      assert.deepEqual(await invoke(artifactPath), { ok: false, code: 'REVEAL_GENERATED_PDF_FAILED' });
      assert.deepEqual(revealedPaths, []);
    });
  }

  await t.test('rejects an in-root path that resolves outside the canonical root', async (t) => {
    const outsideRoot = createTestTempDir('retained-generated-pdfs-redirect-target');
    t.after(() => fs.rmSync(outsideRoot, { recursive: true, force: true }));
    const outsidePath = path.join(outsideRoot, 'saved_subset.pdf');
    fs.writeFileSync(outsidePath, 'fixture');
    t.mock.method(fs, 'realpathSync', (filePath) => filePath === artifactPath ? outsidePath : realpathSync(filePath));

    assert.deepEqual(await invoke(artifactPath), { ok: false, code: 'ARTIFACT_OUTSIDE_ALLOWED_ROOT' });
    assert.deepEqual(revealedPaths, []);
  });

  await t.test('reveals an artifact beneath the canonical target of the configured root', async (t) => {
    const canonicalRoot = createTestTempDir('retained-generated-pdfs-canonical-target');
    t.after(() => fs.rmSync(canonicalRoot, { recursive: true, force: true }));
    const canonicalArtifact = path.join(canonicalRoot, path.basename(artifactPath));
    fs.writeFileSync(canonicalArtifact, 'fixture');
    t.mock.method(fs, 'realpathSync', (filePath) => {
      if (filePath === retainedRoot) return canonicalRoot;
      if (filePath === artifactPath) return canonicalArtifact;
      return realpathSync(filePath);
    });

    assert.deepEqual(await invoke(artifactPath), { ok: true });
    assert.deepEqual(revealedPaths, [canonicalArtifact]);
  });
});
