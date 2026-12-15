import { describe, expect, it } from "vitest";

import { retryableRuns } from "../retryableRuns.js";
import { runRow } from "./fixtures/runRecordStore.js";

const settled = (over: Parameters<typeof runRow>[0]) => {
  return runRow({ settledAt: "2026-10-27T10:00:00.000Z", ...over });
};
const failed = (over: Parameters<typeof runRow>[0] = {}) => {
  return settled({ outcome: "failed", ...over });
};

describe("retryableRuns", () => {
  it("retries the newest run when a row of it failed, and names that run's handle", () => {
    const rows = [
      failed({ targetLng: "de", settledAt: "2026-10-27T10:01:00.000Z" }),
      failed({ targetLng: "fr", settledAt: "2026-10-27T10:03:00.000Z" }),
      settled({ targetLng: "es", outcome: "delivered", settledAt: "2026-10-27T10:09:00.000Z" }),
    ];

    expect(retryableRuns(rows)).toEqual({ verdict: "retry", handle: "run-1" });
  });

  it("counts a run with only abandoned rows as failed", () => {
    const rows = [settled({ targetLng: "de", outcome: "abandoned" })];

    expect(retryableRuns(rows)).toEqual({ verdict: "retry", handle: "run-1" });
  });

  it("is not retryable once a later run delivered", () => {
    const rows = [
      failed({ handle: "old", queuedAt: "2026-10-27T09:00:00.000Z" }),
      settled({ handle: "new", queuedAt: "2026-10-27T10:00:00.000Z", outcome: "delivered" }),
    ];

    expect(retryableRuns(rows)).toEqual({ verdict: "not_retryable" });
  });

  it("is live when any row of any run is live, whatever the newest run says", () => {
    const rows = [
      failed({ handle: "newer", queuedAt: "2026-10-27T10:00:00.000Z" }),
      runRow({ handle: "older", queuedAt: "2026-10-27T09:00:00.000Z", settledAt: null }),
    ];

    expect(retryableRuns(rows)).toEqual({ verdict: "live" });
  });

  it("is live when a run was admitted after the failure, read again", () => {
    const before = [failed()];
    const after = [...before, runRow({ handle: "run-2", queuedAt: "2026-10-27T11:00:00.000Z" })];

    expect(retryableRuns(before).verdict).toBe("retry");
    expect(retryableRuns(after)).toEqual({ verdict: "live" });
  });

  it("is not retryable when the newest run holds a cancelled row", () => {
    const rows = [failed({ targetLng: "de" }), settled({ targetLng: "fr", outcome: "cancelled" })];

    expect(retryableRuns(rows)).toEqual({ verdict: "not_retryable" });
  });

  it("is not retryable with no rows", () => {
    expect(retryableRuns([])).toEqual({ verdict: "not_retryable" });
  });

  it("is not retryable for a run delivered in full", () => {
    const rows = [
      settled({ targetLng: "de", outcome: "delivered" }),
      settled({ targetLng: "fr", outcome: "delivered" }),
    ];

    expect(retryableRuns(rows)).toEqual({ verdict: "not_retryable" });
  });

  it("picks the newest run over every row, a cancelled one included", () => {
    const rows = [
      failed({ handle: "old", queuedAt: "2026-10-27T09:00:00.000Z" }),
      settled({ handle: "new", queuedAt: "2026-10-27T10:00:00.000Z", outcome: "cancelled" }),
    ];

    expect(retryableRuns(rows)).toEqual({ verdict: "not_retryable" });
  });
});
