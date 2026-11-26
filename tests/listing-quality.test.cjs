const assert = require("node:assert/strict");
const Module = require("node:module");
const { before, test } = require("node:test");
const esbuild = require("esbuild");
const Ajv = require("ajv");

async function loadTypeScript(entry) {
  const result = await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "cjs", write: false });
  const loaded = new Module(entry, module);
  loaded.filename = entry;
  loaded.paths = Module._nodeModulePaths(process.cwd());
  loaded._compile(result.outputFiles[0].text, entry);
  return loaded.exports;
}

let discovery, outputSchema;
before(async () => {
  discovery = await loadTypeScript(require.resolve("../src/discovery.ts"));
  outputSchema = await loadTypeScript(require.resolve("../src/lib/output-schema.ts"));
});

test("every listed tool says when an agent should use it, within the directory length bound", () => {
  for (const e of discovery.ENDPOINTS) {
    assert.match(e.description, /(^|\. )Use (when|to|for|before|as) /, e.path);
    assert.ok(e.description.length <= 450, `${e.path} ${e.description.length}`);
  }
});

test("output schemas derived from examples describe nested fields and accept their own example", () => {
  const ajv = new Ajv({ strict: false });
  for (const e of discovery.ENDPOINTS) {
    const schema = outputSchema.schemaFromExample(e.outputExample);
    assert.equal(schema.type, "object", e.path);
    assert.ok(Object.keys(schema.properties).length > 0, e.path);
    assert.equal(ajv.validate(schema, e.outputExample), true, `${e.path} ${JSON.stringify(ajv.errors)}`);
  }
  assert.deepEqual(outputSchema.schemaFromExample({ a: [{ b: 1 }], c: null, d: [] }), {
    type: "object",
    properties: { a: { type: "array", items: { type: "object", properties: { b: { type: "number" } } } }, c: {}, d: { type: "array", items: {} } },
  });
});

test("openapi describes each family result field by field", () => {
  const doc = discovery.openApi("https://example.test");
  const schema = doc.paths["/base/balance"].get.responses["200"].content["application/json"].schema;
  assert.equal(schema.type, "object");
  for (const field of Object.keys(discovery.ENDPOINTS.find((e) => e.path === "/base/balance").outputExample)) assert.ok(schema.properties[field], field);
});

test("home page and llms.txt present the full catalog without mis-encoded dashes", () => {
  const html = discovery.homePage("https://example.test", "0x0000000000000000000000000000000000000001");
  assert.ok(html.includes(`<title>${discovery.PAGE_TITLE}</title>`));
  assert.match(discovery.PAGE_TITLE, new RegExp(`${discovery.TOOL_COUNT} tools, ${discovery.FREE_CALLS_PER_CALLER ?? 10} free calls`));
  assert.doesNotMatch(html, /â€”/);
  assert.doesNotMatch(discovery.llmsTxt("https://example.test", false, "0x0000000000000000000000000000000000000001"), /â€”/);
});

