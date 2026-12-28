// Saved state: what the page keeps under credit-sim-1, restored the way the legacy start()
// does it (T-M04). Restore is deliberately as loose as legacy's: whatever a saved state
// carries is merged over fresh defaults without validation; only the product id is checked.
import { PRODUCT_IDS, PRODUCTS, type ProductId } from "./data/products";
import { fresh } from "./model";
import type { AllAssumptions, Saved } from "./view";

export const STORAGE_KEY = "credit-sim-1";

const defaultAssumptions = (): AllAssumptions =>
  Object.fromEntries(PRODUCT_IDS.map((i) => [i, { ...PRODUCTS[i].a }])) as AllAssumptions;

/** A card loan at Good credit, default assumptions, no stop point. */
export function initial(): Saved {
  return { S: fresh("card"), AS: defaultAssumptions(), PD: {}, K: null };
}

const isProduct = (id: unknown): id is ProductId =>
  typeof id === "string" && Object.hasOwn(PRODUCTS, id);

/**
 * Restore from a raw saved value. The result is typed as `Saved` but is NOT validated: like
 * legacy, any JSON a saved state carries in S, AS, PD or K is merged as is, so a field can be
 * a string or worse (PR #5 review). Read K through `view().K`, which clamps it to a number;
 * compare option values loosely where legacy did (`looseEq` in src/ui/app.ts).
 * Unparseable or unrecognized input gives the initial state.
 * An id that names an inherited property ("constructor") is unrecognized here, where the
 * legacy page crashed on it (D-010).
 */
export function load(raw: string | null): Saved {
  const st = initial();
  let d: unknown;
  try {
    d = JSON.parse(raw || "null");
  } catch {
    // Legacy start() ignores unparseable saved state and starts fresh.
    console.debug("consumer-credit: saved state is not JSON; starting fresh");
    return st;
  }
  const o = d as {
    S?: { id?: unknown };
    AS?: Record<string, object>;
    PD?: unknown;
    K?: unknown;
  } | null;
  if (!o?.S || !isProduct(o.S.id)) return st;
  st.S = { ...fresh(o.S.id), ...(o.S as object) };
  for (const i of PRODUCT_IDS) Object.assign(st.AS[i], o.AS?.[i]);
  st.PD = (o.PD || {}) as Saved["PD"];
  st.K = (o.K ?? null) as Saved["K"];
  return st;
}

/** The value written to storage after every draw. */
export const save = (st: Saved): string =>
  JSON.stringify({ S: st.S, AS: st.AS, PD: st.PD, K: st.K });
