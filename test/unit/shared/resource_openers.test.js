'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('resource opening preserves providers and distinguishes bridge outcomes', async () => {
  const diagnostics = [];
  const window = { getLogger: () => ({
    warn: (...args) => diagnostics.push(args),
    error: (...args) => diagnostics.push(args),
  }) };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../../public/js/resource_openers.js'), 'utf8'), { window });
  const openers = window.ResourceOpeners;
  const provider = {
    openExternalUrl(url) { assert.equal(this, provider); assert.equal(url, 'https://example.com/'); return { ok: true }; },
    openAppDoc(key) { assert.equal(this, provider); assert.equal(key, 'privacy-policy'); return { ok: false, reason: 'not_found' }; },
  };
  const success = await openers.openExternalUrl(provider, 'https://example.com/');
  assert.equal(success.ok, true);
  const missing = await openers.openAppDoc(provider, 'privacy-policy');
  assert.equal(missing.ok, false);
  assert.equal(missing.notificationKey, 'renderer.info.appdoc.missing');
  for (const [api, key] of [
    [{}, 'renderer.info.external.error'],
    [{ openExternalUrl: () => ({ ok: false, reason: 'blocked' }) }, 'renderer.info.external.blocked'],
    [{ openExternalUrl: () => ({ ok: 'true' }) }, 'renderer.info.external.error'],
    [{ openExternalUrl: () => { throw new Error('sync'); } }, 'renderer.info.external.error'],
    [{ openExternalUrl: () => Promise.reject(new Error('async')) }, 'renderer.info.external.error'],
  ]) {
    const outcome = await openers.openExternalUrl(api, 'https://example.com/');
    assert.equal(outcome.ok, false);
    assert.equal(outcome.notificationKey, key);
  }
  assert.equal(diagnostics.length, 6);
});
