import { describe, expect, it } from "vitest";

import type { CollectionStatusEntry } from "../../../../../types/wire/CollectionStatus.js";
import { liveIdsOf } from "../collectionStatus.js";

const entry = (
  collection_id: string,
  status: CollectionStatusEntry["status"],
  target_lng = "de"
): CollectionStatusEntry => ({ status, collection_id, target_lng });

describe("liveIdsOf", () => {
  it("takes the documents with a pending or running run and leaves out every settled one", () => {
    const live = liveIdsOf({
      failed_window_ms: 60_000,
      docs: [
        entry("queued", "pending"),
        entry("translating", "running"),
        entry("done", "completed"),
        entry("broken", "failed"),
        entry("gave-up", "abandoned"),
      ],
    });

    expect([...live]).toEqual(["queued", "translating"]);
  });

  it("counts a document once across the locales its run covers", () => {
    const live = liveIdsOf({
      failed_window_ms: 60_000,
      docs: [entry("1", "pending", "de"), entry("1", "running", "fr"), entry("1", "failed", "es")],
    });

    expect(live.size).toBe(1);
  });

  it("is not asked before the read has answered", () => {
    const unread = () => {
      // @ts-expect-error a status not yet read says nothing about which runs are live
      return liveIdsOf(undefined);
    };
    expect(unread).toBeTypeOf("function");
  });
});
