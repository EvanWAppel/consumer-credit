// Everything the page shows below the controls, derived from state: a pure port of the legacy
// draw() (T-M02). The DOM layer (G5) only writes these values; it computes nothing itself.
import {
  type AssumptionKey,
  type Assumptions,
  PRODUCT_IDS,
  PRODUCTS,
  type ProductId,
} from "./data/products";
import { fm, pct, span, usd } from "./format";
import { fresh, type SimResult, type State, sim } from "./model";

export type AllAssumptions = Record<ProductId, Assumptions>;
export type DefaultShares = Partial<Record<ProductId, number>>;

/** What the page saves under credit-sim-1: the loan, the assumptions, default shares, stop point. */
export interface Saved {
  S: State;
  AS: AllAssumptions;
  PD: DefaultShares;
  K: number | null;
}

export const INK = "var(--ink)";
export const ISS = "var(--iss)";
export const HOT = "var(--hot)";
export const MUTE = "var(--mute)";

/** A ledger row: label, amount, bar width in % of the largest row, bar colour. */
export interface LedgerRow {
  label: string;
  value: string;
  width: number;
  color: string;
}
export interface Ledger {
  rows: LedgerRow[];
  total: { label: string; value: string };
}

export interface Marker {
  /** Position in % of the scale. */
  left: number;
  /** Label hangs to the left of the marker (class "r"). */
  right: boolean;
  text: string;
}

export interface CompareCell {
  text: string;
  width: number;
  color: string;
}

export interface View {
  /** The stop point after clamping to the loan's payments; null while paying. */
  K: number | null;
  base: SimResult;
  cur: SimResult;
  /** Text of each control's <output>, by control id. */
  outputs: Record<string, string>;
  /** The monthly-payment slider shows only in Fixed mode. */
  payHidden: boolean;
  readout: { r1l: string; r1: string; r1s: string; r2l: string; r2: string; r2s: string };
  stop: {
    label: string;
    pressed: boolean;
    min: number;
    max: number;
    value: number;
    visible: boolean;
    out: string;
  };
  say: string;
  you: Ledger;
  issuer: Ledger;
  wsub: string;
  /** Effects of default, or null while paying (the page then leaves the old lists, hidden). */
  defaults: { you: string[]; issuer: string[] } | null;
  pros: {
    title: string;
    panels: { title: string; yes: readonly string[]; no: readonly string[] }[];
  };
  portfolio: {
    sub: string;
    share: number;
    out: string;
    okWidth: number;
    breakEven: Marker;
    point: Marker;
    totals: { value: string; label: string }[];
  };
  compare: { name: string; cells: CompareCell[] }[];
  /** Payment table: first cell is the period label, then five amounts. */
  table: string[][];
}

const ledgerRow = (label: string, v: number, mx: number, color: string): LedgerRow => ({
  label,
  value: usd(v),
  width: Math.min(100, (Math.abs(v) / mx) * 100),
  color,
});

/** The earliest stop point at which the issuer already breaks even, if any. */
function breakEvenPayment(s: State, a: Assumptions, lo: number, n: number): number | null {
  for (let j = lo; j < n; j++) if (sim(s, a, j).net >= 0) return j;
  return null;
}

