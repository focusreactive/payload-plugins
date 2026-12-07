import type { SelectType } from "payload";

/** Payload `select` for a single dot-notation path: `a.b` → `{ a: { b: true } }`. */
export function buildPathSelect(path: string): SelectType {
  const segments = path.split(".");
  let select: SelectType = { [segments.at(-1) as string]: true };

  for (const segment of segments.slice(0, -1).reverse()) {
    select = { [segment]: select };
  }

  return select;
}
