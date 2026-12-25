// Credit tiers, ported verbatim from the legacy page: name and score range.
import { deepFreeze } from "./freeze";

export type Tier = 0 | 1 | 2;
type Entry = readonly [name: string, range: string];

export const TIERS: readonly [Entry, Entry, Entry] = deepFreeze([
  ["Excellent", "781 and up"],
  ["Good", "661 to 780"],
  ["Poor", "501 to 600"],
] as [Entry, Entry, Entry]);
