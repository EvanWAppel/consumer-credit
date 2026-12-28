// Reads recorded goldens back into a tree, so model output can be checked against what the
// legacy page rendered. The line format is the harness's (test/oracle/harness.ts serialize()).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Snapshot } from "../oracle/harness";
import { root } from "./paths";

export interface GNode {
  tag: string;
  id: string;
  attrs: Record<string, string>;
  style: Record<string, string>;
  value: string | null;
  children: GNode[];
  /** Text children, in order, interleaved with elements (as their tag). */
  text: string[];
}

export function golden(name: string): Snapshot {
  return JSON.parse(readFileSync(resolve(root, `test/golden/legacy/${name}.json`), "utf8"));
}

const ELEMENT =
  /^<([a-z0-9]+)((?: [^ =]+=(?:"(?:[^"\\]|\\.)*"))*)(?: style\{([^}]*)\})?(?: \.value=(.*))?>$/;
const ATTR = / ([^ =]+)=("(?:[^"\\]|\\.)*")/g;

function parseLine(body: string): GNode | string {
  if (body.startsWith('"')) return JSON.parse(body) as string;
  const m = ELEMENT.exec(body);
  if (!m) throw new Error(`unparsable golden line: ${body}`);
  const attrs: Record<string, string> = {};
  for (const [, k, v] of (m[2] ?? "").matchAll(ATTR)) attrs[k ?? ""] = JSON.parse(v ?? '""');
  const style: Record<string, string> = {};
  for (const decl of (m[3] ?? "").split(";").filter(Boolean)) {
    const at = decl.indexOf(":");
    style[decl.slice(0, at)] = decl.slice(at + 1);
  }
  return {
    tag: m[1] ?? "",
    id: attrs.id ?? "",
    attrs,
    style,
    value: m[4] ?? null,
    children: [],
    text: [],
  };
}

/** The golden's <main> as a tree. */
export function tree(snap: Snapshot): GNode {
  const stack: { depth: number; node: GNode }[] = [];
  let top: GNode | undefined;
  for (const line of snap.dom) {
    const depth = line.length - line.trimStart().length;
    const item = parseLine(line.slice(depth));
    while (stack.length && (stack.at(-1)?.depth ?? 0) >= depth) stack.pop();
    const parent = stack.at(-1)?.node;
    if (typeof item === "string") {
      parent?.text.push(item);
      continue;
    }
    if (parent) {
      parent.children.push(item);
      parent.text.push(`<${item.tag}>`);
    } else top = item;
    stack.push({ depth, node: item });
  }
  if (!top) throw new Error("empty golden");
  return top;
}

/** The node with this id, or undefined when the page didn't render one. */
export function findId(t: GNode, id: string): GNode | undefined {
  const walk = (n: GNode): GNode | undefined =>
    n.id === id ? n : n.children.map(walk).find(Boolean);
  return walk(t);
}

/** All nodes, depth first. */
export const nodes = (t: GNode): GNode[] => [t, ...t.children.flatMap(nodes)];

export function byId(t: GNode, id: string): GNode {
  const found = findId(t, id);
  if (!found) throw new Error(`no #${id} in golden`);
  return found;
}

/** Concatenated text of a node and its descendants, like textContent with whitespace squashed. */
export function textOf(n: GNode): string {
  let i = 0;
  return n.text
    .map((x) => (x.startsWith("<") && x.endsWith(">") ? textOf(n.children[i++] as GNode) : x))
    .join("");
}

const probe = () => document.createElement("div");

/** A width as jsdom's CSSOM stores it, e.g. "24.8282%". */
export function cssWidth(value: string): string {
  const el = probe();
  el.style.width = value;
  return el.style.width;
}

export function cssLeft(value: string): string {
  const el = probe();
  el.style.left = value;
  return el.style.left;
}
