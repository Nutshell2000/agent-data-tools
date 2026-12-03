# Claude and ChatGPT directory submission kit

Paste-ready answers for the two app directories. The owner submits (the Claude directory needs a paid Claude
plan at claude.ai/directory/manage; ChatGPT apps need OpenAI business or individual verification).
Update docs/listings.md when submitted. Facts only: no usage, customer or uptime claims beyond /status.

## ChatGPT review

Use the dedicated server `https://agent-data-tools.revmesh2074.workers.dev/mcp/chatgpt` with OAuth, dynamic client registration and PKCE S256. Its protected-resource metadata lives at `/.well-known/oauth-protected-resource/mcp/chatgpt`. Leave static OAuth credentials empty when using dynamic registration.

Connect the server, choose **Continue** on its consent page and allow the browser to return to ChatGPT. No login, email verification, API key or purchase is required. Ask for the current UTC time. The `time` tool should return a timestamp. This server offers a restricted free catalog and applies its own daily usage limits.

## Claude connection

- Server URL: `https://agent-data-tools.revmesh2074.workers.dev/mcp/account`
- Transport: Streamable HTTP
- Authentication: OAuth 2.1 with dynamic client registration and PKCE (S256); metadata at
  `/.well-known/oauth-protected-resource/mcp/account` and `/.well-known/oauth-authorization-server`
- Sign-in page: paste a prepaid credit key, or "Continue with free calls" (no account, no key)
- Privacy: `/privacy` · Terms: `/terms` · Support: `/support` (email in the page)
- Icon: `/logo.png` (512×512) · Preview image: `/og.png`

## Name and descriptions

- Name: Agent Data Tools
- One line: Live data lookups for AI assistants: token prices, sanctions checks, chain data, web and PDF reading.
- Description: Agent Data Tools gives your assistant read access to live public data: token prices and wallet
  values from on-chain pools, OFAC sanctions screening and a one-call counterparty check, blockchain reads on
  Base, Ethereum, Arbitrum, Optimism and Polygon, company and domain lookups, and clean text from web pages,
  JavaScript apps, PDFs and RSS feeds. Every signed-in person gets 10 free calls on the tools that only compute or look up public data; AI tools and every later call use prepaid credits
  bought on our website pay per call (most calls $0.003). Failed calls are never charged. Nothing is bought,
  sent or changed on the user's behalf: the tools only read data.
- Category: Data / Research (secondary: Finance)

## How Claude account-server payment works (for the reviewer's policy questions)

- No purchase happens inside the assistant. Credits are bought on our own website (`/credits`, Stripe), and
  the user signs in with the resulting key. Directory users can use 10 free calls without paying (not on AI, speech, image, rendering or search tools).
- Tools never move funds, sign transactions or place orders. They read public data and return JSON.
- Each successful call spends credits from the signed-in user's own prepaid balance; failed calls refund
  automatically. Tools are annotated readOnlyHint=true (they read or compute and change nothing in the
  user's environment), destructiveHint=false, idempotentHint=false (a repeat is charged again) and
  openWorldHint=true; the charge is stated in every description. The directory form's "Read only"
  capability matches these annotations since 1.35.1.

## Directory policy fit

The directory policy excludes servers that use AI models to generate images, video or audio, so the
signed-in server `/mcp/account` (and `/mcp/account/<bundle>`) omits `/image` and `/ai/speech` (173 tools);
they stay on the open `/mcp` and over HTTP. Tool descriptions carry no instructions about model
behaviour; a mention of a sibling tool ("for the fee a past transaction paid use eth_receipt") is routing
help, not an instruction.

## Claude reviewer test instructions

1. Add the connector with the URL above and sign in with "Continue with free calls".
2. Try the example prompts below. Each uses one or two of the 10 free calls.
3. AI, rendering, screenshot, transcription and search tools are excluded from free calls and answer with a
   clear message. To test those, use the reviewer key provided in the submission form (The owner: buy a $5
   pack, paste the key into the form's private notes, and record it as an owner purchase, not revenue).

## Example prompts (each works with free calls)

1. "Is the address 0x098B716B8Aaf21512996dC57EB0615e2383E2f96 on the OFAC sanctions list?" → sanctions_check
2. "Before I pay 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 on Base, check the counterparty." → check_counterparty
3. "What is the current USD price of WETH on Base?" → price_token
4. "Read https://example.com/ and summarize the main points." → extract
5. "What are the latest 5 posts on https://github.blog/feed/?" → feed
6. "What's the ETH balance of vitalik.eth on Ethereum?" → ens + eth_balance

## Tool list

`GET /.well-known/mcp/server-card.json` lists every tool with its title, price and output schema; the MCP
`tools/list` on the server URL returns the same tools with titles and annotations.
