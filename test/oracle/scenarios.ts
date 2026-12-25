// The fixed scenario list the golden master records (T-O02). Control ids are the page's
// element ids; min and max resolve from each control at run time.
import { type Action, SIZES, type Size } from "./harness";

export interface Scenario {
  name: string;
  actions: Action[];
  /** Raw credit-sim-1 value present before boot. */
  saved?: string;
  /** Boot a second page from the first one's saved state, then snapshot that. */
  reload?: boolean;
  size?: Size;
}

export const PRODUCTS = ["card", "store", "pers", "auto", "bnpl", "pay"] as const;
type Product = (typeof PRODUCTS)[number];
const TIERED: Product[] = ["card", "pers", "auto"];
const REVOLVING: Product[] = ["card", "store"];
const TERMS: Partial<Record<Product, number[]>> = {
  pers: [24, 36, 48, 60],
  auto: [36, 48, 60, 72],
};

/** The range controls each product shows in its control panel. */
export const RANGES: Record<Product, string[]> = {
  card: ["amt", "apr", "pay", "lates"],
  store: ["amt", "apr", "pay", "lates"],
  pers: ["amt", "apr", "lates"],
  auto: ["amt", "apr", "lates"],
  bnpl: ["amt", "lates"],
  pay: ["amt", "roll", "lates"],
};

/** Assumption sliders shown per product: those whose default is above 0. */
export const ASSUMPTIONS: Record<Product, string[]> = {
  card: ["fund", "svc", "merch", "rew", "sale"],
  store: ["fund", "svc", "merch", "sale"],
  pers: ["fund", "svc", "setup", "sale"],
  auto: ["fund", "svc", "setup", "sale"],
  bnpl: ["fund", "svc", "setup", "merch", "sale"],
  pay: ["fund", "svc", "setup", "sale"],
};

const product = (id: string): Action => ({ kind: "product", id });
const seg = (group: string, value: string | number): Action => ({ kind: "seg", group, value });
const set = (id: string, to: number | "min" | "max"): Action => ({ kind: "set", id, to });
const click = (id: string): Action => ({ kind: "click", id });
const stop = click("dbtn");
const PRESETS = 5;

