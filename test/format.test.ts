import { describe, expect, it } from "vitest";
import { PRODUCTS } from "../src/data/products";
import { fm, pct, span, usd } from "../src/format";
import { legacyUi } from "./helpers/legacyInternals";

const legacy = legacyUi();
const MONEY = [
  0, 0.001, 0.004, 0.005, -0.004, -0.005, 0.5, 1, 12.345, 99.99, 99.995, 100, 100.4, 999.5, 1234.5,
  -1234.5, -42.1, 15000, 1e6, -0.0049, 123456.789,
];

describe("format, cross-checked against the legacy page (T-D01)", () => {
  it.each(MONEY)("fm(%d, 0 | 2) matches", (x) => {
    expect(fm(x, 0)).toBe(legacy.fm(x, 0));
    expect(fm(x, 2)).toBe(legacy.fm(x, 2));
  });

  it.each(MONEY)("usd(%d) matches", (x) => {
    expect(usd(x)).toBe(legacy.usd(x));
  });

  it.each([0, 0.04, 0.05, 1.8, 12.345, 22.36, 99.95, 1234.56, -3.25])("pct(%d) matches", (x) => {
    expect(pct(x)).toBe(legacy.pct(x));
  });

  it("span matches for every product and length up to 700", () => {
    for (const id of Object.keys(PRODUCTS))
      for (let n = 0; n <= 700; n++)
        expect(span(PRODUCTS[id as keyof typeof PRODUCTS], n)).toBe(
          legacy.span(legacy.P[id] as never, n),
        );
  });

  it("uses a true minus sign", () => {
    expect(usd(-5)).toBe("−$5.00");
  });
});
