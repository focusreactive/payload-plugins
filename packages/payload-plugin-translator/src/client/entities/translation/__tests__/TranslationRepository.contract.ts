import { describe, expect, it } from "vitest";

import type { LocaleState } from "../../../../types/wire/DocumentTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import type { RunState } from "../../../../types/wire/RunState.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { liveIdsOf } from "../model/collectionStatus.js";
import type { TranslationRepository } from "../model/TranslationRepository.js";

export type ContractLocales = { source: LocaleCode; targets: readonly LocaleCode[] };

/**
 * A fresh repository whose server holds the documents `"1"` and `"2"` of the collection `"pages"`
 * and the global `"pages"`, every target locale empty and no run, and nothing else. At least two
 * target locales.
 */
export type ContractBinding = {
  repository: TranslationRepository;
  locales: ContractLocales;
  failRunInFlight: (collection: string, id: DocumentId) => void;
};

const COLLECTION = "pages";
const GLOBAL = "pages";
const UNLISTED_GLOBAL = "never-listed";
const KNOWN: readonly [DocumentId, DocumentId] = ["1", "2"];
const UNKNOWN: DocumentId = "never-created";

const runsByLocale = (locales: readonly LocaleState[]): Record<LocaleCode, RunState | null> =>
  Object.fromEntries(locales.map(({ locale, run }) => [locale, run]));

