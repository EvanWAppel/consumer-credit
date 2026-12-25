// The loan model, ported from the legacy page's sim(), irr(), minPay() and fresh(). Pure: no
// DOM, no state. Arithmetic is kept in the legacy order so results match to the last bit.
import { type Assumptions, type Mode, PRODUCTS, type ProductId } from "./data/products";
import type { Tier } from "./data/tiers";

/** One loan as the reader set it up. Mirrors the legacy `S` object, key for key. */
export interface State {
  id: ProductId;
  amt: number;
  tier: Tier;
  mode: Mode;
  /** Fixed monthly payment (revolving products). */
  pay: number;
  /** Length in months (installment products). */
  term: number;
  /** Rollovers (payday). */
  roll: number;
  /** Payments made late, from the second payment on. */
  lates: number;
  apr: number;
}

/** One line of the payment-by-payment schedule. `t` counts periods; the issuer's running position is `iss`. */
export interface Row {
  t: number;
  pay: number;
  cost: number;
  prin: number;
  bal: number;
  paid: number;
  iss: number;
  miss?: 1;
  end?: 1;
}

/** Lifetime totals behind the two ledgers. */
export interface Totals {
  int: number;
  fee: number;
  orig: number;
  merch: number;
  rew: number;
  fund: number;
  svc: number;
  setup: number;
  lost: number;
  rec: number;
  repo: number;
  car: number;
}

export interface SimResult {
  rows: Row[];
  t: Totals;
  paid: number;
  /** What the borrower actually received (the loan less any origination fee). */
  cash: number;
  /** The issuer's result after its own costs. */
  net: number;
  /** Payments made. */
  n: number;
  /** Last period simulated. */
  end: number;
  owed: number;
  deficiency: number;
  carSale: number;
  backint: number;
  emi: number;
  defaulted: boolean;
  /** Effective annual rate from the cash flows; null when the loan defaulted. */
  apr: number | null;
}

/** Card minimum payment: 1% of the balance plus interest, at least $40, never above the balance. */
export const minPay = (b: number, int: number): number =>
  Math.min(b, Math.max(40, (b - int) * 0.01 + int));

/** Annual rate that discounts the payments back to the cash received, by bisection. */
export function irr(f: readonly number[], py: number): number {
  const first = f[0] ?? 0;
  const g = (r: number) => first - f.slice(1).reduce((x, v, i) => x + v / (1 + r) ** (i + 1), 0);
  let lo = 0;
  let hi = 2;
  if (g(0) > -1e-6) return 0;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (g(m) < 0) lo = m;
    else hi = m;
  }
  return lo * py * 100;
}

/** A new loan of a product with its defaults, at a credit tier (Good unless given). */
export function fresh(id: ProductId, tier: Tier = 1): State {
  const d = PRODUCTS[id];
  return {
    id,
    amt: d.amt[3],
    tier,
    mode: d.kind === "rev" ? d.mode : "",
    pay: d.kind === "rev" ? d.pay : 0,
    term: d.kind === "inst" ? d.term : 0,
    roll: d.kind === "pay" ? d.roll : 0,
    lates: 0,
    apr: d.apr[tier],
  };
}

/** The card payment slider's floor: the first month's minimum, rounded up to $5. */
export function payMin(s: Pick<State, "id" | "amt" | "apr">): number {
  const d = PRODUCTS[s.id];
  const int = d.kind === "rev" && d.defer ? 0 : (s.amt * s.apr) / 1200;
  return Math.ceil(minPay(s.amt + int, int) / 5) * 5;
}

/** The card payment slider's ceiling: $50 above the floor, or a quarter of the balance. */
export function payMax(s: Pick<State, "id" | "amt" | "apr">): number {
  return Math.max(payMin(s) + 50, Math.round(s.amt / 4 / 5) * 5);
}

const CAP = 700;

/**
 * Run a loan period by period. With `k` set, the borrower stops paying after payment k:
 * late fees build, and after `co` missed payments the issuer writes the loan off, sells the
 * debt and (for a car) repossesses and auctions the car.
 */
