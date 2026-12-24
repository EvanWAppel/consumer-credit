# PRD — consumer-credit

**Status:** confirmed by Evan 2026-12-24 (Requirements interview). **Target:** live at
`https://consumer-credit.evanappel.me` by Sunday 2026-12-27.

## What it is

An interactive simulator of US consumer credit. The reader picks one of six products (credit
card, store card, personal loan, car loan, pay in 4, payday loan), sets the amount, credit
score, rate and how it is repaid, and sees two numbers: what the borrower pays in total and
what the issuer earns after its own costs. A timeline chart draws both running totals. An
orange "Stop paying" pointer can be dragged along the chart to show what default does to each
side. Below the chart: a two-sided ledger, the effects of default, pros and cons, a portfolio
view of how many defaults the issuer can absorb, a per-$100 comparison of all six products,
editable assumptions, a payment-by-payment table and sources.

The page already exists. It was built as a claude.ai artifact ("Consumer credit simulator") and
imported as `legacy/index.html`: one 38 KB file with all of its data, model, styling and UI
inline. This project rebuilds it as a proper TypeScript codebase without changing what a reader
sees.

## Goals

1. **Faithful port.** The rebuilt page matches the artifact's layout, products, controls,
   presets, copy, numbers, chart, drag-to-default, dark mode and saved state. A reader moving
   from one to the other should notice nothing.
2. **Proof of faithfulness.** The old page is the oracle. A test harness drives it through a
   fixed set of scenarios, records every number and string it shows, and the new build has to
   reproduce them exactly.
3. **Real unit tests.** Product data, the `sim()` loan model, the IRR solver and formatting live
   in pure TypeScript modules that can be tested without a browser.
4. **Shipped.** Hosted on Cloudflare as an assets-only Worker at the subdomain, with HTTPS,
   security headers, social previews and cookieless analytics.

## Non-goals (v1)

- New products, new controls, new copy or a redesign. Fixes are limited to bugs the port
  uncovers, and each one is logged in `DECISIONS.md`.
- Re-verifying the figures against primary sources. They are ported verbatim; Evan spot-checks
  them (see Data).
- Shareable scenario URLs, accounts, or any server-side code. The site is static.
- PR preview URLs. The custom domain is the only URL (D-005).

## Users

Curious general readers arriving from a shared link, on a phone as often as a desktop. They
have used credit but have never seen it from the lender's side.

## Functional requirements

Carried over from the artifact unchanged:

| Area | Behavior |
|---|---|
| Products | Six buttons: card, store card, personal loan, car loan, pay in 4, payday loan; active one pressed; switching keeps the credit tier and clears default |
| Controls | Per product: amount; credit score (Excellent / Good / Poor) where it applies; interest rate; repay mode (in full / fixed / minimum) and monthly payment for revolving; term for installment; rollovers for payday; late payments |
| Presets | Five examples: card paid in full, minimum payments only, miss the store card deadline, roll a payday loan 8 times, car repossessed in year two |
| Model | Monthly or biweekly schedule; card minimums (1% + interest, $40 floor); store-card deferred interest added at month 12 if any balance remains; origination fees; late fees ($32 then $43 on cards); charge-off after N missed payments; debt sale at cents per dollar; car depreciation, auction at 60% and $900 repossession cost; APR by IRR bisection |
| Readout | "You pay in total" and "Issuer earns/loses" with sub-lines; issuer break-even sentence |
| Chart | SVG timeline of what you paid and the issuer's position; borrowed line; end labels; hover crosshair and tooltip; ResizeObserver redraw |
| Default | "Stop paying" button and slider; draggable orange handle on the chart; ghost lines for the repaid case; default section lists effects on each side |
| Ledgers | "Your side" and "The issuer's side" rows with bars and totals |
| Pros and cons | Benefits and drawbacks for you and for the issuer, per product |
| Portfolio | Default-share slider (0–60%), break-even scale, three totals per 100 borrowers |
| Comparison | All six per $100 borrowed at the chosen tier: cost to you, issuer if repaid, issuer if you default a third of the way through |
| Assumptions | Per-product sliders (cost of money, running cost, setup, merchant fee, rewards, debt sale) and reset |
| Table | Payment-by-payment rows, including missed and written-off rows |
| Persistence | State, assumptions, default shares and K saved to `localStorage` under `credit-sim-1` and restored on load |
| Theme | Light and dark via `light-dark()`; `data-theme` override; responsive at 1000px and 600px |

