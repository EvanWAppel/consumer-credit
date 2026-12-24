import { describe, expect, it } from "vitest";

describe("test environment", () => {
  it("defaults to jsdom so DOM tests need no pragma", () => {
    expect(typeof document).toBe("object");
    expect(document.createElement("div").tagName).toBe("DIV");
  });
});
