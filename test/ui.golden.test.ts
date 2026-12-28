// @vitest-environment node
// The TypeScript page against every legacy golden (T-U05): same scenario, same snapshot.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { bootWith, tsHtml } from "./helpers/bootTs";
import { root } from "./helpers/paths";
import { play, snapshot } from "./oracle/harness";
import { scenarios } from "./oracle/scenarios";

const json = (x: unknown) => `${JSON.stringify(x, null, 1)}\n`;
const golden = (name: string) =>
  readFileSync(resolve(root, `test/golden/legacy/${name}.json`), "utf8");
let html = "";

beforeAll(async () => {
  html = await tsHtml();
}, 60_000);

describe("TS page reproduces the legacy goldens", () => {
  it.each(scenarios.map((s) => [s.name, s] as const))(
    "%s",
    (name, s) => {
      const page = play(s, bootWith(html));
      expect(page.errors).toEqual([]);
      expect(json(snapshot(page))).toBe(golden(name));
    },
    20_000,
  );
});
