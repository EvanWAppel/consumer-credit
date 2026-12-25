// @vitest-environment node
// jsdom doesn't enforce CSP, so check what a strict CSP (no 'unsafe-inline') would block:
// inline style attributes written as markup, inline scripts and inline event handlers
// (T-U05, D-006). Computed styles set through the CSSOM are allowed and not flagged.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { JSDOM } from "jsdom";
import { build } from "vite";
import { beforeAll, describe, expect, it } from "vitest";
import { bootWith, tsHtml } from "./helpers/bootTs";
import { root } from "./helpers/paths";
import { play } from "./oracle/harness";
import { scenarios } from "./oracle/scenarios";

const BLOCKED = /\sstyle\s*=|\son[a-z]+\s*=|<script/i;

/** Record every markup string the page writes, by trapping innerHTML and friends before it runs. */
const TRAP = `<script>(()=>{const seen=window.__markup=[];
for(const [o,k] of [[Element.prototype,"innerHTML"],[Element.prototype,"outerHTML"]]){
const d=Object.getOwnPropertyDescriptor(o,k);Object.defineProperty(o,k,{...d,set(v){seen.push(String(v));d.set.call(this,v)}})}
const ia=Element.prototype.insertAdjacentHTML;Element.prototype.insertAdjacentHTML=function(p,v){seen.push(String(v));return ia.call(this,p,v)};
const sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(/^(style|on)/i.test(n))seen.push(' '+n+'="'+v+'"');return sa.call(this,n,v)};
})()</script>`;

let html = "";
beforeAll(async () => {
  html = (await tsHtml()).replace("<head>", `<head>${TRAP}`);
}, 60_000);

describe("no markup a strict CSP would block", () => {
  it.each(scenarios.map((s) => [s.name, s] as const))("%s", (_, s) => {
    const page = play(s, bootWith(html));
    expect(page.errors).toEqual([]);
    const seen = (page.window as unknown as { __markup: string[] }).__markup;
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((m) => BLOCKED.test(m))).toEqual([]);
  });

  it("the trap catches what it should", () => {
    expect(BLOCKED.test('<i style="width:1%"></i>')).toBe(true);
    expect(BLOCKED.test('<b onclick="x()">')).toBe(true);
    expect(BLOCKED.test(' style="width:1%"')).toBe(true);
    expect(BLOCKED.test('<div class="row"><span>Cost of money</span></div>')).toBe(false);
  });

  it("the source never writes a style attribute directly", () => {
    const src = (f: string) => readFileSync(resolve(root, f), "utf8");
    for (const f of ["src/ui/app.ts", "src/chart.ts", "src/view.ts"]) {
      expect(src(f)).not.toMatch(/setAttribute\(\s*["']style/);
      expect(src(f)).not.toMatch(/style="/);
    }
  });

  it("the built HTML has no inline script, style or handler", async () => {
    const outDir = mkdtempSync(join(tmpdir(), "cc-csp-"));
    try {
      await build({ root, logLevel: "silent", build: { outDir, emptyOutDir: true } });
      const doc = new JSDOM(readFileSync(join(outDir, "index.html"), "utf8")).window.document;
      for (const s of doc.querySelectorAll("script"))
        expect(s.getAttribute("src")).toMatch(/^\/assets\//);
      expect(doc.querySelectorAll("[style], style").length).toBe(0);
      for (const el of doc.querySelectorAll("*"))
        expect([...el.attributes].filter((a) => a.name.startsWith("on"))).toEqual([]);
      expect(readdirSync(join(outDir, "assets")).some((f) => f.endsWith(".css"))).toBe(true);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