Changes from the artifact, all chosen in the interview:

- Drop the `window.claude.hot` hooks (`ready`, `snapshot`, `data`). They served the artifact
  runtime only. `localStorage` persistence stays.
- Self-host the Geist font instead of loading Google Fonts.
- Add Open Graph and Twitter meta tags, an `og:image`, and a favicon.
- Enable Cloudflare Web Analytics.

## Technical approach

- **Stack:** Vite + vanilla TypeScript (strict), pnpm, Vitest (jsdom for DOM tests), Biome for
  lint and format, `tsc --noEmit` for typecheck, prek for pre-commit hooks, GitHub Actions CI as
  a required check on `main`. No UI framework.
- **Layout:**
  - `legacy/index.html`: the artifact, frozen. It is the oracle and never edited.
  - `src/data/`: typed, verbatim ports of the tiers, the six product records (rates, fees,
    assumptions, pros and cons), presets and source list.
  - `src/model.ts`: pure `sim()`, `irr()`, `minPay()`, `fresh()`, plus the derived view values
    (readout text, ledgers, default lists, portfolio, comparison, table rows).
  - `src/chart.ts`: pure chart geometry (scales, ticks, paths, label placement) separate from
    the SVG writes.
  - `src/format.ts`: currency, percent and time-span formatting.
  - `src/ui/`: DOM rendering, events, chart drag and tooltip, persistence.
  - `test/golden/`: scenarios recorded from the legacy page.
- **Golden master.** A Vitest + jsdom harness loads `legacy/index.html` with stubs for what
  jsdom lacks (`ResizeObserver`, fixed `clientWidth`/`clientHeight` on the SVG, pointer capture,
  `localStorage` per scenario). It plays each scenario: the default state, each product at each
  tier, each repay mode, each preset, controls at min and max, default at several points
  (button, slider and chart drag), assumption edits and reset, portfolio slider, and a
  save-and-reload round trip. For each one it records the readout, say-line, ledgers, default
  lists, pros and cons, portfolio scale and totals, comparison rows, table rows and the chart's
  SVG. The model tests and the DOM tests must both match those recordings exactly.
- **CSP.** The legacy page writes `style=""` attributes inside HTML strings (bar widths, scale
  positions, a few static margins). The port sets those through the CSSOM or classes, so the CSP
  needs no `'unsafe-inline'` for styles (as federal-budget D-006). Goldens compare the computed
  values, not the raw markup.
- **Hosting:** an assets-only Cloudflare Worker (`wrangler.jsonc`, `assets.directory = ./dist`,
  no script), deployed by Workers Builds on merge to `main`. `workers_dev: false` and
  `preview_urls: false`, so the custom domain is the only URL. `.wrangler/` is gitignored from
  the first commit (movie-money D-007). A `_headers` file sets HSTS, nosniff, referrer policy,
  frame-ancestors and a strict CSP that allows only self and the analytics beacon.

## Data

The figures are public, published numbers that already sit in the artifact's code (Fed G.19,
Experian, CFPB, FDIC, FTC and the rest listed in its Sources section), plus the artifact's own
estimates for issuer costs. They are ported verbatim into `src/data/`. Tests check internal
consistency: six products, three tiers per tiered field, every assumption key the UI labels
exists, presets reference real products, and the source list keeps its order. Evan spot-checks
the figures against the primary sources. The agent does not re-research them.

## Definition of done

- [ ] Golden-master suite green: the TS build reproduces every recorded scenario.
- [ ] Unit tests, Biome and `tsc` green; prek hooks installed.
- [ ] Public GitHub repo `EvanWAppel/consumer-credit` with standard branch protection on `main`,
      and CI as a required check.
- [ ] `https://consumer-credit.evanappel.me` serves the build over HTTPS (curl-verified: 200,
      title, security headers, font and assets served from self).
- [ ] `*.workers.dev` returns nothing; recorded in `project.toml`.
- [ ] `project.toml`, README and the domain atlas updated.

## Open questions

None yet.