export function view(st: Saved): View {
  const S = st.S;
  const d = PRODUCTS[S.id];
  const a = st.AS[S.id];
  const base = sim(S, a, null);
  const lo = d.kind === "bnpl" ? 1 : 0;
  const hi = Math.max(lo, base.n - 1);
  const K = st.K == null ? null : Math.max(lo, Math.min(hi, st.K));
  const cur = K == null ? base : sim(S, a, K);
  const t = cur.t;
  const df = K != null;
  const A = S.amt;

  const outputs: Record<string, string> = {
    amt: usd(A),
    apr: `${S.apr.toFixed(2)}%`,
    pay: usd(S.pay),
    roll: String(S.roll),
    lates: String(S.lates),
  };
  for (const x of Object.keys(a) as AssumptionKey[]) outputs[`a_${x}`] = String(a[x]);

  const rew = t.rew;
  const extra = cur.paid - cur.cash - rew;
  const readout = {
    r1l: df ? "You paid" : "You pay in total",
    r1: usd(cur.paid),
    r1s: df
      ? `and still owe ${usd(cur.deficiency)}`
      : `${extra < -0.004 ? `${usd(-extra)} better off after rewards` : extra < 0.005 ? "nothing extra" : `${usd(extra)} more than you got`}${(cur.apr ?? 0) > 0 ? `, ${pct(cur.apr ?? 0)} a year` : ""}, over ${span(d, cur.end)}`,
    r2l: cur.net < 0 ? "Issuer loses" : "Issuer earns",
    r2: usd(Math.abs(cur.net)),
    r2s: df
      ? `against ${usd(base.net)} if you had repaid`
      : `after its own costs, ${usd((cur.net / A) * 100)} per $100 lent`,
  };
  const stop = {
    label: df ? "Resume paying" : "Stop paying",
    pressed: df,
    min: lo,
    max: hi,
    value: K ?? hi,
    visible: df,
    out: K == null ? "" : K === 0 ? "none" : `${K} of ${base.n}`,
  };

  const safe = breakEvenPayment(S, a, lo, base.n);
  let say: string;
  if (K != null) {
    if (cur.net < 0) {
      if (base.net > 0) {
        const one = -cur.net <= base.net;
        say = `It takes the profit from ${Math.ceil(-cur.net / base.net).toLocaleString("en-US")} borrower${one ? "" : "s"} ${one ? "who repays" : "who repay"} the same loan to cover this loss.${safe != null && safe > K ? ` Had you stopped after payment ${safe}, the issuer would already have broken even.` : ""}`;
      } else
        say =
          "The issuer loses on this loan even when it is repaid, so repaying borrowers cannot cover the loss.";
    } else
      say =
        "The issuer still comes out ahead. You had already paid enough interest and fees to cover the loan and its costs.";
  } else
    say =
      base.net < 0
        ? "Repaid like this, the loan costs the issuer more than it earns. It counts on other customers who pay interest."
        : safe != null
          ? `The issuer has its money back by payment ${safe}. A default after that still leaves it ahead.`
          : "If you stop at any point before the last payment, the issuer loses money.";

  // Ledgers.
  const lateF = t.fee - t.orig;
  const yr: [string, number, string][] = [
    [
      d.kind === "rev" || d.kind === "bnpl"
        ? "Purchase you received"
        : S.id === "auto"
          ? "Car you received"
          : "Cash you received",
      cur.cash,
      MUTE,
    ],
    ["Total you paid", cur.paid, INK],
  ];
  if (t.int > 0)
    yr.push([d.kind === "pay" ? "of which loan fees" : "of which interest", t.int, INK]);
  if (lateF > 0) yr.push(["of which late fees", lateF, INK]);
  if (t.orig > 0) yr.push(["Origination fee kept from your loan", t.orig, INK]);
  if (rew > 0) yr.push(["Rewards you earned", rew, MUTE]);
  if (df) yr.push(["Still owed after default", cur.deficiency, HOT]);
  const m1 = Math.max(...yr.map((r) => r[1]));
  const you: Ledger = {
    rows: yr.map(([l, v, c]) => ledgerRow(l, v, m1, c)),
    total: {
      label: df
        ? cur.paid < cur.cash
          ? "You repaid less than you received by"
          : "You paid more than you received by"
        : extra < -0.004
          ? "Net gain"
          : "Net cost to you",
      value: usd(df ? Math.abs(cur.paid - cur.cash) : Math.abs(extra)),
    },
  };
  const ir: [string, number, string][] = [
    [d.kind === "pay" ? "Loan fees collected" : "Interest collected", t.int, ISS],
    ["Origination fee", t.orig, ISS],
    ["Late fees collected", lateF, ISS],
    [
      S.id === "card"
        ? "Interchange fee from the merchant"
        : S.id === "store"
          ? "Fee from the store"
          : "Merchant and partner fees",
      t.merch,
      ISS,
    ],
    ["Car sold at auction", t.car, ISS],
    ["Sale of the bad debt", t.rec, ISS],
    ["Loan principal never repaid", -t.lost, HOT],
    ["Repossession and sale", -t.repo, HOT],
    ["Cost of money", -t.fund, HOT],
    ["Rewards", -t.rew, HOT],
    [d.kind === "bnpl" ? "Payment processing" : "Running the account", -t.svc, HOT],
    ["Setup and sales", -t.setup, HOT],
  ];
  const iv = ir.filter((r) => Math.abs(r[1]) > 0.004);
  const m2 = Math.max(...iv.map((r) => Math.abs(r[1])));
  const issuer: Ledger = {
    rows: iv.map(([l, v, c]) => ledgerRow(l, v, m2, c)),
    total: { label: `${cur.net < 0 ? "Loss" : "Profit"} on this loan`, value: usd(cur.net) },
  };
  const wsub = cur.backint
    ? `A balance was left at month 12, so ${usd(cur.backint)} of back interest was added in one go.`
    : df
      ? "Blue is money in for the issuer and orange is money out, including what you did not repay."
      : "Blue is money in for the issuer and orange is money out.";

  // Effects of default.
  const keep = (xs: (string | false | null)[]) => xs.filter((x): x is string => Boolean(x));
  const defaults = df
    ? {
        you: keep([
          S.id === "auto" &&
            `The car is gone. It sells for about ${usd(cur.carSale)}, against ${usd(cur.owed)} owed.`,
          `You still owe ${usd(cur.deficiency)}${S.id === "auto" ? " after the sale" : ", including interest and late fees added while you missed payments"}. Selling the debt does not cancel it.`,
          d.kind === "bnpl" || d.kind === "pay"
            ? "It may not appear on your main credit reports at first, but it can once a collector has it."
            : "The default can stay on your credit report for seven years, which makes later loans and some rentals harder or costlier to get.",
          d.kind === "pay" &&
            "The lender may keep trying to debit your bank account, and your bank may charge a fee each time.",
          "A collector can call, offer a settlement or sue. A court judgment can lead to wage garnishment in most states.",
          "If $600 or more is later forgiven, it is usually reported to the IRS as income.",
        ]),
        issuer: keep([
          `It writes off ${usd(t.lost)} of principal about ${span(d, d.co)} after your last payment.`,
          S.id === "auto"
            ? `The car brings back ${usd(t.car - t.repo)} after repossession costs, which is why car loans are cheaper than unsecured ones.`
            : null,
          t.rec > 0 &&
            `Selling what is left at ${a.sale} cents on the dollar recovers ${usd(t.rec)}.`,
          `It had already collected ${usd(t.int + t.fee)} in interest and fees${t.merch ? ` and ${usd(t.merch)} from the merchant` : ""}, which softens the loss.`,
          "The write-off lowers its taxable profit, which this model leaves out.",
          "It spreads the loss over everyone else through higher rates and tighter approval.",
        ]),
      }
    : null;

  const pros = {
    title: `Benefits and drawbacks: ${d.n.toLowerCase()}`,
    panels: [
      { title: "For you", yes: d.cy, no: d.cn },
      { title: "For the issuer", yes: d.iy, no: d.in },
    ],
  };

  // Portfolio: 100 borrowers with this loan, some share of whom default.
  const share = st.PD[S.id] ?? d.p[S.tier];
  const kk = K ?? Math.max(lo, Math.floor(base.n / 3));
  const bad = df ? cur.net : sim(S, a, kk).net;
  const be = base.net <= 0 ? 0 : bad >= 0 ? 100 : (base.net / (base.net - bad)) * 100;
  const pos = (x: number) => Math.min(100, (x / 60) * 100);
  const g = (100 - share) * base.net;
  const b = share * bad;
  const portfolio = {
    sub: `Picture 100 borrowers with this exact loan. Those who default all stop after payment ${kk}.`,
    share,
    out: pct(share),
    okWidth: pos(be),
    breakEven: {
      left: pos(be),
      right: pos(be) > 55,
      text:
        base.net <= 0 && bad < 0
          ? "Loses money at any default rate"
          : bad >= 0 && base.net > 0
            ? "Profitable even if everyone defaults here"
            : `Breaks even at ${pct(be)}`,
    },
    point: { left: pos(share), right: pos(share) > 55, text: `${pct(share)} default` },
    totals: [
      { value: fm(g, 0), label: "From those who repay" },
      { value: fm(b, 0), label: "From those who default" },
      { value: fm(g + b, 0), label: "Issuer keeps in total" },
    ],
  };

  // All six products per $100 at this tier.
  const cs = PRODUCT_IDS.map((i) => {
    const s = fresh(i, S.tier);
    const b0 = sim(s, st.AS[i], null);
    const x = sim(s, st.AS[i], Math.max(PRODUCTS[i].kind === "bnpl" ? 1 : 0, Math.floor(b0.n / 3)));
    const h = 100 / s.amt;
    return [PRODUCTS[i].n, (b0.paid - b0.cash - b0.t.rew) * h, b0.net * h, x.net * h] as const;
  });
  const m3 = Math.max(...cs.flatMap((r) => [r[1], r[2], r[3]].map(Math.abs)));
  const compare = cs.map(([name, ...vals]) => ({
    name,
    cells: vals.map((v, j) => ({
      text: usd(v),
      width: (Math.abs(v) / m3) * 100,
      color: v < 0 ? HOT : j === 0 ? INK : ISS,
    })),
  }));

  const when =
    d.unit === "month"
      ? (r: { t: number }) => (r.t ? `Month ${r.t}` : "Start")
      : (r: { t: number }) => (r.t ? `Week ${r.t * 2}` : "Start");
  const table = cur.rows.map((r) => [
    `${when(r)}${r.miss ? ", missed" : r.end ? ", written off" : ""}`,
    ...[r.pay, r.cost, r.prin, r.bal, r.iss].map((v) => fm(v, 2)),
  ]);

  return {
    K,
    base,
    cur,
    outputs,
    payHidden: S.mode !== "fixed",
    readout,
    stop,
    say,
    you,
    issuer,
    wsub,
    defaults,
    pros,
    portfolio,
    compare,
    table,
  };
}
