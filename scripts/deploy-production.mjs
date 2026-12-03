import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const execute = promisify(execFile);
// The full app runs as agent-data-tools-core since the quote-front cut-over (19 Nov 2026); agent-data-tools is the front.
const worker = 'agent-data-tools-core';
const wrangler = resolve(root, 'node_modules/wrangler/bin/wrangler.js');
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function runCommand(binary, args, cwd = root) {
  try { return (await execute(binary, args, { cwd, maxBuffer: 2 * 1024 * 1024 })).stdout; }
  catch { throw new Error(`Production command failed: ${binary === 'git' ? 'git' : binary === 'gh' ? 'GitHub checks' : 'Wrangler'}. No automatic retry. Inspect current production state before attempting another deployment.`); }
}

export function runCommandWithInput(binary, args, input, cwd = root) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const output = [];
    let outputBytes = 0;
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      reject(new Error(`Production command failed: ${binary === 'git' ? 'git' : binary === 'gh' ? 'GitHub checks' : 'Wrangler'}. No automatic retry. Inspect current production state before attempting another deployment.`));
    };
    const collect = (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > 2 * 1024 * 1024) {
        child.kill();
        fail();
      } else output.push(chunk);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.once('error', fail);
    child.stdin.once('error', fail);
    child.once('close', (code) => {
      if (settled) return;
      if (code !== 0) return fail();
      settled = true;
      resolve(Buffer.concat(output).toString('utf8'));
    });
    child.stdin.end(input);
  });
}

export async function checkRepository(run = runCommand) {
  if ((await run('git', ['status', '--porcelain'])).trim()) throw new Error('Uncommitted files: preserve them and use a clean production checkout.');
  await run('git', ['fetch', 'origin', 'main']);
  try { await run('git', ['merge-base', '--is-ancestor', 'origin/main', 'HEAD']); }
  catch { throw new Error('Stale source: this checkout does not contain current origin/main. Do not deploy it over production.'); }
  return (await run('git', ['rev-parse', 'HEAD'])).trim();
}

export function checkBaseline(deployments, expected) {
  if (!uuid.test(expected ?? '')) throw new Error('Supply --expected-version with the currently deployed Worker version UUID.');
  const latest = [...deployments].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0];
  if (!latest || latest.versions?.length !== 1 || latest.versions[0].percentage !== 100 || latest.versions[0].version_id !== expected) {
    throw new Error('Production changed or has a split deployment. Inspect and reconcile it before deploying; do not overwrite another deployment.');
  }
}

/** A code-only release reuses Cloudflare's current asset collection, including private paid downloads. */
export function retainAssetConfig(raw) {
  if (!raw.assets?.binding) throw new Error("Expected an existing Workers Assets binding");
  const { assets, ...config } = raw;
  const unsafe = config.unsafe ?? {};
  config.unsafe = { ...unsafe, bindings: [...(unsafe.bindings ?? []), { name: assets.binding, type: "inherit" }],
    metadata: { ...unsafe.metadata, keep_assets: true } };
  return config;
}

const reconciliationSecret = 'CREDIT_RECONCILIATION_TOKEN';
const parseVersionId = (output) => {
  const match = /(?:Worker Version ID:\s*|Created version\s+)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/.exec(output);
  return match?.[1];
};
const stripAnsi = (value) => value.replace(/\u001b\[[0-9;]*m/g, '');
const readDeployments = async (run) => JSON.parse(await run(process.execPath, [wrangler, 'deployments', 'list', '--name', worker, '--json']));

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

function stagedVersionMatches(uploaded, staged, uploadedId, versionId, sourceTag, secretTag) {
  const source = uploaded.resources;
  const target = staged.resources;
  if (uploaded.id !== uploadedId || staged.id !== versionId
    || uploaded.annotations?.['workers/tag'] !== sourceTag || staged.annotations?.['workers/tag'] !== secretTag
    || !source?.script?.etag || source.script.etag !== target?.script?.etag
    || !source.script_runtime || !target.script_runtime
    || !Array.isArray(source.bindings) || !Array.isArray(target.bindings)) return false;
  const introduced = target.bindings.filter(binding => binding.name === reconciliationSecret);
  if (introduced.length !== 1 || introduced[0].type !== 'secret_text' || source.bindings.some(binding => binding.name === reconciliationSecret)) return false;
  const bindings = list => list.filter(binding => binding.name !== reconciliationSecret)
    .map(canonical).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return JSON.stringify(canonical(source.script_runtime)) === JSON.stringify(canonical(target.script_runtime))
    && JSON.stringify(bindings(source.bindings)) === JSON.stringify(bindings(target.bindings));
}

function assertDeployedVersion(deployments, versionId) {
  const latest = [...deployments].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0];
  if (!latest || latest.versions?.length !== 1 || latest.versions[0].percentage !== 100 || latest.versions[0].version_id !== versionId) {
    throw new Error('Production did not confirm the expected single-version deployment. Inspect current production state before attempting another deployment.');
  }
}

async function localReconciliationToken(mode) {
  if (process.platform !== 'win32') throw new Error('A Windows DPAPI-protected operator token store is required for the first production release.');
  const script = resolve(root, 'scripts/reconciliation-token.ps1');
  try {
    return (await execute('pwsh', ['-NoProfile', '-NonInteractive', '-File', script, mode], { cwd: root, maxBuffer: 4096 })).stdout.trim();
  } catch {
    throw new Error('Could not read or create the DPAPI-protected reconciliation token. No production deployment was attempted.');
  }
}

