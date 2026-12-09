import type { PerRequestMemory } from "./PanelCollaborators.types.js";

export function memoised<Value>(
  scope: PerRequestMemory,
  key: unknown,
  make: () => Promise<Value>
): Promise<Value> {
  const memory = scope();
  const kept = memory.get(key);
  if (kept) return kept as Promise<Value>;
  const made = make();
  memory.set(key, made);
  return made;
}
