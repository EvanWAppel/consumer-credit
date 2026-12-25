// Credit tiers, ported verbatim from the legacy page: name and score range.
import { deepFreeze } from "./freeze";

export const TIERS: readonly (readonly [string, string])[] = deepFreeze([
  ["Excellent", "781 and up"],
  ["Good", "661 to 780"],
  ["Poor", "501 to 600"],
] as [string, string][]);

export type Tier = 0 | 1 | 2;