export async function deployProduction(args, run = runCommand, options = {}) {
  const runWithInput = options.runWithInput ?? runCommandWithInput;
  const getToken = options.getReconciliationToken ?? localReconciliationToken;
  const keepAssets = args.includes('--keep-assets');
  if (keepAssets) args = args.filter(arg => arg !== '--keep-assets');
  const expectedAt = args.indexOf('--expected-version');
  const expected = expectedAt >= 0 ? args[expectedAt + 1] : undefined;
  const checkOnly = args.includes('--check-only');
  if (!uuid.test(expected ?? '') || args.length !== (checkOnly ? 3 : 2) || expectedAt !== 0 || (checkOnly && args[2] !== '--check-only')) {
    throw new Error('Usage: npm run deploy:production -- --expected-version <live-version-uuid> [--check-only] [--keep-assets]');
  }
  const head = await checkRepository(run);
  const checks = JSON.parse(await run('gh', ['run', 'list', '--repo', 'Nutshell2000/agent-data-tools', '--commit', head,
    '--workflow', 'mcp-contract.yml', '--limit', '5', '--json', 'headSha,status,conclusion']));
  if (!checks.some(r => r.headSha === head && r.status === 'completed' && r.conclusion === 'success')) {
    throw new Error('No successful clean-install CI run for this exact commit. Wait for its checks before deploying.');
  }
  const deployments = await readDeployments(run);
  checkBaseline(deployments, expected);
  // The first release stages the token on the uploaded version, then activates that exact version.
  // Subsequent code-only deploys retain the already-deployed secret.
  const secretNames = stripAnsi(await run(process.execPath, [wrangler, 'versions', 'secret', 'list', '--name', worker]));
  const needsSecret = !new RegExp(`Secret Name:\\s*${reconciliationSecret}\\b`).test(secretNames);
  if (checkOnly) return {
    ok: true,
    mode: 'check-only',
    head,
    expectedProductionVersion: expected,
    reconciliationSecret: needsSecret ? 'will-be-provisioned' : 'present',
    deployed: false,
  };
  const config = resolve(root, `.release-${randomUUID()}.json`);
  let configWritten = false;
  let token;
  try {
    let configPath;
    if (keepAssets) {
      const { experimental_readRawConfig } = await import('wrangler');
      const { rawConfig } = experimental_readRawConfig({ config: resolve(root, 'wrangler.jsonc') });
      await writeFile(config, JSON.stringify(retainAssetConfig(rawConfig)), { flag: 'wx' });
      configWritten = true;
      configPath = config;
    }

    if (!needsSecret) {
      const output = await run(process.execPath, [wrangler, 'deploy', '--name', worker, ...(configPath ? ['--config', configPath] : [])]);
      return { ok: true, mode: 'deploy', head, expectedProductionVersion: expected, output };
    }

    token = await getToken('get-or-create');
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('The protected reconciliation token is invalid; no production deployment was attempted.');

    const sourceTag = `source-${head.slice(0, 12)}-${randomUUID()}`;
    const secretTag = `guarded-${head.slice(0, 12)}-${randomUUID()}`;
    const uploadArgs = [wrangler, 'versions', 'upload', '--name', worker, '--message', 'Guarded production release source', '--tag', sourceTag,
      ...(configPath ? ['--config', configPath] : [])];
    const uploadedId = parseVersionId(await run(process.execPath, uploadArgs));
    if (!uploadedId) throw new Error('Could not identify the uploaded production version. No traffic was changed.');
    const uploadedDetails = JSON.parse(await run(process.execPath, [wrangler, 'versions', 'view', uploadedId, '--name', worker, '--json']));
    if (uploadedDetails.id !== uploadedId || uploadedDetails.annotations?.['workers/tag'] !== sourceTag) {
      throw new Error('The uploaded version did not match the guarded source. No traffic was changed.');
    }
    checkBaseline(await readDeployments(run), expected);

    const input = Buffer.from(token, 'utf8');
    let secretOutput;
    try {
      // The secret-bearing version must be built from the SAME config as the source upload above. Reading wrangler.jsonc
      // directly adds the assets directory (and `not_found_handling`), so the staged version could never match the
      // guarded source and the first release always aborted here with no traffic changed.
      secretOutput = await runWithInput(process.execPath, [wrangler, 'versions', 'secret', 'put', reconciliationSecret, '--name', worker,
        '--message', 'Guarded production release reconciliation token', '--tag', secretTag,
        ...(configPath ? ['--config', configPath] : [])], input);
    } finally { input.fill(0); }
    const versionId = parseVersionId(secretOutput);
    secretOutput = secretOutput.split(token).join('[redacted]');
    token = undefined;
    if (!versionId) throw new Error('Could not identify the secret-bearing production version. No traffic was changed.');

    const versionDetails = JSON.parse(await run(process.execPath, [wrangler, 'versions', 'view', versionId, '--name', worker, '--json']));
    if (!stagedVersionMatches(uploadedDetails, versionDetails, uploadedId, versionId, sourceTag, secretTag)) {
      throw new Error('The staged version did not match the guarded source and required secret. No traffic was changed.');
    }
    checkBaseline(await readDeployments(run), expected);
    await run(process.execPath, [wrangler, 'versions', 'deploy', '--name', worker, '--version-id', versionId, '--percentage', '100', '--yes']);
    assertDeployedVersion(await readDeployments(run), versionId);
    return { ok: true, mode: 'versioned-deploy', head, expectedProductionVersion: expected, deployedVersion: versionId, output: `Current Version ID: ${versionId}` };
  } finally {
    token = undefined;
    if (configWritten) await unlink(config);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log(JSON.stringify(await deployProduction(process.argv.slice(2)))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
