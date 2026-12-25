// view() against every recorded legacy golden (T-M02): the saved state goes in, and every
// string, bar and table cell the legacy page rendered must come out.
import { describe, expect, it } from "vitest";
import { type Saved, view } from "../src/view";
import {
  byId,
  cssLeft,
  cssWidth,
  findId,
  type GNode,
  golden,
  nodes,
  textOf,
  tree,
} from "./helpers/goldens";
import { rangeValue } from "./oracle/harness";
import { scenarios } from "./oracle/scenarios";

const els = (n: GNode, tag: string) => n.children.filter((c) => c.tag === tag);
const text = (t: GNode, id: string) => textOf(byId(t, id));

function ledger(n: GNode) {
  return n.children.map((row) => {
    const [l, v] = els(row, "span").map(textOf);
    const bar = els(row, "i")[0];
    return {
      label: l,
      value: v,
      width: bar?.style.width ?? null,
      color: bar?.style["--c"] ?? null,
    };
  });
}

describe.each(scenarios.map((s) => [s.name] as const))("view() reproduces %s", (name) => {
  const snap = golden(name);
  const t = tree(snap);
  const saved = snap.saved as Saved;
  const v = view(saved);

  it("readout, stop control and say-line", () => {
    for (const k of ["r1l", "r1", "r1s", "r2l", "r2", "r2s"] as const)
      expect(text(t, k)).toBe(v.readout[k]);
    const btn = byId(t, "dbtn");
    expect(textOf(btn)).toBe(v.stop.label);
    expect(btn.attrs["aria-pressed"]).toBe(String(v.stop.pressed));
    const k = byId(t, "k");
    expect([k.attrs.min, k.attrs.max, k.value]).toEqual(
      [v.stop.min, v.stop.max, v.stop.value].map(String),
    );
    expect(byId(t, "kbox").style.visibility ?? "").toBe(v.stop.visible ? "" : "hidden");
    expect(text(t, "kout")).toBe(v.stop.out);
    expect(text(t, "say")).toBe(v.say);
  });

  it("control outputs and the payment slider's visibility", () => {
    // Every <output> the page rendered has a value in view().outputs, and matches it.
    const outs = nodes(t).filter((n) => n.tag === "output" && n.id.endsWith("o"));
    expect(outs.length).toBeGreaterThan(0);
    for (const o of outs) expect(textOf(o), o.id).toBe(v.outputs[o.id.slice(0, -1)]);
    // Outputs with no element are only controls or assumption sliders this product doesn't show.
    const shown = new Set(outs.map((o) => o.id.slice(0, -1)));
    for (const id of Object.keys(v.outputs).filter((i) => !shown.has(i)))
      expect(id, "output without an element").toMatch(/^(a_\w+|apr|pay|roll)$/);
    const payw = findId(t, "payw");
    if (payw) expect("hidden" in payw.attrs).toBe(v.payHidden);
    else expect(saved.S.mode).toBe("");
  });

  it("both ledgers and their subtitle", () => {
    const rows = (l: typeof v.you) => [
      ...l.rows.map((r) => ({
        label: r.label,
        value: r.value,
        width: cssWidth(`${r.width}%`),
        color: r.color,
      })),
      { label: l.total.label, value: l.total.value, width: null, color: null },
    ];
    expect(ledger(byId(t, "youRows"))).toEqual(rows(v.you));
    expect(ledger(byId(t, "issRows"))).toEqual(rows(v.issuer));
    expect(text(t, "wsub")).toBe(v.wsub);
  });

  it("default effects, pros and cons", () => {
    expect("hidden" in byId(t, "dsec").attrs).toBe(v.defaults == null);
    if (v.defaults) {
      expect(els(byId(t, "dy"), "li").map(textOf)).toEqual(v.defaults.you);
      expect(els(byId(t, "di"), "li").map(textOf)).toEqual(v.defaults.issuer);
    }
    expect(text(t, "pch")).toBe(v.pros.title);
    const panels = byId(t, "pc").children.map((p) => ({
      title: textOf(els(p, "h3")[0] as GNode),
      lists: els(p, "ul").map((u) => els(u, "li").map(textOf)),
    }));
    expect(panels).toEqual(
      v.pros.panels.map((p) => ({ title: p.title, lists: [[...p.yes], [...p.no]] })),
    );
  });

  it("portfolio scale and totals", () => {
    const p = v.portfolio;
    expect(text(t, "psub")).toBe(p.sub);
    // The slider shows the browser's snapped value; the page's own number (p.share) is unsnapped.
    const slider = byId(t, "p");
    expect(slider.value).toBe(
      rangeValue(
        String(p.share),
        slider.attrs.min ?? "",
        slider.attrs.max ?? "",
        slider.attrs.step ?? "",
      ),
    );
    expect(text(t, "pout")).toBe(p.out);
    const [bar, ok, be, pt] = byId(t, "scale").children;
    expect(bar?.attrs.class).toBe("bar");
    expect(ok?.style.width).toBe(cssWidth(`${p.okWidth}%`));
    for (const [node, m, cls] of [
      [be, p.breakEven, "be"],
      [pt, p.point, "pt"],
    ] as const) {
      expect(node?.attrs.class).toBe(`${cls} ${m.right ? "r" : ""}`);
      expect(node?.style.left).toBe(cssLeft(`${m.left}%`));
      expect(textOf(node as GNode)).toBe(m.text);
    }
    expect(
      byId(t, "b3").children.map((c) => ({
        value: textOf(els(c, "b")[0] as GNode),
        label: textOf(els(c, "span")[0] as GNode),
      })),
    ).toEqual(p.totals);
  });

  it("comparison of all six", () => {
    const rows = byId(t, "cmp").children.slice(1);
    expect(
      rows.map((r) => ({
        name: textOf(els(r, "b")[0] as GNode),
        cells: els(r, "div").map((c) => ({
          text: c.text[0],
          width: els(c, "i")[0]?.style.width,
          color: els(c, "i")[0]?.style.background,
        })),
      })),
    ).toEqual(
      v.compare.map((r) => ({
        name: r.name,
        cells: r.cells.map((c) => ({
          text: c.text,
          width: cssWidth(`${c.width}%`),
          color: c.color,
        })),
      })),
    );
  });

  it("payment table", () => {
    expect(els(byId(t, "tb"), "tr").map((r) => els(r, "td").map(textOf))).toEqual(v.table);
  });
});
