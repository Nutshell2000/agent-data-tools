# Production operations

This repository serves the existing `agent-data-tools` Cloudflare Worker.

- Use a clean isolated checkout containing current `origin/main` for production. Preserve concurrent and uncommitted work in other checkouts.
- Deploy using `npm run deploy:production -- --expected-version <currently-deployed-worker-version-uuid>`. Use `--check-only` to inspect readiness without deploying. Read the current version with `wrangler deployments list` first.
- The guard requires clean-install CI for the exact source commit and refuses a changed production baseline. It is not an atomic Cloudflare lock. Coordinate a single production operator; other tools must not bypass it with a direct deploy or rollback from an older checkout.
- Keep previous immutable downloads and existing paid-order assets available. Private assets, credentials and operating evidence must stay outside public Git.
- Published HTTP and MCP API trials, free keys, and the PDF trial are off. Unpaid live HTTP calls return 402 and static samples remain available. If an offer is re-enabled, preserve the limits and shared budget in `src/lib/free-calls.ts` and `src/lib/free-budget.ts`. Free calls are not revenue. Never count readiness checks, tests, free calls or anonymous traffic as customer demand.
- Bazaar seeding is run by the operator only, with `scripts/seed-bazaar.mjs` and the buyer wallet listed in `OWNED_WALLETS`, so the settlements are self-payments, excluded from `/revenue` and never counted as demand. Each tool is paid at most once. No other self-payments, and no payments by agents.
- Verify live buying instructions, prices, free quotes and the receipt endpoint after deployment. Funded HTTP and MCP delivery require separate customer evidence.
