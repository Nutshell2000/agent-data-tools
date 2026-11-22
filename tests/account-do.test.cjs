const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { build } = require('esbuild');
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');

let mf;
before(async () => {
  const bundle = await build({
    stdin: { contents: `import { Accounts } from './src/accounts'; export { Accounts }; export default { async fetch(_request, env) { const store=env.ACCOUNTS.get(env.ACCOUNTS.idFromName('test')); const now=Date.now(); const email='email-hash'; if(!await store.startEmailCode(email,'code-hash','ip-hash',now)) return Response.json({error:'start'}); if(await store.startEmailCode(email,'other','ip-hash',now)) return Response.json({error:'rate'}); if(await store.confirmEmailCode(email,'wrong','box',now,'acct_test')) return Response.json({error:'wrong-code'}); const user=await store.confirmEmailCode(email,'code-hash','box',now,'acct_test'); if(!user) return Response.json({error:'confirm'}); const token='session-hash'; if(!await store.createSession(token,user.id,now+60000,now)) return Response.json({error:'session-create'}); const session=await store.sessionAccount(token,now); await store.storeChallenge('flow','challenge','login',null,now+60000); const challenge=await store.takeChallenge('flow','login',null,now); await store.saveCredential({id:'credential',accountId:user.id,publicKey:new Uint8Array([1,2,3]).buffer,counter:0,transports:['internal']}); const credential=await store.credentialById('credential'); const linked=await store.linkCredit(user.id,'key-hash','key-box'); await store.deleteAccount(user.id); const afterDelete=await store.sessionAccount(token,now); return Response.json({user: user.id, session: session?.id, challenge: challenge?.challenge, credential: [...new Uint8Array(credential.publicKey)], transports: credential.transports, linked, deleted: afterDelete===null && (await store.creditKeys(user.id)).length===0}); } };`, resolveDir: process.cwd() },
    bundle: true, format: 'esm', platform: 'browser', write: false, external: ['cloudflare:workers'], logLevel: 'silent',
  });
  mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2026-09-01',
    durableObjects: { ACCOUNTS: { className: 'Accounts', useSQLite: true } },
  }));
});
after(async () => { await mf?.dispose(); });

test('SQLite account storage enforces code limits, consumes challenges, stores passkeys, and deletes account links', async () => {
  const response = await mf.dispatchFetch('https://api.test/test');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    user: 'acct_test', session: 'acct_test', challenge: 'challenge',
    credential: [1, 2, 3], transports: ['internal'], linked: true, deleted: true,
  });
});
