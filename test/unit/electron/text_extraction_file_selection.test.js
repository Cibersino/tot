'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const { createController } = require('../../../electron/text_extraction_platform/text_extraction_file_selection');

function createHarness() {
  const contents = new EventEmitter();
  contents.mainFrame = {};
  const win = { webContents: contents, isDestroyed: () => false };
  const event = { sender: contents, senderFrame: contents.mainFrame };
  const selection = createController({ getMainWindow: () => win });
  const handlers = new Map();
  selection.attachWindow(win);
  selection.registerIpc({ handle: (channel, handler) => handlers.set(channel, handler) });
  return {
    contents,
    event,
    selection,
    claim: (paths) => handlers.get('text-extraction-claim-drop')(event, paths),
    release: (id) => handlers.get('text-extraction-release-selection')(event, id),
  };
}

test('a selection supplies only its own paths across repeated requests and revokes them on release', () => {
  const { selection, event, claim, release } = createHarness();
  const paths = [path.resolve('source-one.txt'), path.resolve('source-two.pdf')];
  const claimed = claim(paths);
  assert.equal(claimed.ok, true);
  assert.deepEqual(claimed.filePaths, paths);

  const request = { selectionId: claimed.selectionId, filePath: paths[1] };
  assert.equal(selection.resolveFile(event, request).filePath, paths[1]);
  assert.equal(selection.resolveFile(event, request).filePath, paths[1]);
  assert.equal(selection.resolveFile(event, { ...request, filePath: path.resolve('other.txt') }).code, 'INVALID_SELECTION');
  assert.equal(selection.resolveFile({ ...event, senderFrame: {} }, request).code, 'UNAUTHORIZED');

  release(claimed.selectionId);
  const next = claim(paths);
  assert.equal(next.ok, true);
  assert.notEqual(next.selectionId, claimed.selectionId);
  release(claimed.selectionId);
  assert.equal(selection.resolveFile(event, request).code, 'INVALID_SELECTION');
  assert.equal(selection.resolveFile(event, { ...request, selectionId: next.selectionId }).ok, true);
});

test('a fresh acquisition supersedes an unreleased selection and serializes the picker', () => {
  const { selection, event, claim, release } = createHarness();
  const firstPath = path.resolve('first.txt');
  const nextPath = path.resolve('next.txt');
  const first = claim([firstPath]);
  const picker = selection.begin(event);
  assert.equal(picker.ok, true);
  assert.equal(claim([nextPath]).code, 'SELECTION_ACTIVE');
  assert.equal(selection.resolveFile(event, { selectionId: first.selectionId, filePath: firstPath }).code, 'INVALID_SELECTION');

  const next = selection.accept(event, picker.selectionId, [nextPath]);
  assert.equal(next.ok, true);
  release(first.selectionId);
  assert.equal(selection.resolveFile(event, { selectionId: next.selectionId, filePath: nextPath }).ok, true);
  assert.equal(claim([firstPath]).ok, true);
});

test('navigation and renderer loss revoke selection and a pending picker result', () => {
  const { contents, event, selection, claim } = createHarness();
  const filePath = path.resolve('source.txt');
  const picker = selection.begin(event);
  assert.equal(picker.ok, true);
  contents.emit('did-navigate');
  assert.equal(selection.accept(event, picker.selectionId, [filePath]).code, 'INVALID_SELECTION');

  const drop = claim([filePath]);
  assert.equal(drop.ok, true);
  contents.emit('render-process-gone');
  assert.equal(selection.resolveFile(event, { selectionId: drop.selectionId, filePath }).code, 'INVALID_SELECTION');
  assert.equal(claim([filePath]).ok, true);
});
