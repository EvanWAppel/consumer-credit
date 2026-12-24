# DECISIONS — the Ledger

The durable *why*. One entry per decision with a **real trade-off** — what was chosen, what was rejected, and why. Append-only; newest at the bottom. The agent drafts the entry; the human confirms it.

## D-001 · 2026-12-24 · Rebuild in TypeScript, not ship the artifact as-is *(drafted — awaiting Evan's confirmation)*
**Chose:** a faithful rewrite to Vite + vanilla TypeScript, with pnpm, Vitest, Biome, tsc and prek, the same stack as federal-budget.
**Rejected:** TypeScript without a bundler (fewer tools, but no font or asset bundling); React or Svelte (a framework the plain-DOM page doesn't need); the portfolio's Python defaults.
**Why:** the loan model and formatting in pure modules can be unit-tested, and one stack across the interactive pages keeps them maintainable. This overrides the uv/pytest/ruff/ty defaults in the portfolio `CLAUDE.md` for this project only.

## D-002 · 2026-12-24 · Golden master against the frozen legacy page *(drafted — awaiting Evan's confirmation)*
**Chose:** keep the artifact as `legacy/index.html`, record its outputs across a fixed set of scenarios with jsdom, and require the TS build to match them exactly.
**Rejected:** rewriting freely with the artifact as a loose reference; unit tests against hand-computed expectations only.
**Why:** "faithful" needs an oracle. The legacy page shows what the model actually does, including quirks nobody would think to hand-compute. Cost: the legacy file stays in the repo, and jsdom needs stubs for layout and pointer APIs.

## D-003 · 2026-12-24 · Assets-only Cloudflare Worker via Workers Builds *(drafted — awaiting Evan's confirmation)*
**Chose:** a Worker with static assets only (`wrangler.jsonc`, no script), deployed by Workers Builds on merge to `main`, public repo.
**Rejected:** Cloudflare Pages (the siblings moved off it; the dashboard no longer offers its Git flow for new projects, movie-money D-006); Vercel (matches the general TS-frontend rule, but DNS is on Cloudflare and no interactive sibling uses it); a private repo.
**Why:** same host and deploy path as power-mix, movie-money, reactor-sim and fill-lake-mead. Cost: Workers Builds holds its own API token on Cloudflare's side, never in the repo; the config file and a pinned `wrangler` become part of the repo.

## D-004 · 2026-12-24 · Port data verbatim; Evan verifies *(drafted — awaiting Evan's confirmation)*
**Chose:** port the figures already in the artifact's code verbatim, with consistency tests. Evan spot-checks them against the cited sources.
**Rejected:** the agent re-verifying every rate and fee against the Fed, CFPB, Experian and FTC.
**Why:** these are public numbers already in code, so porting them doesn't break the "agent never inspects raw data" rule, and re-verification doesn't fit the weekend. Risk: an error carried over from the artifact survives the port. The golden master can't catch it, by design.

## D-005 · 2026-12-24 · Custom domain is the only URL; no PR previews *(drafted — awaiting Evan's confirmation)*
**Chose:** `workers_dev: false` and `preview_urls: false`, and Workers Builds preview builds switched off.
**Rejected:** Workers Previews for PR builds (fill-lake-mead D-009).
**Why:** one address, nothing stray to close later, and `wrangler deploy` otherwise re-enables `workers.dev` (movie-money D-008). Cost: changes are checked locally (`pnpm build && pnpm preview`, curl) before merge, not on a preview link.

## D-006 · 2026-12-24 · v1 departures from the artifact *(drafted — awaiting Evan's confirmation)*
**Chose:** drop the `window.claude.hot` hooks; self-host Geist; add OG/Twitter meta, an `og:image` and a favicon; enable Cloudflare Web Analytics; set computed widths through the CSSOM instead of inline `style=""`.
**Rejected:** a strictly byte-faithful port.
**Why:** the hooks served only the artifact runtime, and `localStorage` persistence remains. Self-hosting removes the only third-party request, and CSSOM writes let the CSP stay `self`-only apart from the analytics beacon without `'unsafe-inline'`. Goldens compare values, not raw markup, and exclude the hooks.
