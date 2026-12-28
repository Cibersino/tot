'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { createTestTempDir } = require('../../helpers/test_temp_paths');

const mainDirectory = path.resolve(__dirname, '../../../electron/text_extraction_platform');
const rendererDirectory = path.resolve(__dirname, '../../../public/js');
const selectablePdf = path.resolve(__dirname, '../../fixtures/pdf/selectable_text_fixture_12_pages.pdf');
const log = { debug() {}, info() {}, warn() {}, warnOnce() {}, error() {} };

function loadMain(name, overrides) {
  const filename = path.join(mainDirectory, `${name}.js`);
  const requireFromModule = createRequire(filename);
  const module = { exports: {} };
  const evaluate = vm.runInThisContext(
    `(function(require, module) { ${fs.readFileSync(filename, 'utf8')}\n})`, { filename }
  );
  evaluate((id) => Object.hasOwn(overrides, id) ? overrides[id] : requireFromModule(id), module);
  return module.exports;
}

function createFixture(t, oauthResponse) {
  const dir = createTestTempDir('ocr-refresh-recovery');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const appAssets = path.join(dir, 'app-assets');
  fs.mkdirSync(appAssets);
  const paths = { tokenPath: path.join(dir, 'token.json'), credentialsPath: path.join(appAssets, 'credentials.json') };
  const envelope = JSON.stringify({ enc: Buffer.from('v11synthetic').toString('base64') });
  fs.writeFileSync(paths.tokenPath, envelope);
  fs.writeFileSync(paths.credentialsPath, JSON.stringify({
    installed: { client_id: 'synthetic-client', client_secret: 'synthetic-secret', redirect_uris: ['http://127.0.0.1'] },
  }));
  const image = path.join(dir, 'scan.png');
  const native = path.join(dir, 'notes.txt');
  fs.writeFileSync(image, 'synthetic image for preparation only');
  fs.writeFileSync(native, 'synthetic selectable text');

  const browser = { BrowserWindow: { fromWebContents: (sender) => sender.window } };
  const diagnostics = [];
  const quietLog = {
    '../log': { get: () => ({
      ...log,
      warn: (...args) => diagnostics.push(args),
      warnOnce: (...args) => diagnostics.push(args),
      error: (...args) => diagnostics.push(args),
    }) },
  };
  const offline = { ...quietLog, electron: browser };
  const oauthOwner = require(path.join(mainDirectory, 'ocr_google_drive_oauth_client.js'));
  const requests = [];
  const oauthClient = {
    ...oauthOwner,
    buildGoogleOAuthClient(...args) {
      const client = oauthOwner.buildGoogleOAuthClient(...args);
      client.transporter.defaults.adapter = async (config) => {
        requests.push({ method: config.method, endpoint: config.url.origin + config.url.pathname });
        const response = new Response(JSON.stringify(oauthResponse), {
          status: 400, statusText: 'Bad Request', headers: { 'Content-Type': 'application/json' },
        });
        return Object.assign(response, { config, data: await response.json() });
      };
      return client;
    },
  };
  const tokenStorage = loadMain('ocr_google_drive_token_storage', {
    ...quietLog,
    electron: { safeStorage: {
      async decryptStringAsync() {
        return { result: JSON.stringify({ refresh_token: 'synthetic-refresh-token' }), shouldReEncrypt: false };
      },
    } },
  });
  const googleDependencies = {
    ...offline,
    './ocr_google_drive_credentials_file': loadMain('ocr_google_drive_credentials_file', quietLog),
    './ocr_google_drive_token_storage': tokenStorage,
    './ocr_google_drive_oauth_client': oauthClient,
  };
  const setup = loadMain('ocr_google_drive_setup_validation', googleDependencies);
  const core = loadMain('text_extraction_prepare_execute_core', {
    ...offline, './ocr_google_drive_setup_validation': setup,
  });
  const route = loadMain('ocr_google_drive_route', googleDependencies);
  const handlers = new Map();
  const ipcMain = { handle: (name, handler) => handlers.set(name, handler) };
  const mainWin = { isDestroyed: () => false };
  mainWin.webContents = { window: mainWin, mainFrame: {} };
  const selection = require(path.join(mainDirectory, 'text_extraction_file_selection.js'))
    .createController({ getMainWindow: () => mainWin });
  selection.registerIpc(ipcMain);

  loadMain('text_extraction_prepare_ipc', {
    ...offline, './text_extraction_prepare_execute_core': core,
  }).registerIpc(ipcMain, { selection, paths });
  loadMain('text_extraction_pdf_inspect_ipc', {
    ...offline, './text_extraction_prepare_execute_core': core,
  }).registerIpc(ipcMain, { selection });
  let launches = 0;
  loadMain('text_extraction_ocr_activation_ipc', {
    ...googleDependencies, './ocr_google_drive_setup_validation': setup,
  }).registerIpc(ipcMain, {
    getWindows: () => ({ mainWin }),
    ...paths,
    async launchSecureGoogleOAuth() { launches += 1; throw new Error('Unexpected browser launch'); },
  });
  const event = { sender: mainWin.webContents, senderFrame: mainWin.webContents.mainFrame };
  const invoke = (name, payload) => handlers.get(name)(event, payload);

  let disclosures = 0;
  let executionAttempts = 0;
  const alerts = [];
  const toasts = [];
  const errors = [];
  const startExecution = async () => { executionAttempts += 1; return { ok: false }; };
  let pendingDrop;
  const methods = {
    checkTextExtractionPreconditions: async () => ({ ok: true, canStart: true }),
    claimTextExtractionDrop: () => {
      const filePaths = pendingDrop;
      pendingDrop = null;
      return invoke('text-extraction-claim-drop', filePaths);
    },
    releaseTextExtractionSelection: (id) => invoke('text-extraction-release-selection', id),
    inspectTextExtractionSelectedFile: (payload) => invoke('text-extraction-inspect-selected-file', payload),
    prepareTextExtractionSelectedFile: (payload) => invoke('text-extraction-prepare-selected-file', payload),
    checkTextExtractionOcrAvailability: () => invoke('text-extraction-check-ocr-availability'),
    prepareTextExtractionOcrActivation: () => invoke('text-extraction-prepare-ocr-activation'),
    launchTextExtractionOcrActivation: (payload) => invoke('text-extraction-launch-ocr-activation', payload),
    executePreparedTextExtraction: startExecution,
    enterTextExtractionProcessingSession: startExecution,
  };
  const window = {
    getLogger: () => ({ ...log, error: (...args) => errors.push(args) }),
    RendererI18n: { tRenderer: (key) => key, msgRenderer: (key) => key },
    Notify: {
      alert: (key) => alerts.push(key),
      toast: (key) => toasts.push(key),
      async promptTextExtractionOcrActivationDisclosure() { disclosures += 1; return false; },
      async promptTextExtractionPdfOptions() { return { pdfPageSelection: { mode: 'all' } }; },
      async promptTextExtractionRouteChoice() { return 'ocr'; },
    },
  };
  window.window = window;
  const context = vm.createContext(window);
  for (const name of [
    'constants', 'lib/snapshot_tag_catalog', 'text_extraction_pdf_page_selection_ui_model',
    'text_extraction_ocr_connection_flow', 'text_extraction_ocr_activation_recovery',
    'text_extraction_batch_flow', 'text_extraction_entry',
  ]) {
    const filename = path.join(rendererDirectory, `${name}.js`);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  const { TextExtractionEntry: entry, TextExtractionBatchFlow: batch,
    TextExtractionOcrConnectionFlow: connection, TextExtractionOcrActivationRecovery: recovery } = window;
  const getOptionalElectronMethod = (name) => methods[name] || null;
  const lifecycle = {
    isTerminationAttempt: entry.isTerminationAttempt,
    isTerminationAdmitted: entry.isTerminationAdmitted,
  };
  const requestPreparedImport = async ({ prepareTextExtractionSelectedFile, preparationRequest }) => ({
    attemptId: 1,
    preparation: await prepareTextExtractionSelectedFile(preparationRequest),
  });
  const shared = {
    getOptionalElectronMethod, requestPreparedImport,
    guardUserAction: () => true, hasBlockingModalOpen: () => false, getOcrLanguage: () => 'en',
  };
  connection.configure({ getOptionalElectronMethod, ...lifecycle });
  recovery.configure({ ocrConnectionFlow: connection, ...lifecycle });
  batch.configure({ ...shared, ...lifecycle, isCurrentTextExtractionOperation: entry.isCurrentOperation, ocrActivationRecovery: recovery });
  entry.configure({
    ...shared,
    textExtractionBatchFlow: batch,
    isLatestTextExtractionPrepareAttempt: () => true,
    textExtractionStatusUi: {
      applyProcessingModeState() {}, endAbortFinalization() {}, clearPendingExecutionContext() {},
      getFinalElapsedValueText() {}, isAbortFinalizationActive: () => false, setPendingExecutionContext() {},
    },
    maybeRecoverTextExtractionOcrSetupAndRetry: ({ preparation, routePreference, ...request }) => recovery.recoverAfterSetupFailure({
      preparation, routePreference, retryPrepare: () => requestPreparedImport(request),
    }),
  });
  return {
    window, methods, image, native, route, paths, requests, errors, alerts, toasts, diagnostics,
    dropFiles(filePaths) {
      pendingDrop = filePaths;
      return entry.startFromDrop();
    },
    async prepareFile(filePath) {
      const selected = invoke('text-extraction-claim-drop', [filePath]);
      assert.equal(selected.ok, true);
      try {
        return await methods.prepareTextExtractionSelectedFile({ selectionId: selected.selectionId, filePath });
      } finally {
        await methods.releaseTextExtractionSelection(selected.selectionId);
      }
    },
    counts: () => ({ disclosures, launches, executionAttempts }),
    assertSavedTokenUnchanged: () => assert.equal(fs.readFileSync(paths.tokenPath, 'utf8'), envelope),
  };
}

function validateFromPlanner(controller) {
  return controller.validateStart(() => true, {
    runOcrRecovery: (work) => work(() => true),
    onPlanRefreshed() { assert.fail('Rejected sign-in cannot refresh the plan'); },
  });
}

test('a rejected Google refresh offers single-file and batch recovery with the saved token intact', async (t) => {
  const h = createFixture(t, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
  const preparation = await h.prepareFile(h.image);
  assert.equal(preparation.prepareFailed, true);
  assert.equal(preparation.error.code, 'auth_failed');
  assert.equal(preparation.error.detailsSafeForLogs.statusCode, 400);
  assert.equal(preparation.error.detailsSafeForLogs.reasonCode, 'invalid_grant');
  assert.equal(preparation.error.detailsSafeForLogs.issueSubtype, 'refresh_token_rejected');
  assert.equal((await h.methods.checkTextExtractionOcrAvailability()).code, 'auth_failed');

  await h.dropFiles([h.image]);
  assert.equal(h.counts().disclosures, 1);
  await h.dropFiles([selectablePdf]);
  assert.equal(h.counts().disclosures, 2);

  h.window.Notify.promptTextExtractionBatchPlan = async ({ controller }) => {
    const plan = controller.getViewModel();
    assert.equal(plan.startDisabled, false);
    controller.applyAction({ type: 'rename_unit', unitKey: plan.units[0].unitKey, name: 'Planned scan' });
    const before = JSON.stringify(controller.getFinalState());
    assert.equal(h.counts().disclosures, 2);
    assert.equal(await validateFromPlanner(controller), false);
    assert.equal(h.counts().disclosures, 3);
    assert.equal(JSON.stringify(controller.getFinalState()), before);
    return null;
  };
  await h.dropFiles([h.image, h.native]);

  const execution = await h.route.runGoogleDriveOcrRoute({ ...h.paths, filePath: selectablePdf, isAborted: () => false });
  assert.equal(execution.error.code, 'auth_failed');
  assert.equal(execution.error.detailsSafeForLogs.reasonCode, 'invalid_grant');
  assert.deepEqual(h.counts(), { disclosures: 3, launches: 0, executionAttempts: 0 });
  assert.deepEqual(h.alerts, []);
  assert.deepEqual(h.errors, []);
  assert.ok(h.requests.length > 0);
  assert.ok(h.requests.every(({ method, endpoint }) => method === 'POST' && endpoint === 'https://oauth2.googleapis.com/token'));
  h.assertSavedTokenUnchanged();
});

test('malformed bundled client configuration reports only fixed codes and leaves native extraction available', async (t) => {
  const h = createFixture(t);
  const marker = 'FIXTURE';
  fs.writeFileSync(h.paths.credentialsPath, `{"fixture":${marker}}`);

  const readiness = await h.methods.prepareTextExtractionOcrActivation();
  const launch = await h.methods.launchTextExtractionOcrActivation({});
  const availability = await h.methods.checkTextExtractionOcrAvailability();
  const preparation = await h.prepareFile(h.image);
  const execution = await h.route.runGoogleDriveOcrRoute({ ...h.paths, filePath: h.image });

  assert.equal(readiness.code, 'credentials_invalid');
  assert.equal(readiness.alertKey, 'renderer.text_extraction.alerts.ocr.setup_invalid_credentials');
  assert.equal(readiness.detailsSafeForLogs.credentialsReadCode, 'invalid_json');
  assert.equal(launch.code, 'credentials_invalid');
  assert.equal(availability.code, 'credentials_invalid');
  assert.equal(preparation.error.code, 'credentials_invalid');
  assert.equal(execution.error.code, 'credentials_invalid');
  assert.ok(h.diagnostics.some(([key, , details]) =>
    key === 'ocrGoogleDriveCredentials.invalid_json' && details.code === 'invalid_json'));
  assert.equal(JSON.stringify({ readiness, launch, availability, preparation, execution, diagnostics: h.diagnostics })
    .includes(marker), false);
  assert.equal((await h.prepareFile(h.native)).prepareReady, true);
  assert.equal(h.counts().launches, 0);
  assert.deepEqual(h.requests, []);
  h.assertSavedTokenUnchanged();
});

test('another OAuth HTTP 400 keeps the unavailable outcome in single-file and batch extraction', async (t) => {
  const h = createFixture(t, { error: 'invalid_request', error_description: 'Bad Request' });
  const preparation = await h.prepareFile(h.image);
  assert.equal(preparation.error.code, 'platform_runtime_failed');
  assert.equal(preparation.error.detailsSafeForLogs.issueSubtype, 'http_failure');
  await h.dropFiles([h.image]);

  let planChecked = false;
  h.window.Notify.promptTextExtractionBatchPlan = async ({ controller }) => {
    assert.equal(controller.getViewModel().startDisabled, false);
    assert.equal(await validateFromPlanner(controller), false);
    planChecked = true;
    return null;
  };
  await h.dropFiles([selectablePdf, h.native]);
  assert.equal(planChecked, true);
  assert.deepEqual(h.counts(), { disclosures: 0, launches: 0, executionAttempts: 0 });
  assert.deepEqual(h.alerts, [
    'renderer.text_extraction.alerts.ocr.unavailable',
    'renderer.text_extraction.alerts.ocr.batch_ocr.unavailable',
  ]);
  h.assertSavedTokenUnchanged();
});