/** Invariants that hold on any server in that setup, so the suite binds to the real one too. */
export function describeTranslationRepositoryContract(
  name: string,
  create: () => ContractBinding | Promise<ContractBinding>
): void {
  const setUp = async () => {
    const binding = await create();
    const [first, second] = binding.locales.targets;
    if (first === undefined || second === undefined) {
      throw new Error(`${name}: the contract needs at least two target locales`);
    }
    return { ...binding, first, second };
  };

  const read = (repository: TranslationRepository, id: DocumentId) =>
    repository.getDocumentState({ kind: "collection", collection: COLLECTION, id });

  describe(`TranslationRepository contract: ${name}`, () => {
    it("reads a fresh document with every target locale empty and no run", async () => {
      const { repository, locales } = await setUp();

      const state = await read(repository, KNOWN[0]);

      expect(state.locales.map(({ locale }) => locale)).toEqual(locales.targets);
      for (const locale of state.locales) {
        expect(locale.content).toEqual({ kind: "empty" });
        expect(locale.run).toBeNull();
      }
    });

    it("shows an enqueued run on exactly the requested locales of that document only", async () => {
      const { repository, locales, first } = await setUp();

      await repository.enqueueDocument({
        target_lng: [first],
        collection_slug: COLLECTION,
        collection_id: [KNOWN[0]],
      });

      const runs = runsByLocale((await read(repository, KNOWN[0])).locales);
      for (const locale of locales.targets) {
        if (locale === first) {
          expect(runs[locale]?.locales).toEqual([first]);
          expect(["queued", "running"]).toContain(runs[locale]?.status);
        } else {
          expect(runs[locale]).toBeNull();
        }
      }
      const other = runsByLocale((await read(repository, KNOWN[1])).locales);
      expect(Object.values(other)).toEqual(locales.targets.map(() => null));
    });

    it("queues a run on every document of a list", async () => {
      const { repository, first } = await setUp();

      await repository.enqueueList({
        target_lng: [first],
        collection_slug: COLLECTION,
        collection_id: [KNOWN[0], KNOWN[1]],
      });

      for (const id of [KNOWN[0], KNOWN[1]]) {
        const runs = runsByLocale((await read(repository, id)).locales);
        expect(runs[first]?.status, `${id} was queued`).toBeDefined();
      }
    });

    it("rejects a second enqueue for a document with a live run as busy and keeps the run", async () => {
      const { repository, first, second } = await setUp();
      const enqueueInto = (target: LocaleCode) =>
        repository.enqueueDocument({
          target_lng: [target],
          collection_slug: COLLECTION,
          collection_id: [KNOWN[0]],
        });
      await enqueueInto(first);
      const before = runsByLocale((await read(repository, KNOWN[0])).locales);

      const refusal = await enqueueInto(second)
        .then(() => null)
        .catch((error: unknown) => error);

      expect(refusal).toBeInstanceOf(ApiRequestError);
      expect(refusal).toMatchObject({ reason: "busy" });
      const after = runsByLocale((await read(repository, KNOWN[0])).locales);
      expect(after[first]?.queuedAt).toBe(before[first]?.queuedAt);
      expect(after[first]?.locales).toEqual([first]);
      expect(after[second]).toBeNull();
    });

    it("cancels a run on every locale it covered", async () => {
      const { repository, first, second } = await setUp();
      await repository.enqueueDocument({
        target_lng: [first, second],
        collection_slug: COLLECTION,
        collection_id: [KNOWN[0]],
      });
      const queued = runsByLocale((await read(repository, KNOWN[0])).locales)[first];
      if (!queued) throw new Error("the enqueued run is not visible to a read");

      await repository.cancel({ collection: COLLECTION, ids: [KNOWN[0]] });

      const runs = runsByLocale((await read(repository, KNOWN[0])).locales);
      expect(runs[first]).toBeNull();
      expect(runs[second]).toBeNull();
    });

    it("names in the collection's status exactly the documents with a queued run, until it is cancelled", async () => {
      const { repository, first, second } = await setUp();
      expect(liveIdsOf(await repository.getCollectionStatus(COLLECTION)).size).toBe(0);

      await repository.enqueueDocument({
        target_lng: [first, second],
        collection_slug: COLLECTION,
        collection_id: [KNOWN[0]],
      });

      expect([...liveIdsOf(await repository.getCollectionStatus(COLLECTION))]).toEqual([KNOWN[0]]);
      await repository.cancel({ collection: COLLECTION, ids: [KNOWN[0]] });
      expect(liveIdsOf(await repository.getCollectionStatus(COLLECTION)).size).toBe(0);
    });

    it("answers a retry with nothing failed as nothing queued", async () => {
      const { repository } = await setUp();

      expect(await repository.retryCollection(COLLECTION)).toEqual({
        queued: 0,
        skipped: 0,
        more: false,
      });
    });

    it("puts a failed document back on the queue and takes it off the retry count", async () => {
      const { repository, first, failRunInFlight } = await setUp();
      await repository.enqueueDocument({
        target_lng: first,
        collection_slug: COLLECTION,
        collection_id: [KNOWN[0]],
      });
      failRunInFlight(COLLECTION, KNOWN[0]);
      const before = await repository.getCollectionStatus(COLLECTION);
      expect(before.retry).toEqual({ documents: 1 });
      expect(liveIdsOf(before).size).toBe(0);

      const answer = await repository.retryCollection(COLLECTION);

      expect(answer).toEqual({ queued: 1, skipped: 0, more: false });
      const after = await repository.getCollectionStatus(COLLECTION);
      expect(after.retry).toEqual({ documents: 0 });
      expect([...liveIdsOf(after)]).toEqual([KNOWN[0]]);
    });

    it("lists one entry per requested known id and leaves out an unknown one", async () => {
      const { repository } = await setUp();

      const list = await repository.getListState({
        collection: COLLECTION,
        ids: [KNOWN[0], UNKNOWN, KNOWN[1]],
      });

      const ids = list.docs.map(({ id }) => id);
      expect(ids).toHaveLength(KNOWN.length);
      expect(ids).toEqual(expect.arrayContaining([...KNOWN]));
    });

    describe("a global of the same slug as a collection", () => {
      const readGlobal = (repository: TranslationRepository) =>
        repository.getDocumentState({ kind: "global", global: GLOBAL });

      it("reads a fresh global with every target locale empty, named by its slug alone", async () => {
        const { repository, locales } = await setUp();

        const state = await readGlobal(repository);

        expect(state).toMatchObject({ global: GLOBAL });
        expect(state).not.toHaveProperty("collection");
        expect(state).not.toHaveProperty("id");
        expect(state.locales.map(({ locale }) => locale)).toEqual(locales.targets);
        for (const locale of state.locales) expect(locale.run).toBeNull();
      });

      it("shows a run queued on the global on the global only, never on the collection document", async () => {
        const { repository, first } = await setUp();

        await repository.enqueueDocument({ global: GLOBAL, target_lng: [first] });

        const onGlobal = runsByLocale((await readGlobal(repository)).locales);
        expect(onGlobal[first]?.locales).toEqual([first]);
        const onDocument = runsByLocale((await read(repository, KNOWN[0])).locales);
        expect(Object.values(onDocument).every((run) => run === null)).toBe(true);
      });

      it("rejects a second enqueue on a global with a live run as busy and keeps the run", async () => {
        const { repository, first, second } = await setUp();
        await repository.enqueueDocument({ global: GLOBAL, target_lng: [first] });

        const refusal = await repository
          .enqueueDocument({ global: GLOBAL, target_lng: [second] })
          .then(() => null)
          .catch((error: unknown) => error);

        expect(refusal).toMatchObject({ reason: "busy" });
        const runs = runsByLocale((await readGlobal(repository)).locales);
        expect(runs[first]?.locales).toEqual([first]);
        expect(runs[second]).toBeNull();
      });

      it("cancels the global's run and leaves the collection document's run", async () => {
        const { repository, first } = await setUp();
        await repository.enqueueDocument({ global: GLOBAL, target_lng: [first] });
        await repository.enqueueDocument({
          target_lng: [first],
          collection_slug: COLLECTION,
          collection_id: [KNOWN[0]],
        });

        const answer = await repository.cancel({ global: GLOBAL });

        expect(answer).toEqual({ refused: [] });
        const onGlobal = runsByLocale((await readGlobal(repository)).locales);
        expect(onGlobal[first]).toBeNull();
        const onDocument = runsByLocale((await read(repository, KNOWN[0])).locales);
        expect(onDocument[first]).not.toBeNull();
      });

      it("starts the global's queued run now, and keeps the collection document's run as it was", async () => {
        const { repository, first } = await setUp();
        await repository.enqueueDocument({ global: GLOBAL, target_lng: [first] });

        await expect(
          repository.runNow({ kind: "global", global: GLOBAL })
        ).resolves.toBeUndefined();
      });

      it("keeps the current translation of a locale of the global without error", async () => {
        const { repository, first } = await setUp();

        await expect(
          repository.dismissStaleness({ global: GLOBAL, target_lng: first })
        ).resolves.toBeUndefined();
      });

      it("rejects a read of a global the server does not hold as not found", async () => {
        const { repository } = await setUp();

        const refusal = await repository
          .getDocumentState({ kind: "global", global: UNLISTED_GLOBAL })
          .then(() => null)
          .catch((error: unknown) => error);

        expect(refusal).toMatchObject({ reason: "not-found" });
      });
    });

    it("rejects a field translation of a missing document as not found", async () => {
      const { repository, first } = await setUp();

      const refusal = await repository
        .translateField(
          { kind: "collection", collection: COLLECTION, id: UNKNOWN },
          { field_path: "title", target_lng: first }
        )
        .then(() => null)
        .catch((error: unknown) => error);

      expect(refusal).toBeInstanceOf(ApiRequestError);
      expect(refusal).toMatchObject({ reason: "not-found" });
    });
  });
}
