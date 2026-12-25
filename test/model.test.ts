import { describe, expect, it } from "vitest";
import { PRODUCT_IDS, PRODUCTS, type ProductId } from "../src/data/products";
import { fresh, irr, minPay, payMax, payMin, type State, sim } from "../src/model";
import { legacyModel } from "./helpers/legacyInternals";

const legacy = legacyModel();

/** A spread of loans per product: tiers, modes, amounts, rates, terms, rollovers, late payments. */
function states(id: ProductId): State[] {
  const d = PRODUCTS[id];
  const out: State[] = [];
  const [lo, hi, , def] = d.amt;
  for (const tier of [0, 1, 2] as const)
    for (const amt of [lo, def, hi]) {
      const base = { ...fresh(id, tier), amt };
      out.push(base, { ...base, lates: 2 }, { ...base, lates: d.kind === "bnpl" ? 3 : 6 });
      if (d.kind === "rev")
        for (const mode of ["full", "fixed", "min"] as const)
          for (const pay of [40, 120, 600]) out.push({ ...base, mode, pay, apr: tier ? 29.99 : 5 });
      if (d.kind === "inst")
        for (const term of d.terms) out.push({ ...base, term }, { ...base, term, apr: 2 });
      if (d.kind === "pay") for (const roll of [0, 1, 8, 12]) out.push({ ...base, roll });
    }
  return out;
}

describe("sim() matches the legacy model (T-M01)", () => {
  it.each([...PRODUCT_IDS])(
    "%s: repaid, and stopped after every payment",
    (id) => {
      for (const s of states(id)) {
        const a = PRODUCTS[id].a;
        const base = sim(s, a, null);
        expect(base).toStrictEqual(legacy.sim(s, a, null));
        for (let k = 0; k <= base.n + 1; k++)
          expect(sim(s, a, k)).toStrictEqual(legacy.sim(s, a, k));
      }
    },
    120_000,
  ); // card minimum payments run hundreds of periods for every stopping point

  it("matches with edited assumptions", () => {
    const a = { fund: 15, svc: 10, setup: 10, merch: 10, rew: 5, sale: 50 };
    const z = { fund: 0, svc: 0, setup: 0, merch: 0, rew: 0, sale: 0 };
    for (const id of PRODUCT_IDS)
      for (const s of [fresh(id, 0), fresh(id, 2)])
        for (const as of [a, z])
          for (const k of [null, 0, 1, 3, 12])
            expect(sim(s, as, k)).toStrictEqual(legacy.sim(s, as, k));
  });
});

describe("helpers match the legacy model", () => {
  it("fresh() for every product and tier, and the default tier", () => {
    for (const id of PRODUCT_IDS) {
      expect(fresh(id)).toStrictEqual(legacy.fresh(id));
      for (const t of [0, 1, 2] as const) expect(fresh(id, t)).toStrictEqual(legacy.fresh(id, t));
    }
  });

  it("minPay()", () => {
    for (const b of [0, 10, 39.99, 40, 1000, 4000.5, 15000])
      for (const i of [0, 5, 61.2, 300]) expect(minPay(b, i)).toBe(legacy.minPay(b, i));
  });

  it("irr() on flows that pay back nothing, exactly, and more", () => {
    for (const f of [
      [100, 50],
      [100, 100],
      [100, 30, 30, 30, 30],
      [1000, ...Array(36).fill(35)],
    ])
      for (const py of [12, 26, 365 / 14]) expect(irr(f, py)).toBe(legacy.irr(f, py));
  });

  it("payMin() is the card payment slider's floor, rounded up to $5", () => {
    expect(payMin(fresh("card"))).toBe(90);
    expect(payMin({ ...fresh("card"), amt: 15000 })).toBe(430);
    expect(payMin({ ...fresh("store"), amt: 200 })).toBe(40);
  });

  it("payMax() is the slider's ceiling, as the legacy page sets it (PR #5 review)", () => {
    expect(payMax(fresh("card"))).toBe(750);
    expect(payMax({ ...fresh("card"), amt: 300 })).toBe(90);
    expect(payMax({ ...fresh("card"), amt: 15000 })).toBe(3750);
    expect(payMax({ ...fresh("store"), amt: 200 })).toBe(90);
  });
});