test("catalog is grouped by category with every tool listed exactly once", () => {
  const html = discovery.homePage("https://example.test", "0x0000000000000000000000000000000000000001");
  const links = html.match(/<td class="path"><a href="\/tools\//g).length;
  assert.equal(links, discovery.ENDPOINTS.length + 6, "each tool once per category table plus six Start here rows");
  // Per-tool details live on /tools/<slug>; the homepage links each one and stays a light page (it was 800 KB with all 660 repeated).
  for (const e of discovery.ENDPOINTS) assert.ok(html.includes(`href="/tools/${e.path.slice(1).replaceAll("/", "-")}"`), e.path);
  assert.ok(!html.includes('id="tool-'));
  assert.ok(html.length < 260_000, `homepage is ${html.length} bytes`);
  for (const name of discovery.CATEGORY_ORDER) assert.match(html, new RegExp(`<h3 class="cat">${name} \\(\\d+\\)</h3>`));
  const llms = discovery.llmsTxt("https://example.test", false, "0x0000000000000000000000000000000000000001");
  assert.equal(llms.match(/^#### GET /gm).length, discovery.ENDPOINTS.length);
  assert.deepEqual(["/base/balance", "/price/tokens", "/wallet/portfolio", "/wallet", "/base64/encode", "/sanctions/check", "/feed", "/ai/chat", "/holidays"].map(discovery.categoryOf),
    ["Chain data", "Prices and DeFi", "Prices and DeFi", "Chain data", "Utilities", "Company, compliance and checks", "Web, documents and search", "AI", "Everyday data"]);
});

test("Worker bundle replaces Ajv's runtime compiler with a stand-in that fails immediately", async () => {
  const fs = require("node:fs");
  assert.match(fs.readFileSync(require.resolve("../wrangler.jsonc"), "utf8"), /"alias":\s*\{\s*"ajv\/dist\/2020\.js":\s*"\.\/src\/lib\/ajv-unavailable\.ts"\s*\}/);
  const { default: Ajv } = await loadTypeScript(require.resolve("../src/lib/ajv-unavailable.ts"));
  assert.throws(() => new Ajv({ strict: false }).compile({ type: "object" }), /unavailable on Cloudflare Workers/);
});

test("service summary states the current tool count and the buyer terms", () => {
  assert.match(discovery.SERVICE_SUMMARY, new RegExp(`^${discovery.TOOL_COUNT} pay-per-call tools`));
  for (const phrase of ["No account needed", "10 over MCP, 3 over HTTP", "/credits", "failed calls are never charged", "/status"]) assert.ok(discovery.SERVICE_SUMMARY.includes(phrase), phrase);
});

test("OpenAPI x-guidance stays short enough for AgentCash to include it automatically", () => {
  // @agentcash/discovery auto-includes guidance up to 1,000 estimated tokens (length / 4) and flags anything over 4,000 characters.
  const guidance = discovery.openApi("https://agent-data-tools.revmesh2074.workers.dev").info["x-guidance"];
  assert.ok(guidance.length <= 4000, `x-guidance is ${guidance.length} characters`);
  for (const path of ["/status", "/price/token", "/sanctions/check", "/extract", "/mcp"]) assert.ok(guidance.includes(path), path);
});

test("every published ownership proof is a PAY_TO signature of the production origin", async () => {
  const { recoverMessageAddress } = require("viem");
  const fs = require("node:fs");
  const payTo = fs.readFileSync(require.resolve("../wrangler.jsonc"), "utf8").match(/"PAY_TO":\s*"(0x[0-9a-fA-F]{40})"/)[1];
  for (const proof of discovery.OWNERSHIP_PROOFS) {
    if (proof.length === 132) {
      // Plain EOA signature: must recover to PAY_TO offline.
      const signer = await recoverMessageAddress({ message: "https://agent-data-tools.revmesh2074.workers.dev", signature: proof });
      assert.equal(signer.toLowerCase(), payTo.toLowerCase(), proof);
    } else {
      // Smart-wallet (ERC-1271) signature: must be an ABI-wrapped 65-byte owner signature; CI then
      // verifies it against PAY_TO on Base with `npm run check:ownership`.
      assert.match(proof, /^0x([0-9a-f]{64}){4}[0-9a-f]{130}0{62}$/, proof);
      assert.equal(parseInt(proof.slice(2 + 64 * 3, 2 + 64 * 4), 16), 65, proof);
    }
  }
  const api = discovery.openApi("https://agent-data-tools.revmesh2074.workers.dev");
  assert.equal("x-agentcash-provenance" in api, discovery.OWNERSHIP_PROOFS.length > 0);
});

test("directory scrapers get the HTML homepage with OpenGraph tags; programs keep the JSON card", async () => {
  const { prefersHtml } = await loadTypeScript(require.resolve("../src/lib/negotiate.ts"));
  assert.equal(prefersHtml(undefined, "Mozilla/5.0 (compatible; x402scan/1.0; +https://x402.org)"), true);
  assert.equal(prefersHtml("*/*", "Mozilla/5.0 (Macintosh)"), true);
  assert.equal(prefersHtml("text/html,application/xhtml+xml", "curl/8"), true);
  assert.equal(prefersHtml("application/json", "Mozilla/5.0"), false);
  // 26 Nov 2026: the rule is now "is this a machine that asked for the JSON card" (negotiate.ts), so a plain
  // HTTP library without an Accept header still gets the card, and a client that names nothing is treated as a
  // reader. Routes that mint keys do not use this rule: they keep JSON unless HTML was asked for by name
  // (lib/voice-keys.ts browserAsked), which tests/voice-api.test.cjs covers.
  assert.equal(prefersHtml(undefined, "node"), true, "an unrecognised client is a reader on the front door");
  assert.equal(prefersHtml("*/*", undefined), false, "no User-Agent is a program");
  const html = discovery.homePage("https://example.test", "0x0000000000000000000000000000000000000001");
  for (const tag of ["og:title", "og:description", "og:site_name", "og:url"]) assert.match(html, new RegExp(`<meta property="${tag}" content="[^"]+">`), tag);
  // x402scan shows the og:image beside the listing; it must be a real 1200x630 PNG.
  assert.match(html, /<meta property="og:image" content="https:\/\/example\.test\/og\.png">/);
  const { OG_IMAGE_PNG_BASE64 } = await loadTypeScript(require.resolve("../src/lib/og-image.ts"));
  const png = Buffer.from(OG_IMAGE_PNG_BASE64, "base64");
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 64 * 1024, `og.png is ${png.length} bytes`);
});

test("directory listing copy names every MCP bundle with its current tool count", () => {
  // Normalized so a Windows checkout with CRLF line endings reads the same as CI.
  const copy = require("node:fs").readFileSync(require.resolve("../docs/listings.md"), "utf8").replace(/\r\n/g, "\n");
  for (const slug of Object.keys(discovery.MCP_BUNDLES)) {
    assert.match(copy, new RegExp(`/mcp/${slug} \\([^)]*, ${discovery.mcpBundleTools(slug).length} tools\\)`), slug);
  }
  const short = copy.split("## Short description (under 160 characters)\n\n")[1].split("\n")[0];
  assert.ok(short.length <= 160, `short description is ${short.length}`);
});

// Zero.xyz names a crawled tool after its serviceName and searches that name lexically, so each measured buyer
// intent must find our tool by its words (Zero intents with paid calls, 20 Oct 2026).
test("listing names carry the words of the measured buyer intents", async () => {
  const { listingName } = await loadTypeScript(require.resolve("../src/lib/bazaar-extension.ts"));
  const nameOf = (path) => listingName(discovery.ENDPOINTS.find((e) => e.path === path).summary).toLowerCase();
  const intents = [
    ["/email", ["email", "verif"]],
    ["/company", ["company", "data"]],
    ["/weather", ["weather"]],
    ["/domain-report", ["domain"]],
    ["/check/counterparty", ["counterparty", "risk"]],
    ["/check/payee", ["payee"]],
    ["/check/x402-seller", ["x402", "seller"]],
    ["/sanctions/check", ["sanctions"]],
    ["/token-report", ["token", "honeypot"]],
    ["/x402/check", ["x402"]],
    ["/package", ["package", "risk"]],
    ["/price/token", ["crypto", "token", "price"]],
    // 19 Nov buyer analysis (0x72c5 router): the paid phrase is "web content extraction", not "scrape website".
    ["/extract", ["webpage to markdown", "markdown"]],
    // 31 Oct 2026: "Chat completions" (equal payers) sat above "LLM chat completions" for "chat completions": the phrase first.
    ["/ai/chat", ["chat completions", "llm"]],
    ["/ai/embed", ["embeddings", "openai compatible"]],
    // Bazaar search (22 Oct 2026) found "Domain lookup (DNS, WHOIS)" for "domain lookup" but not for "dns lookup",
    // and "Crypto token price" for "token price" but not for "crypto price": the task phrase must appear as written.
    ["/domain", ["dns lookup", "whois lookup"]],
    ["/domain-report", ["domain lookup"]],
    ["/sec/filings", ["sec filings"]],
    // 19 Nov buyer analysis (0x72c5 router): the literal question "is this token safe" is the paid phrase;
    // "honeypot token check" stays in the description/tags for the older measured intent.
    ["/token-report", ["token safe"]],
    ["/extract/rendered", ["web page to markdown"]],
    ["/check/x402-seller", ["x402 audit"]],
    ["/price/token", ["crypto price", "token price"]],
    ["/search", ["web search"]],
    ["/news", ["news headlines", "latest news"]], // 31 Oct: /news is the first tool real shoppers bought repeatedly; "crypto news" stays a tag
    ["/qr", ["qr code generator"]],
    ["/calc/loan", ["loan", "mortgage calculator"]],
    ["/calc/compound-interest", ["compound interest"]],
    ["/calc/age", ["age calculator"]],
    ["/calc/bmi", ["bmi calculator"]],
    ["/calc/tip", ["tip calculator"]],
    ["/text/lorem", ["lorem ipsum"]],
    ["/text/morse", ["morse code"]],
    ["/text/caesar", ["caesar cipher", "rot13"]],
    ["/xml/to-json", ["xml to json"]],
    ["/json/schema", ["json schema"]],
    ["/validate/luhn", ["luhn check", "card validation"]],
    ["/color", ["hex to rgb", "color"]],
    ["/time", ["timezone", "current time"]],
    ["/hyperliquid/candles", ["crypto candles", "ohlcv"]],
    ["/hyperliquid/indicators", ["technical indicators", "rsi", "macd"]],
    ["/hyperliquid/prices", ["all crypto prices", "crypto prices"]],
    ["/eth/call", ["eth call", "contract call"]],
    ["/hash", ["sha-256", "hash"]],
    ["/uuid", ["uuid"]],
    ["/units/convert", ["unit conversion"]],
    ["/text/stats", ["word count", "readability"]],
    ["/slug", ["slugify"]],
    ["/text/diff", ["text diff"]],
    ["/date/diff", ["date difference"]],
    ["/validate/isbn", ["isbn"]],
    ["/color/contrast", ["color contrast"]],
    ["/jwt/decode", ["jwt decode"]],
    ["/random/password", ["password generator"]],
    ["/sun", ["sunrise sunset"]],
    ["/fx", ["exchange rates", "forex"]],
    ["/wallet/balances", ["wallet balance", "usdc balance"]],
    ["/ai/classify", ["text classification"]],
    ["/ai/keywords", ["keyword extraction"]],
    ["/ai/extract-json", ["extract json"]],
    ["/econ/gdp", ["gdp", "world bank"]],
    ["/econ/inflation", ["inflation rate"]],
    ["/econ/population", ["population"]],
    ["/econ/unemployment", ["unemployment rate"]],
  ];
  for (const [path, words] of intents) for (const w of words) assert.ok(nameOf(path).includes(w), `${path}: "${nameOf(path)}" lacks "${w}"`);
});

// The Bazaar checks a listed tool by calling it with its published example (HTTP `input`, MCP `example`); an example
// its own schema rejects would fail that check and never list.
test("every tool's published example input validates against its own published input schema", async () => {
  const bazaar = await loadTypeScript(require.resolve("../src/lib/bazaar-extension.ts"));
  const ajv = new Ajv({ strict: false });
  for (const e of discovery.ENDPOINTS) {
    const schema = { type: "object", properties: bazaar.bazaarInputProperties(e), required: bazaar.requiredInputs(e) };
    const ok = ajv.validate(schema, bazaar.exampleInput(e));
    assert.ok(ok, `${e.path}: ${ajv.errorsText()}`);
  }
});
