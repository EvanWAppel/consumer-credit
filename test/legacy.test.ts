import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legacyPath } from "./helpers/paths";

// The legacy page is the golden-master oracle (D-002). If this fails, someone edited it.
const LEGACY_SHA256 = "6ef1dbb26ac3536b87991e82bc4c52e4400921cefe8dd5ab440864c1332c939d";

describe("legacy oracle", () => {
  const html = readFileSync(legacyPath, "utf8");

  it("is byte-for-byte the imported artifact", () => {
    expect(createHash("sha256").update(html).digest("hex")).toBe(LEGACY_SHA256);
  });

  it("has exactly two inline script blocks, which the internals helper depends on (D-007)", () => {
    expect(html.match(/<script>/g)).toHaveLength(2);
    expect(html.match(/<script[^>]*\ssrc=/g)).toBeNull();
  });
});
