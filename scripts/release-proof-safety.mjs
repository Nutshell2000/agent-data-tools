const origin = 'https://agent-data-tools-staging.revmesh2074.workers.dev';
const asset = '0x036cbd53842c5426634e7929541ec2318f3dcf7e';
const recipient = '0x2074c40346ae2a90e0e4a391bcee6f16bf5277f5';

export function assertReleaseTarget(value, mcp = false) {
  const url = new URL(value);
  const expected = mcp ? '/' : '/btc-fees';
  if (url.origin !== origin || url.pathname !== expected || url.search || url.hash || url.username || url.password) {
    throw new Error('Release proofs require the approved staging origin and btc-fees tool.');
  }
}

export function assertReleaseTerms(terms, version) {
  const network = version === 1 ? 'base-sepolia' : 'eip155:84532';
  const amount = version === 1 ? terms?.maxAmountRequired : terms?.amount;
  if (terms?.scheme !== 'exact' || terms?.network !== network || String(amount) !== '2000'
    || terms?.asset?.toLowerCase() !== asset || terms?.payTo?.toLowerCase() !== recipient) {
    throw new Error('Release proof refuses payment terms other than 2000 Base Sepolia USDC units to the staging recipient.');
  }
}

export function assertMppTerms(challenge) {
  const request = challenge?.request;
  if (challenge?.method !== 'evm' || challenge?.intent !== 'charge'
    || request?.methodDetails?.chainId !== 84532 || String(request?.amount) !== '2000'
    || request?.currency?.toLowerCase() !== asset || request?.recipient?.toLowerCase() !== recipient) {
    throw new Error('Release proof refuses MPP terms other than 2000 Base Sepolia USDC units to the staging recipient.');
  }
}

export function onePayment() {
  let submitted = false;
  return () => {
    if (submitted) throw new Error('Payment already submitted; do not retry an uncertain release proof.');
    submitted = true;
  };
}

export function guardedReleaseFetch(fetch, markPaid, path = '/btc-fees') {
  return async (input, init) => {
    const request = new Request(input, { ...init, redirect: 'error' });
    const url = new URL(request.url);
    if (url.origin !== origin || url.pathname !== path) throw new Error('Release proof request left the approved staging route.');
    if (path === '/mcp' && request.method === 'POST') {
      const body = JSON.parse(await request.clone().text());
      if (Array.isArray(body)) throw new Error('Batched MCP requests are not allowed in release proofs.');
      const payload = body?.params?._meta?.['x402/payment'];
      if (payload) {
        assertReleaseTerms(payload.accepted, payload.x402Version);
        markPaid();
      }
    }
    const header = request.headers.get('payment-signature') ?? request.headers.get('x-payment');
    const mpp = request.headers.get('authorization');
    if (header || /^payment\s/i.test(mpp ?? '')) {
      if (header) {
        const payload = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
        if (payload.x402Version === 2) assertReleaseTerms(payload.accepted, 2);
      }
      markPaid();
    }
    return fetch(request);
  };
}
