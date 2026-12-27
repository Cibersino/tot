'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const verifier = fs.readFileSync(path.join(__dirname, '../../../tools/verify_electron_distribution.js'), 'utf8');
const version = '45.8.2';

function createInstallation(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tot-electron-verifier-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const tools = path.join(directory, 'tools');
  const pkg = path.join(directory, 'node_modules', 'electron');
  const dist = path.join(pkg, 'dist');
  const executable = path.join(dist, 'Electron distribution.exe');
  fs.mkdirSync(dist, { recursive: true });
  fs.mkdirSync(tools);
  fs.writeFileSync(path.join(directory, 'package-lock.json'), JSON.stringify({
    packages: { 'node_modules/electron': { version } },
  }));
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ version }));
  fs.writeFileSync(path.join(pkg, 'path.txt'), path.basename(executable));
  fs.writeFileSync(path.join(dist, 'version'), version);
  fs.writeFileSync(executable, 'Not a runnable binary', { mode: 0o755 });

  function verify(runExecutable, platform = process.platform) {
    const filename = path.join(tools, 'verify_electron_distribution.js');
    const requireFixture = createRequire(filename);
    const env = { electron_run_as_node: '1', TOT_VERIFIER_FIXTURE: 'retained' };
    const host = { env, platform };
    const messages = [];
    const errors = [];
    const run = t.mock.fn(runExecutable);
    runInNewContext(verifier, {
      __dirname: tools,
      require: (name) => name === 'node:child_process' ? { spawnSync: run } : requireFixture(name),
      process: host,
      console: {
        log: (...args) => messages.push(args.join(' ')),
        error: (...args) => errors.push(args.join(' ')),
      },
    }, { filename });
    return { env, messages, errors, run, exitCode: host.exitCode };
  }

  return { pkg, executable: fs.realpathSync(executable), verify };
}

test('verifier runs the local binary in Electron mode and accepts its locked version', (t) => {
  const { executable, verify } = createInstallation(t);
  const result = verify(() => ({ status: 0, stdout: `v${version}\r\n` }));

  assert.equal(result.exitCode, undefined);
  assert.deepEqual(result.messages, [`Verified Electron ${version} at ${executable}`]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.run.mock.callCount(), 1);
  const [file, args, options] = result.run.mock.calls[0].arguments;
  assert.equal(file, executable);
  assert.deepEqual(Array.from(args), ['--version']);
  assert.equal(Object.keys(options.env).some((key) => key.toUpperCase() === 'ELECTRON_RUN_AS_NODE'), false);
  assert.equal(options.env.TOT_VERIFIER_FIXTURE, 'retained');
  assert.equal(result.env.electron_run_as_node, '1');
  assert.ok(!options.shell);
});

test('verifier rejects an incomplete distribution before attempting execution', (t) => {
  const { executable, verify } = createInstallation(t);
  fs.unlinkSync(executable);

  const result = verify();
  assert.equal(result.exitCode, 1);
  assert.match(result.errors[0], /ENOENT/);
  assert.equal(result.run.mock.callCount(), 0);
});

test('verifier rejects an executable outside the local distribution', (t) => {
  const { pkg, verify } = createInstallation(t);
  fs.writeFileSync(path.join(pkg, 'outside.exe'), '');
  fs.writeFileSync(path.join(pkg, 'path.txt'), '../outside.exe');

  const result = verify();
  assert.equal(result.exitCode, 1);
  assert.match(result.errors[0], /inside its local distribution/);
  assert.equal(result.run.mock.callCount(), 0);
});

test('verifier rejects a file that the operating system cannot execute', (t) => {
  const { verify } = createInstallation(t);
  const result = verify(spawnSync);

  assert.equal(result.exitCode, 1);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(result.messages, []);
});

test('verifier requires clean termination even when the binary reports the locked version', (t) => {
  const { verify } = createInstallation(t);
  for (const outcome of [{ status: 2 }, { status: null, signal: 'SIGTERM' }]) {
    const result = verify(() => ({ ...outcome, stdout: `v${version}` }));
    assert.equal(result.exitCode, 1);
    assert.match(result.errors[0], /Electron --version failed/);
    assert.deepEqual(result.messages, []);
  }
});

test('verifier gives cold Linux launches more time and still rejects timeouts', (t) => {
  const { verify } = createInstallation(t);
  for (const [platform, seconds] of [['linux', 90], ['win32', 10], ['darwin', 10]]) {
    const result = verify(() => ({
      error: Object.assign(new Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' }),
      stdout: `v${version}`,
    }), platform);
    assert.equal(result.run.mock.calls[0].arguments[2].timeout, seconds * 1000);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.errors, [`Electron distribution verification failed: Electron --version timed out after ${seconds} seconds.`]);
    assert.deepEqual(result.messages, []);
  }
});

test('verifier rejects a version mismatch despite successful termination', (t) => {
  const { verify } = createInstallation(t);
  const result = verify(() => ({ status: 0, stdout: 'v39.8.6\n' }));

  assert.equal(result.exitCode, 1);
  assert.match(result.errors[0], /Expected Electron to report v45\.8\.2, got "v39\.8\.6"/);
  assert.deepEqual(result.messages, []);
});
