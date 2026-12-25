import { describe, expect, it } from "vitest";
import { PRESETS } from "../../src/data/presets";
import { PRODUCT_IDS, PRODUCTS } from "../../src/data/products";
import { SOURCES } from "../../src/data/sources";
import { TIERS } from "../../src/data/tiers";
import { legacyModel, legacyUi } from "../helpers/legacyInternals";
import { bootLegacy } from "../oracle/harness";

const m = legacyModel();

describe("products and tiers (T-D02)", () => {
  it("equal the legacy tables exactly", () => {
    expect(TIERS).toStrictEqual(m.TIERS);
    expect(PRODUCTS).toStrictEqual(m.P);
  });

  it("are frozen all the way down, like presets and sources", () => {
    const unfrozen = (v: unknown, path: string): string[] =>
      v && typeof v === "object"
        ? [
            ...(Object.isFrozen(v) ? [] : [path]),
            ...Object.entries(v).flatMap(([k, c]) => unfrozen(c, `${path}.${k}`)),
          ]
        : [];
    expect(unfrozen(Object.freeze({ PRODUCTS, TIERS, PRESETS, SOURCES }), "data")).toEqual([]);
  });

  it("keep their keys in PRODUCT_IDS order, which the page uses for buttons and comparison", () => {
    expect(Object.keys(PRODUCTS)).toEqual([...PRODUCT_IDS]);
  });

  it("list six products in the page's order", () => {
    expect(PRODUCT_IDS).toEqual(["card", "store", "pers", "auto", "bnpl", "pay"]);
  });

  it("have three values in every tiered field", () => {
    for (const d of Object.values(PRODUCTS)) {
      expect(d.apr).toHaveLength(3);
      expect(d.p).toHaveLength(3);
      if (d.kind === "inst") expect(d.orig).toHaveLength(3);
    }
  });

  it("give installment products terms that include the default", () => {
    for (const d of Object.values(PRODUCTS))
      if (d.kind === "inst") expect(d.terms).toContain(d.term);
  });
});

describe("presets (T-D03)", () => {
  it("produce the same state as the legacy preset buttons", () => {
    const legacy = legacyUi().PRE;
    expect(PRESETS.map((p) => p.label)).toEqual(legacy.map((p) => p[0]));
    PRESETS.forEach((p, i) => {
      const [, make, k] = legacy[i] ?? [];
      expect({ ...m.fresh(p.product, p.tier), ...p.set }).toStrictEqual(make?.());
      expect(p.k ?? null).toBe(k ?? null);
    });
  });
});

describe("sources (T-D03)", () => {
  it("render to the legacy list, in order", () => {
    const page = bootLegacy();
    const items = [...page.document.querySelectorAll("#src li")];
    expect(SOURCES).toHaveLength(items.length);
    SOURCES.forEach((parts, i) => {
      const li = page.document.createElement("li");
      for (const part of parts) {
        if (typeof part === "string") li.append(part);
        else {
          const a = page.document.createElement("a");
          a.href = part.href;
          a.textContent = part.text;
          li.append(a);
        }
      }
      expect(li.outerHTML).toBe(items[i]?.outerHTML);
    });
  });
});
