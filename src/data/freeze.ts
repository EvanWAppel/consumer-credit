/** Freeze an object and everything it holds, so ported tables can't be edited at run time. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    // Descend even into already-frozen parts, so a pre-frozen child can't hide a mutable one.
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}
