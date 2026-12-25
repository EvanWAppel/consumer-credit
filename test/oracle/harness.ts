// Golden-master harness (D-002, D-007). Boots a page in jsdom, drives it the way a reader
// would, and records everything under <main> as indented lines that diff well.
//
// Boot contract for any page under test (G5 included): pass bootPage() a complete HTML
// document whose app code runs as a *classic inline script*. jsdom does not execute
// <script type="module">, so the TS build is bundled to one IIFE and inlined for tests.
// Every boot is a fresh window, so localStorage never leaks between scenarios.
//
// Known jsdom limits, accepted (PRD "What a golden records"): no layout, so the chart's size
// comes from the stub below and getBoundingClientRect() is all zeros; #tip's offsetWidth is 0,
// so its `left` is dropped from snapshots; focus is not recorded.
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { legacyPath } from "../helpers/paths";
import type { Scenario } from "./scenarios";

export const STORAGE_KEY = "credit-sim-1";

/** Chart sizes at the page's three layouts: desktop, ≤1000px and ≤600px (heights from its CSS). */
export const SIZES = {
  desktop: { w: 894, h: 430 },
  tablet: { w: 700, h: 320 },
  phone: { w: 311, h: 270 },
} as const;
export type Size = { w: number; h: number };

/** The chart's margins in the legacy script (`L`, `R`), used to aim pointer events. */
const CHART_LEFT = 58;
const CHART_RIGHT = 14;

export type Action =
  | { kind: "product"; id: string }
  | { kind: "seg"; group: string; value: string | number }
  | { kind: "preset"; index: number }
  | { kind: "set"; id: string; to: number | "min" | "max" }
  | { kind: "click"; id: string }
  | { kind: "drag"; frac: number }
  | { kind: "hover"; frac: number }
  | { kind: "leave" };

export interface Page {
  window: Window & typeof globalThis;
  document: Document;
  errors: string[];
  size: Size;
}

export interface BootOptions {
  /** Raw value put under credit-sim-1 before the page's scripts run. */
  saved?: string;
  size?: Size;
  /** "blocked": every localStorage access throws; "readonly": writes throw (quota, some private modes). */
  storage?: "blocked" | "readonly";
  /** Width jsdom reports for #tip (it has no layout, so 0 otherwise). */
  tipWidth?: number;
}

const decimals = (s: string) => (s.split(".")[1] ?? "").length;

/**
 * The value a browser reports for a range input (HTML value sanitization for type=range):
 * parse, fall back to the midpoint, clamp to [min, max], snap to the step grid based at min
 * with ties going up, and step down if that overshoots max. Browsers do this continuously,
 * including when min, max or step change; jsdom only clamps on assignment (PR #3 review).
 */
export function rangeValue(raw: string, minA: string, maxA: string, stepA: string): string {
  const min = Number.isFinite(Number.parseFloat(minA)) ? Number.parseFloat(minA) : 0;
  let max = Number.isFinite(Number.parseFloat(maxA)) ? Number.parseFloat(maxA) : 100;
  if (max < min) max = min;
  const stepN = Number.parseFloat(stepA);
  const step = stepA === "any" ? null : Number.isFinite(stepN) && stepN > 0 ? stepN : 1;
  const parsed = Number.parseFloat(raw);
  let v = Number.isFinite(parsed) && /^\s*-?[\d.]/.test(raw) ? parsed : min + (max - min) / 2;
  v = Math.min(max, Math.max(min, v));
  if (step !== null) {
    const places = Math.max(decimals(String(min)), decimals(String(step)));
    const at = (k: number) => Number((min + k * step).toFixed(places));
    let k = Math.floor((v - min) / step + 0.5 + 1e-9);
    if (at(k) > max) k = Math.floor((max - min) / step + 1e-9);
    v = at(k);
  }
  return String(v);
}