export function sim(s: State, a: Assumptions, k: number | null): SimResult {
  const d = PRODUCTS[s.id];
  const py = d.py;
  const A = s.amt;
  const apr = s.apr / 100;
  const of = d.kind === "inst" && d.orig ? (A * (d.orig[s.tier] ?? 0)) / 100 : 0;
  const cash = A - of;
  const defer = d.kind === "rev" ? d.defer : undefined;
  let pr = A;
  let ir = 0;
  let fr = 0;
  let def = 0;
  let paid = 0;
  let iss = -cash;
  const t: Totals = {
    int: 0,
    fee: of,
    orig: of,
    merch: (A * a.merch) / 100,
    rew: (A * a.rew) / 100,
    fund: 0,
    svc: 0,
    setup: s.id === "pay" ? a.setup : (A * a.setup) / 100,
    lost: 0,
    rec: 0,
    repo: 0,
    car: 0,
  };
  iss += t.merch - t.rew - t.setup;
  const first: Row = { t: 0, pay: 0, cost: 0, prin: 0, bal: A, paid: 0, iss };
  const rows: Row[] = [first];
  const flows = [cash];
  const emi =
    d.kind === "inst"
      ? ((r: number) => (r ? (A * r) / (1 - (1 + r) ** -s.term) : A / s.term))(apr / py)
      : 0;
  let i = 0;
  let made = 0;
  let stop = false;
  let backint = 0;
  let owed = 0;
  let carSale = 0;
  let deficiency = 0;
  while (i < CAP) {
    if (d.kind === "bnpl" && i === 0) {
      const x = A / 4;
      pr -= x;
      paid += x;
      iss += x;
      t.svc += (A * a.svc) / 100;
      iss -= (A * a.svc) / 100;
      made = 1;
      Object.assign(first, { pay: x, prin: x, bal: pr, paid, iss });
      flows[0] = (flows[0] ?? 0) - x;
      if (k != null && k <= 1) stop = true;
    }
    if (k != null && made >= k) stop = true;
    i++;
    const f = (pr * a.fund) / 100 / py;
    t.fund += f;
    iss -= f;
    if (d.kind !== "bnpl") {
      const v = d.kind === "pay" ? (i > 1 ? a.svc : 0) : (pr * a.svc) / 100 / py;
      t.svc += v;
      iss -= v;
    }
    const full = d.kind === "rev" && s.mode === "full" && !defer;
    let int = 0;
    if (d.kind === "rev") {
      const c = ((pr + ir + fr) * apr) / py;
      if (defer && i <= defer) def += c;
      else if (!(full && !stop && i === 1)) int = c;
    } else if (d.kind === "inst") int = (pr * apr) / py;
    else if (d.kind === "pay" && !(stop && i > made + 1)) int = (A * d.fee) / 100;
    ir += int;
    if (stop) {
      const m = i - made - (d.kind === "bnpl" ? -1 : 0);
      if (d.kind === "rev") fr += m === 1 ? d.late : 43;
      else if (m === 1) fr += d.late;
      if (defer && i === defer) {
        ir += def;
        backint = def;
      }
      if (m >= d.co) {
        owed = pr + ir + fr;
        let left = owed;
        if (s.id === "auto") {
          const y = i / 12;
          carSale = A * (y < 1 ? 1 - 0.2 * y : 0.8 * 0.85 ** (y - 1)) * 0.6;
          t.repo = 900;
          t.car = Math.min(carSale, owed + 900);
          left = owed + 900 - t.car;
        }
        deficiency = left;
        t.rec = (left * a.sale) / 100;
        t.lost = pr;
        iss += t.rec + t.car - t.repo;
        rows.push({ t: i, pay: 0, cost: 0, prin: 0, bal: left, paid, iss, end: 1 });
        break;
      }
      rows.push({ t: i, pay: 0, cost: 0, prin: 0, bal: pr + ir + fr, paid, iss, miss: 1 });
      continue;
    }
    const lf = made >= 1 && made <= s.lates ? d.late : 0;
    fr += lf;
    const bal = pr + ir + fr;
    let pay: number;
    if (d.kind === "rev")
      pay = full
        ? bal
        : s.mode === "min"
          ? minPay(bal - lf, int) + lf
          : s.mode === "full"
            ? A / (defer ?? Number.NaN) + lf
            : Math.max(s.pay, minPay(bal - lf, int)) + lf;
    else if (d.kind === "inst") pay = made + 1 === s.term ? bal : emi + lf;
    else if (d.kind === "bnpl") pay = A / 4 + lf;
    else pay = made >= s.roll ? bal : int + lf;
    pay = Math.min(pay, bal);
    if (bal - pay < 0.005) pay = bal;
    const pf = Math.min(fr, pay);
    const pi = Math.min(ir, pay - pf);
    const pp = pay - pf - pi;
    fr -= pf;
    ir -= pi;
    pr -= pp;
    t.fee += pf;
    t.int += pi;
    paid += pay;
    iss += pay;
    made++;
    // Deferred interest lands after the last promo payment if anything is left.
    if (defer && i === defer && pr + ir + fr > 0.005) {
      ir += def;
      backint = def;
    }
    flows.push(pay);
    rows.push({ t: i, pay, cost: pf + pi, prin: pp, bal: pr + ir + fr, paid, iss });
    if (pr + ir + fr < 0.005) break;
  }
  return {
    rows,
    t,
    paid,
    cash,
    net: iss,
    n: made,
    end: i,
    owed,
    deficiency,
    carSale,
    backint,
    emi,
    defaulted: k != null,
    apr: k == null ? irr(flows, py) : null,
  };
}
