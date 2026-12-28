// load() against the legacy page's own restore (T-M04): the legacy page boots with the same raw
// localStorage value and saves what it restored, clamped by draw().
import { describe, expect, it } from "vitest";
import { initial, load, STORAGE_KEY, save } from "../src/state";
import { view } from "../src/view";
import { bootLegacy, STORAGE_KEY as HARNESS_KEY } from "./oracle/harness";

const RAW: [string, string | null][] = [
  ["nothing saved", null],
  ["empty string", ""],
  ["invalid JSON", "{not json"],
  ["JSON null", "null"],
  ["a number", "5"],
  ["no S", JSON.stringify({ AS: { card: { fund: 9 } } })],
  ["S without id", JSON.stringify({ S: { amt: 5 } })],
  ["unknown product", JSON.stringify({ S: { id: "lease" } })],
  ["partial S", JSON.stringify({ S: { id: "pers", amt: 20000 } })],
  ["extra S keys", JSON.stringify({ S: { id: "card", extra: 1 } })],
  [
    "partial AS",
    JSON.stringify({ S: { id: "auto" }, AS: { auto: { sale: 30 }, card: { rew: 0 } } }),
  ],
  [
    "AS with unknown keys",
    JSON.stringify({ S: { id: "card" }, AS: { card: { zzz: 1 }, lease: { fund: 1 } } }),
  ],
  ["PD", JSON.stringify({ S: { id: "pay" }, PD: { pay: 40, card: 2 } })],
  ["PD not an object", JSON.stringify({ S: { id: "pay" }, PD: 0 })],
  ["K in range", JSON.stringify({ S: { id: "card" }, K: 5 })],
  ["K too high", JSON.stringify({ S: { id: "card" }, K: 9999 })],
  ["K below pay-in-4 floor", JSON.stringify({ S: { id: "bnpl" }, K: 0 })],
  ["K null", JSON.stringify({ S: { id: "card" }, K: null })],
  [
    "full round trip",
    JSON.stringify({
      S: {
        id: "store",
        amt: 900,
        tier: 2,
        mode: "min",
        pay: 60,
        term: 0,
        roll: 0,
        lates: 2,
        apr: 31,
      },
      AS: { store: { merch: 4 } },
      PD: { store: 12 },
      K: 7,
    }),
  ],
];

describe("load() restores saved state like the legacy page (T-M04)", () => {
  it.each(RAW)("%s", (_, raw) => {
    const page = bootLegacy(raw === null ? {} : { saved: raw });
    expect(page.errors).toEqual([]);
    // Byte for byte, so key order matches too (PR #5 review).
    const legacy = page.window.localStorage.getItem(HARNESS_KEY);
    const st = load(raw);
    expect(save({ ...st, K: view(st).K })).toBe(legacy);
  });

  it("uses the same storage key as the legacy page", () => {
    expect(STORAGE_KEY).toBe(HARNESS_KEY);
  });

  it("starts each load from fresh assumptions, never shared or mutated defaults", () => {
    const a = load(JSON.stringify({ S: { id: "card" }, AS: { card: { fund: 12 } } }));
    expect(a.AS.card.fund).toBe(12);
    expect(initial().AS.card.fund).toBe(4);
    expect(load(null).AS.card).not.toBe(load(null).AS.card);
  });

  it("rejects an id that isn't a plain product name, which legacy coerced (D-010)", () => {
    // Legacy accepts ["card"] because P[["card"]] coerces the array to "card".
    const raw = JSON.stringify({ S: { id: ["card"], amt: 900 } });
    expect(bootLegacy({ saved: raw }).errors).toEqual([]);
    expect(load(raw)).toEqual(initial());
  });

  it("ignores an id that is only an inherited property, where the legacy page crashes (D-010)", () => {
    for (const id of ["constructor", "toString", "__proto__"]) {
      const raw = JSON.stringify({ S: { id } });
      expect(bootLegacy({ saved: raw }).errors.length).toBeGreaterThan(0);
      expect(load(raw)).toEqual(initial());
    }
  });
});
