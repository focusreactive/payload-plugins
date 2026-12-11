import type { LeafVerdict } from "../../../../types/wire/DocumentTranslationState.js";

/** Why a field needs translating again, in the words its tag uses. */
export type Drift = "changed" | "empty" | "added";

export type DriftCounts = Readonly<Record<Drift, number>>;

const DRIFT_OF: Readonly<Record<LeafVerdict, Drift | null>> = {
  current: null,
  drifted: "changed",
  unanswered: "empty",
  unrecorded: "added",
};

/** A field with no verdict — a locale with no record — carries no drift. */
export const driftOf = (verdict: LeafVerdict | undefined): Drift | null =>
  verdict === undefined ? null : DRIFT_OF[verdict];

export function driftCountsOf(verdicts: Iterable<LeafVerdict | undefined>): DriftCounts {
  const counts = { changed: 0, empty: 0, added: 0 };
  for (const verdict of verdicts) {
    const drift = driftOf(verdict);
    if (drift) counts[drift] += 1;
  }
  return counts;
}

export const hasDrift = (counts: DriftCounts): boolean =>
  counts.changed + counts.empty + counts.added > 0;
