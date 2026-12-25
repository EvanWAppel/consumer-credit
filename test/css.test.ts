// @vitest-environment node
// The built stylesheet is the legacy one plus the rules replacing its fixed inline styles
// (T-U06, D-009), and those rules reach the same elements the inline styles did.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootWith, tsHtml } from "./helpers/bootTs";
import { legacyPath, root } from "./helpers/paths";
import { act, bootLegacy, type Page, STATIC_STYLES } from "./oracle/harness";

const squash = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, "");
const legacyHtml = readFileSync(legacyPath, "utf8");
const legacyCss = legacyHtml.slice(
  legacyHtml.indexOf("<style>") + 7,
  legacyHtml.indexOf("</style>"),
);
const staticCss = readFileSync(resolve(root, "src/styles/static.css"), "utf8");

let outDir = "";
let built = "";
beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), "cc-css-"));
  await build({ root, logLevel: "silent", build: { outDir, emptyOutDir: true } });
  const assets = join(outDir, "assets");
  const css = readdirSync(assets).filter((f) => f.endsWith(".css"));
  expect(css).toHaveLength(1);
  built = readFileSync(join(assets, css[0] ?? ""), "utf8");
}, 60_000);
afterAll(() => rmSync(outDir, { recursive: true, force: true }));

describe("CSS parity (T-U06)", () => {
  it("src/styles/legacy.css is the legacy stylesheet verbatim", () => {
    expect(readFileSync(resolve(root, "src/styles/legacy.css"), "utf8")).toBe(legacyCss);
  });

  it("the built CSS is the legacy sheet, then the static-style rules, nothing else", () => {
    // CSS isn't minified (D-011), so only whitespace and comments may differ.
    expect(squash(built)).toBe(squash(legacyCss) + squash(staticCss));
    for (const s of ["light-dark(", "max-width:1000px", "max-width:600px"])
      expect(built).toContain(s);
    // body keeps font before font-variant-numeric, so numbers stay tabular.
    expect(squash(built)).toMatch(/body\{[^}]*font:[^}]*font-variant-numeric:tabular-nums/);
  });
});

/** Computed values for the elements each fixed inline style was on, in a page with `css`. */
function computed(page: Page, css: string) {
  const { document: doc, window: w } = page;
  const style = doc.createElement("style");
  style.textContent = css;
  doc.head.append(style);
  const cs = (el: Element | null) => {
    if (!el) throw new Error("element missing");
    return w.getComputedStyle(el);
  };
  const scale = doc.getElementById("scale")?.parentElement ?? null;
  const asm = doc.getElementById("asm")?.parentElement ?? null;
  return {
    "margin-top:16px": [scale, doc.getElementById("cmp"), asm].map((e) => cs(e).marginTop),
    "margin-top:12px": [doc.getElementById("reset"), ...doc.querySelectorAll("#pc ul + p")].map(
      (e) => cs(e).marginTop,
    ),
    "flex-basis:100%;text-align:left": [...doc.querySelectorAll('[data-g="pre"] button')].map(
      (e) => `${cs(e).flexBasis} ${cs(e).textAlign}`,
    ),
    "border:0;padding-top:0": [cs(doc.querySelector("#cmp .cr.hd"))].map(
      (s) => `${s.borderTopWidth} ${s.paddingTop}`,
    ),
    "font-weight:600": [...doc.querySelectorAll("#cmp .cr > b")].map((e) => cs(e).fontWeight),
    "cursor:ew-resize;touch-action:none": [cs(doc.getElementById("hd"))].map(
      (s) => `${s.cursor} ${s.touchAction}`,
    ),
  };
}

describe("static-style rules reach the legacy elements (D-009)", () => {
  it("cover exactly the legacy page's fixed inline styles", () => {
    expect(new Set(STATIC_STYLES)).toEqual(
      new Set([...staticCss.matchAll(/style="([^"]+)"/g)].map((m) => m[1])),
    );
  });

  it("give the TS page the computed values the inline styles gave the legacy page", async () => {
    const ts = bootWith(await tsHtml())();
    const legacy = bootLegacy();
    for (const p of [ts, legacy]) act(p, { kind: "click", id: "dbtn" });
    const want = computed(legacy, legacyCss);
    expect(computed(ts, legacyCss + staticCss)).toEqual(want);
    // And the TS page without the static rules would differ, so the check has teeth.
    const bare = bootWith(await tsHtml())();
    act(bare, { kind: "click", id: "dbtn" });
    expect(computed(bare, legacyCss)).not.toEqual(want);
  }, 60_000);
});
