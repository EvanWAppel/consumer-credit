// The six products, ported verbatim from the legacy page (D-004). Rates, fees and costs are
// the artifact's figures; Evan checks them against the sources, the agent does not.
import { deepFreeze } from "./freeze";

export type Tiered = readonly [number, number, number];

/** Issuer-side assumptions, editable on the page. Percentages unless the label says $. */
export interface Assumptions {
  readonly fund: number;
  readonly svc: number;
  readonly setup: number;
  readonly merch: number;
  readonly rew: number;
  readonly sale: number;
}
export type AssumptionKey = keyof Assumptions;

/** How a revolving balance is repaid. Non-revolving loans carry "" (legacy `d.mode||''`). */
export type Mode = "" | "full" | "fixed" | "min";

interface Common {
  /** Name and one-line summary on the product button. */
  readonly n: string;
  readonly s: string;
  readonly unit: "month" | "2 weeks";
  /** Payments per year. */
  readonly py: number;
  /** Amount slider: min, max, step, default. */
  readonly amt: readonly [number, number, number, number];
  /** APR by credit tier. */
  readonly apr: Tiered;
  readonly late: number;
  /** Missed payments before charge-off. */
  readonly co: number;
  readonly a: Assumptions;
  /** Default share of borrowers who default, by tier. */
  readonly p: Tiered;
  /** Benefits and drawbacks: for you (cy, cn) and for the issuer (iy, in). */
  readonly cy: readonly string[];
  readonly cn: readonly string[];
  readonly iy: readonly string[];
  readonly in: readonly string[];
}

/** Credit and store cards. */
export interface Revolving extends Common {
  readonly kind: "rev";
  /** Default fixed monthly payment. */
  readonly pay: number;
  readonly mode: "fixed";
  /** Months of deferred interest (store card only). */
  readonly defer?: number;
}

/** Personal and car loans. */
export interface Installment extends Common {
  readonly kind: "inst";
  /** Origination fee by tier, % of the loan. */
  readonly orig: Tiered;
  readonly terms: readonly number[];
  readonly term: number;
}

export interface PayIn4 extends Common {
  readonly kind: "bnpl";
}

export interface Payday extends Common {
  readonly kind: "pay";
  /** Fee per $100, charged each period. */
  readonly fee: number;
  /** Default number of rollovers. */
  readonly roll: number;
}

export type Product = Revolving | Installment | PayIn4 | Payday;
export type Kind = Product["kind"];

export const PRODUCT_IDS = ["card", "store", "pers", "auto", "bnpl", "pay"] as const;
export type ProductId = (typeof PRODUCT_IDS)[number];

