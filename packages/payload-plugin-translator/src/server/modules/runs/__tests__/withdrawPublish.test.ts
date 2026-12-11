import { describe, it, expect } from "vitest";

import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { PayloadRunRecordStore } from "../RunRecord.store.js";
import type { RunSettlement, RunStart } from "../RunRecord.types.js";
import {
  createSharedRowTable,
  type SharedRowTable,
  type StoredRow,
} from "./fixtures/sharedRowTablePayload.js";

const SLUG = "translator-runs";

const POST = storedKeyOf({ kind: "collection", collection: "posts", id: "d1" });

const STARTED_AT = "2026-10-26T10:01:00.000Z";
const SETTLED_AT = "2026-10-26T10:02:00.000Z";

const start: RunStart = { startedAt: "2026-10-26T10:03:00.000Z", attempts: 1 };

const settlement: RunSettlement = {
  settledAt: SETTLED_AT,
  outcome: "failed",
  error: "it broke",
};

const storeOver = (table: SharedRowTable): PayloadRunRecordStore => {
  return new PayloadRunRecordStore(table.payload, SLUG);
};

const flagsOf = (table: SharedRowTable): Record<string, boolean> => {
  return Object.fromEntries(
    table.rows().map((row) => {
      return [row.id, row.publishOnTranslation];
    })
  );
};

const withFlagLowered = (rows: StoredRow[], ids: string[]): StoredRow[] => {
  return rows.map((row) => {
    return ids.includes(row.id) ? { ...row, publishOnTranslation: false } : row;
  });
};

const startedRow = (over: Partial<StoredRow> = {}): Partial<StoredRow> => {
  return { startedAt: STARTED_AT, attempts: 1, ...over };
};

type Order = {
  name: string;
  withdrawCommitsFirst: boolean;
  run: (
    table: SharedRowTable,
    withdraw: () => Promise<unknown>,
    work: () => Promise<unknown>
  ) => Promise<void>;
};

const ORDERS: Order[] = [
  {
    name: "the withdraw commits inside the worker's whole-row write",
    withdrawCommitsFirst: true,
    run: async (table, withdraw, work) => {
      await table.during(withdraw, work);
    },
  },
  {
    name: "the worker commits inside the withdraw's whole-row write",
    withdrawCommitsFirst: false,
    run: async (table, withdraw, work) => {
      await table.during(work, withdraw);
    },
  },
  {
    name: "the withdraw runs and then the worker writes",
    withdrawCommitsFirst: true,
    run: async (_table, withdraw, work) => {
      await withdraw();
      await work();
    },
  },
  {
    name: "the worker writes and then the withdraw runs",
    withdrawCommitsFirst: false,
    run: async (_table, withdraw, work) => {
      await work();
      await withdraw();
    },
  },
];

const ORDERS_WITHDRAWING_FIRST = ORDERS.filter((order) => {
  return order.withdrawCommitsFirst;
});

