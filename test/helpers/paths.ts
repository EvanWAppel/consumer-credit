import { resolve } from "node:path";

export const root = resolve(import.meta.dirname, "../..");
export const legacyPath = resolve(root, "legacy/index.html");
