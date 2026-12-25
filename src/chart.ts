// The timeline chart as pure geometry: a port of the legacy chart(), hover and drag math
// (T-M03). It returns SVG element specs with attribute values already as the strings the
// legacy template literals produced, so the DOM layer only creates elements.
import { PRODUCTS } from "./data/products";
import { usd } from "./format";
import type { Row, SimResult, State } from "./model";

/** Plot margins: left, right, top, bottom. */
export const L = 58;
export const R = 14;
export const T = 24;
export const B = 30;

export interface El {
  tag: "line" | "text" | "path" | "circle" | "g" | "rect";
  attrs: Record<string, string>;
  text?: string;
  children?: El[];
}

export interface ChartInput {
  S: State;
  base: SimResult;
  cur: SimResult;
  K: number | null;
}

/** "Nice" tick values from a to b, about n of them (legacy ticks()). */
export function ticks(a: number, b: number, n: number): number[] {
  const r = (b - a) / n;
  const m = 10 ** Math.floor(Math.log10(r));
  const s = [1, 2, 2.5, 5, 10].map((x) => x * m).find((x) => x >= r) ?? 10 * m;
  const o: number[] = [];
  for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) o.push(Math.abs(v) < 1e-9 ? 0 : v);
  return o;
}

/** Periods shown on the x axis: the longer of the repaid and the current schedule. */
export const extent = (c: Pick<ChartInput, "base" | "cur">) => Math.max(c.base.end, c.cur.end);

const s = (n: number) => String(n);
const HALO = {
  "paint-order": "stroke",
  stroke: "var(--panel)",
  "stroke-width": "5",
  "stroke-linejoin": "round",
};

