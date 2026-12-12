// Token prices computed from Uniswap v3 pool state, read directly from the chain.
// No price-data provider is involved, so there are no resale terms to clear
// (CoinGecko's free tiers forbid it, which is why /crypto/price is paused).
import { getAddress, type PublicClient } from "viem";
import { entry, pick, type Entry } from "../family";
import { HttpError } from "../lib/env";
import { erc20Abi } from "../lib/rpc";
import { CHAINS, USDC, client, rpc, testPriced, tokenReadError } from "./chain-reads";
import { DEFAULT_TOKENS } from "./wallet";
import { tokenAddress, knowsTicker, tickerNetwork } from "../lib/tickers";

type Address = `0x${string}`;
const ZERO = "0x0000000000000000000000000000000000000000";
const FEES = [100, 500, 3000, 10000] as const;
/** Pools holding less than this in USDC or WETH value are flagged as thin. */
const THIN_USD = 10_000;

// Uniswap v3 factory and wrapped ether per network (Uniswap's deployment table).
const UNISWAP: Record<string, { factory: Address; weth: Address }> = {
  base: { factory: "0x33128a8fC17869897dcE68Ed026d694621f6FDfD", weth: "0x4200000000000000000000000000000000000006" },
  eth: { factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984", weth: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" },
  arb: { factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984", weth: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1" },
  op: { factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984", weth: "0x4200000000000000000000000000000000000006" },
  // 19 Nov 2026: Polygon is a top-5 EVM chain and a measured token-price demand; the factory is the same deterministic
  // Uniswap v3 deployment already used for Polygon in chain-more.ts, and WETH is Polygon's wrapped ether (lib/tickers).
  polygon: { factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984", weth: "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619" },
};
const SLUGS = Object.keys(UNISWAP) as [string, ...string[]];

const factoryAbi = [
  { type: "function", name: "getPool", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }, { type: "uint24" }], outputs: [{ type: "address" }] },
] as const;
const poolAbi = [
  {
    type: "function", name: "slot0", stateMutability: "view", inputs: [],
    outputs: [{ type: "uint160" }, { type: "int24" }, { type: "uint16" }, { type: "uint16" }, { type: "uint16" }, { type: "uint8" }, { type: "bool" }],
  },
] as const;

interface PoolQuote {
  pool: Address;
  feeTier: number;
  price: number;
  quoteReserve: number;
  quoteReserveUsd: number;
}

/** Quote-token units per token from a pool's sqrtPriceX96, adjusted for both tokens' decimals. */
export function priceFromSqrt(sqrtPriceX96: bigint, tokenIsToken0: boolean, tokenDecimals: number, quoteDecimals: number): number {
  const s = Number(sqrtPriceX96) / 2 ** 96;
  const raw1Per0 = s * s;
  const rawQuotePerToken = tokenIsToken0 ? raw1Per0 : 1 / raw1Per0;
  return rawQuotePerToken * 10 ** (tokenDecimals - quoteDecimals);
}

const sig = (n: number) => Number(n.toPrecision(6));

interface Priced { pool: PoolQuote | null; quotedIn: string; priceUsd: number }

/**
 * USD pricing on one network from Uniswap v3 pools. ETH/USD comes from the deepest WETH/USDC pool
 * and is read once per pricer, so pricing many tokens costs one reference lookup.
 */
