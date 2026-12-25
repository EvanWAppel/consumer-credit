// @vitest-environment node
// TS page behavior the goldens can't see: storage failures, focus, tooltip placement.
import { beforeAll, describe, expect, it } from "vitest";
import { bootWith, tsHtml } from "./helpers/bootTs";
import { act, bootLegacy, SIZES } from "./oracle/harness";

let boot: ReturnType<typeof bootWith>;
beforeAll(async () => {
  boot = bootWith(await tsHtml());
}, 60_000);

const text = (p: { document: Document }, id: string) => p.document.getElementById(id)?.textContent;

describe("TS page", () => {
  it("starts fresh and keeps working when storage is blocked, like the legacy page", () => {
    const legacy = bootLegacy({ storage: "blocked" });
    const ts = boot({ storage: "blocked" });
    for (const p of [legacy, ts]) act(p, { kind: "product", id: "auto" });
    expect(ts.errors).toEqual([]);
    expect(text(ts, "r1")).toBe(text(legacy, "r1"));
    expect(text(ts, "r2s")).toBe(text(legacy, "r2s"));
  });

  it("keeps working when saving throws", () => {
    const ts = boot({ storage: "readonly" });
    act(ts, { kind: "click", id: "dbtn" });
    expect(ts.errors).toEqual([]);
    expect(text(ts, "dbtn")).toBe("Resume paying");
  });

  it("moves focus to the pressed segment button after re-rendering the controls", () => {
    for (const p of [bootLegacy(), boot()]) {
      act(p, { kind: "seg", group: "tier", value: 2 });
      const f = p.document.activeElement as HTMLElement;
      expect(f.dataset.v).toBe("2");
      expect(f.parentElement?.dataset.g).toBe("tier");
    }
  });

  it.each([0.1, 0.45, 0.55, 0.9])(
    "places the tooltip as the legacy page does, at %d of the chart",
    (frac) => {
      const opts = { size: SIZES.desktop, tipWidth: 160 };
      const [legacy, ts] = [bootLegacy(opts), boot(opts)];
      for (const p of [legacy, ts]) act(p, { kind: "hover", frac });
      const left = (p: typeof ts) => (p.document.getElementById("tip") as HTMLElement).style.left;
      expect(left(ts)).toBe(left(legacy));
      expect(left(ts)).not.toBe("");
    },
  );
});