export function installStubs(window: Window & typeof globalThis, size: Size): void {
  // Range inputs report the browser-sanitized value, so the page reads what a browser would.
  const proto = window.HTMLInputElement.prototype;
  const value = Object.getOwnPropertyDescriptor(proto, "value");
  if (!value?.get || !value.set) throw new Error("jsdom HTMLInputElement.value has no accessor");
  const { get, set } = value;
  Object.defineProperty(proto, "value", {
    configurable: true,
    get(this: HTMLInputElement) {
      const raw = get.call(this) as string;
      return this.type === "range" ? rangeValue(raw, this.min, this.max, this.step) : raw;
    },
    set(this: HTMLInputElement, v: string) {
      set.call(this, v);
    },
  });
  // The page calls new ResizeObserver() at top level; without it the script throws before start().
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // chart() returns early when the SVG reports no size.
  for (const prop of ["clientWidth", "clientHeight"] as const)
    Object.defineProperty(window.SVGElement.prototype, prop, {
      configurable: true,
      get(this: Element) {
        return this.id === "ch" ? (prop === "clientWidth" ? size.w : size.h) : 0;
      },
    });
}

export function bootLegacy(opts: BootOptions = {}): Page {
  return bootPage(readFileSync(legacyPath, "utf8"), opts);
}

export function bootPage(html: string, opts: BootOptions = {}): Page {
  const errors: string[] = [];
  const size = opts.size ?? SIZES.desktop;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => errors.push(e.stack ?? e.message));
  const dom = new JSDOM(html, {
    url: "https://consumer-credit.test/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      const w = window as unknown as Window & typeof globalThis;
      installStubs(w, size);
      if (opts.saved !== undefined) w.localStorage.setItem(STORAGE_KEY, opts.saved);
      if (opts.tipWidth !== undefined) {
        const width = opts.tipWidth;
        Object.defineProperty(w.HTMLElement.prototype, "offsetWidth", {
          configurable: true,
          get(this: HTMLElement) {
            return this.id === "tip" ? width : 0;
          },
        });
      }
      if (opts.storage === "blocked")
        Object.defineProperty(w, "localStorage", {
          configurable: true,
          get() {
            throw new w.DOMException("denied", "SecurityError");
          },
        });
      if (opts.storage === "readonly")
        w.Storage.prototype.setItem = () => {
          throw new w.DOMException("full", "QuotaExceededError");
        };
    },
  });
  const window = dom.window as unknown as Window & typeof globalThis;
  return { window, document: window.document, errors, size };
}

function el<T extends Element>(page: Page, selector: string): T {
  const found = page.document.querySelector<T>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
}

function range(page: Page, id: string): HTMLInputElement {
  const input = el<HTMLInputElement>(page, `#${id}`);
  if (input.type !== "range") throw new Error(`#${id} is not a range input`);
  return input;
}

/** jsdom doesn't snap range values to the step grid the way a browser does, so refuse them. */
function onStep(input: HTMLInputElement, value: string): void {
  const k = (Number(value) - Number(input.min)) / Number(input.step);
  if (Math.abs(k - Math.round(k)) > 1e-6)
    throw new Error(`#${input.id}: ${value} is off the ${input.step} step from ${input.min}`);
  if (Number(value) < Number(input.min) || Number(value) > Number(input.max))
    throw new Error(`#${input.id}: ${value} is outside ${input.min}..${input.max}`);
}

function pointer(page: Page, target: Element, type: string, frac: number): void {
  const { w } = page.size;
  const clientX = CHART_LEFT + frac * (w - CHART_LEFT - CHART_RIGHT);
  target.dispatchEvent(
    new page.window.PointerEvent(type, { bubbles: true, clientX, pointerId: 1, isPrimary: true }),
  );
}

export function act(page: Page, a: Action): void {
  switch (a.kind) {
    case "product":
      el<HTMLElement>(page, `#prods [data-p="${a.id}"]`).click();
      return;
    case "seg":
      el<HTMLElement>(page, `[data-g="${a.group}"] [data-v="${a.value}"]`).click();
      return;
    case "preset":
      el<HTMLElement>(page, `[data-g="pre"] [data-v="${a.index}"]`).click();
      return;
    case "set": {
      const input = range(page, a.id);
      const value = a.to === "min" ? input.min : a.to === "max" ? input.max : String(a.to);
      onStep(input, value);
      input.value = value;
      if (input.value !== value)
        throw new Error(`#${a.id}: jsdom changed ${value} to ${input.value}`);
      input.dispatchEvent(new page.window.Event("input", { bubbles: true }));
      return;
    }
    case "click":
      el<HTMLElement>(page, `#${a.id}`).click();
      return;
    case "drag": {
      const svg = el(page, "#ch");
      pointer(page, el(page, "#hd rect"), "pointerdown", 0);
      pointer(page, svg, "pointermove", a.frac);
      pointer(page, svg, "pointerup", a.frac);
      return;
    }
    case "hover":
      pointer(page, el(page, "#ch"), "pointermove", a.frac);
      return;
    case "leave":
      el(page, "#ch").dispatchEvent(new page.window.PointerEvent("pointerleave"));
      return;
  }
}