export function pricer(cl: PublicClient, slug: string) {
  const { factory, weth } = UNISWAP[slug];
  const usdc = USDC[slug];
  const deepest = async (base: Address, baseDecimals: number, quote: Address, quoteDecimals: number, quoteUsd: number): Promise<PoolQuote | null> => {
    const pools = await rpc(() => Promise.all(FEES.map((fee) => cl.readContract({ address: factory, abi: factoryAbi, functionName: "getPool", args: [base, quote, fee] }))));
    const quotes = await rpc(() => Promise.all(pools.map(async (pool, i): Promise<PoolQuote | null> => {
      if (pool === ZERO) return null;
      const [slot0, reserve] = await Promise.all([
        cl.readContract({ address: pool, abi: poolAbi, functionName: "slot0" }),
        cl.readContract({ address: quote, abi: erc20Abi, functionName: "balanceOf", args: [pool] }),
      ]);
      if (slot0[0] === 0n) return null;
      const quoteReserve = Number(reserve) / 10 ** quoteDecimals;
      const price = priceFromSqrt(slot0[0], base.toLowerCase() < quote.toLowerCase(), baseDecimals, quoteDecimals);
      return { pool, feeTier: FEES[i], price, quoteReserve, quoteReserveUsd: quoteReserve * quoteUsd };
    })));
    return quotes.filter((x): x is PoolQuote => x !== null).sort((a, b) => b.quoteReserveUsd - a.quoteReserveUsd)[0] ?? null;
  };
  let ethPool: Promise<PoolQuote> | undefined;
  const eth = () => (ethPool ??= deepest(weth, 18, usdc, 6, 1).then((p) => {
    if (!p) throw new HttpError(502, "the WETH/USDC reference pool could not be read; try again");
    return p;
  }));
  return {
    ethUsd: async () => (await eth()).price,
    /** Best-supported USD price of a token, or null when no USDC or WETH pool exists. */
    async price(token: Address, decimals: number): Promise<Priced | null> {
      if (token === getAddress(usdc)) return { pool: null, quotedIn: "USDC", priceUsd: 1 };
      const ref = await eth();
      if (token === getAddress(weth)) return { pool: ref, quotedIn: "USDC", priceUsd: ref.price };
      const [viaUsdc, viaWeth] = await Promise.all([deepest(token, decimals, usdc, 6, 1), deepest(token, decimals, weth, 18, ref.price)]);
      return [viaUsdc && { pool: viaUsdc, quotedIn: "USDC", priceUsd: viaUsdc.price }, viaWeth && { pool: viaWeth, quotedIn: "WETH", priceUsd: viaWeth.price * ref.price }]
        .filter((x): x is Priced & { pool: PoolQuote } => Boolean(x))
        .sort((a, b) => b.pool.quoteReserveUsd - a.pool.quoteReserveUsd)[0] ?? null;
    },
  };
}

const METHOD = "Uniswap v3 spot price from the pool with the largest USDC or WETH reserve";
export { tokenAddress };

const poolOut = (p: PoolQuote | null) => p && { address: p.pool, feeTier: p.feeTier, quoteReserve: sig(p.quoteReserve), quoteReserveUsd: sig(p.quoteReserveUsd) };

