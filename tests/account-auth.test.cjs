const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { build } = require('esbuild');
const Module = require('node:module');
const { createHash } = require('node:crypto');

let auth;
before(async () => {
  const entry = require.resolve('../src/lib/account-routes.ts');
  const out = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false });
  const mod = new Module(entry, module); mod.filename = entry; mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(out.outputFiles[0].text, entry); auth = mod.exports;
});

function fakeStore() {
  let pendingCode = null, user = null;
  const sessions = new Map(), challenges = new Map(), keys = new Map();
  return {
    sessions, keys, ownerId: () => user?.id,
    async startEmailCode(emailHash, codeHash, ipHash, now) { pendingCode = { emailHash, codeHash, ipHash, now }; return true; },
    async confirmEmailCode(emailHash, codeHash, emailBox, now, accountId) {
      if (!pendingCode || pendingCode.emailHash !== emailHash || pendingCode.codeHash !== codeHash) return null;
      pendingCode = null; user ??= { id: accountId, emailBox, createdAt: new Date(now).toISOString() }; return user;
    },
    async createSession(tokenHash, accountId, expiresAt) { sessions.set(tokenHash, { accountId, expiresAt }); return true; },
    async sessionAccount(tokenHash, now) { const s = sessions.get(tokenHash); return s && s.expiresAt > now ? { id: s.accountId, emailBox: user.emailBox, createdAt: user.createdAt } : null; },
    async revokeSession(tokenHash) { sessions.delete(tokenHash); },
    async allowAttempt() { return true; },
    async credentialRows() { return []; },
    async storeChallenge(id, challenge, kind, accountId, expiresAt) { challenges.set(id, { challenge, kind, accountId, expiresAt }); },
    async takeChallenge(id, kind, accountId, now) { const x = challenges.get(id); challenges.delete(id); return x && x.kind === kind && x.accountId === accountId && x.expiresAt > now ? x : null; },
    async creditKeys() { return [...keys].map(([keyHash, keyBox]) => ({ keyHash, keyBox })); },
    async linkCredit(accountId, keyHash, keyBox) { if (!user || user.id !== accountId) return false; keys.set(keyHash, keyBox); return true; },
    async deleteAccount(accountId) { if (user?.id === accountId) user = null; sessions.clear(); keys.clear(); },
  };
}

function harness() {
  const store = fakeStore(), sent = [];
  const env = {
    ACCOUNT_AUTH_SECRET: 'test-account-secret-that-is-not-used-outside-this-fixture',
    ACCOUNT_EMAIL_FROM: 'accounts@example.test', PUBLIC_SITE_ORIGIN: 'https://glyphcall.com',
    EMAIL: { async send(message) { sent.push(message); return { messageId: 'test-message' }; } },
    ACCOUNTS: { idFromName: () => 'account-store', get: () => store },
    METRICS: { idFromName: () => 'global', get: () => ({ async creditBalance() { return { balanceMicros: 12_345_000 }; } }) },
  };
  return { store, sent, env };
}

const request = (env, path, body, headers = {}) => auth.account.fetch(new Request(`https://glyphcall.com${path}`, {
  method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? headers : { origin: 'https://glyphcall.com', 'content-type': 'application/json', ...headers },
  body: body === undefined ? undefined : JSON.stringify(body),
}), env, {});

