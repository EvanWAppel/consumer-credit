// chart() and hoverAt() against every recorded legacy golden (T-M03).
import { describe, expect, it } from "vitest";
import { chart, type El, extent, hoverAt, L, nearPeriod, R } from "../src/chart";
import { type Saved, view } from "../src/view";
import { byId, type GNode, golden, textOf, tree } from "./helpers/goldens";
import { SIZES } from "./oracle/harness";
import { scenarios } from "./oracle/scenarios";

/** A golden SVG node as {tag, attrs, text, children}, ids kept, styles already dropped (D-009). */
const fromGolden = (n: GNode): unknown => ({
  tag: n.tag,
  attrs: n.attrs,
  text: n.children.length ? "" : textOf(n),
  children: n.children.map(fromGolden),
});
const fromSpec = (e: El): unknown => ({
  tag: e.tag,
  attrs: e.attrs,
  text: e.text ?? "",
  children: (e.children ?? []).map(fromSpec),
});

describe.each(scenarios.map((s) => [s.name, s] as const))("chart reproduces %s", (name, sc) => {
  const snap = golden(name);
  const t = tree(snap);
  const saved = snap.saved as Saved;
  const v = view(saved);
  const size = sc.size ?? SIZES.desktop;
  const input = { S: saved.S, base: v.base, cur: v.cur, K: v.K };

  it("SVG elements, crosshair and tooltip", () => {
    const els = chart(input, size.w, size.h);
    const cross = els.find((e) => e.attrs.id === "cross") as El;
    const tip = byId(t, "tip");
    // Replay the scenario's last pointer action on the crosshair and tooltip.
    const last = [...sc.actions].reverse().find((a) => a.kind === "hover" || a.kind === "leave");
    const firstHover = sc.actions.findIndex((a) => a.kind === "hover");
    if (firstHover >= 0) {
      const hovers = sc.actions.filter((a) => a.kind === "hover");
      const h = hovers.at(-1);
      if (h?.kind !== "hover") throw new Error("unreachable");
      const px = L + h.frac * (size.w - L - R);
      const at = hoverAt(input, size.w, nearPeriod(px, size.w, extent(input)));
      cross.attrs.x1 = String(at.x);
      cross.attrs.x2 = String(at.x);
      cross.attrs.visibility = last?.kind === "leave" ? "hidden" : "visible";
      const div = document.createElement("div");
      div.innerHTML = at.tip;
      expect(tip.text).toEqual(
        // The golden squashes each text node's whitespace, so do the same here, untrimmed.
        [...div.childNodes].map((c) =>
          c.nodeType === 3
            ? (c.textContent ?? "").replace(/\s+/g, " ").trim() || " "
            : `<${c.nodeName.toLowerCase()}>`,
        ),
      );
      expect(tip.children.map(textOf)).toEqual([...div.children].map((c) => c.textContent));
      expect(tip.style.display).toBe(last?.kind === "leave" ? "none" : "block");
    }
    // Grabbing the handle hides the tooltip; otherwise it was never shown.
    else
      expect(tip.style.display).toBe(
        sc.actions.some((a) => a.kind === "drag") ? "none" : undefined,
      );
    expect(byId(t, "ch").children.map(fromGolden)).toEqual(els.map(fromSpec));
  });
});
