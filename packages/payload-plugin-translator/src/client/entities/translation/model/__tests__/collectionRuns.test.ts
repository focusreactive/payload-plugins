import { describe, expect, it } from "vitest";

import type {
  CollectionStatus,
  CollectionStatusEntry,
} from "../../../../../types/wire/CollectionStatus.js";
import { collectionRunsOf } from "../collectionStatus.js";

const entry = (
  status: CollectionStatusEntry["status"],
  id: string,
  locale = "de"
): CollectionStatusEntry => ({ status, collection_id: id, target_lng: locale });

const statusOf = (
  docs: readonly CollectionStatusEntry[],
  retry?: CollectionStatus["retry"]
): CollectionStatus => ({
  failed_window_ms: 1000,
  docs,
  ...(retry ? { retry } : {}),
});

describe("collectionRunsOf", () => {
  it("counts a document with a pending and a running locale once, as translating", () => {
    const runs = collectionRunsOf(
      statusOf([entry("pending", "1", "de"), entry("running", "1", "fr")])
    );

    expect(runs).toMatchObject({ queued: 0, translating: 1 });
    expect([...runs.liveIds]).toEqual(["1"]);
  });

  it("counts a document with only pending locales as queued", () => {
    const runs = collectionRunsOf(
      statusOf([entry("pending", "1", "de"), entry("pending", "1", "fr")])
    );

    expect(runs).toMatchObject({ queued: 1, translating: 0 });
  });

  it("counts each document by its own state", () => {
    const runs = collectionRunsOf(
      statusOf([entry("pending", "1"), entry("running", "2"), entry("pending", "3")])
    );

    expect(runs).toMatchObject({ queued: 2, translating: 1 });
    expect(runs.queued + runs.translating).toBe(runs.liveIds.size);
  });

  it("counts settled entries for nothing", () => {
    const runs = collectionRunsOf(
      statusOf([
        entry("completed", "1"),
        entry("failed", "2"),
        entry("abandoned", "3"),
        entry("pending", "4"),
      ])
    );

    expect(runs).toMatchObject({ queued: 1, translating: 0 });
    expect([...runs.liveIds]).toEqual(["4"]);
  });

  it("takes failed from the retry count, not from the failed entries", () => {
    const entries = [entry("failed", "1"), entry("failed", "1", "fr"), entry("failed", "2")];

    expect(collectionRunsOf(statusOf(entries, { documents: 1 })).failed).toBe(1);
    expect(collectionRunsOf(statusOf(entries)).failed).toBe(0);
    expect(collectionRunsOf(statusOf(entries, { documents: 0 })).failed).toBe(0);
  });
});
