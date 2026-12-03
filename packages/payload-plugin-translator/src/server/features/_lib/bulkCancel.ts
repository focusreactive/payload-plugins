import type { Task } from "../../modules/task-runner/index.js";

/** One running locale protects its whole job from a collection-wide cancel, and so does one the caller may not act on. */
export function cancellableRows(rows: Task[], allowed: (task: Task) => boolean): Task[] {
  const protectedIds = new Set(
    rows.filter((row) => row.status === "running" || !allowed(row)).map((row) => row.id)
  );
  return rows.filter((row) => !protectedIds.has(row.id));
}
