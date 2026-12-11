# Production operations

This repository serves the existing `agent-data-tools` Cloudflare Worker.

- Use a clean isolated checkout containing current `origin/main` for production. Preserve concurrent and uncommitted work in other checkouts.
- Deploy using `npm run deploy:production -- --expected-version <currently-deployed-worker-version-uuid>`. Use `--check-only` to inspect readiness without deploying. Read the current version with `wrangler deployments list` first.
- The guard requires clean-install CI for the exact source commit and refuses a changed production baseline. It is not an atomic Cloudflare lock. Coordinate a single production operator; other tools must not bypass it with a direct deploy or rollback from an older checkout.
- Keep previous immutable downloads and existing paid-order assets available. Private assets, credentials and operating evidence must stay outside public Git.
- Free calls are on: 1,000 a day in total (browser-style callers at most 700), and never on a metered or capacity-limited tool (`FREE_EXCLUDED_METERED` in `src/lib/capacity.ts`: nothing that can spend model money, browser rendering, paid search or resold data; `tests/free-metered.test.cjs` reads the handlers' source and fails when a new one is missing). Plain HTTP `trial=1` gives 3 calls per caller and never `/pdf/text`; MCP gives 10 per caller (`src/lib/free-calls.ts`). Free voice keys, the free transcription trial and free keys by e-mail are off. Keep plain unpaid HTTP requests answering 402 and the approved price floor intact. Free calls are not revenue. Never count readiness checks, tests, free calls or anonymous traffic as customer demand.
- Bazaar seeding is run by the operator only, with `scripts/seed-bazaar.mjs` and the buyer wallet listed in `OWNED_WALLETS`, so the settlements are self-payments, excluded from `/revenue` and never counted as demand. Each tool is paid at most once. No other self-payments, and no payments by agents.
- Verify live buying instructions, prices, free quotes and the receipt endpoint after deployment. Funded HTTP and MCP delivery require separate customer evidence.

# Working alongside other agents

Several coding agents (Claude, Codex, opencode) work in this repository. These rules keep them from undoing each other.

- **One coordinator.** The Claude session the owner names as coordinator sets priorities and merges. When it is not
  available, Codex acts as coordinator under the same rules. Every other session works on its own branch and opens a
  pull request; it does not merge, release or deploy.
- **Lanes.** Name the branch after the agent and the job (`claude/…`, `codex/…`, `opencode/…`). Before you start, list
  the open pull requests; if one already touches the same tool or file for the same job, comment there instead of
  opening a second one.
  - Claude: tool correctness and the listings' review points (what directories and gateways asked to fix).
  - Codex: the people's site (glyphcall.com pages, Studio hand-off, checkout journeys).
  - opencode: reliability (paid failures, readers, `/status` classes) and tests.
- **No price changes without the owner.** Repricing is paused. A pull request that changes a price must quote the
  owner's approval in its description; without it, do not open one.
- **Versions.** Never pick a version number by hand. `scripts/bump-version.mjs` runs only in the release, on the release
  branch, so two open pull requests can never claim the same version.
- **Releases.** Only the coordinator (or the owner) runs `scripts/release.ps1`, one release at a time, carrying every
  finished, merged change.
- **Stale work.** A pull request with no activity for 14 days is closed with a note; its branch is kept, and it can be
  reopened after a rebase on main.
