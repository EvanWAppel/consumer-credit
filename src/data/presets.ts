// The five "Try an example" buttons, ported from the legacy page's PRE list. Each one starts
// from a fresh loan of its product (at `tier`, else Good) and overrides `set`; `k`, when
// present, also stops paying after that payment.
import { deepFreeze } from "./freeze";
import type { ProductId } from "./products";
import type { Tier } from "./tiers";

export interface Preset {
  readonly label: string;
  readonly product: ProductId;
  readonly tier?: Tier;
  readonly set: Readonly<{ mode?: "full" | "min"; pay?: number; roll?: number }>;
  readonly k?: number;
}

export const PRESETS: readonly Preset[] = deepFreeze<Preset[]>([
  { label: "Card paid in full", product: "card", set: { mode: "full" } },
  { label: "Minimum payments only", product: "card", set: { mode: "min" } },
  { label: "Miss the store card deadline", product: "store", set: { pay: 120 } },
  { label: "Roll a payday loan 8 times", product: "pay", set: { roll: 8 } },
  { label: "Car repossessed in year two", product: "auto", tier: 2, set: {}, k: 14 },
]);
