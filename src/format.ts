// Number formatting, ported from the legacy page's fm, usd, pct and span.
import type { Product } from "./data/products";

/** Dollars with c decimals and a true minus sign; anything within half a cent of 0 is unsigned. */
export const fm = (x: number, c: number): string =>
  `${x < -0.004 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US", {
    minimumFractionDigits: c,
    maximumFractionDigits: c,
  })}`;

/** Dollars: cents below $100, whole dollars from $100 up. */
export const usd = (x: number): string => fm(x, Math.abs(x) < 100 && Math.abs(x) > 0.004 ? 2 : 0);

/** A percentage to one decimal place, dropping a trailing .0. */
export const pct = (x: number): string => `${(+x.toFixed(1)).toLocaleString("en-US")}%`;

/** A loan's length: months (years from 24 on) for monthly products, weeks for biweekly ones. */
export const span = (d: Pick<Product, "unit">, n: number): string =>
  d.unit === "month"
    ? n >= 24
      ? n % 12
        ? `${Math.floor(n / 12)} years ${n % 12} mo`
        : `${n / 12} years`
      : `${n} month${n === 1 ? "" : "s"}`
    : `${n * 2} weeks`;
