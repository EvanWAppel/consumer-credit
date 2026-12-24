import { describe, expect, it } from "vitest";
import { type LegacyProduct, legacyModel, legacyUi } from "../helpers/legacyInternals";

const product = (P: Record<string, LegacyProduct>, id: string) => {
  const d = P[id];
  if (!d) throw new Error(`no legacy product ${id}`);
  return d;
};

describe("legacy internals (D-007)", () => {
  it("exposes the model block's tables and functions without a DOM", () => {
    const m = legacyModel();
    expect(Object.keys(m.P)).toEqual(["card", "store", "pers", "auto", "bnpl", "pay"]);
    expect(m.TIERS.map((t) => t[0])).toEqual(["Excellent", "Good", "Poor"]);
    expect(m.minPay(1000, 10)).toBe(40);
    const s = m.fresh("card");
    expect(s).toMatchObject({ id: "card", amt: 3000, tier: 1, mode: "fixed", apr: 22.36 });
    const r = m.sim(s, product(m.P, "card").a, null);
    expect(r.rows[0]).toMatchObject({ t: 0, bal: 3000 });
    expect(r.paid).toBeGreaterThan(3000);
  });

  it("hands out values from this realm, so strict equality works (PR #3 review)", () => {
    const m = legacyModel();
    const rows = m.sim(m.fresh("card"), product(m.P, "card").a, null).rows;
    expect(rows).toBeInstanceOf(Array);
    expect(rows[0]).toStrictEqual({ ...rows[0] });
    expect(legacyUi().P).toStrictEqual(m.P);
  });

  it("exposes the UI block's formatters from a booted copy", () => {
    const u = legacyUi();
    expect(u.usd(1234.5)).toBe("$1,235");
    expect(u.usd(12.5)).toBe("$12.50");
    expect(u.fm(-3, 2)).toBe("−$3.00");
    expect(u.pct(12.345)).toBe("12.3%");
    expect(u.span(product(u.P, "card"), 30)).toBe("2 years 6 mo");
    expect(u.span(product(u.P, "bnpl"), 3)).toBe("6 weeks");
    expect(u.PRE.map((p) => p[0])).toHaveLength(5);
  });
});
