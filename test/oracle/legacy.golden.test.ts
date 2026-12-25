// @vitest-environment node
// Records the legacy page's outputs. CI never writes goldens; record locally with
//   pnpm golden:record
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { legacyModel } from "../helpers/legacyInternals";
import { root } from "../helpers/paths";
import { act, bootLegacy, play, snapshot } from "./harness";
import { ASSUMPTIONS, PRODUCTS, RANGES, scenarios } from "./scenarios";

const golden = (name: string) => `../golden/legacy/${name}.json`;
const json = (x: unknown) => `${JSON.stringify(x, null, 1)}\n`;

describe("scenario list", () => {
  it("has unique names", () => {
    const names = scenarios.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("has a golden file for every scenario and no orphans", () => {
    const files = readdirSync(resolve(root, "test/golden/legacy")).map((f) =>
      f.replace(/\.json$/, ""),
    );
    expect(files.sort()).toEqual(scenarios.map((s) => s.name).sort());
  });

  it("lists the six products in the page's order", () => {
    expect([...PRODUCTS]).toEqual(Object.keys(legacyModel().P));
  });

  it("covers every assumption slider each product shows", () => {
    for (const p of PRODUCTS) {
      const a = legacyModel().P[p]?.a ?? {};
      expect(ASSUMPTIONS[p]).toEqual(Object.keys(a).filter((k) => (a[k] ?? 0) > 0));
    }
  });

  it("covers every range control each product shows", () => {
    for (const p of PRODUCTS) {
      const page = bootLegacy();
      act(page, { kind: "product", id: p });
      const ids = [...page.document.querySelectorAll<HTMLInputElement>("#ctl input[type=range]")];
      expect(ids.map((i) => i.id)).toEqual(RANGES[p]);
    }
  });
});

describe("legacy golden master", () => {
  it.each(scenarios.map((s) => [s.name, s] as const))(
    "%s",
    async (name, s) => {
      const page = play(s);
      const snap = snapshot(page);
      expect(page.errors).toEqual([]);
      await expect(json(snap)).toMatchFileSnapshot(golden(name));
    },
    20_000,
  ); // long schedules (card minimums, low-rate car loans) redraw hundreds of rows
});
