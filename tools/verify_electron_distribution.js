'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

try {
  const packageDir = path.join(__dirname, '..', 'node_modules', 'electron');
  const { version } = require(path.join(packageDir, 'package.json'));
  const lockedVersion = require('../package-lock.json').packages['node_modules/electron'].version;
  if (version !== lockedVersion) {
    throw new Error(`Expected locked Electron ${lockedVersion}, found installed package ${version}.`);
  }

  const distributionDir = path.join(fs.realpathSync(packageDir), 'dist');
  const executableName = fs.readFileSync(path.join(packageDir, 'path.txt'), 'utf8').trim();
  const executablePath = fs.realpathSync(path.resolve(distributionDir, executableName));
  const relativePath = path.relative(distributionDir, executablePath);
  if (!relativePath || path.isAbsolute(relativePath) || relativePath.split(path.sep)[0] === '..') {
    throw new Error('The Electron executable path must be inside its local distribution.');
  }

  const installedVersion = fs.readFileSync(path.join(distributionDir, 'version'), 'utf8').trim().replace(/^v/, '');
  if (installedVersion !== version) {
    throw new Error(`Expected Electron ${version}, found distribution version ${installedVersion}.`);
  }
  if (!fs.statSync(executablePath).isFile()) {
    throw new Error(`Electron executable is not a file: ${executablePath}`);
  }
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === 'ELECTRON_RUN_AS_NODE') delete env[key];
  }
  // The first Linux launch can take tens of seconds after extraction on WSL.
  const timeoutMs = process.platform === 'linux' ? 90000 : 10000;
  const reported = spawnSync(executablePath, ['--version'], {
    env,
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
  });
  if (reported.error?.code === 'ETIMEDOUT') {
    throw new Error(`Electron --version timed out after ${timeoutMs / 1000} seconds.`);
  }
  if (reported.error) throw reported.error;
  if (reported.status !== 0) {
    throw new Error(`Electron --version failed (${reported.signal || `exit ${reported.status}`}).`);
  }
  const reportedVersion = reported.stdout.trim();
  if (reportedVersion !== `v${lockedVersion}`) {
    throw new Error(`Expected Electron to report v${lockedVersion}, got ${JSON.stringify(reportedVersion)}.`);
  }
  console.log(`Verified Electron ${version} at ${executablePath}`);
} catch (error) {
  console.error('Electron distribution verification failed:', error.message);
  process.exitCode = 1;
}
