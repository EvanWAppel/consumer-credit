// @vitest-environment node
import { describe, expect, it } from "vitest";
import { act, bootLegacy, SIZES, snapshot } from "./harness";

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
