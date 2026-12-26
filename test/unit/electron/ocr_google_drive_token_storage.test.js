'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createTestTempDir } = require('../../helpers/test_temp_paths');

const moduleDir = path.resolve(__dirname, '../../../electron/text_extraction_platform');
const payload = { refresh_token: 'synthetic-token' };
const plaintext = '{ "refresh_token": "synthetic-token" }';

function loadModule(name, mocks = {}, platform = process.platform) {
  const filename = path.join(moduleDir, `${name}.js`);
  const requireFromModule = createRequire(filename);
  const module = { exports: {} };
  const wrapper = vm.runInThisContext(
    `(function(require, process, module) { ${fs.readFileSync(filename, 'utf8')}\n})`,
    { filename }
  );
  wrapper((id) => Object.hasOwn(mocks, id) ? mocks[id] : requireFromModule(id), { platform }, module);
  return module.exports;
}

function deferred() {
  return Promise.withResolvers();
}

function createHarness(t, { safeStorage = {}, fsOverrides = {}, platform = 'linux' } = {}) {
  const root = createTestTempDir('ocr-token-storage');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const tokenPath = path.join(root, 'token.json');
  const operation = loadModule('ocr_google_drive_operation');
  const warnings = [];
  const storage = loadModule('ocr_google_drive_token_storage', {
    fs: { ...fs, ...fsOverrides },
    electron: { safeStorage: {
      async encryptStringAsync() { return Buffer.from('v11fresh'); },
      async decryptStringAsync() { return { result: plaintext, shouldReEncrypt: true }; },
      ...safeStorage,
    } },
    '../log': { get: () => ({ warn: (...args) => warnings.push(args) }) },
    './ocr_google_drive_operation': operation,
  }, platform);
  return {
    ...storage, operation, warnings, tokenPath,
    seed(ciphertext = 'v11original') {
      fs.writeFileSync(tokenPath, JSON.stringify({ enc: Buffer.from(ciphertext).toString('base64') }));
    },
    readRecord() { return Buffer.from(JSON.parse(fs.readFileSync(tokenPath, 'utf8')).enc, 'base64').toString(); },
    write() { return storage.writeEncryptedTokenFile({ tokenPath, tokenPayload: payload }); },
  };
}

test('Linux rejects ineligible providers before decrypt or token replacement', async (t) => {
  let decryptions = 0;
  const h = createHarness(t, { safeStorage: {
    async encryptStringAsync() { return Buffer.from('v10weak'); },
    async decryptStringAsync() { decryptions += 1; return { result: plaintext }; },
  } });
  for (const tag of ['v10', 'v12', 'xyz']) {
    h.seed(tag + 'sample');
    await assert.rejects(h.readEncryptedTokenFile(h.tokenPath), { code: 'storage_protection_unavailable' });
  }
  assert.equal(decryptions, 0);
  h.seed();
  const snapshot = await h.readEncryptedTokenFile(h.tokenPath);
  assert.deepEqual(snapshot.tokenPayload, payload);
  await assert.rejects(h.write(), { code: 'storage_protection_unavailable' });
  assert.equal(h.readRecord(), 'v11original');
  snapshot.assertCurrent();
});

test('Windows accepts v10 and classifies malformed data separately from opaque and temporary native errors', async (t) => {
  let nextError;
  let decryptions = 0;
  const h = createHarness(t, { platform: 'win32', safeStorage: {
    async encryptStringAsync() { return Buffer.from('v10fixture'); },
    async decryptStringAsync() {
      decryptions += 1;
      if (nextError) throw new Error(nextError);
      return { result: plaintext };
    },
  } });
  await assert.rejects(h.readEncryptedTokenFile(h.tokenPath), { code: 'missing_file' });
  fs.writeFileSync(h.tokenPath, '{"enc":"not base64!"}');
  await assert.rejects(h.readEncryptedTokenFile(h.tokenPath), { code: 'invalid_token_format' });
  assert.equal(decryptions, 0);
  await h.write();
  assert.equal(h.readRecord(), 'v10fixture');
  assert.deepEqual((await h.readEncryptedTokenFile(h.tokenPath)).tokenPayload, payload);
  nextError = 'safeStorage.decryptStringAsync is temporarily unavailable. Please try again.';
  await assert.rejects(h.readEncryptedTokenFile(h.tokenPath), { code: 'storage_temporarily_unavailable' });
  nextError = 'opaque native error';
  await assert.rejects(h.readEncryptedTokenFile(h.tokenPath), { code: 'decryption_unavailable' });
  assert.equal(h.classifyTokenReadFailure('decryption_unavailable'), 'platform_runtime_failed');
  assert.equal(h.classifyTokenReadFailure('invalid_token_format'), 'ocr_token_state_invalid');
  assert.equal(h.readRecord(), 'v10fixture');
});

