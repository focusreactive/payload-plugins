import type { RunRecord } from "./RunRecord.types.js";

/**
 * `rows` are the newest; `truncated` says older ones were cut.
 */
export type RunRows = { rows: RunRecord[]; truncated: boolean };