test('email code creates an account, sets a protected parent-domain cookie, and decrypts the email only for its owner', async () => {
  const h = harness();
  const page = await request(h.env, '/account');
  assert.equal(page.status, 200);
  const pageHtml = await page.text();
  assert.match(pageHtml, /Sign in or create an account/);
  assert.match(pageHtml, /sessionStorage\.getItem\('gc-account-code'\)/);
  assert.match(page.headers.get('cache-control'), /no-store/);

  const started = await request(h.env, '/account/email/start', { email: 'Buyer@Example.com' });
  assert.equal(started.status, 202);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].to, 'buyer@example.com');
  const code = /code is (\d{6})/.exec(h.sent[0].text)[1];
  const wrong = await request(h.env, '/account/email/verify', { email: 'buyer@example.com', code: code === '000000' ? '000001' : '000000' });
  assert.equal(wrong.status, 400);
  const verified = await request(h.env, '/account/email/verify', { email: 'buyer@example.com', code }, { 'cf-connecting-ip': '203.0.113.9' });
  assert.equal(verified.status, 200);
  const setCookie = verified.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Lax; Domain=\.glyphcall\.com/);
  assert.doesNotMatch(setCookie, /buyer@example\.com/);
  const token = /gc_account=([^;]+)/.exec(setCookie)[1];
  const me = await request(h.env, '/account/me', undefined, { cookie: `gc_account=${token}` });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).email, 'buyer@example.com');
  const apiKey = `adt_${'K'.repeat(32)}`;
  const keyHash = createHash('sha256').update(apiKey).digest('hex');
  await h.store.linkCredit(h.store.ownerId(), keyHash, await auth.sealAccountKey(h.env.ACCOUNT_AUTH_SECRET, apiKey));
  const dashboard = await request(h.env, '/account/me', undefined, { cookie: `gc_account=${token}` });
  assert.deepEqual((await dashboard.json()).keys, [{ apiKey, balanceCredits: 12345 }]);
  assert.equal((await request(h.env, '/account/me')).status, 401, 'keys stay behind the account session');
});

test('unsafe origins cannot request codes, create email cannot be enumerated, and signed checkout links bind purchases', async () => {
  const h = harness();
  const blocked = await request(h.env, '/account/email/start', { email: 'buyer@example.com' }, { origin: 'https://evil.example' });
  assert.equal(blocked.status, 403);
  const start = await request(h.env, '/account/email/start', { email: 'buyer@example.com' });
  assert.equal(start.status, 202);
  assert.deepEqual(await start.json(), { sent: true });
  const code = /code is (\d{6})/.exec(h.sent[0].text)[1];
  const verify = await request(h.env, '/account/email/verify', { email: 'buyer@example.com', code });
  const token = /gc_account=([^;]+)/.exec(verify.headers.get('set-cookie'))[1];
  const checkout = await request(h.env, '/account/checkout/pack-1', undefined, { cookie: `gc_account=${token}` });
  assert.equal(checkout.status, 303);
  const target = new URL(checkout.headers.get('location'));
  assert.equal(target.hostname, 'buy.stripe.com');
  assert.equal(target.searchParams.get('prefilled_email'), 'buyer@example.com');
  const reference = target.searchParams.get('client_reference_id');
  assert.ok(reference.startsWith('gcacct_'));
  assert.match(await auth.accountIdFromReference(h.env, reference), /^acct_[A-Za-z0-9_-]{32}$/);
  assert.equal(await auth.accountIdFromReference(h.env, `${reference}x`), null);
  for (let i = 0; i < 100; i++) {
    const accountId = `acct_${String(i).padStart(32, '0')}`;
    const signed = await auth.signedAccountReference(h.env, accountId);
    assert.equal(await auth.accountIdFromReference(h.env, signed), accountId);
  }
});

test('passkey login options are discoverable and CSRF checks reject an untrusted hostname', async () => {
  const h = harness();
  const blocked = await request(h.env, '/account/passkey/login/options', {}, { origin: 'https://glyphcall.com.attacker.test' });
  assert.equal(blocked.status, 403);
  const r = await request(h.env, '/account/passkey/login/options', {});
  assert.equal(r.status, 200);
  const { flowId, options } = await r.json();
  assert.match(flowId, /^[A-Za-z0-9_-]{40,60}$/);
  assert.equal(options.rpId, 'glyphcall.com');
  assert.equal(options.userVerification, 'required');
  assert.deepEqual(options.allowCredentials, []);
});
