import { describe, expect, it } from "vitest";

import { runRow } from "./runRecordStore.js";
import { inMemoryRunRecordStore } from "./inMemoryRunRecordStore.js";

const failed = (over: Parameters<typeof runRow>[0]) => {
  return runRow({ outcome: "failed", startedAt: "2026-10-27T10:00:01.000Z", attempts: 1, ...over });
};

describe("the in-memory run record store", () => {
  it("holds two runs of one document and answers both", async () => {
    const store = inMemoryRunRecordStore();
    store.rows.push(
      failed({
        handle: "old",
        queuedAt: "2026-10-27T09:00:00.000Z",
        settledAt: "2026-10-27T09:01:00.000Z",
      }),
      failed({
        handle: "new",
        queuedAt: "2026-10-27T10:00:00.000Z",
        settledAt: "2026-10-27T10:01:00.000Z",
      })
    );
    const { rows } = await store.findByDocuments("posts" as never, ["doc-1"]);
    expect(rows.map((row) => row.handle)).toEqual(["new", "old"]);
  });

  it("truncates a document read at its ceiling and says so", async () => {
    const store = inMemoryRunRecordStore({ readCeiling: 2 });
    for (const lng of ["de", "fr", "es"]) store.rows.push(failed({ targetLng: lng }));
    const read = await store.findByDocuments("posts" as never, ["doc-1"]);
    expect(read.rows).toHaveLength(2);
    expect(read.truncated).toBe(true);
  });

  it("requeues the failed and abandoned rows of the named runs, and only those", async () => {
    const store = inMemoryRunRecordStore();
    store.rows.push(
      failed({ targetLng: "de" }),
      runRow({ targetLng: "fr", outcome: "abandoned", settledAt: "2026-10-27T10:02:00.000Z" }),
      runRow({ targetLng: "es", outcome: "delivered", settledAt: "2026-10-27T10:01:00.000Z" }),
      failed({ handle: "other", targetLng: "de" })
    );

    await store.recordRequeued(["run-1"]);

    const by = (handle: string, targetLng: string) => {
      return store.rows.find((row) => row.handle === handle && row.targetLng === targetLng);
    };
    expect(by("run-1", "de")).toMatchObject({
      settledAt: null,
      outcome: null,
      startedAt: null,
      attempts: null,
    });
    expect(by("run-1", "fr")).toMatchObject({ settledAt: null, outcome: null });
    expect(by("run-1", "es")?.outcome).toBe("delivered");
    expect(by("other", "de")?.outcome).toBe("failed");
  });

  it("leaves a started, queued, delivered and cancelled row as it is", async () => {
    const store = inMemoryRunRecordStore();
    store.rows.push(
      runRow({ targetLng: "de", startedAt: "2026-10-27T10:00:01.000Z" }),
      runRow({ targetLng: "fr" }),
      runRow({ targetLng: "es", outcome: "cancelled", settledAt: "2026-10-27T10:02:00.000Z" }),
      runRow({ targetLng: "it", outcome: "delivered", settledAt: "2026-10-27T10:02:00.000Z" })
    );
    const before = structuredClone(store.rows);

    await store.recordRequeued(["run-1"]);

    expect(store.rows).toEqual(before);
  });

  it("counts the calls it answers and writes them to a shared log", async () => {
    const log: string[] = [];
    const store = inMemoryRunRecordStore({ log });
    await store.findByDocuments("posts" as never, ["doc-1"]);
    await store.findRecentlyUndeliveredInCollection("posts" as never, new Date(0));
    await store.recordRequeued(["run-1"]);
    expect(store.calls).toEqual({
      findRecentlyUndeliveredInCollection: 1,
      findByDocuments: 1,
      recordRequeued: 1,
    });
    expect(log).toEqual(["recordRequeued"]);
  });
});