const PRICE_TOOLS: Entry[] = [
  entry("/price/token", "Crypto prices and token price: USD price of a token from Uniswap v3 pools",
    "Crypto prices: USD price for a token by symbol, coin name or CoinGecko id from a built-in list of main tokens (ETH, BTC, USDC, AERO, ARB, OP, LINK, PEPE…) or any ERC-20 0x address on Base, Ethereum, Arbitrum or Optimism, from the deepest Uniswap v3 pool against USDC or WETH, read live. Returns pool, fee tier, reserve and a thin-liquidity flag. Spot price; no pool is 422, uncharged. Use to value a token or check a quote before a swap or payment.",
    ["price", "token", "crypto", "market-data", "uniswap", "defi"], {
      // symbol and address are alternatives (16 Nov 2026). The listing said `required: ["symbol"]` and gave both an
      // example, so a planner could not send an address alone, and one that fills every input from its example sent
      // symbol=ETH with the cbBTC address and was charged for the price of cbBTC. So: the descriptions say "one of the
      // two", the listing states it as `anyOf` (EITHER_INPUT in lib/bazaar-extension.ts), and address offers no example
      // value to fill in (an empty example is "none to offer", like the section input of /extract); its sample is in words.
      symbol: { type: "string", description: "Ticker such as ETH, BTC, USDC, AERO, ARB, OP or LINK. Send symbol or address, one of the two (ETH and BTC mean the wrapped tokens; an HTTP call with no input at all answers for BTC)", example: "ETH" },
      address: { type: "string", description: "0x ERC-20 token contract address, sent instead of symbol (when both are sent, the address is priced). WETH on Base is 0x4200000000000000000000000000000000000006", example: "" },
      chain: { type: "string", description: "Network: base (default), eth, arb, op or polygon", enum: SLUGS, example: "base" },
    },
    {
      chain: "Base", chainId: 8453,
      // The answer for the example input, symbol=ETH (the listing showed cbBTC beside it until 1.111.4).
      token: { address: "0x4200000000000000000000000000000000000006", symbol: "WETH", decimals: 18 },
      priceUsd: 3850.12, quotedIn: "USDC",
      pool: { address: "0x…", feeTier: 500, quoteReserve: 2500000.25, quoteReserveUsd: 2500000.25 },
      ethUsd: 3850.12, thinLiquidity: false, block: 37000000,
      method: "Uniswap v3 spot price from the pool with the largest USDC or WETH reserve",
    },
    async (env, q) => {
      // token= and ticker= as agents send them (26 Oct 2026 probe: /price/token?token=0x… was refused).
      // An input sent empty is no input: symbol=ETH&address= (a form with the address left blank) is a symbol call.
      const raw = [q("address"), q("symbol"), q("token"), q("ticker"), q("coin")].find((v) => v?.trim())?.trim();
      if (!raw) throw new HttpError(400, "symbol (e.g. ETH) or address (a 0x token address) is required");
      // No chain named: a ticker Base does not list (LINK, ARB, OP) is priced on the first network that does.
      const slug = q("chain")?.trim() ? pick(q, "chain", SLUGS, "base") : tickerNetwork(raw, "base", SLUGS);
      const token = tokenAddress(raw, slug);
      const c = CHAINS.find((x) => x.slug === slug)!;
      const cl = client(env, c);
      const head = { chain: c.name, chainId: c.chain.id };

      const code = await rpc(() => cl.getCode({ address: token }));
      if (!code || code === "0x") throw new HttpError(404, "no contract at this address on this network");
      // 21 Nov 2026: rpc() turned every failure of these reads into 502, so a contract that is not a token (the caller's
      // input) was reported and counted as our nodes failing, and the 422 below could never be reached.
      const [decimals, symbol, block] = await Promise.all([
        cl.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).then(Number),
        cl.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }).catch(() => null),
        cl.getBlockNumber().then(Number),
      ]).catch((e) => { throw tokenReadError(e); });

      const tokenInfo = { address: token, symbol, decimals };
      if (token === getAddress(USDC[slug])) {
        return { ...head, token: tokenInfo, priceUsd: 1, quotedIn: "USDC", pool: null, thinLiquidity: false, block, method: "USDC is the quote asset; its price is taken as 1 USD" };
      }
      const p = pricer(cl, slug);
      const best = await p.price(token, decimals);
      if (!best) throw new HttpError(404, "no Uniswap v3 pool pairs this token with USDC or WETH on this network");
      return {
        ...head, token: tokenInfo, priceUsd: sig(best.priceUsd), quotedIn: best.quotedIn, pool: poolOut(best.pool),
        ethUsd: sig(await p.ethUsd()), thinLiquidity: (best.pool?.quoteReserveUsd ?? 0) < THIN_USD, block, method: METHOD,
      };
    }, "$0.01"),

  entry("/price/tokens", "Crypto prices in USD for up to 20 tokens in one call",
    "USD prices for up to 20 crypto tokens in one call, by ticker (ETH, BTC, LINK, AERO…) or ERC-20 0x address, on Base, Ethereum, Arbitrum and Optimism, each from its deepest Uniswap v3 pool against USDC or WETH, read live, with pool, reserve and a thin-liquidity flag. With no chain named each ticker is priced on the network that lists it. Tokens without a pool are listed as unpriced. Use to value a basket or refresh a watchlist in one paid call.",
    ["price", "token", "batch", "crypto", "market-data", "uniswap", "defi"], {
      symbols: { type: "string", description: "Comma-separated tickers such as ETH,BTC,AERO (with or instead of addresses; 1-20 tokens in all; an HTTP call with no input at all answers for BTC and ETH)", example: "ETH,BTC,AERO" },
      addresses: { type: "string", description: "Comma-separated 0x ERC-20 token addresses (with or instead of symbols; 1-20 tokens in all)", example: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf,0x4200000000000000000000000000000000000006" },
      chain: { type: "string", description: "Network: base (default), eth, arb, op or polygon", enum: SLUGS, example: "base" },
    },
    {
      chain: "Base", chainId: 8453, ethUsd: 3850.12, block: 37000000, networks: [{ chain: "Base", chainId: 8453, block: 37000000 }],
      prices: [{ address: "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", chain: "Base", symbol: "cbBTC", decimals: 8, priceUsd: 104250.5, quotedIn: "USDC", pool: { address: "0x…", feeTier: 500, quoteReserve: 2500000.25, quoteReserveUsd: 2500000.25 }, thinLiquidity: false }],
      unpriced: [{ address: "0x…", chain: "Base", reason: "no Uniswap v3 pool against USDC or WETH" }], method: METHOD,
    },
    async (env, q) => {
      const raw = [q("symbols"), q("addresses")].flatMap((list) => (list ?? "").split(",")).map((a) => a.trim()).filter(Boolean);
      if (raw.length === 0 || raw.length > 20) throw new HttpError(400, "symbols and addresses must name 1 to 20 tokens in all");
      const named = Boolean(q("chain")?.trim());
      const slug = pick(q, "chain", SLUGS, "base");
      // No chain named: each ticker is priced on the first network that lists it, as /price/token does (11 Nov 2026 audit:
      // symbols=BTC,ETH,SOL,LINK,UNI,DOGE priced 3 of 6 because LINK and UNI are not in Base's table). Addresses stay on
      // the default network. A ticker no network knows does not refuse the whole call; only when nothing can be priced is
      // the call refused (with the list of known tickers).
      const isAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a);
      const networkOf = (a: string) => (named || isAddress(a) ? slug : tickerNetwork(a, slug, SLUGS));
      const known = raw.filter((a) => isAddress(a) || knowsTicker(a, networkOf(a)));
      const unknown = raw.filter((a) => !known.includes(a));
      if (!known.length) tokenAddress(raw[0], slug);
      const groups = new Map<string, Set<Address>>();
      for (const a of known) { const s = networkOf(a); const set = groups.get(s) ?? new Set<Address>(); set.add(tokenAddress(a, s)); groups.set(s, set); }
      const order = [...groups.keys()].sort((x, y) => (x === slug ? -1 : y === slug ? 1 : SLUGS.indexOf(x) - SLUGS.indexOf(y)));
      const perNetwork = await Promise.all(order.map(async (s) => {
        const c = CHAINS.find((x) => x.slug === s)!;
        const cl = client(env, c);
        const p = pricer(cl, s);
        const [ethUsd, block] = await Promise.all([p.ethUsd(), rpc(() => cl.getBlockNumber().then(Number))]);
        const results = await Promise.all([...groups.get(s)!].map(async (token) => {
          try {
            const [decimals, symbol] = await Promise.all([
              cl.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).then(Number),
              cl.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }).catch(() => null),
            ]);
            const best = await p.price(token, decimals);
            if (!best) return { address: token, chain: c.name, reason: "no Uniswap v3 pool against USDC or WETH" };
            return { address: token, chain: c.name, symbol, decimals, priceUsd: sig(best.priceUsd), quotedIn: best.quotedIn, pool: poolOut(best.pool), thinLiquidity: (best.pool?.quoteReserveUsd ?? Infinity) < THIN_USD };
          } catch {
            return { address: token, chain: c.name, reason: "not an ERC-20 token on this network, or the node did not answer" };
          }
        }));
        return { c, ethUsd, block, results };
      }));
      const head = perNetwork[0];
      const results = perNetwork.flatMap((n) => n.results);
      return {
        chain: head.c.name, chainId: head.c.chain.id, ethUsd: sig(head.ethUsd), block: head.block,
        networks: perNetwork.map((n) => ({ chain: n.c.name, chainId: n.c.chain.id, block: n.block })),
        prices: results.filter((r) => "priceUsd" in r), unpriced: [...results.filter((r) => "reason" in r), ...unknown.map((ticker) => ({ ticker: ticker.slice(0, 20), reason: named ? "not a ticker known on this network; pass the token's 0x address or another chain" : "not a ticker known on Base, Ethereum, Arbitrum or Optimism; pass the token's 0x address" }))], method: METHOD,
      };
    }, "$0.005"),

  entry("/wallet/portfolio", "Wallet portfolio API: crypto portfolio, token holdings and portfolio value in USD",
    "Wallet portfolio API (crypto portfolio / token holdings / portfolio value): USD value of a wallet on Base, Ethereum, Arbitrum or Optimism — native ETH plus major tokens and up to 20 tokens you add, each priced from its deepest Uniswap v3 pool, read live. Returns holdings, total and anything unpriced; not a full token inventory. Use to check what a wallet is worth before trading, lending or paying.",
    ["wallet", "portfolio", "balance", "price", "crypto", "defi"], {
      address: { type: "string", description: "0x wallet address", required: true, example: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
      chain: { type: "string", description: "Network: base (default), eth, arb, op or polygon", enum: SLUGS, example: "base" },
      tokens: { type: "string", description: "Optional extra comma-separated 0x token addresses (up to 20)", example: "0x940181a94A35A4569E4529A3CDfB74e38FD98631" },
    },
    {
      chain: "Base", chainId: 8453, address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", totalUsd: 1234.56, ethUsd: 3850.12, block: 37000000,
      holdings: [{ token: "native", symbol: "ETH", balance: "0.25", priceUsd: 3850.12, valueUsd: 962.53, quotedIn: "USDC" }, { token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", symbol: "USDC", balance: "272.03", priceUsd: 1, valueUsd: 272.03, quotedIn: "USDC" }],
      unpriced: [], tokensChecked: 9, method: METHOD, note: "Only native ETH, the listed major tokens and any tokens you pass are checked.",
    },
    async (env, q) => {
      const raw = q("address")?.trim();
      if (!raw || !/^0x[0-9a-fA-F]{40}$/.test(raw)) throw new HttpError(400, "address must be a 0x wallet address (40 hex characters)");
      const owner = getAddress(raw);
      const extras = (q("tokens") ?? "").split(",").map((t) => t.trim()).filter(Boolean);
      if (extras.length > 20) throw new HttpError(400, "tokens accepts at most 20 addresses");
      if (!extras.every((a) => /^0x[0-9a-fA-F]{40}$/.test(a))) throw new HttpError(400, "tokens must be comma-separated 0x token addresses");
      const slug = pick(q, "chain", SLUGS, "base");
      const c = CHAINS.find((x) => x.slug === slug)!;
      const defaults: string[] = slug === "base" ? [...DEFAULT_TOKENS] : [USDC[slug], UNISWAP[slug].weth];
      const tokens = [...new Set([...defaults, ...extras].map((a) => getAddress(a)))];
      const cl = client(env, c);
      const p = pricer(cl, slug);
      const [native, block, ethUsd, balances] = await Promise.all([
        rpc(() => cl.getBalance({ address: owner })),
        rpc(() => cl.getBlockNumber().then(Number)),
        p.ethUsd(),
        Promise.all(tokens.map(async (token) => {
          try {
            const [bal, decimals, symbol] = await Promise.all([
              cl.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
              cl.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }).then(Number),
              cl.readContract({ address: token, abi: erc20Abi, functionName: "symbol" }).catch(() => null),
            ]);
            return { token, bal, decimals, symbol };
          } catch {
            return null;
          }
        })),
      ]);
      const holdings: Record<string, unknown>[] = [];
      const unpriced: Record<string, unknown>[] = [];
      if (native > 0n) {
        const amount = Number(native) / 1e18;
        holdings.push({ token: "native", symbol: "ETH", balance: String(amount), priceUsd: sig(ethUsd), valueUsd: sig(amount * ethUsd), quotedIn: "USDC" });
      }
      await Promise.all(balances.map(async (b) => {
        if (!b || b.bal === 0n) return;
        const amount = Number(b.bal) / 10 ** b.decimals;
        const best = await p.price(b.token, b.decimals).catch(() => null);
        if (!best) unpriced.push({ token: b.token, symbol: b.symbol, balance: String(amount), reason: "no Uniswap v3 pool against USDC or WETH" });
        else holdings.push({ token: b.token, symbol: b.symbol, balance: String(amount), priceUsd: sig(best.priceUsd), valueUsd: sig(amount * best.priceUsd), quotedIn: best.quotedIn });
      }));
      holdings.sort((a, b) => (b.valueUsd as number) - (a.valueUsd as number));
      const total = holdings.reduce((n, h) => n + (h.valueUsd as number), 0);
      return {
        chain: c.name, chainId: c.chain.id, address: owner, totalUsd: total >= 1 ? Math.round(total * 100) / 100 : sig(total), ethUsd: sig(ethUsd), block,
        holdings, unpriced, tokensChecked: tokens.length + 1, method: METHOD,
        note: "Only native ETH, the listed major tokens and any tokens you pass are checked.",
      };
    }, "$0.005"),
];
// /price/token and /price/tokens follow the chain-read price test (READ_TEST_PRICE in chain-reads.ts; ended 27 Oct 2026).
export const PRICES: Entry[] = PRICE_TOOLS.map((e) => (e.endpoint.path.startsWith("/price/") ? testPriced(e) : e));
