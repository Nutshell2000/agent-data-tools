import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, unlink, rmdir, lstat, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, relative } from 'node:path';
import { checkRepository, deployProduction, runCommand, runCommandWithInput, retainAssetConfig } from './deploy-production.mjs';

const version = 'dcee04aa-e0fc-402e-ae76-fa5af36188cc';
const head = 'a'.repeat(40);
const uploadedVersion = '11111111-1111-4111-8111-111111111111';
const stagedVersion = '22222222-2222-4222-8222-222222222222';
function commands({ dirty = false, stale = false, ci = true, changed = false, secretPresent = true, changedAfterUpload = false, mismatchStaged = false, mismatchCode = false, mismatchConfig = false, mismatchBinding = false } = {}) {
  const calls = [];
  let currentVersion = changed ? '0'.repeat(36) : version;
  let uploadDone = false;
  let sourceTag;
  let secretTag;
  const run = async (binary, args) => {
    calls.push([binary, ...args]);
    if (binary === 'git') {
      if (args[0] === 'status') return dirty ? ' M src/index.ts\n' : '';
      if (args[0] === 'merge-base' && stale) throw new Error('not an ancestor');
      return args[0] === 'rev-parse' ? head : '';
    }
    if (binary === 'gh') return JSON.stringify([{ headSha: head, status: 'completed', conclusion: ci ? 'success' : 'failure' }]);
    if (args[1] === 'deployments') return JSON.stringify([{ created_on: '2026-10-18T11:00:00Z', versions: [{ version_id: changedAfterUpload && uploadDone ? '0'.repeat(36) : currentVersion, percentage: 100 }] }]);
    if (args[1] === 'versions' && args[2] === 'secret' && args[3] === 'list') return secretPresent ? 'Secret Name: CREDIT_RECONCILIATION_TOKEN' : '';
    if (args[1] === 'versions' && args[2] === 'upload') {
      uploadDone = true;
      sourceTag = args[args.indexOf('--tag') + 1];
      return `Worker Version ID: ${uploadedVersion}`;
    }
    if (args[1] === 'versions' && args[2] === 'view') {
      const targetVersion = args[3];
      const staged = targetVersion === stagedVersion;
      return JSON.stringify({
        id: targetVersion,
        annotations: { 'workers/tag': staged ? (mismatchStaged ? 'wrong-tag' : secretTag) : sourceTag },
        resources: {
          script: { etag: staged && mismatchCode ? 'different-code' : 'source-code' },
          script_runtime: { compatibility_date: staged && mismatchConfig ? '2026-01-01' : '2026-09-01' },
          bindings: [
            { name: 'EXISTING', type: 'plain_text', text: staged && mismatchBinding ? 'different-value' : 'value' },
            ...(staged ? [{ name: 'CREDIT_RECONCILIATION_TOKEN', type: 'secret_text' }] : []),
          ],
        },
      });
    }
    if (args[1] === 'versions' && args[2] === 'deploy') {
      currentVersion = args[args.indexOf('--version-id') + 1];
      return 'activated';
    }
    if (args[1] === 'deploy') return 'uploaded fixture';
    throw new Error('Unexpected command');
  };
  return {
    run,
    calls,
    deployments: () => calls.filter(c => c[2] === 'deploy').length,
    activations: () => calls.filter(c => c[2] === 'versions' && c[3] === 'deploy').length,
    stagedVersion,
    setSecretTag: (tag) => { secretTag = tag; },
  };
}

test('production guard never deploys dirty, stale, untested or concurrently replaced source', async () => {
  for (const condition of [{ dirty: true }, { stale: true }, { ci: false }, { changed: true }]) {
    const fixture = commands(condition);
    await assert.rejects(deployProduction(['--expected-version', version], fixture.run));
    assert.equal(fixture.deployments(), 0);
  }
});

test('check-only is non-deploying, while a validated invocation deploys once', async () => {
  const fixture = commands();
  assert.equal((await deployProduction(['--expected-version', version, '--check-only'], fixture.run)).deployed, false);
  assert.equal(fixture.deployments(), 0);
  await deployProduction(['--expected-version', version], fixture.run);
  assert.equal(fixture.deployments(), 1);
  await assert.rejects(deployProduction(['--expected-version', version, '--force'], fixture.run));
  assert.equal(fixture.deployments(), 1);
});

test('check-only reports that first-release secret provisioning is still required', async () => {
  const fixture = commands({ secretPresent: false });
  let tokenRequested = false;
  const result = await deployProduction(['--expected-version', version, '--check-only'], fixture.run, {
    getReconciliationToken: async () => { tokenRequested = true; return 'A'.repeat(43); },
  });
  assert.equal(result.reconciliationSecret, 'will-be-provisioned');
  assert.equal(tokenRequested, false);
  assert.equal(fixture.activations(), 0);
});

