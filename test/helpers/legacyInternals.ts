// Reaches the legacy page's internals without editing it (D-002, D-007). The file is read as
// text; the copies evaluated here live only in memory.
//
// - Model block (the first <script>): pure, so it runs in a bare node:vm context. Its top-level
//   consts aren't globals, so one appended expression hands them back.
// - UI block (the second <script>, wrapped in `{…}`): needs a DOM, so a copy of the page with
//   one line inserted before the block's closing brace boots in jsdom.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { bootPage } from "../oracle/harness";
import { legacyPath } from "./paths";

export type Tiered = [number, number, number];
export interface LegacyProduct {
  n: string;
  s: string;
  unit: string;
  py: number;
  amt: [number, number, number, number];
  kind: "rev" | "inst" | "bnpl" | "pay";
  apr: Tiered;
  a: Record<string, number>;
  p: Tiered;
  [k: string]: unknown;
}
export interface LegacyState {
  id: string;
  amt: number;
  tier: number;
  mode: string;
  pay: number;
  term: number;
  roll: number;
  lates: number;
  apr: number;
}
export interface LegacySim {
  rows: Record<string, number>[];
  t: Record<string, number>;
  paid: number;
  cash: number;
  net: number;
  n: number;
  end: number;
  [k: string]: unknown;
}
export interface LegacyModel {
  TIERS: [string, string][];
  P: Record<string, LegacyProduct>;
  minPay: (b: number, int: number) => number;
  sim: (
    s: LegacyState,
    a: Readonly<Record<string, number>> | object,
    k: number | null,
  ) => LegacySim;
  irr: (flows: number[], py: number) => number;
  fresh: (id: string, tier?: number) => LegacyState;
}
export interface LegacyUi {
  P: Record<string, LegacyProduct>;
  fm: (x: number, c: number) => string;
  usd: (x: number) => string;
  pct: (x: number) => string;
  span: (d: LegacyProduct, n: number) => string;
  PRE: [string, () => LegacyState, number?][];
}

const blocks = () => {
  const html = readFileSync(legacyPath, "utf8");
  const found = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? "");
  if (found.length !== 2) throw new Error(`expected 2 legacy script blocks, found ${found.length}`);
  return { html, model: found[0] ?? "", ui: found[1] ?? "" };
};

/**
 * Values made in another realm aren't instances of this realm's Array or Object, which makes
 * toStrictEqual fail misleadingly (PR #3 review). Everything handed out is cloned into this
 * realm first; the legacy results hold only data, so structuredClone is lossless.
 */
const here = <T>(v: T): T => structuredClone(v);

let model: LegacyModel | undefined;
export function legacyModel(): LegacyModel {
  if (model) return model;
  const m = runInNewContext(
    `${blocks().model}\n;({ TIERS, P, minPay, sim, irr, fresh })`,
    {},
  ) as LegacyModel;
  model = {
    TIERS: here(m.TIERS),
    P: here(m.P),
    minPay: m.minPay,
    irr: m.irr,
    sim: (s, a, k) => here(m.sim(s, a, k)),
    fresh: (id, tier) => here(m.fresh(id, tier)),
  };
  return model;
}

const EXPOSE = "window.__legacy={P,fm,usd,pct,span,PRE};";

let ui: LegacyUi | undefined;
export function legacyUi(): LegacyUi {
  if (ui) return ui;
  const { html } = blocks();
  const end = html.lastIndexOf("}</script>");
  if (end < 0) throw new Error("legacy UI script no longer ends in a block; update the exposer");
  const page = bootPage(`${html.slice(0, end)}${EXPOSE}${html.slice(end)}`);
  if (page.errors.length) throw new Error(page.errors.join("\n"));
  const u = (page.window as unknown as { __legacy: LegacyUi }).__legacy;
  ui = {
    ...u,
    P: here(u.P),
    PRE: u.PRE.map(([label, make, k]) => [label, () => here(make()), k] as LegacyUi["PRE"][number]),
  };
  return ui;
}