describe("withdrawing the publish of a document's runs", () => {
  describe("which rows it lowers", () => {
    it("says one row was lowered when the document has one unfinished row asking to publish", async () => {
      const table = createSharedRowTable();
      table.seed();

      const lowered = await storeOver(table).withdrawPublish(POST);

      expect(lowered).toBe(1);
    });

    it("lowers the flag of an unfinished row that asked to publish", async () => {
      const table = createSharedRowTable();
      const id = table.seed();

      await storeOver(table).withdrawPublish(POST);

      expect(table.row(id).publishOnTranslation).toBe(false);
    });

    it("counts every row it lowered across several runs and several locales", async () => {
      const table = createSharedRowTable();
      table.seed({ handle: "run-1", targetLng: "de" });
      table.seed({ handle: "run-1", targetLng: "fr" });
      table.seed({ handle: "run-2", targetLng: "de" });
      table.seed({ handle: "run-2", targetLng: "fr" });
      table.seed({ handle: "run-2", targetLng: "es" });

      const lowered = await storeOver(table).withdrawPublish(POST);

      expect(lowered).toBe(5);
    });

    it("lowers every unfinished row that asks to publish, whatever its run or locale", async () => {
      const table = createSharedRowTable();
      const ids = [
        table.seed({ handle: "run-1", targetLng: "de" }),
        table.seed({ handle: "run-1", targetLng: "fr" }),
        table.seed({ handle: "run-2", targetLng: "de" }),
        table.seed({ handle: "run-2", targetLng: "fr", ...startedRow() }),
      ];

      await storeOver(table).withdrawPublish(POST);

      expect(flagsOf(table)).toEqual(Object.fromEntries(ids.map((id) => [id, false])));
    });

    it("leaves a row that has already ended asking to publish, and lowers the unfinished one beside it", async () => {
      const table = createSharedRowTable();
      const unfinished = table.seed({ targetLng: "de" });
      const ended = table.seed({
        targetLng: "fr",
        ...startedRow({ settledAt: SETTLED_AT, outcome: "delivered" }),
      });

      await storeOver(table).withdrawPublish(POST);

      expect(flagsOf(table)).toEqual({ [unfinished]: false, [ended]: true });
    });

    it("does not count a row that was already down", async () => {
      const table = createSharedRowTable();
      table.seed({ targetLng: "de" });
      table.seed({ targetLng: "fr", publishOnTranslation: false });

      const lowered = await storeOver(table).withdrawPublish(POST);

      expect(lowered).toBe(1);
    });

    it("leaves the rows of a document with another id, and lowers the one it was asked about", async () => {
      const table = createSharedRowTable();
      const asked = table.seed({ collectionId: "d1" });
      const other = table.seed({ collectionId: "d2" });

      await storeOver(table).withdrawPublish(POST);

      expect(flagsOf(table)).toEqual({ [asked]: false, [other]: true });
    });

    it("leaves the rows of a document with the same id in another collection, and lowers the one it was asked about", async () => {
      const table = createSharedRowTable();
      const asked = table.seed({ collectionSlug: "posts" as StoredRow["collectionSlug"] });
      const other = table.seed({ collectionSlug: "pages" as StoredRow["collectionSlug"] });

      await storeOver(table).withdrawPublish(POST);

      expect(flagsOf(table)).toEqual({ [asked]: false, [other]: true });
    });
  });

  describe("asking twice", () => {
    it("lowers on the first call and reports none on the second", async () => {
      const table = createSharedRowTable();
      table.seed({ targetLng: "de" });
      table.seed({ targetLng: "fr" });
      const store = storeOver(table);

      const first = await store.withdrawPublish(POST);
      const second = await store.withdrawPublish(POST);

      expect([first, second]).toEqual([2, 0]);
    });

    it("changes nothing on the second call", async () => {
      const table = createSharedRowTable();
      table.seed({ targetLng: "de" });
      table.seed({ targetLng: "fr", ...startedRow() });
      const seeded = table.rows();
      const store = storeOver(table);

      await store.withdrawPublish(POST);
      await store.withdrawPublish(POST);

      expect(table.rows()).toEqual(withFlagLowered(seeded, [seeded[0].id, seeded[1].id]));
    });
  });

  describe("a document with no rows", () => {
    it("reports none lowered when the table is empty", async () => {
      const table = createSharedRowTable();

      const lowered = await storeOver(table).withdrawPublish(POST);

      expect(lowered).toBe(0);
    });

    it("reports none lowered and touches nothing when only other documents have rows", async () => {
      const table = createSharedRowTable();
      table.seed({ collectionId: "d2" });
      table.seed({ collectionId: "d3", ...startedRow() });
      const seeded = table.rows();

      const lowered = await storeOver(table).withdrawPublish(POST);

      expect([lowered, table.rows()]).toEqual([0, seeded]);
    });
  });

  describe("writing only the flag", () => {
    it("changes only the flag of the rows it lowers, every other column stays as it was", async () => {
      const table = createSharedRowTable();
      table.seed({
        handle: "run-1",
        targetLng: "de",
        filters: '{"kind":"all"}',
        lists: '["a","b"]',
        requesterId: "u1",
        requesterCollection: "users",
      });
      table.seed({ handle: "run-2", targetLng: "fr", sourceLng: "pl" });
      const seeded = table.rows();

      await storeOver(table).withdrawPublish(POST);

      expect(table.rows()).toEqual(withFlagLowered(seeded, [seeded[0].id, seeded[1].id]));
    });

    it("never resets the progress of a started row: only the flag changes", async () => {
      const table = createSharedRowTable();
      table.seed({ handle: "run-1", targetLng: "de", ...startedRow({ attempts: 3 }) });
      table.seed({
        handle: "run-2",
        targetLng: "de",
        ...startedRow({ attempts: 2, error: "the first attempt broke", outcome: "failed" }),
      });
      table.seed({ handle: "run-2", targetLng: "fr" });
      const seeded = table.rows();

      await storeOver(table).withdrawPublish(POST);

      expect(table.rows()).toEqual(
        withFlagLowered(seeded, [seeded[0].id, seeded[1].id, seeded[2].id])
      );
    });

    it("lowers the flag of a started row while leaving its progress alone", async () => {
      const table = createSharedRowTable();
      const id = table.seed(startedRow({ attempts: 3 }));

      await storeOver(table).withdrawPublish(POST);

      expect(table.row(id)).toMatchObject({
        publishOnTranslation: false,
        startedAt: STARTED_AT,
        attempts: 3,
        settledAt: null,
        outcome: null,
        error: null,
      });
    });
  });

  describe("racing the worker's start stamp", () => {
    describe.each(ORDERS)("when $name", ({ run }) => {
      it("ends with the flag down and the start the worker recorded", async () => {
        const table = createSharedRowTable();
        const id = table.seed();
        const store = storeOver(table);

        await run(
          table,
          () => store.withdrawPublish(POST),
          () => store.recordStarted({ handle: "run-1", targetLng: "de" }, start)
        );

        expect(table.row(id)).toMatchObject({
          publishOnTranslation: false,
          startedAt: start.startedAt,
          attempts: start.attempts,
        });
      });

      it("lowers the stamped row and leaves its queued siblings queued, with their flags down", async () => {
        const table = createSharedRowTable();
        const stamped = table.seed({ targetLng: "de" });
        const queuedFr = table.seed({ targetLng: "fr" });
        const queuedEs = table.seed({ targetLng: "es" });
        const store = storeOver(table);

        await run(
          table,
          () => store.withdrawPublish(POST),
          () => store.recordStarted({ handle: "run-1", targetLng: "de" }, start)
        );

        expect(table.rows()).toMatchObject([
          { id: stamped, publishOnTranslation: false, startedAt: start.startedAt, attempts: 1 },
          { id: queuedFr, publishOnTranslation: false, startedAt: null, attempts: null },
          { id: queuedEs, publishOnTranslation: false, startedAt: null, attempts: null },
        ]);
      });
    });
  });

  describe("racing the worker's settlement", () => {
    describe.each(ORDERS)("when $name", ({ run }) => {
      it("keeps the settlement as the worker wrote it and the start recorded earlier", async () => {
        const table = createSharedRowTable();
        const id = table.seed(startedRow({ attempts: 2 }));
        const store = storeOver(table);

        await run(
          table,
          () => store.withdrawPublish(POST),
          () => store.recordSettled({ handle: "run-1", targetLng: "de" }, settlement)
        );

        expect(table.row(id)).toMatchObject({
          settledAt: settlement.settledAt,
          outcome: settlement.outcome,
          error: settlement.error,
          startedAt: STARTED_AT,
          attempts: 2,
        });
      });
    });

    describe.each(ORDERS_WITHDRAWING_FIRST)("when $name", ({ run }) => {
      it("leaves the flag down, because the row had not ended when the withdraw took it", async () => {
        const table = createSharedRowTable();
        const id = table.seed(startedRow());
        const store = storeOver(table);

        await run(
          table,
          () => store.withdrawPublish(POST),
          () => store.recordSettled({ handle: "run-1", targetLng: "de" }, settlement)
        );

        expect(table.row(id).publishOnTranslation).toBe(false);
      });
    });
  });

  describe("the worker's own writes and the flag", () => {
    it("keeps a withdrawn row down when the worker then stamps its start and settles it", async () => {
      const table = createSharedRowTable();
      const id = table.seed();
      const store = storeOver(table);
      const key = { handle: "run-1", targetLng: "de" };

      await store.withdrawPublish(POST);
      await store.recordStarted(key, start);
      await store.recordSettled(key, settlement);

      expect(table.row(id).publishOnTranslation).toBe(false);
    });

    it("keeps a withdrawn row down when the worker stamps its start", async () => {
      const table = createSharedRowTable();
      const id = table.seed();
      const store = storeOver(table);

      await store.withdrawPublish(POST);
      await store.recordStarted({ handle: "run-1", targetLng: "de" }, start);

      expect(table.row(id).publishOnTranslation).toBe(false);
    });

    it("does not lower the flag of a row still asking to publish when the worker stamps its start", async () => {
      const table = createSharedRowTable();
      const id = table.seed();

      await storeOver(table).recordStarted({ handle: "run-1", targetLng: "de" }, start);

      expect(table.row(id).publishOnTranslation).toBe(true);
    });

    it("does not lower the flag of a row still asking to publish when the worker settles it", async () => {
      const table = createSharedRowTable();
      const id = table.seed(startedRow());

      await storeOver(table).recordSettled({ handle: "run-1", targetLng: "de" }, settlement);

      expect(table.row(id).publishOnTranslation).toBe(true);
    });
  });
});
