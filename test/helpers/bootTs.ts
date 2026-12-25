// Boots the TypeScript app through the oracle harness (its boot contract): bundle
// src/main.ts to one IIFE and inline it in place of index.html's module script.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, type Rollup } from "vite";
import { type BootOptions, bootPage, type Page } from "../oracle/harness";
import { root } from "./paths";

const MODULE_TAG = '<script type="module" src="/src/main.ts"></script>';
let html: Promise<string> | undefined;

async function bundled(): Promise<string> {
  const out = (await build({
    root,
    logLevel: "silent",
    configFile: false,
    build: {
      write: false,
      minify: false,
      lib: { entry: resolve(root, "src/main.ts"), formats: ["iife"], name: "consumerCredit" },
    },
  })) as Rollup.RollupOutput[] | Rollup.RollupOutput;
  const outputs = (Array.isArray(out) ? out : [out]).flatMap((o) => o.output);
  const js = outputs.find((o): o is Rollup.OutputChunk => o.type === "chunk");
  if (!js) throw new Error("vite produced no JS chunk");
  if (js.code.includes("</script"))
    throw new Error("bundle contains </script and can't be inlined");
  const page = readFileSync(resolve(root, "index.html"), "utf8");
  if (!page.includes(MODULE_TAG)) throw new Error(`index.html no longer has ${MODULE_TAG}`);
  // A replacer function, because a replacement *string* would turn the bundle's "$$" into "$".
  return page.replace(MODULE_TAG, () => `<script>${js.code}</script>`);
}

/** The TS page as one HTML document, built once per test file. */
export const tsHtml = (): Promise<string> => {
  html ??= bundled();
  return html;
};

/** A synchronous boot for play(), once tsHtml() has resolved. */
export const bootWith =
  (doc: string) =>
  (opts: BootOptions = {}): Page =>
    bootPage(doc, opts);
