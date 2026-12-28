import { describe, expect, it } from "vitest";
import { B, dragK, extent, L, nearPeriod, R, T, TIP_TOP, ticks, tipLeft } from "../src/chart";
import { type Saved, view } from "../src/view";
import { golden } from "./helpers/goldens";
import { SIZES } from "./oracle/harness";
import { scenarios } from "./oracle/scenarios";

describe("chart helpers", () => {
  it("uses the legacy margins and tooltip top", () => {
    expect([L, R, T, B, TIP_TOP]).toEqual([58, 14, 24, 30, 40]);
  });

  it("places the tooltip right of the crosshair, then left of it past the middle", () => {
    expect(tipLeft(100, 894, 150)).toBe(112);
    expect(tipLeft(447, 894, 150)).toBe(459);
    expect(tipLeft(448, 894, 150)).toBe(286);
  });

  it("finds nice ticks", () => {
    expect(ticks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks(-120, 3300, 5)).toEqual([0, 1000, 2000, 3000]);
  });

  it("clamps the nearest period to the chart", () => {
    expect(nearPeriod(0, 894, 36)).toBe(0);
    expect(nearPeriod(894, 894, 36)).toBe(36);
  });

  // The legacy drag handler uses the chart drawn before the drag: its ext and width.
  it.each(
    scenarios
      .filter((s) => s.actions.some((a) => a.kind === "drag"))
      .map((s) => [s.name, s] as const),
  )("drag math reproduces the stop point in %s (PR #5 review)", (name, sc) => {
    const before = { ...sc, actions: sc.actions.filter((a) => a.kind !== "drag") };
    const drag = sc.actions.find((a) => a.kind === "drag");
    if (drag?.kind !== "drag") throw new Error("unreachable");
    const size = sc.size ?? SIZES.desktop;
    const saved = golden(name).saved as Saved;
    // State before the drag: same loan, stopped at the default point the button picks.
    const pre = view({ ...saved, K: before.actions.length ? saved.K : null });
    const preK = Math.max(saved.S.id === "bnpl" ? 1 : 0, Math.floor(pre.base.n / 3));
    const p = view({ ...saved, K: preK });
    const px = L + drag.frac * (size.w - L - R);
    const t = nearPeriod(px, size.w, extent({ base: p.base, cur: p.cur }));
    expect(view({ ...saved, K: dragK(saved.S, t) }).K).toBe(saved.K);
  });
});
