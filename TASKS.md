# TASKS — consumer-credit

`[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked.

All groups run **linear** (decided in the interview). There is one branch per group, a PR per
group, and a fresh-context review before each merge to `main`.

## G0 · Requirements
- [~] T-R01 PRD, TASKS and DECISIONS drafted from the interview; awaiting Evan's confirmation
- [x] T-R02 Switch `CLAUDE.md`/`AGENTS.md` toolchain rules from Python to TypeScript

## G1 · Scaffold
- [ ] T-S01 Create public repo `EvanWAppel/consumer-credit`, push, apply branch protection (needs Evan's go-ahead)
- [ ] T-S02 pnpm + Vite + strict TS + Vitest (jsdom) + Biome; scripts `dev build test lint typecheck check`
- [ ] T-S03 prek hooks: Biome, tsc, Vitest
- [ ] T-S04 `.gitignore` for `node_modules/`, `dist/`, `.wrangler/`; set `project.toml` `[commands]` to pnpm
- [ ] T-S05 GitHub Actions CI (lint, typecheck, test, build); required status check on `main`

## G2 · Oracle
- [ ] T-O01 jsdom harness that loads `legacy/index.html`. Stub `ResizeObserver`, SVG `clientWidth`/`clientHeight`, `getBoundingClientRect`, `setPointerCapture` *before* the script runs. Fresh JSDOM with a real URL per scenario so `localStorage` doesn't leak
- [ ] T-O02 Scenario list: default; 6 products × 3 tiers; repay modes; 5 presets; each control at min/max; default via button, slider and chart drag; assumption edit + reset; portfolio slider; hover tooltip; save-and-reload round trip
- [ ] T-O03 Record goldens to `test/golden/*.json`; harness test asserts the legacy page matches its own goldens

## G3 · Data (test-first)
- [ ] T-D01 `src/format.ts` (`fm`, `usd`, `pct`, `span`) cross-checked against legacy internals
- [ ] T-D02 `src/data/products.ts` + `tiers.ts`; tests: six products, tiered arrays length 3, assumption keys, kinds
- [ ] T-D03 `src/data/presets.ts` + `sources.ts`; tests: presets reference real products, source order kept

## G4 · Model (test-first, against goldens)
- [ ] T-M01 `sim()`, `minPay()`, `irr()`, `fresh()` as pure functions; per-product schedule tests
- [ ] T-M02 Derived view: readout and say-line text, ledgers, default lists, pros/cons, portfolio, comparison, table rows
- [ ] T-M03 Chart geometry: scales, ticks, paths, end labels, handle position
- [ ] T-M04 State load/validate from `credit-sim-1` (no `claude.hot`), K clamping

## G5 · UI (test-first, against goldens)
- [ ] T-U01 Port CSS verbatim; `index.html` shell
- [ ] T-U02 Render products, controls, readout, ledgers, sections, table; widths via CSSOM (no inline `style=""`)
- [ ] T-U03 Events: products, controls, presets, assumptions, reset, default button and slider, portfolio, persistence
- [ ] T-U04 Chart: SVG render, hover crosshair + tooltip, drag handle with pointer capture, resize
- [ ] T-U05 DOM golden test: TS build reproduces every scenario
- [ ] T-U06 CSS parity test: built CSS keeps every legacy rule, including `light-dark()` and both breakpoints; pin `build.cssTarget`

## G6 · Launch polish
- [ ] T-P01 Self-host Geist (@fontsource)
- [ ] T-P02 OG/Twitter meta, `og:image`, favicon
- [ ] T-P03 `public/_headers`: strict CSP (no `'unsafe-inline'`; `script-src` adds `https://static.cloudflareinsights.com`, `connect-src` adds `https://cloudflareinsights.com`), HSTS, nosniff, referrer, frame-ancestors

## G7 · Deploy
- [ ] T-L01 `wrangler.jsonc` (assets-only, `./dist`, `workers_dev: false`, `preview_urls: false`); pin `wrangler` dev dependency
- [ ] T-L02 Evan connects the repo in Workers Builds (build `pnpm build`, deploy `npx wrangler deploy`), previews off, enables Web Analytics
- [ ] T-L03 Custom domain `consumer-credit.evanappel.me`
- [ ] T-L04 curl smoke test of live domain; confirm `*.workers.dev` is off
- [ ] T-L05 Update `project.toml`, README; refresh domain atlas
