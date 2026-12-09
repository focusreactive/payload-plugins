import type { DocumentId } from "../../../../types/wire/primitives.js";
import type { SelectionEntry } from "./SelectionEntry.types.js";

export function withEntries(
  current: readonly SelectionEntry[],
  added: readonly SelectionEntry[]
): readonly SelectionEntry[] {
  const seen = new Set(current.map(({ id }) => id));
  const fresh = added.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return fresh.length === 0 ? current : [...current, ...fresh];
}

export function withoutIds(
  current: readonly SelectionEntry[],
  ids: readonly DocumentId[]
): readonly SelectionEntry[] {
  const dropped = new Set(ids);
  return current.filter(({ id }) => !dropped.has(id));
}