export const PRODUCTS: {
  readonly card: Revolving;
  readonly store: Revolving;
  readonly pers: Installment;
  readonly auto: Installment;
  readonly bnpl: PayIn4;
  readonly pay: Payday;
} = deepFreeze({
  card: {
    n: "Credit card",
    s: "Borrow again as you repay",
    unit: "month",
    py: 12,
    amt: [300, 15000, 100, 3000],
    kind: "rev",
    apr: [18.5, 22.36, 28],
    late: 32,
    co: 6,
    a: { fund: 4, svc: 4, setup: 0, merch: 1.8, rew: 1.5, sale: 8 },
    p: [3, 9, 25],
    pay: 100,
    mode: "fixed",
    cy: [
      "Free short-term credit if you clear it every month, plus rewards",
      "You can borrow again without a new application",
    ],
    cn: [
      "Minimum payments are set low, so a balance can last ten years or more",
      "The rate is among the highest of any mainstream loan",
    ],
    iy: [
      "Interest from people who carry a balance is the main source of profit",
      "Merchants pay a fee on every purchase, whoever is buying",
    ],
    in: [
      "Nothing backs the debt, so a default recovers pennies per dollar",
      "People who pay in full can cost more in rewards and upkeep than they bring in",
    ],
  },
  store: {
    n: "Store card",
    s: "No interest if paid in 12 months",
    unit: "month",
    py: 12,
    amt: [200, 6000, 50, 1500],
    kind: "rev",
    defer: 12,
    apr: [31, 31, 31],
    late: 32,
    co: 6,
    a: { fund: 4, svc: 4, setup: 0, merch: 6, rew: 0, sale: 8 },
    p: [3, 9, 25],
    pay: 110,
    mode: "fixed",
    cy: [
      "Truly free if the whole balance is gone by month 12",
      "Often easier to get than a regular card",
    ],
    cn: [
      "Miss the deadline by one dollar and a full year of interest is added at once",
      "The rate afterwards is well above a regular card",
    ],
    iy: [
      "The store pays the issuer to fund the offer",
      "Borrowers who fall just short hand over a year of back interest",
    ],
    in: [
      "On-time payers bring in only the store's fee",
      "Attracts weaker credit, with no collateral worth taking back",
    ],
  },
  pers: {
    n: "Personal loan",
    s: "Fixed payments, no collateral",
    unit: "month",
    py: 12,
    amt: [1000, 40000, 500, 10000],
    kind: "inst",
    apr: [11.9, 17, 28],
    orig: [2, 5, 8],
    late: 25,
    co: 4,
    terms: [24, 36, 48, 60],
    term: 36,
    a: { fund: 5, svc: 1.2, setup: 3, merch: 0, rew: 0, sale: 8 },
    p: [4, 10, 25],
    cy: [
      "A fixed end date, and usually cheaper than carrying a card balance",
      "Paying it off early saves interest",
    ],
    cn: [
      "The origination fee comes out first, so you get less than you owe",
      "Payments do not flex in a bad month",
    ],
    iy: [
      "The origination fee is earned on day one",
      "Cash flows are predictable and loans can be sold to investors",
    ],
    in: [
      "Finding borrowers is costly, and early payoff cuts the interest short",
      "No collateral if you stop paying",
    ],
  },
  auto: {
    n: "Car loan",
    s: "The car is the collateral",
    unit: "month",
    py: 12,
    amt: [5000, 60000, 500, 28000],
    kind: "inst",
    apr: [6.29, 8.81, 19.1],
    orig: [0, 0, 0],
    late: 30,
    co: 3,
    terms: [36, 48, 60, 72],
    term: 60,
    a: { fund: 4.3, svc: 0.8, setup: 2, merch: 0, rew: 0, sale: 8 },
    p: [1, 4, 25],
    cy: [
      "Collateral brings a lower rate and a larger loan",
      "You have use of the car while you pay",
    ],
    cn: [
      "The car can lose value faster than the loan shrinks",
      "After repossession you can owe thousands on a car you no longer have",
    ],
    iy: [
      "The car limits the loss when a borrower defaults",
      "Large balances earn steady interest for years",
    ],
    in: [
      "Thin margins on borrowers with good credit",
      "Repossessed cars sell at auction for far less than their retail price",
    ],
  },
  bnpl: {
    n: "Pay in 4",
    s: "Four payments over six weeks",
    unit: "2 weeks",
    py: 26,
    amt: [40, 1500, 5, 135],
    kind: "bnpl",
    apr: [0, 0, 0],
    late: 10,
    co: 4,
    a: { fund: 5.5, svc: 1.5, setup: 0.1, merch: 3.5, rew: 0, sale: 8 },
    p: [1, 1.8, 4],
    cy: [
      "No interest, and no fee if every payment is on time",
      "Approval in seconds, usually without a hard credit check",
    ],
    cn: [
      "Easy to stack several plans at once and lose track",
      "A small late fee is a large share of a small purchase",
    ],
    iy: [
      "The merchant pays, because shoppers spend more",
      "Money is out for only six weeks, so it can be lent again quickly",
    ],
    in: [
      "A few dollars of profit per purchase leaves little room for losses",
      "Limited view of what else the borrower owes",
    ],
  },
  pay: {
    n: "Payday loan",
    s: "Due on your next payday",
    unit: "2 weeks",
    py: 365 / 14,
    amt: [100, 1000, 25, 350],
    kind: "pay",
    apr: [0, 0, 0],
    fee: 15,
    late: 25,
    co: 4,
    roll: 4,
    a: { fund: 9, svc: 10, setup: 25, merch: 0, rew: 0, sale: 8 },
    p: [20, 20, 20],
    cy: [
      "Cash the same day with little or no credit check",
      "Repaid once and on time, the dollar cost is small",
    ],
    cn: [
      "Each rollover costs a new fee and repays none of the loan",
      "A failed debit can trigger bank fees on top",
    ],
    iy: [
      "After a few rollovers, fees alone cover the amount lent",
      "Direct access to your bank account helps with collection",
    ],
    in: [
      "A store must be staffed for very small loans",
      "About one borrower in five defaults, and many states cap or ban the product",
    ],
  },
} satisfies {
  card: Revolving;
  store: Revolving;
  pers: Installment;
  auto: Installment;
  bnpl: PayIn4;
  pay: Payday;
});
