import { describe, expect, it, vi } from "vitest";

import { runsOfDocuments } from "../runsOfDocuments.js";
import { retryableRuns } from "../retryableRuns.js";
import { inMemoryRunRecordStore } from "./fixtures/inMemoryRunRecordStore.js";
import { runRow } from "./fixtures/runRecordStore.js";

const SLUG = "posts" as never;

describe("runsOfDocuments", () => {
  it("reads documents in chunks of 50", async () => {
    const store = inMemoryRunRecordStore();
    const read = vi.spyOn(store, "findByDocuments");
    const ids = Array.from({ length: 120 }, (_, at) => `doc-${at}`);

    await runsOfDocuments(store, SLUG, ids);

    expect(read.mock.calls.map(([, chunk]) => chunk.length)).toEqual([50, 50, 20]);
  });

  it("reads a truncated chunk again one document at a time", async () => {
    const store = inMemoryRunRecordStore({ readCeiling: 3 });
    for (const id of ["a", "b"]) {
      for (const lng of ["de", "fr"])
        store.rows.push(runRow({ collectionId: id, targetLng: lng, handle: id }));
    }
    const read = vi.spyOn(store, "findByDocuments");

    const answer = await runsOfDocuments(store, SLUG, ["a", "b"]);

    expect(answer.rows).toHaveLength(4);
    expect(answer.truncated).toBe(false);
    expect(read.mock.calls.map(([, chunk]) => chunk)).toEqual([["a", "b"], ["a"], ["b"]]);
  });

  it("keeps the rows of a document whose own read is still truncated, and says so", async () => {
    const store = inMemoryRunRecordStore({ readCeiling: 2 });
    for (const lng of ["de", "fr", "es"]) store.rows.push(runRow({ targetLng: lng }));

    const answer = await runsOfDocuments(store, SLUG, ["doc-1"]);

    expect(answer.rows).toHaveLength(2);
    expect(answer.truncated).toBe(true);
  });

  it("returns a document with no rows as no rows, which the rule does not retry", async () => {
    const store = inMemoryRunRecordStore();

    const answer = await runsOfDocuments(store, SLUG, ["ghost"]);

    expect(answer.rows).toEqual([]);
    expect(retryableRuns(answer.rows).verdict).toBe("not_retryable");
  });

  it("answers whole a world of 25 documents with 24 rows each over a ceiling of 500", async () => {
    const store = inMemoryRunRecordStore({ readCeiling: 500 });
    const ids = Array.from({ length: 25 }, (_, at) => `doc-${at}`);
    for (const id of ids) {
      for (let lng = 0; lng < 24; lng += 1) {
        store.rows.push(
          runRow({
            collectionId: id,
            handle: `run-${id}`,
            targetLng: `l${lng}`,
            outcome: "failed",
            settledAt: `2026-10-27T10:00:${String(lng).padStart(2, "0")}.000Z`,
          })
        );
      }
    }

    const answer = await runsOfDocuments(store, SLUG, ids);
    const verdict = retryableRuns(answer.rows.filter((row) => row.collectionId === "doc-0"));

    expect(answer.rows).toHaveLength(600);
    expect(answer.truncated).toBe(false);
    expect(verdict).toEqual({ verdict: "retry", handle: "run-doc-0" });
  });
});