test('rotation preserves the credential generation and only one candidate can replace its source record', async (t) => {
  const delayedRead = deferred();
  const encodes = [deferred(), deferred()];
  let reads = 0;
  const encryptedInputs = [];
  const result = { result: plaintext, shouldReEncrypt: true };
  const h = createHarness(t, { safeStorage: {
    async decryptStringAsync() { return ++reads === 2 ? delayedRead.promise : result; },
    async encryptStringAsync(value) { return encodes[encryptedInputs.push(value) - 1].promise; },
  } });
  h.seed();
  const first = await h.readEncryptedTokenFile(h.tokenPath);
  const pending = h.readEncryptedTokenFile(h.tokenPath);
  const second = await h.readEncryptedTokenFile(h.tokenPath);
  first.requestRotation();
  second.requestRotation();
  encodes[0].resolve(Buffer.from('v11replacement'));
  await new Promise(setImmediate);
  encodes[1].resolve(Buffer.from('v11stale'));
  delayedRead.resolve(result);
  const concurrent = await pending;
  concurrent.assertCurrent();
  assert.deepEqual(concurrent.tokenPayload, payload);
  assert.deepEqual(encryptedInputs, [plaintext, plaintext]);
  assert.equal(h.readRecord(), 'v11replacement');
});

test('activation and deletion invalidate snapshots and prevent late rotation from overwriting or resurrecting a token', async (t) => {
  for (const replace of [true, false]) {
    const pendingRotation = deferred();
    const pendingRead = deferred();
    let encryptions = 0;
    let reads = 0;
    const result = { result: plaintext, shouldReEncrypt: true };
    const h = createHarness(t, { safeStorage: {
      async encryptStringAsync() {
        return ++encryptions === 1 ? pendingRotation.promise : Buffer.from('v11original');
      },
      async decryptStringAsync() { return ++reads === 2 ? pendingRead.promise : result; },
    } });
    h.seed();
    const snapshot = await h.readEncryptedTokenFile(h.tokenPath);
    const pending = h.readEncryptedTokenFile(h.tokenPath);
    snapshot.requestRotation();
    if (replace) await h.write();
    else h.deleteEncryptedTokenFile(h.tokenPath);
    pendingRead.resolve(result);
    await assert.rejects(pending, { code: 'token_read_stale' });
    assert.throws(() => snapshot.assertCurrent(), { code: 'token_read_stale' });
    pendingRotation.resolve(Buffer.from('v11stale'));
    await new Promise(setImmediate);
    if (replace) assert.equal(h.readRecord(), 'v11original');
    else assert.equal(fs.existsSync(h.tokenPath), false);
  }
});

test('quit release does not restore permission for pending activation or rotation', async (t) => {
  const pending = [deferred(), deferred()];
  let encryptions = 0;
  const h = createHarness(t, { safeStorage: {
    async encryptStringAsync() { return pending[encryptions++].promise; },
  } });
  h.seed();
  const snapshot = await h.readEncryptedTokenFile(h.tokenPath);
  snapshot.requestRotation();
  const write = h.write();
  h.operation.admitTermination();
  h.operation.releaseTermination();
  pending[0].resolve(Buffer.from('v11late-rotation'));
  pending[1].resolve(Buffer.from('v11late-write'));
  await assert.rejects(write, { code: 'storage_cancelled' });
  assert.equal(h.readRecord(), 'v11original');
});

test('failed replacement preserves the old token, credential generation and directory contents', async (t) => {
  const h = createHarness(t, { fsOverrides: {
    renameSync() { throw new Error('rename blocked'); },
  } });
  h.seed();
  const snapshot = await h.readEncryptedTokenFile(h.tokenPath);
  await assert.rejects(h.write(), { code: 'write_failed' });
  snapshot.assertCurrent();
  assert.equal(h.readRecord(), 'v11original');
  assert.deepEqual(fs.readdirSync(path.dirname(h.tokenPath)), ['token.json']);
});

test('setup gates recovery on missing or known invalid state and never probes Google for unavailable storage', async (t) => {
  let failDecrypt = true;
  const h = createHarness(t, { safeStorage: {
    async decryptStringAsync() {
      if (failDecrypt) throw new Error('opaque OS key error');
      return { result: plaintext, shouldReEncrypt: false };
    },
  } });
  const { validateGoogleDriveOcrSetup } = loadModule('ocr_google_drive_setup_validation', {
    './ocr_google_drive_token_storage': h,
    './ocr_google_drive_operation': h.operation,
  });
  const credentialsPath = path.join(path.dirname(h.tokenPath), 'credentials.json');
  const options = {
    credentialsPath,
    tokenPath: h.tokenPath,
    apiProbe: async () => assert.fail('Google probe must not run for unreadable storage'),
  };
  const validate = () => validateGoogleDriveOcrSetup(options);
  assert.equal((await validate()).error.code, 'credentials_missing');
  fs.writeFileSync(credentialsPath, JSON.stringify({ installed: {
    client_id: 'synthetic-id', client_secret: 'synthetic-secret', redirect_uris: ['http://127.0.0.1'],
  } }));
  assert.equal((await validate()).error.code, 'ocr_activation_required');
  fs.writeFileSync(h.tokenPath, '{');
  assert.equal((await validate()).error.code, 'ocr_token_state_invalid');

  h.seed();
  const unavailable = await validate();
  assert.equal(unavailable.error.code, 'platform_runtime_failed');
  assert.equal(unavailable.error.detailsSafeForLogs.tokenReadCode, 'decryption_unavailable');
  assert.equal(h.readRecord(), 'v11original');
  failDecrypt = false;
  assert.equal((await validateGoogleDriveOcrSetup({ ...options, probeApiPath: false })).state, 'ready');
});