export const scenarios: Scenario[] = [
  { name: "default", actions: [] },
  { name: "default-tablet", actions: [], size: SIZES.tablet },
  { name: "default-phone", actions: [], size: SIZES.phone },

  // Every product at every tier. Tier is set on the card, then carried into the product.
  ...PRODUCTS.flatMap((p) =>
    [0, 1, 2].map((t) => ({
      name: `tier-${p}-${t}`,
      actions: [seg("tier", t), product(p)],
    })),
  ),

  ...REVOLVING.flatMap((p) =>
    ["full", "fixed", "min"].map((m) => ({
      name: `mode-${p}-${m}`,
      actions: [product(p), seg("mode", m)],
    })),
  ),

  ...Array.from({ length: PRESETS }, (_, i) => ({
    name: `preset-${i}`,
    actions: [{ kind: "preset", index: i } as Action],
  })),

  // Every control at its bounds.
  ...PRODUCTS.flatMap((p) =>
    RANGES[p].flatMap((id) =>
      (["min", "max"] as const).map((to) => ({
        name: `${p}-${id}-${to}`,
        actions: [product(p), set(id, to)],
      })),
    ),
  ),
  ...PRODUCTS.flatMap((p) =>
    (TERMS[p] ?? []).map((t) => ({
      name: `${p}-term-${t}`,
      actions: [product(p), seg("term", t)],
    })),
  ),
  ...TIERED.filter((p) => p !== "card").flatMap((p) =>
    [0, 2].map((t) => ({ name: `${p}-own-tier-${t}`, actions: [product(p), seg("tier", t)] })),
  ),
  // The payment slider's bounds follow the amount and the rate.
  {
    name: "card-amt-max-pay-max",
    actions: [set("amt", "max"), set("pay", "max")],
  },
  { name: "card-apr-max-pay-min", actions: [set("apr", "max"), set("pay", "min")] },
  { name: "card-lates-max-min-mode", actions: [seg("mode", "min"), set("lates", "max")] },

  // Default: the button, the slider, and resuming.
  ...PRODUCTS.map((p) => ({ name: `stop-${p}`, actions: [product(p), stop] })),
  ...(["card", "auto", "bnpl"] as const).flatMap((p) =>
    (["min", "max"] as const).map((to) => ({
      name: `stop-${p}-k-${to}`,
      actions: [product(p), stop, set("k", to)],
    })),
  ),
  { name: "stop-resume", actions: [stop, set("k", "min"), stop] },
  { name: "stop-resume-stop", actions: [stop, set("k", "max"), stop, stop] },
  { name: "stop-then-switch-product", actions: [stop, product("pers")] },
  {
    name: "stop-store-after-deadline",
    actions: [product("store"), seg("mode", "min"), stop, set("k", "max")],
  },
  { name: "stop-card-full-mode", actions: [seg("mode", "full"), stop] },
  { name: "stop-pay-rollovers-max", actions: [product("pay"), set("roll", "max"), stop] },
  { name: "stop-lates-max", actions: [set("lates", "max"), stop] },
  // Back interest lands while the store-card borrower is already in default (stop before month 12).
  { name: "stop-store-k-8", actions: [product("store"), stop, set("k", 8)] },
  // K is pulled back when a control change shortens the loan.
  {
    name: "stop-k-clamped-by-term",
    actions: [product("pers"), stop, set("k", "max"), seg("term", 24)],
  },

  // Drag the orange handle on the chart.
  ...(
    [
      ["card", 0.2],
      ["auto", 0.6],
      ["bnpl", 0.5],
      ["pay", 0.5],
      ["pers", 0],
      ["pers", 1],
    ] as const
  ).map(([p, f]) => ({
    name: `drag-${p}-${f}`,
    actions: [product(p), stop, { kind: "drag", frac: f } as Action],
  })),
  { name: "drag-card-tablet", actions: [stop, { kind: "drag", frac: 0.4 }], size: SIZES.tablet },
  { name: "drag-card-phone", actions: [stop, { kind: "drag", frac: 0.4 }], size: SIZES.phone },

  // Hover tooltip and crosshair.
  { name: "hover-card", actions: [{ kind: "hover", frac: 0.5 }] },
  { name: "hover-bnpl", actions: [product("bnpl"), { kind: "hover", frac: 0.5 }] },
  { name: "hover-stopped", actions: [stop, { kind: "hover", frac: 0.9 }] },
  { name: "hover-leave", actions: [{ kind: "hover", frac: 0.5 }, { kind: "leave" }] },
  { name: "hover-phone", actions: [{ kind: "hover", frac: 0.1 }], size: SIZES.phone },

  // Assumptions, the portfolio slider and reset.
  ...PRODUCTS.map((p) => ({
    name: `${p}-assumptions-max`,
    actions: [product(p), ...ASSUMPTIONS[p].map((a) => set(`a_${a}`, "max"))],
  })),
  ...PRODUCTS.map((p) => ({
    name: `${p}-assumptions-min`,
    actions: [product(p), ...ASSUMPTIONS[p].map((a) => set(`a_${a}`, "min"))],
  })),
  { name: "card-p-min", actions: [set("p", "min")] },
  { name: "card-p-max", actions: [set("p", "max")] },
  { name: "pay-p-max-stopped", actions: [product("pay"), stop, set("p", "max")] },
  {
    name: "reset-assumptions-and-share",
    actions: [set("a_fund", "max"), set("p", "max"), click("reset")],
  },
  {
    name: "reset-only-current-product",
    actions: [
      set("a_fund", "max"),
      product("auto"),
      set("a_fund", "max"),
      click("reset"),
      product("card"),
    ],
  },

  // Persistence.
  {
    name: "reload-edited",
    actions: [product("auto"), seg("tier", 2), set("a_sale", "max"), set("p", "max")],
    reload: true,
  },
  { name: "reload-stopped", actions: [product("pay"), stop, set("k", "min")], reload: true },
  { name: "saved-invalid-json", actions: [], saved: "{not json" },
  { name: "saved-unknown-product", actions: [], saved: JSON.stringify({ S: { id: "lease" } }) },
  {
    name: "saved-partial",
    actions: [],
    saved: JSON.stringify({ S: { id: "pers", amt: 20000 }, AS: { pers: { fund: 9 } }, K: 5 }),
  },
  { name: "saved-no-state", actions: [], saved: JSON.stringify({ AS: {} }) },
  // Restore pulls a saved payment into the slider's range, as the browser clamps it (PR #5 review).
  {
    name: "saved-pay-below-min",
    actions: [],
    saved: JSON.stringify({ S: { id: "card", pay: 7 } }),
  },
  {
    name: "saved-pay-above-max",
    actions: [],
    saved: JSON.stringify({ S: { id: "card", pay: 10003 } }),
  },
  {
    name: "saved-pay-off-step",
    actions: [],
    saved: JSON.stringify({ S: { id: "store", pay: 113 } }),
  },
  {
    name: "saved-k-out-of-range",
    actions: [],
    saved: JSON.stringify({ S: { id: "bnpl" }, K: 0 }),
  },
];
