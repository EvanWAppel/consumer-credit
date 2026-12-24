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
| Controls | Per product: amount; credit score (Excellent / Good / Poor) except store card, pay in 4 and payday; interest rate for card, store card and installment (store card keeps its rate slider with no tier); repay mode (in full / fixed / minimum) and a monthly-payment slider for revolving, shown only in Fixed mode, whose min and max follow amount and rate; term for installment; rollovers for payday; late payments |
| Presets | Five examples: card paid in full, minimum payments only, miss the store card deadline, roll a payday loan 8 times, car repossessed in year two (Poor tier, and it also stops paying after payment 14) |
| Model | Monthly or biweekly schedule; card minimums (1% + interest, $40 floor); store-card deferred interest added at month 12 if any balance remains; origination fees; late fees ($32 then $43 on cards); charge-off after N missed payments; debt sale at cents per dollar; car depreciation, auction at 60% and $900 repossession cost; APR by IRR bisection |
| Readout | "You pay in total" and "Issuer earns/loses" with sub-lines; issuer break-even sentence |
| Chart | SVG timeline of what you paid and the issuer's position; borrowed line; end labels; hover crosshair and tooltip; ResizeObserver redraw |
| Default | "Stop paying" / "Resume paying" button and last-payment slider (shown only while defaulted); draggable orange handle on the chart; ghost lines for the repaid case; default section shown only while defaulted, listing effects on each side |
| Ledgers | "Your side" and "The issuer's side" rows with bars and totals; subtitle that carries the store-card back-interest sentence |
| Pros and cons | Benefits and drawbacks for you and for the issuer, per product |
| Portfolio | Default-share slider (0–60%), break-even scale, three totals per 100 borrowers |
| Comparison | All six per $100 borrowed at the chosen tier: cost to you, issuer if repaid, issuer if you default a third of the way through |
| Assumptions | Per-product sliders (cost of money, running cost, setup, merchant fee, rewards, debt sale), shown only where the product's default value is above 0; Reset restores that product's assumptions and clears its default-share override |
| Table | Payment-by-payment rows, including missed and written-off rows |
| Persistence | State, assumptions, default shares and K saved to `localStorage` under `credit-sim-1` and restored on load. Restore accepts any saved state whose product id exists, merging it over fresh defaults; the last stopping point is not saved and restore sets it to K |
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
- **Golden master.** A Vitest + jsdom harness loads `legacy/index.html`. Stubs install in
  `beforeParse`, because the scripts run during parsing: `ResizeObserver` (the script throws
  without it), `clientWidth`/`clientHeight` getters on the SVG prototype (`chart()` returns early
  at 0), and a `PointerEvent` fallback built on `MouseEvent` if jsdom lacks one. Each scenario
  gets a fresh JSDOM with a real URL, so `localStorage` doesn't leak; the save-and-reload
  scenario carries the `credit-sim-1` value into the second instance explicitly. Scenarios: the
  default state, each product at each tier, each repay mode, each preset, controls at min and
  max, default at several points (button, slider and chart drag), assumption edits and reset,
  portfolio slider, hover tooltip, and save-and-reload. The chart is recorded at three sizes
  (desktop, the 1000px height and the 600px height), since tick count, end-label side and tick
  anchors depend on width.
- **What a golden records.** A normalized snapshot of everything under `<main>`: every
  element's text, its `hidden` state, the attributes `id`, `class`, `aria-*`, `role`, `for`,
  `min`, `max`, `step`, `value`, `data-*`, `visibility`, and every input's current value. That
  covers the readout, say-line, ledgers and their subtitle, default lists, pros and cons,
  portfolio subtitle, scale and totals, comparison, table, the control and assumption panels,
  the default button, the slider and its output. Inline styles are normalized to a sorted map of
  property → value, including custom properties like `--c`, and compared as values, never as
  raw `style` text (D-007). SVG attributes are recorded the same way. Known jsdom fakes are
  excluded: the tooltip's `left` depends on `offsetWidth`, which jsdom reports as 0, and focus
  restore after a segment click is not recorded. The model tests and the DOM tests must both
  match those recordings exactly.
- **Legacy internals.** The legacy formatters and state (`fm`, `usd`, `pct`, `span`, `S`, `K`,
  `base`, `cur`) sit inside a block-scoped `<script>{…}`, and `P`, `TIERS` and `minPay` are
  global `const`s, not `window` properties. To cross-check pure functions directly, the test
  helper reads `legacy/index.html` as text, extracts the two script blocks and evaluates them in
  a `node:vm` context with a minimal DOM, plus a few appended lines that hand the needed names
  out. The file on disk is never changed (D-007).
- **CSP.** The legacy page writes inline `style` attributes in about ten places: static
  margins on three panels and on the pros/cons "Drawbacks" line; preset buttons
  (`flex-basis`, `text-align`); ledger bars (`width` plus the custom property `--c`, set with
  `style.setProperty`); the scale's `.ok` width and `.be`/`.pt` left; the comparison header
  (`border`, `padding-top`), its bold names (`font-weight`) and bars (`width`, `background`); and
  the chart's drag handle `#hd` (`cursor`, `touch-action`). The port replaces static ones with
  classes and sets computed ones through the CSSOM, so the CSP needs no `'unsafe-inline'` for
  styles (as federal-budget D-006). The page has no inline event handlers; its two inline
  scripts disappear in the bundle. jsdom does not enforce CSP, so a test asserts that neither
  the built HTML nor any rendered scenario contains a `style` attribute written as markup, and
  no inline `<script>` or `on*` attribute.
- **Hosting:** an assets-only Cloudflare Worker (`wrangler.jsonc`, `assets.directory = ./dist`,
  no script), deployed by Workers Builds on merge to `main`. `workers_dev: false` and
  `preview_urls: false`, so the custom domain is the only URL. The custom domain is declared in
  `wrangler.jsonc` `routes` with `custom_domain: true`, so the config defines it, not the
  dashboard. Vite copies `public/_headers` to `dist/_headers`. If Web Analytics does not inject
  its beacon on a Worker's custom domain, the page adds the beacon `<script>` tag itself. `.wrangler/` is gitignored from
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

- Does Cloudflare Web Analytics inject automatically on an assets-only Worker's custom domain? Settled in T-L02.