test('actual Git status rejects an uncommitted file before any fetch or deployment', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'x402-production-guard-'));
  try {
    await runCommand('git', ['init', '--quiet'], cwd);
    await writeFile(join(cwd, 'uncommitted.txt'), 'preserve this work');
    const calls = [];
    await assert.rejects(checkRepository(async (binary, args) => {
      calls.push(args[0]); return runCommand(binary, args, cwd);
    }), /Uncommitted files/);
    assert.deepEqual(calls, ['status']);
  } finally {
    await unlink(join(cwd, 'uncommitted.txt'));
    const gitDirectory = resolve(cwd, '.git');
    assert.equal(relative(cwd, gitDirectory), '.git');
    const metadata = await lstat(gitDirectory);
    assert.ok(metadata.isDirectory() && !metadata.isSymbolicLink());
    await rm(gitDirectory, { recursive: true });
    await rmdir(cwd);
  }
});

test('a code-only release retains the deployed assets and every existing unsafe setting', () => {
  const raw = { assets: { binding: 'ASSETS', directory: 'public' }, unsafe: { metadata: { example: true } } };
  const config = retainAssetConfig(raw);
  assert.equal(config.assets, undefined);
  assert.deepEqual(config.unsafe, { bindings: [{ name: 'ASSETS', type: 'inherit' }], metadata: { example: true, keep_assets: true } });
  assert.equal(raw.assets.binding, 'ASSETS');
});

test('secret stdin failures never expose child output', async () => {
  const token = 'A'.repeat(43);
  const input = Buffer.from(token);
  await assert.rejects(
    runCommandWithInput(process.execPath, ['-e', 'process.stdin.once("data", value => { process.stdout.write(value); process.exit(1); })'], input),
    (error) => error.message.includes('Production command failed') && !error.message.includes(token),
  );
});

test('first release activates only the uploaded source version with its staged reconciliation secret', async () => {
  const fixture = commands({ secretPresent: false });
  const token = 'A'.repeat(43);
  let secretInput;
  let secretBytes;
  let secretArgs;
  const result = await deployProduction(['--expected-version', version, '--keep-assets'], fixture.run, {
    getReconciliationToken: async () => token,
    runWithInput: async (_binary, args, input) => {
      secretArgs = args;
      secretInput = input;
      secretBytes = Buffer.from(input);
      assert.deepEqual(args.slice(1, 4), ['versions', 'secret', 'put']);
      assert.equal(args[4], 'CREDIT_RECONCILIATION_TOKEN');
      fixture.setSecretTag(args[args.indexOf('--tag') + 1]);
      return `Created version ${stagedVersion} with secret CREDIT_RECONCILIATION_TOKEN ${token}`;
    },
  });
  assert.equal(result.mode, 'versioned-deploy');
  assert.equal(result.deployedVersion, stagedVersion);
  assert.equal(result.output.includes(token), false);
  assert.equal(secretBytes.toString('utf8'), token);
  const upload = fixture.calls.find(c => c[2] === 'versions' && c[3] === 'upload');
  const configPath = upload[upload.indexOf('--config') + 1];
  assert.ok(configPath, 'the version upload uses the asset-retaining config');
  // The secret-bearing version must be built from that same config: reading wrangler.jsonc directly brings the assets
  // directory (and not_found_handling), so the staged version could never match the guarded source.
  assert.equal(secretArgs[secretArgs.indexOf('--config') + 1], configPath,
    'the secret put uses the same asset-retaining config as the source upload');
  await assert.rejects(access(configPath), { code: 'ENOENT' });
  assert.equal(fixture.activations(), 1);
  const activation = fixture.calls.find(c => c[2] === 'versions' && c[3] === 'deploy');
  assert.equal(activation[activation.indexOf('--version-id') + 1], stagedVersion);
  assert.ok(activation.includes('--percentage'));
  assert.ok(secretInput.every(byte => byte === 0));
});

test('first release refuses to provision a secret if production changes after upload', async () => {
  const fixture = commands({ secretPresent: false, changedAfterUpload: true });
  let secretPut = false;
  await assert.rejects(deployProduction(['--expected-version', version], fixture.run, {
    getReconciliationToken: async () => 'A'.repeat(43),
    runWithInput: async () => { secretPut = true; return ''; },
  }), /Production changed or has a split deployment/);
  assert.equal(secretPut, false);
  assert.equal(fixture.activations(), 0);
});

test('first release does not activate a staged version that fails source/secret verification', async () => {
  for (const mismatch of [{ mismatchStaged: true }, { mismatchCode: true }, { mismatchConfig: true }, { mismatchBinding: true }]) {
    const fixture = commands({ secretPresent: false, ...mismatch });
    await assert.rejects(deployProduction(['--expected-version', version], fixture.run, {
      getReconciliationToken: async () => 'A'.repeat(43),
      runWithInput: async (_binary, args) => {
        fixture.setSecretTag(args[args.indexOf('--tag') + 1]);
        return `Created version ${stagedVersion} with secret CREDIT_RECONCILIATION_TOKEN`;
      },
    }), /did not match the guarded source and required secret/);
    assert.equal(fixture.activations(), 0);
  }
});
