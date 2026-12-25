# DECISIONS — the Ledger

The durable *why*. One entry per decision with a **real trade-off** — what was chosen, what was rejected, and why. Append-only; newest at the bottom. The agent drafts the entry; the human confirms it.

## D-001 · 2026-12-24 · Rebuild in TypeScript, not ship the artifact as-is · confirmed by Evan 2026-12-24
**Chose:** a faithful rewrite to Vite + vanilla TypeScript, with pnpm, Vitest, Biome, tsc and prek, the same stack as federal-budget.
**Rejected:** TypeScript without a bundler (fewer tools, but no font or asset bundling); React or Svelte (a framework the plain-DOM page doesn't need); the portfolio's Python defaults.
**Why:** the loan model and formatting in pure modules can be unit-tested, and one stack across the interactive pages keeps them maintainable. This overrides the uv/pytest/ruff/ty defaults in the portfolio `CLAUDE.md` for this project only.

## D-002 · 2026-12-24 · Golden master against the frozen legacy page · confirmed by Evan 2026-12-24
**Chose:** keep the artifact as `legacy/index.html`, record its outputs across a fixed set of scenarios with jsdom, and require the TS build to match them exactly.
**Rejected:** rewriting freely with the artifact as a loose reference; unit tests against hand-computed expectations only.
**Why:** "faithful" needs an oracle. The legacy page shows what the model actually does, including quirks nobody would think to hand-compute. Cost: the legacy file stays in the repo, and jsdom needs stubs for layout and pointer APIs.

## D-003 · 2026-12-24 · Assets-only Cloudflare Worker via Workers Builds · confirmed by Evan 2026-12-24
**Chose:** a Worker with static assets only (`wrangler.jsonc`, no script), deployed by Workers Builds on merge to `main`, public repo.
**Rejected:** Cloudflare Pages (the siblings moved off it; the dashboard no longer offers its Git flow for new projects, movie-money D-006); Vercel (matches the general TS-frontend rule, but DNS is on Cloudflare and no interactive sibling uses it); a private repo.
**Why:** same host and deploy path as power-mix, movie-money, reactor-sim and fill-lake-mead. Cost: Workers Builds holds its own API token on Cloudflare's side, never in the repo; the config file and a pinned `wrangler` become part of the repo.

## D-004 · 2026-12-24 · Port data verbatim; Evan verifies · confirmed by Evan 2026-12-24
**Chose:** port the figures already in the artifact's code verbatim, with consistency tests. Evan spot-checks them against the cited sources.
**Rejected:** the agent re-verifying every rate and fee against the Fed, CFPB, Experian and FTC.
**Why:** these are public numbers already in code, so porting them doesn't break the "agent never inspects raw data" rule, and re-verification doesn't fit the weekend. Risk: an error carried over from the artifact survives the port. The golden master can't catch it, by design.

## D-005 · 2026-12-24 · Custom domain is the only URL; no PR previews · confirmed by Evan 2026-12-24
**Chose:** `workers_dev: false` and `preview_urls: false`, and Workers Builds preview builds switched off.
**Rejected:** Workers Previews for PR builds (fill-lake-mead D-009).
**Why:** one address, nothing stray to close later, and `wrangler deploy` otherwise re-enables `workers.dev` (movie-money D-008). Cost: changes are checked locally (`pnpm build && pnpm preview`, curl) before merge, not on a preview link.

## D-006 · 2026-12-24 · v1 departures from the artifact · confirmed by Evan 2026-12-24
**Chose:** drop the `window.claude.hot` hooks; self-host Geist; add OG/Twitter meta, an `og:image` and a favicon; enable Cloudflare Web Analytics; set computed widths through the CSSOM instead of inline `style=""`.
**Rejected:** a strictly byte-faithful port.
**Why:** the hooks served only the artifact runtime, and `localStorage` persistence remains. Self-hosting removes the only third-party request, and CSSOM writes let the CSP stay `self`-only apart from the analytics beacon without `'unsafe-inline'`. Goldens compare values, not raw markup, and exclude the hooks.

## D-007 · 2026-12-24 · Goldens snapshot all of `<main>`; legacy internals via script extraction · confirmed by Evan 2026-12-24
**Chose:** each golden is a normalized snapshot of everything under `<main>`, with inline styles and SVG attributes recorded as property maps rather than raw markup. Pure legacy functions are reached by reading `legacy/index.html` as text and evaluating its script blocks in `node:vm`, with a few appended lines that export the names the tests need.
**Rejected:** recording a hand-picked list of regions (review of PR #1 showed it missed the pay slider's visibility, the back-interest sentence and the control panels); recording the chart's raw SVG (it would lock in the drag handle's inline style, which the strict CSP forbids); checking formatters only through DOM output (weaker and indirect); exposing internals by editing the oracle (forbidden by D-002).
**Why:** a full snapshot catches what a list forgets, and property maps let the port move styles to the CSSOM (D-006) and still match. Cost: goldens are larger and noisier to diff. The vm helper depends on the legacy file having exactly two inline script blocks, and a test asserts that.

## D-008 · 2026-12-24 · UI-block internals come from a booted in-memory copy (amends D-007) · confirmed by Evan 2026-12-25
**Chose:** the model block (`P`, `TIERS`, `minPay`, `sim`, `irr`, `fresh`) is evaluated in a bare `node:vm` context, as D-007 says. The UI block's formatters (`fm`, `usd`, `pct`, `span`, `PRE`) are read from an in-memory copy of the page that has one line inserted before the block's closing brace, booted in jsdom, which is how federal-budget does it.
**Rejected:** hand-building a "minimal DOM" for `node:vm`. The UI block touches about 40 element ids during boot, so the stub would grow into a second, worse jsdom.
**Why:** the file on disk is still never edited (a test pins its SHA-256 and its two script blocks). Cost: the exposer depends on the UI block ending in `}</script>`. It throws a clear error if that ever changes, which can only happen if someone edits the oracle.

## D-009 · 2026-12-24 · Goldens drop the legacy page's fixed inline styles · confirmed by Evan 2026-12-24
**Chose:** the snapshot drops a named list of six fixed `style` strings (`STATIC_STYLES`: three margins, the preset buttons' `flex-basis`/`text-align`, the comparison header's `border`/`padding-top`, its bold names and the chart handle's `cursor`/`touch-action`). They are matched against the whole raw attribute, and a test pins the list to the oracle. The CSS parity test (T-U06) checks that the port's replacement classes carry the same rules.
**Rejected:** keeping them in the goldens. The port moves them to classes for the strict CSP (D-006), so every DOM golden would mismatch on both the style map and the class list, or G5 would need a class-to-style mapping.
**Why:** review of PR #3 found the contradiction. Exact whole-string matching means a computed style can never be dropped by accident. Cost: a port that loses one of those margins passes the DOM goldens, so the CSS test is the only guard for them.

## D-010 · 2026-12-25 · A saved product id must be one of the six names, as a plain string *(drafted — awaiting Evan's confirmation)*
**Chose:** `load()` accepts a saved state only when its product id is a string naming one of the six products' own keys (`typeof id === "string"` and `Object.hasOwn`). Anything else gives the initial state.
**Rejected:** copying legacy's `P[d.S.id]` check, which diverges in two ways. (1) An inherited property such as `"constructor"`, `"toString"` or `"__proto__"` is truthy, so `fresh()` reads `amt` of a function and the page throws at boot, leaving it blank. (2) An array such as `["card"]` coerces to `"card"`, so legacy loads it and carries the array as `S.id` from then on, relying on loose comparisons everywhere.
**Why:** found while writing T-M04's tests (1) and in review of PR #5 (2). Only hand-edited or corrupted `localStorage` reaches either. A blank page is no behavior worth keeping, and reproducing (2) would mean coercing the id at every use. Everything else about restore stays as loose as legacy's (D-012 below), and twenty other saved inputs are tested byte for byte against the legacy page's own restore. These are the port's only deliberate divergences from the oracle so far; both are unit-tested and appear in no golden.

## D-011 · 2026-12-25 · Ship the stylesheet unminified *(drafted — awaiting Evan's confirmation)*
**Chose:** `build.cssMinify: false`. The built CSS is the legacy sheet plus `src/styles/static.css`, identical apart from whitespace and comments, and T-U06 checks that.
**Rejected:** Vite's default CSS minifier. It reorders declarations within a rule, and on `body` it moved the `font` shorthand after `font-variant-numeric`, which resets it, so every number on the page would lose its tabular figures. It also rewrites `max-width` media queries to range syntax, `::before` to `:before`, and splits selector lists.
**Why:** fidelity, and a parity test that can stay exact. Cost: about 9 KB of CSS instead of 7 KB before compression, roughly 2 KB after; the page has no other CSS.

## D-012 · 2026-12-25 · Restored state is typed but not validated *(drafted — awaiting Evan's confirmation)*
**Chose:** `load()` returns the legacy-style merge typed as `Saved`, with a doc comment saying it is unvalidated. The DOM layer reads the stop point only through `view().K`, which clamps it to a number, and compares option values loosely where legacy did (`looseEq`).
**Rejected:** a separate loose `RawSaved` type with a normalizing step (review of PR #5's suggestion). Any normalization beyond legacy's would change behavior for odd saved values, which the faithful-port goal rules out.
**Why:** the twenty saved-input tests pin the loose behavior byte for byte. Cost: TypeScript can't warn G5 code that a field might be a string; the doc comment and `looseEq` carry that instead.
