// The one public install document for this service's MCP server (29 Nov 2026).
//
// The repository carries llms-install.md for its own contributors, but that repository is private, so nobody
// outside it can read it: the Cline marketplace submission's links to it and to docs/assets/logo-400.png
// answer 404, and the "local stdio through npm" path it names (`npx -y agent-data-tools mcp`) resolves to a
// 1.4.1 package that predates the hosted server and the current reader client. Every reviewer and every
// agent therefore got dead ends where the install was described. This document is the public, generated
// replacement: one stable URL, derived from the same constants as the rest of the docs, and no typed
// numbers, prices or promises.
import { SERVICE_ID, SERVICE_NAME } from "../discovery";
import { READER_VERSION } from "../discovery";
import { CREDIT_PACKS, USDC_PACKS, usdcPackPath } from "../lib/credits";
import { FREE_CALLS_PER_CALLER, FREE_CALLS_PER_DAY, FREE_HTTP_CALLS_PER_CALLER, FREE_KEY_CALLS_PER_MONTH, FREE_NOT_FOR, FREE_TOOLS_KIND } from "../lib/free-calls";
import { NETWORK_NAMES, SOLANA_NETWORK } from "../lib/networks";
import { SUPPORT_EMAIL } from "../endpoints";
import type { FirstCallFacts } from "../lib/first-call";

const networksOf = (f: FirstCallFacts) => f.networks.map((n) => (n === SOLANA_NETWORK ? "Solana" : NETWORK_NAMES[n] ?? n)).join(", ");

/** GET /llms-install.md: how to install this service as an MCP server, with the checks a reviewer runs. */
export function installMcpMarkdown(origin: string, f: FirstCallFacts): string {
  const [starter] = CREDIT_PACKS;
  const usdcLead = USDC_PACKS.find((p) => p.usdCents === 500) ?? USDC_PACKS[0];
  const free = f.trials
    ? `No API key or wallet is needed to start: \`trial=1\` on a GET gives every caller ${FREE_HTTP_CALLS_PER_CALLER} free successful calls over HTTP and an MCP client ${FREE_CALLS_PER_CALLER}, spent automatically before any payment. They run ${FREE_TOOLS_KIND} (${FREE_NOT_FOR}); failed calls are never charged and at most ${FREE_CALLS_PER_DAY.toLocaleString("en-US")} free calls a day run in total. A tool's 402 answer opens with \`freeTrial\` naming the exact URL while the free calls cover it.`
    : `Free calls are switched off right now, so \`sample=1\` gives a static example of what a tool returns.`;
  return `# Install ${SERVICE_NAME} as an MCP server

${SERVICE_NAME} (id \`${SERVICE_ID}\`) is a **hosted** MCP server: there is nothing to clone, build or install as a
package. Pick one of the two entries below, restart your client, and the tools are there. Every tool is one
request returning JSON at a fixed price, and failed calls are never charged.

## 1. Remote, streamable HTTP (preferred)

Add this to your MCP client's configuration (\`cline_mcp_settings.json\` for Cline):

\`\`\`json
{
  "mcpServers": {
    "agent-data-tools": {
      "type": "streamableHttp",
      "url": "${origin}/mcp/compact"
    }
  }
}
\`\`\`

\`/mcp/compact\` exposes three tools that cover the whole catalogue:

- \`find_tool\` — describe a job in plain words and get the exact tool, inputs and price for it (free).
- \`tool_details\` — one tool's inputs, output shape and price (free).
- \`call_tool\` — run any tool; \`{"name":"time","arguments":{"zone":"Europe/Lisbon"}}\` answers \`localTime\`.

Use \`${origin}/mcp/all\` instead when a client prefers every tool as its own definition. With a prepaid key
send \`Authorization: Bearer adt_…\` on the MCP request, or connect \`${origin}/mcp/k/<key>\` when the client
cannot set headers.

## 2. Local stdio adapter, when the client only starts commands

${readerDownload(origin)}, then point the client at the file:

\`\`\`json
{
  "mcpServers": {
    "spellzcode-reader": {
      "command": "node",
      "args": ["/absolute/path/to/reader-mcp.mjs"]
    }
  }
}
\`\`\`

That adapter is capped: free quotes, and buying only by an explicit opt-in with a session budget (see
${origin}/guides/local-mcp). There is no npm package to install — the hosted server above is the supported
way to reach every tool.

## Verify the installation

1. \`find_tool\` with \`{"need":"current time in a city"}\` — it answers with the tool to call and its price.
2. \`call_tool\` with \`{"name":"time","arguments":{"zone":"Europe/Lisbon"}}\` — a JSON answer with
   \`localTime\` means the server works end to end.
3. \`GET ${origin}/find?need=<a job in plain words>\` over HTTP answers the same way for a non-MCP client.

## What a call costs, and how to pay

${free}

- **Card, prepaid credits**: ${origin}/credits — from $${starter.usdCents / 100} for ${starter.credits.toLocaleString("en-US")} credits
  (1 credit = $${(starter.usdCents / 100 / starter.credits).toFixed(3)}). The key is shown right after payment; the same key works on
  every tool and over MCP.
- **x402, USDC per call**: call any tool URL and read the 402. It carries the terms in the
  \`PAYMENT-REQUIRED\` header (x402 v2, exact scheme; ${networksOf(f)}) and repeats them in the body; sign and
  retry with \`PAYMENT-SIGNATURE\`. Every tool with its terms: ${origin}/.well-known/x402
${f.mpp.length ? `- **MPP**: the same 402 carries a \`WWW-Authenticate: Payment\` challenge (${f.mpp.join(", ")}), answered in \`Authorization: Payment\`.` : ""}${usdcLead ? `
- **USDC prepaid**: GET ${origin}${usdcPackPath(usdcLead)} with an x402 client pays $${usdcLead.usdCents / 100} once and returns a key
  with ${usdcLead.credits.toLocaleString("en-US")} credits; later calls need no payment each.` : ""}${f.freeKeys ? `
- **Free key by e-mail**: POST \`{"email":"you@example.com"}\` to ${origin}/keys/free — ${FREE_KEY_CALLS_PER_MONTH} successful calls each calendar month.` : ""}

## The rest of the documentation

- ${origin}/llms.txt — the short service brief with a first call that needs no key.
- ${origin}/llms-full.txt — every tool with its inputs and an example.
- ${origin}/openapi.json — OpenAPI 3.1 for code generation.
- ${origin}/tools — the catalogue by category, for people.
- ${origin}/discovery/resources — the signed seller record other agents check before paying.
- Support: ${SUPPORT_EMAIL}
`;
}

/** The current reader client's file name and checksum, so the stdio entry points at something specific. */
function readerDownload(origin: string): string {
  return `Download \`${origin}/clients/reader/${READER_VERSION}/reader-mcp.mjs\` (checksum: \`${origin}/clients/reader/${READER_VERSION}/reader-mcp.mjs.sha256\`).`;
}