import { newestSubmitted } from "../../../shared/utils/newestSubmitted.js";
import type { FreezeOutcome, FreezeRun } from "./FreezeRun.types.js";

export function tooManyLine(total: number, limit: number): string {
  return `${total} documents match; a translation takes at most ${limit} at a time — narrow the filter`;
}

function settledLine(outcome: FreezeOutcome | undefined, limit: number): string | null {
  if (outcome?.kind === "failed") {
    const added =
      outcome.pageCount === 0 ? "" : ` — the ${outcome.pageCount} on this page were added`;
    return `Couldn't add all ${outcome.totalDocs}${added}`;
  }
  if (outcome?.kind === "too-many") return tooManyLine(outcome.total, limit);
  if (outcome?.kind === "added" && outcome.total !== outcome.listed) {
    return `Added ${outcome.count} — the list showed ${outcome.listed}; it has changed since`;
  }
  return null;
}

export function freezeLine(runs: readonly FreezeRun[], limit: number): string | null {
  const counted = runs.filter(({ outcome }) => outcome?.kind !== "withdrawn");
  if (counted.some(({ pending }) => pending)) return "Adding…";
  const latest = newestSubmitted(counted);
  return settledLine(latest?.outcome, limit);
}
