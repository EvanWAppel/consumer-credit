# TASKS — consumer-credit

`[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked.

All groups run **linear** (decided in the interview). There is one branch per group, a PR per
group, and a fresh-context review before each merge to `main`.

## G0 · Requirements
- [x] T-R01 PRD, TASKS and DECISIONS drafted from the interview; Evan confirmed 2026-12-24
- [x] T-R02 Switch `CLAUDE.md`/`AGENTS.md` toolchain rules from Python to TypeScript

## G1 · Scaffold
- [x] T-S01 Create public repo `EvanWAppel/consumer-credit`, push, apply branch protection
- [x] T-S02 pnpm + Vite + strict TS + Vitest (jsdom) + Biome; scripts `dev build test lint typecheck check`
- [x] T-S03 prek hooks: Biome, tsc, Vitest
- [x] T-S04 `.gitignore` for `node_modules/`, `dist/`, `.wrangler/`; set `project.toml` `[commands]` to pnpm
- [x] T-S05 GitHub Actions CI (lint, typecheck, test, build); required status check on `main`

## G2 · Oracle
- [x] T-O01 jsdom harness that loads `legacy/index.html`. In `beforeParse`, stub `ResizeObserver` and `clientWidth`/`clientHeight` getters on the SVG prototype (settable per scenario), and add a `MouseEvent`-based `PointerEvent` fallback if jsdom lacks one. Fresh JSDOM with a real URL per scenario so `localStorage` doesn't leak; the reload scenario carries `credit-sim-1` into the second instance explicitly
- [x] T-O01b Normalized snapshot of all of `<main>` (text, `hidden`, the PRD's attribute list, input values; inline styles and SVG attributes as sorted property maps). Exclude tooltip `left` (fake `offsetWidth`) and focus restore
- [x] T-O01c Legacy-internals helper: read `legacy/index.html` as text, evaluate its two script blocks in `node:vm` with a minimal DOM and appended export lines, so `fm`, `usd`, `pct`, `span`, `minPay`, `sim`, `irr`, `fresh`, `P` and `TIERS` can be called directly (D-007). Never edits the file
- [x] T-O02 Scenario list: default; 6 products × 3 tiers; repay modes (incl. pay slider hidden outside Fixed, and its min/max after amount and rate changes); 5 presets (car preset sets K=14); each control at min/max; default via button, slider and chart drag; assumption edit + reset (reset clears the default-share override); portfolio slider; hover tooltip; store-card back-interest; save-and-reload round trip. Chart scenarios at three sizes (desktop, 1000px height, 600px height)
- [x] T-O03 Record goldens to `test/golden/*.json`; harness test asserts the legacy page matches its own goldens

## G3 · Data (test-first)
- [x] T-D01 `src/format.ts` (`fm`, `usd`, `pct`, `span`) cross-checked against legacy internals via the T-O01c helper
- [x] T-D02 `src/data/products.ts` + `tiers.ts`; tests: six products, tiered arrays length 3, assumption keys, kinds
- [x] T-D03 `src/data/presets.ts` + `sources.ts`; tests: presets reference real products, source order kept

## G4 · Model (test-first, against goldens)
- [x] T-M01 `sim()`, `minPay()`, `irr()`, `fresh()` as pure functions; per-product schedule tests
- [x] T-M02 Derived view: readout and say-line text, ledgers, default lists, pros/cons, portfolio, comparison, table rows
- [x] T-M03 Chart geometry: scales, ticks, paths, end labels, handle position
- [x] T-M04 State load from `credit-sim-1` (no `claude.hot`), K clamping. Match legacy's validation exactly: accept any saved state whose product id exists. Anything stricter is a behavior change and needs a DECISIONS entry first

## G5 · UI (test-first, against goldens)
- [ ] T-U01 Port CSS verbatim; `index.html` shell
- [ ] T-U02 Render products, controls, readout, ledgers, sections, table; widths via CSSOM (no inline `style=""`)
- [ ] T-U03 Events: products, controls, presets, assumptions, reset, default button and slider, portfolio, persistence
- [ ] T-U04 Chart: SVG render, hover crosshair + tooltip, drag handle with pointer capture (handle `cursor`/`touch-action` via a class, not an inline style), resize
- [ ] T-U05 DOM golden test: TS build reproduces every scenario via `play(s, bootTs)`. Colours written as `var()` shorthands are compared raw (jsdom's CSSOM drops them), so the port must keep writing them in a form `getAttribute("style")` shows. Plus a CSP test: no `style` attribute written as markup, no inline `<script>`, no `on*` attribute in the built HTML or any rendered scenario (jsdom doesn't enforce CSP)
- [ ] T-U06 CSS parity test: built CSS keeps every legacy rule, including `light-dark()` and both breakpoints; pin `build.cssTarget`. Also check that the class replacing each entry in `STATIC_STYLES` (D-009) carries the same declarations, since DOM goldens drop those styles

## G6 · Launch polish
- [ ] T-P01 Self-host Geist (@fontsource)
- [ ] T-P02 OG/Twitter meta, `og:image`, favicon
- [ ] T-P03 `public/_headers`: strict CSP (no `'unsafe-inline'`; `script-src` adds `https://static.cloudflareinsights.com`, `connect-src` adds `https://cloudflareinsights.com`), HSTS, nosniff, referrer, frame-ancestors

## G7 · Deploy
- [ ] T-L01 `wrangler.jsonc` (assets-only, `./dist`, `workers_dev: false`, `preview_urls: false`, custom domain in `routes` with `custom_domain: true`); pin `wrangler` dev dependency. `compatibility_date` no later than the bundled `workerd` (federal-budget PR #7), with a test. Check `wrangler deploy` works with `workerd: false` in `pnpm-workspace.yaml`
- [ ] T-L02 Evan connects the repo in Workers Builds (build `pnpm build`, deploy `npx wrangler deploy`), previews off, enables Web Analytics. Workers have no Pages-style toggle: the beacon comes from the zone's automatic setup on the proxied custom domain and reports to the site's own `/cdn-cgi/rum`, which `connect-src 'self'` already allows (federal-budget D-010). Curl the live page for the beacon; if it isn't injected, add the beacon `<script>` tag to `index.html`. federal-budget's Workers Builds were still failing at 2026-12-24 (cause unknown, pnpm 9 fallback suspected); if ours fail, the build log is reachable only by Evan, and `PNPM_VERSION=11.29.1` as a build variable is the first fix to try
- [ ] T-L03 Custom domain `consumer-credit.evanappel.me` goes live from the `wrangler.jsonc` route on first deploy
- [ ] T-L04 curl smoke test of live domain; confirm `*.workers.dev` is off
- [ ] T-L05 Update `project.toml` (`deploy.host` per BLOCKED.md), README; refresh domain atlas
