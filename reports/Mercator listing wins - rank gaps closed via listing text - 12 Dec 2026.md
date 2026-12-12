# Mercator listing wins — rank gaps closed via listing text/tags — 12 Dec 2026

PR #841 (`opencode/mercator-listing-wins` @ `0f4c2c0`), claims **1.391.0** (next free after #836 1.388.0, #838 1.389.0, #840 1.390.0). NOT merged/deployed — coordinator/release-operator only. No price changed (repricing paused), no spend, no paid calls.

## Measurement (the basis for every edit)

Live 58-wording Mercator scan, 12 Dec (`business/agentic/base-bots/mercator-ranks.mjs`, output `ranks-1212.txt` in `%TEMP%\opencode`): **present 51/58, top-3 on 31, #1 on 17**. Winner phrasing per wording in `%TEMP%\opencode\probe-gaps.txt`. Skipped wordings: "web search"/company-news (Brave-terms-blocked), "wallet balance"/"polymarket markets" (exact-phrase listings already exist with settlements — the gap is payers/record-refresh, operator-side, not listing-side).

Consistent listing-side gaps targeted: token security, geocode, embeddings, wallet portfolio, swap quote, tech stack, url safety; crypto price already #2 (light tag touch only).

## What changed

| Tool | Change |
|---|---|
| `/contract-risk` | description leads with "Smart contract risk check before approving… Use before an agent approves a spender or buys a token…" (442 ch); SEARCH_TAGS → contract-risk-check, smart-contract-risk, token-security-check, pre-approval-check, base-contract-audit |
| `/token/security-check` | **new door** over `/token-report` (head "Token security check", 20 ch, unique; 2 doors on the canonical = at the ≤2 limit; same $0.002; category automatic via `/token/*` → Prices and DeFi; desc 443 ch) |
| `/geocode` + new door `/geocode/address` | forward-geocoding/geocode-address/place-or-address/place-to-coordinates phrases; street-address limitation text kept (Wikidata-based, does NOT resolve street addresses) |
| `/ai/embed` + new door `/ai/embeddings` | LISTING_NAME_OF → "Text embeddings API" (19 ch); description opens with "Text embeddings API:"; tags add embeddings-api, semantic-search, rag-retrieval; SEARCH_TAGS for both = embeddings-api, text-embeddings, vector-embeddings, semantic-search, rag-retrieval. No L2-normalisation claim |
| `/wallet/portfolio` | summary "Wallet portfolio API: crypto portfolio, token holdings and portfolio value in USD"; description leads with the parenthesised phrases (400 ch) |
| `/swap/quote` | description leads "Swap quote and price impact before trading…" (442 ch); tags add price-impact, swap-price-impact |
| `/tech/stack` | new SEARCH_TAGS: tech-stack-detector, website-technology-lookup, …; description trimmed to 446 ch |
| `/crypto/price` | new SEARCH_TAGS: crypto-price-api, coin-price-api, live-crypto-price, crypto-price, coin-price |
| `/url/safety-check` door | description re-cut 556 → 444 ch (was over the 450 cap) leading with "is this link safe to open, click or pay?"; tags → url-safety-check, url-safety-preflight, is-this-link-safe, link-safety-check, pre-payment-link-check |
| `/price/token` | SEARCH_TAGS prepend token-price-api, live-crypto-price |

Untouched on purpose: `src/routes/packs-research.ts` (PR #829 owns it), `/pack/url-safety` canonical, all prices.

## Rules verified

- Every ENDPOINTS description ≤450 chars with a `Use …` sentence (`check-endpoints.cjs`: over-450: [], missing Use: []).
- Doors ≤2 per canonical, head ≤32 ch, ≥5 own tags, price = canonical's, desc ≤450 + Use (entry-paths tests).
- listing-truth: the figures "1,024" and "4,000" in `/ai/embed`'s text already appear in the `/ai/embeddings` door source.
- Every SEARCH_TAGS key is a real ENDPOINTS path; first five tags are the search phrases (discovery-conformance).
- Bazaar matches a listing's first five tags (bazaar-extension.ts).

## Counts / version

ENDPOINTS 804 → 805 (the new door is in ENDPOINTS); **TOOL_COUNT unchanged** (doors excluded via ENTRY_OF); README/mcp counts unchanged; `docs/listings.md` bundle count prices 75 → 76. `bump-version.mjs 1.391.0` rewrote the version pins; count pins updated 804 → 805 in tests/tool-buying + tests/families (+ the $0.002 pin list and families.length 783 → 784 for the new door). MCP contract baseline regenerated: `check:mcp-contract` matches **1.391.0 (805 tools)**; `check:output-validators` matches.

## Gates

- `npx tsc --noEmit` exit 0.
- 13 targeted suites (listing-quality, entry-paths, families, tool-count, discovery-conformance, catalog-skill, discovery-index, listing-truth, key-prices, tool-buying, first-call, gateway-startup, payment-delivery-runtime): 148 tests, 147 pass + 1 fail = catalog-skill hit an esbuild ENOSPC reading the junctioned shared node_modules (box load; the ajv "Code generation from strings disallowed" warnings are the known pre-existing env issue on unmodified main too); re-run alone: **4/4 pass**.
- Version race note: if #836/#838/#840 merge first, rebase and re-bump (1.392.0+).

## After merge+deploy (operator-only)

Bazaar-seed the three new listings (`/token/security-check`, `/geocode/address`, `/ai/embeddings`) with `scripts/seed-bazaar.mjs` (seeding wallet ~$0.001297) — new doors get no traffic until seeded; settlements are self-payments, excluded from /revenue. Then re-run the 58-wording scan to measure the rank movement on the seven targeted wordings.