/** The chart's elements at width W and height H; empty when the SVG has no size yet. */
export function chart(c: ChartInput, W: number, H: number): El[] {
  if (!W) return [];
  const { S, base, cur, K } = c;
  const d = PRODUCTS[S.id];
  const df = K != null;
  const ext = extent(c);
  const hiV = Math.max(base.paid, S.amt) * 1.1;
  const loV = Math.min(...base.rows.map((r) => r.iss), ...cur.rows.map((r) => r.iss)) * 1.08;
  const X = (t: number) => L + (t / ext) * (W - L - R);
  const Y = (v: number) => T + ((hiV - v) / (hiV - loV)) * (H - T - B);
  const path = (rs: Row[], k: "paid" | "iss") =>
    rs.map((r, i) => `${i ? "L" : "M"}${X(r.t).toFixed(1)},${Y(r[k]).toFixed(1)}`).join("");
  const per = d.unit === "month" && ext >= 30;
  const xt = ticks(0, per ? ext / 12 : ext, Math.min(W / 120, 8)).filter((v) => v % 1 === 0);
  const out: El[] = [];

  for (const v of ticks(loV, hiV, 5)) {
    const av = Math.abs(v);
    out.push(
      {
        tag: "line",
        attrs: {
          x1: s(L),
          x2: s(W - R),
          y1: s(Y(v)),
          y2: s(Y(v)),
          stroke: v ? "var(--line)" : "var(--ink)",
          "stroke-width": "1",
        },
      },
      {
        tag: "text",
        attrs: { x: s(L - 8), y: s(Y(v) + 4), "text-anchor": "end" },
        text: `${v < 0 ? "−" : ""}$${av >= 1000 ? `${+(av / 1000).toFixed(1)}k` : av}`,
      },
    );
  }
  for (const v of xt) {
    const x = X(per ? v * 12 : v);
    out.push({
      tag: "text",
      attrs: {
        x: s(x),
        y: s(H - 8),
        "text-anchor": x > W - R - 32 ? "end" : v ? "middle" : "start",
      },
      text: v ? (per ? `Year ${v}` : d.unit === "month" ? `Month ${v}` : `Week ${v * 2}`) : "Start",
    });
  }
  out.push(
    {
      tag: "line",
      attrs: {
        x1: s(L),
        x2: s(W - R),
        y1: s(Y(S.amt)),
        y2: s(Y(S.amt)),
        stroke: "var(--mute)",
        "stroke-dasharray": "4 4",
      },
    },
    { tag: "text", attrs: { x: s(L + 6), y: s(Y(S.amt) - 7) }, text: `Borrowed ${usd(S.amt)}` },
  );
  if (df)
    out.push(
      {
        tag: "path",
        attrs: {
          d: path(base.rows, "paid"),
          fill: "none",
          stroke: "var(--ink)",
          "stroke-width": "2",
          opacity: ".22",
        },
      },
      {
        tag: "path",
        attrs: {
          d: path(base.rows, "iss"),
          fill: "none",
          stroke: "var(--iss)",
          "stroke-width": "2",
          opacity: ".3",
        },
      },
    );
  out.push(
    {
      tag: "path",
      attrs: {
        d: path(cur.rows, "paid"),
        fill: "none",
        stroke: "var(--ink)",
        "stroke-width": "2.5",
        "stroke-linejoin": "round",
      },
    },
    {
      tag: "path",
      attrs: {
        d: path(cur.rows, "iss"),
        fill: "none",
        stroke: "var(--iss)",
        "stroke-width": "2.5",
        "stroke-linejoin": "round",
      },
    },
  );

  const e = cur.rows.at(-1) as Row;
  const x = X(e.t);
  const right = x > W - 170;
  const an = right ? "end" : "start";
  const dx = right ? -8 : 10;
  const dot = (cy: number, fill: string): El => ({
    tag: "circle",
    attrs: { cx: s(x), cy: s(cy), r: "5", fill, stroke: "var(--panel)", "stroke-width": "2" },
  });
  out.push(dot(Y(e.paid), "var(--ink)"), dot(Y(e.iss), "var(--iss)"));
  const y1 = Y(e.paid) + (right ? -10 : -8);
  let y2 = Y(e.iss) + (e.iss < 0 ? 20 : -10);
  if (y2 > H - B - 8) y2 = Y(e.iss) - 10;
  out.push(
    {
      tag: "text",
      attrs: { class: "v", ...HALO, x: s(x + dx), y: s(Math.max(13, y1)), "text-anchor": an },
      text: "You paid",
    },
    {
      tag: "text",
      attrs: {
        class: "v",
        ...HALO,
        x: s(x + dx),
        y: s(Math.min(H - B - 4, y2)),
        "text-anchor": an,
      },
      text: "Issuer's position",
    },
    {
      tag: "line",
      attrs: { id: "cross", y1: s(T), y2: s(H - B), stroke: "var(--mute)", visibility: "hidden" },
    },
  );
  if (K != null) {
    const kx = X(d.kind === "bnpl" ? K - 1 : K);
    out.push({
      tag: "g",
      attrs: { id: "hd" },
      children: [
        {
          tag: "rect",
          attrs: { x: s(kx - 22), y: "0", width: "44", height: s(H - B), fill: "transparent" },
        },
        {
          tag: "line",
          attrs: {
            x1: s(kx),
            x2: s(kx),
            y1: "14",
            y2: s(H - B),
            stroke: "var(--hot)",
            "stroke-width": "3",
          },
        },
        { tag: "path", attrs: { d: `M${kx - 10},0h20v12l-10,10l-10,-10z`, fill: "var(--hot)" } },
      ],
    });
  }
  return out;
}

/** The period nearest a pointer at x pixels from the SVG's left edge (legacy near()). */
export function nearPeriod(x: number, W: number, ext: number): number {
  const t = ((x - L) / (W - L - R)) * ext;
  return Math.max(0, Math.min(ext, Math.round(t)));
}

/** The stop point a drag to period t sets: pay-in-4's first payment is made at checkout. */
export const dragK = (S: State, t: number) => t + (PRODUCTS[S.id].kind === "bnpl" ? 1 : 0);

/** Crosshair position and tooltip markup for hovering period t. */
export function hoverAt(c: ChartInput, W: number, t: number): { x: number; tip: string } {
  const r = c.cur.rows[Math.min(t, c.cur.rows.length - 1)] as Row;
  const ext = extent(c);
  const monthly = PRODUCTS[c.S.id].unit === "month";
  const when = r.t ? (monthly ? `Month ${r.t}` : `Week ${r.t * 2}`) : "Start";
  return {
    x: L + (r.t / ext) * (W - L - R),
    tip: `${when}${r.miss ? ", missed" : r.end ? ", written off" : ""}<br><b>${usd(r.paid)}</b> paid so far<br><b>${usd(r.bal)}</b> still owed<br><b>${usd(r.iss)}</b> issuer's position`,
  };
}

/** The tooltip's left edge in px: right of the crosshair, or left of it past the middle. */
export const tipLeft = (x: number, W: number, tipWidth: number): number =>
  x > W / 2 ? x - tipWidth - 12 : x + 12;

/** The tooltip's fixed top, in px. */
export const TIP_TOP = 40;
