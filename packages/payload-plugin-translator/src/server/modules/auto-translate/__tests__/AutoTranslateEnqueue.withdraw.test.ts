import { beforeEach, describe, expect, it, vi } from "vitest";

import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import { askOf, type AuthorisedWork } from "../../../shared/access/authorised.js";
import { inMemoryRunRecordStore } from "../../runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { granting } from "./fixtures/saveRuntime.js";
import { logger, saveArgs, saveHook } from "./fixtures/saveHook.js";

const refusing: TranslatorGate = () => false;
const throwing: TranslatorGate = () => Promise.reject(new Error("no"));
const hangs: TranslatorGate = () => new Promise<boolean>(() => undefined);

const POST_1 = storedKeyOf({ kind: "collection", collection: "posts", id: "1" });

const notAGrantedPublish: Array<
  [string, Parameters<typeof saveArgs>[0], Parameters<typeof saveHook>[0]]
> = [
  ["nobody", { user: null }, {}],
  ["an actor that cannot be named", { user: { id: "x" }, authCollections: ["a", "b"] }, {}],
  ["translate refused", {}, { gates: { translate: refusing, publish: granting } }],
  ["translate threw", {}, { gates: { translate: throwing, publish: granting } }],
  ["translate timed out", {}, { gates: { translate: hangs, publish: granting } }],
  ["publish refused", {}, { gates: { translate: granting, publish: refusing } }],
  ["publish threw", {}, { gates: { translate: granting, publish: throwing } }],
  ["publish gate undefined", {}, { gates: { translate: granting, publish: undefined } }],
];

describe("a save that is not a granted publish takes the publish from the document's live runs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  it.each(notAGrantedPublish)(
    "%s: withdraws once, in the save's own transaction",
    async (_n, save, over) => {
      const store = storeDouble();
      const { hook, runRecordStoreFactory } = saveHook({ store, ...over });

      const saved = hook(saveArgs({ ...save, transactionID: "tx-3" }));
      await vi.advanceTimersByTimeAsync(10_000);
      await saved;

      expect(store.withdrawPublish).toHaveBeenCalledTimes(1);
      expect(store.withdrawPublish).toHaveBeenCalledWith(POST_1);
      expect(runRecordStoreFactory).toHaveBeenCalledWith(expect.anything(), {
        transactionID: "tx-3",
      });
    }
  );

  it("a granted publish does not withdraw", async () => {
    const store = storeDouble();
    const { hook } = saveHook({ store });

    await hook(saveArgs());

    expect(store.withdrawPublish).not.toHaveBeenCalled();
  });

  it("a draft save in a collection with drafts is not a publish, and does not withdraw", async () => {
    const store = storeDouble();
    const { hook } = saveHook({ store, gates: { translate: granting, publish: refusing } });

    await hook(saveArgs({ status: "draft" }));

    expect(store.withdrawPublish).not.toHaveBeenCalled();
  });

  it("puts the count it lowered into the log line of a skipped save", async () => {
    const store = storeDouble({ withdrawPublish: vi.fn().mockResolvedValue(2) });
    const { hook } = saveHook({ store, gates: { translate: refusing, publish: granting } });

    await hook(saveArgs());

    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ withdrawn: 2 }));
  });
});

const queuedLike = (store: ReturnType<typeof inMemoryRunRecordStore>) => {
  let handles = 0;
  return vi.fn(async (work: AuthorisedWork[]) => {
    handles += 1;
    for (const one of work) {
      const ask = askOf(one);
      await store.recordQueued({
        handle: `run-${handles}`,
        document: POST_1,
        sourceLng: one.sourceLng,
        targetLng: one.targetLng,
        filters: null,
        lists: null,
        publishOnTranslation: ask.publishOnTranslation,
        requesterId: String(ask.requester?.userId),
        requesterCollection: ask.requester?.userCollection ?? null,
        queuedAt: "2026-12-11T10:00:00.000Z",
      });
    }
  });
};

const flagsOf = (store: ReturnType<typeof inMemoryRunRecordStore>) => {
  return store.rows.map((row) => `${row.targetLng}:${row.publishOnTranslation}`).sort();
};

describe("two savers, one granted the publish and one not", () => {
  beforeEach(() => vi.clearAllMocks());

  it("a granted publisher's queued run is lowered by a later save that is not granted (rows de and fr)", async () => {
    const store = inMemoryRunRecordStore();
    const enqueue = queuedLike(store);
    const a = saveHook({ store, enqueue });
    const b = saveHook({ store, enqueue, gates: { translate: granting, publish: refusing } });

    await a.hook(saveArgs());
    expect(flagsOf(store)).toEqual(["de:true", "fr:true"]);
    await b.hook(saveArgs());

    expect(flagsOf(store)).toEqual(["de:false", "fr:false"]);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("two first saves, the granted one first: the run ends as a draft, not queued twice", async () => {
    const store = inMemoryRunRecordStore();
    const enqueue = queuedLike(store);
    const a = saveHook({ store, enqueue });
    const b = saveHook({ store, enqueue, gates: { translate: granting, publish: refusing } });

    await a.hook(saveArgs());
    await b.hook(saveArgs());

    expect(flagsOf(store)).toEqual(["de:false", "fr:false"]);
  });

  it("two first saves, the refused one first: the granted save does not raise it again", async () => {
    const store = inMemoryRunRecordStore();
    const enqueue = queuedLike(store);
    const a = saveHook({ store, enqueue });
    const b = saveHook({ store, enqueue, gates: { translate: granting, publish: refusing } });

    await b.hook(saveArgs());
    await a.hook(saveArgs());

    expect(flagsOf(store)).toEqual(["de:false", "fr:false"]);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("a run already settled is not touched by a later refused save", async () => {
    const store = inMemoryRunRecordStore();
    await store.recordQueued({
      handle: "old",
      document: POST_1,
      sourceLng: "en",
      targetLng: "de",
      filters: null,
      lists: null,
      publishOnTranslation: true,
      requesterId: "anna",
      requesterCollection: "users",
      queuedAt: "2026-12-10T10:00:00.000Z",
    });
    await store.recordSettled(
      { handle: "old", targetLng: "de" },
      { settledAt: "2026-12-10T10:05:00.000Z", outcome: "delivered", error: null }
    );
    const b = saveHook({ store, gates: { translate: granting, publish: refusing } });

    await b.hook(saveArgs());

    expect(flagsOf(store).filter((flag) => flag === "de:true")).toHaveLength(1);
  });
});

describe("a failure of the withdraw", () => {
  beforeEach(() => vi.clearAllMocks());

  const failing = () => {
    return storeDouble({ withdrawPublish: vi.fn().mockRejectedValue(new Error("db fault")) });
  };

  it("withdraw: inside the save's transaction it propagates, so the save rolls back with it", async () => {
    const { hook } = saveHook({
      store: failing(),
      gates: { translate: granting, publish: refusing },
    });

    await expect(hook(saveArgs({ transactionID: "tx-1" }))).rejects.toThrow("db fault");
  });

  it("withdraw: outside a transaction it is swallowed and logged", async () => {
    const { hook } = saveHook({
      store: failing(),
      gates: { translate: granting, publish: refusing },
    });

    await expect(hook(saveArgs())).resolves.toBeDefined();

    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ msg: "translator: auto-translate hook failed" })
    );
  });
});
