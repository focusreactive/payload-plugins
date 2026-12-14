import type { EnqueueResponse } from "../../../../types/wire/ActionBodies.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";

export function queuedDocuments(
  sent: readonly DocumentId[],
  { refused = [], busy = [] }: Pick<EnqueueResponse, "refused" | "busy">
): { queued: DocumentId[]; notQueued: number } {
  const left = new Set([...refused, ...busy]);
  const queued = sent.filter((id) => !left.has(id));
  return { queued, notQueued: sent.length - queued.length };
}

export function notQueuedLine(count: number, counted: (count: number) => string): string | null {
  if (count === 0) return null;
  const stays = count === 1 ? "It stays selected." : "They stay selected.";
  return `${counted(count)} not queued — already translating, or refused. ${stays}`;
}

export function upToDateLine(upToDate: number, queued: number, notQueued: number): string | null {
  if (upToDate === 0) return null;
  if (queued === 0 && notQueued === 0)
    return "Nothing is behind the original, so nothing was queued.";
  return `${upToDate} up to date — not queued.`;
}