/**
 * Inline styles the legacy page writes as fixed strings. The port moves them to CSS classes
 * (D-006), so snapshots drop them and the CSS parity test (T-U06) checks the rules instead.
 * Matched against the whole raw attribute, so a computed style can never be dropped (D-009).
 */
export const STATIC_STYLES = [
  "margin-top:16px",
  "margin-top:12px",
  "flex-basis:100%;text-align:left",
  "border:0;padding-top:0",
  "font-weight:600",
  "cursor:ew-resize;touch-action:none",
] as const;

/**
 * A style attribute as a sorted property map, read through the CSSOM. jsdom's CSSOM drops a
 * shorthand whose value uses var() (`background:var(--hot)` becomes empty longhands), so
 * those declarations are recorded raw instead (PR #3 review).
 */
function styleMap(e: Element & ElementCSSInlineStyle, drop: string[]): string {
  const raw = e.getAttribute("style") ?? "";
  if ((STATIC_STYLES as readonly string[]).includes(raw)) return "";
  const viaVar = raw
    .split(";")
    .map((d) => d.split(":").map((s) => s.trim()))
    .filter(([p, v]) => p && v && !p.startsWith("--") && v.includes("var("))
    .map(([p, v]) => [p ?? "", v ?? ""] as const);
  const shadowed = (p: string) => viaVar.some(([s]) => p === s || p.startsWith(`${s}-`));
  const props = Array.from({ length: e.style.length }, (_, i) => e.style.item(i))
    .filter((p) => !drop.includes(p) && !shadowed(p))
    .map((p) => `${p}:${e.style.getPropertyValue(p)}`)
    .concat(viaVar.map(([p, v]) => `${p}:${v}`))
    .sort();
  return props.length ? ` style{${props.join(";")}}` : "";
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function serialize(node: Node, depth: number, out: string[]): void {
  const pad = " ".repeat(depth);
  if (node.nodeType === 3) {
    // Whitespace-only text is kept as one space: it is visible between inline elements.
    const t = squash(node.textContent ?? "") || " ";
    out.push(`${pad}${JSON.stringify(t)}`);
    return;
  }
  if (node.nodeType !== 1) return;
  const e = node as Element & ElementCSSInlineStyle;
  if (e.tagName === "SCRIPT") return;
  const attrs = [...e.attributes]
    .filter((a) => a.name !== "style" && a.name !== "id")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => ` ${a.name}=${JSON.stringify(a.value)}`)
    .join("");
  const id = e.id ? ` id="${e.id}"` : "";
  const style = e.hasAttribute("style") ? styleMap(e, e.id === "tip" ? ["left"] : []) : "";
  const live =
    "value" in e && (e.tagName === "INPUT" || e.tagName === "SELECT")
      ? ` .value=${(e as HTMLInputElement).value}`
      : "";
  out.push(`${pad}<${e.tagName.toLowerCase()}${id}${attrs}${style}${live}>`);
  for (const child of e.childNodes) serialize(child, depth + 1, out);
}

export interface Snapshot {
  title: string;
  saved: unknown;
  dom: string[];
}

export function snapshot(page: Page): Snapshot {
  const dom: string[] = [];
  serialize(el(page, "main"), 0, dom);
  const raw = page.window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) throw new Error("page did not save its state");
  return { title: page.document.title, saved: JSON.parse(raw), dom };
}

/** Boot, apply a scenario's actions, and reload from saved state if it asks. G5 passes its own boot. */
export function play(s: Scenario, boot: (opts: BootOptions) => Page = bootLegacy): Page {
  const opts: BootOptions = {
    ...(s.saved === undefined ? {} : { saved: s.saved }),
    ...(s.size ? { size: s.size } : {}),
  };
  let page = boot(opts);
  for (const a of s.actions) act(page, a);
  if (s.reload) {
    if (page.errors.length) throw new Error(page.errors.join("\n"));
    const saved = page.window.localStorage.getItem(STORAGE_KEY);
    if (saved === null) throw new Error("nothing saved to reload");
    page = boot({ ...opts, saved });
  }
  return page;
}
