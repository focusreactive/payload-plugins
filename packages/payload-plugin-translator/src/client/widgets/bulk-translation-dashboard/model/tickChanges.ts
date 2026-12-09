import type { Ticks, TickBaseline, TickChange } from "./tickChanges.types.js";

function hasTicks({ ticked, selectAll }: Ticks): boolean {
  return ticked.size > 0 || selectAll !== "none";
}

/**
 * Payload's `SelectionProvider` (@payloadcms/ui 3.90) clears its ticks in an effect on `query`, a
 * commit after the view changes; that clearing is not the editor's untick and must not reach the selection.
 */
export function tickChanges(baseline: TickBaseline, now: Ticks): TickChange {
  if (now.query !== baseline.query) {
    return {
      kind: "list-changed",
      added: [],
      removed: [],
      next: { ...now, payloadClearOwed: hasTicks(now) },
    };
  }
  if (baseline.payloadClearOwed && !hasTicks(now)) {
    return { kind: "reset", added: [], removed: [], next: { ...now, payloadClearOwed: false } };
  }
  const added = [...now.ticked].filter((id) => !baseline.ticked.has(id));
  const removed = [...baseline.ticked].filter((id) => !now.ticked.has(id));
  const moved = added.length + removed.length > 0 || now.selectAll !== baseline.selectAll;
  return {
    kind: "ticks",
    added,
    removed,
    next: { ...now, payloadClearOwed: moved ? false : baseline.payloadClearOwed },
  };
}
