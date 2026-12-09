import type { RunRecord } from "./RunRecord.types.js";

export function newestRun(rows: readonly RunRecord[]): RunRecord[] {
  const newest = rows.reduce<RunRecord | undefined>(
    (latest, row) => (latest === undefined || row.queuedAt > latest.queuedAt ? row : latest),
    undefined
  );
  return rows.filter((row) => row.handle === newest?.handle);
}
