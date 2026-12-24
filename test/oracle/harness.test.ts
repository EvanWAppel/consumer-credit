// @vitest-environment node

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legacyPath } from "../helpers/paths";
import { act, bootLegacy, rangeValue, SIZES, STATIC_STYLES, snapshot } from "./harness";

const line = (lines: string[], re: RegExp) => lines.find((l) => re.test(l)) ?? "";

describe("harness", () => {
  it("boots the legacy page without errors and draws the chart", () => {
    const page = bootLegacy();
    expect(page.errors).toEqual([]);
    expect(page.document.querySelectorAll("#ch path").length).toBeGreaterThan(0);
  });

  it("gives every boot fresh storage", () => {
    const a = bootLegacy();
    act(a, { kind: "product", id: "pay" });
    expect(a.window.localStorage.getItem("credit-sim-1")).toContain('"pay"');
    const b = bootLegacy();
    expect(JSON.parse(b.window.localStorage.getItem("credit-sim-1") ?? "{}").S.id).toBe("card");
  });

  it("restores saved state passed into a new boot", () => {
    const a = bootLegacy();
    act(a, { kind: "product", id: "auto" });
    const saved = a.window.localStorage.getItem("credit-sim-1") ?? "";
    const b = bootLegacy({ saved });
    expect(b.document.querySelector('[data-p="auto"]')?.getAttribute("aria-pressed")).toBe("true");
  });

  it("draws the chart at the requested size", () => {
    const wide = snapshot(bootLegacy({ size: SIZES.desktop })).dom;
    const narrow = snapshot(bootLegacy({ size: SIZES.phone })).dom;
    expect(line(wide, /<svg id="ch"/)).not.toBe("");
    expect(wide.filter((l) => /Year \d/.test(l)).length).toBeGreaterThan(
      narrow.filter((l) => /Year \d/.test(l)).length,
    );
  });

  it("refuses range values off the step grid", () => {
    const page = bootLegacy();
    expect(() => act(page, { kind: "set", id: "amt", to: 3050.5 })).toThrow(/step/);
  });

  it("stops paying from the button and from a chart drag", () => {
    const page = bootLegacy();
    act(page, { kind: "click", id: "dbtn" });
    expect(page.document.getElementById("dbtn")?.textContent).toBe("Resume paying");
    const k1 = (page.document.getElementById("k") as HTMLInputElement).value;
    act(page, { kind: "drag", frac: 0.1 });
    const k2 = (page.document.getElementById("k") as HTMLInputElement).value;
    expect(k2).not.toBe(k1);
    expect(page.errors).toEqual([]);
  });

  it("shows the hover tooltip", () => {
    const page = bootLegacy();
    act(page, { kind: "hover", frac: 0.5 });
    const tip = page.document.getElementById("tip") as HTMLElement;
    expect(tip.style.display).toBe("block");
    expect(tip.textContent).toMatch(/paid so far/);
  });

  it("snapshots styles as sorted property maps and drops the tooltip's left", () => {
    const page = bootLegacy();
    act(page, { kind: "hover", frac: 0.5 });
    const dom = snapshot(page).dom;
    expect(line(dom, /<div id="tip"/)).toMatch(/style\{display:block;top:40px\}/);
    expect(dom.join("\n")).not.toMatch(/style="/);
    expect(line(dom, /<i /)).toMatch(/style\{--c:.*;width:.*\}/);
  });

  it("records live input values, not just attributes", () => {
    const page = bootLegacy();
    act(page, { kind: "set", id: "amt", to: 5000 });
    expect(line(snapshot(page).dom, /<input id="amt"/)).toMatch(/\.value=5000/);
  });
});

describe("browser range sanitization (PR #3 review)", () => {
  const r = (value: string, min = "0", max = "100", step = "1") =>
    rangeValue(value, min, max, step);

  it("clamps to min and max", () => {
    expect(r("100", "430", "3750", "5")).toBe("430");
    expect(r("100", "40", "90", "5")).toBe("90");
  });

  it("snaps to the step grid from min, ties going up", () => {
    expect(r("1.8", "0", "60", "0.5")).toBe("2");
    expect(r("1.75", "0", "60", "0.5")).toBe("2");
    expect(r("1.7", "0", "60", "0.5")).toBe("1.5");
    expect(r("22.36", "5", "36", "0.01")).toBe("22.36");
    expect(r("7", "1", "10", "3")).toBe("7");
  });

  it("steps down when snapping overshoots max", () => {
    expect(r("9.9", "0", "10", "4")).toBe("8");
  });

  it("falls back to the midpoint for unparseable values, and max below min becomes min", () => {
    expect(r("", "0", "10", "1")).toBe("5");
    expect(r("3", "10", "5", "1")).toBe("10");
  });

  it("applies when the page changes a range's bounds, as a browser does", () => {
    const page = bootLegacy();
    const pay = page.document.getElementById("pay") as HTMLInputElement;
    pay.min = "430";
    expect(pay.value).toBe("430");
  });
});

describe("style normalization (PR #3 review)", () => {
  it("records var() shorthands raw, so comparison bar colours survive", () => {
    const dom = snapshot(bootLegacy()).dom.join("\n");
    expect(dom).toMatch(/style\{background:var\(--(ink|iss|hot)\);width:[^}]+\}/);
    expect(dom).not.toMatch(/background-color:;/);
  });

  it("drops exactly the legacy page's fixed inline styles, each of which still exists", () => {
    const html = readFileSync(legacyPath, "utf8");
    for (const s of STATIC_STYLES) expect(html).toContain(`style="${s}"`);
    const fixed = [...html.matchAll(/style="([^"$]*)"/g)].map((m) => m[1]);
    expect(new Set(fixed)).toEqual(new Set(STATIC_STYLES));
    const dom = snapshot(bootLegacy()).dom.join("\n");
    expect(dom).not.toMatch(/margin-top|flex-basis|ew-resize/);
  });

  it("keeps whitespace-only text as a single space", () => {
    expect(snapshot(bootLegacy()).dom).toContain('  " "');
  });
});
