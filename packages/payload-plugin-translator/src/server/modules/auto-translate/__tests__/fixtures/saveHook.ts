import { vi } from "vitest";
import type { CollectionAfterChangeHook, CollectionSlug, Field } from "payload";

import type { CollectionSchemaMap } from "../../../../../types/CollectionSchemaMap.js";
import { makeCollectionPolicyResolver } from "../../AutoTranslate.policy.js";
import { makeAutoTranslateHook } from "../../AutoTranslateEnqueue.hook.js";
import type { AutoTranslateRuntime, SaveGates } from "../../EnqueueAfterSave.types.js";
import { fingerprintsOf } from "../../../provenance/__tests__/fixtures/fingerprinter.js";
import type { RunRecordStore } from "../../../runs/index.js";
import { storeDouble } from "../../../runs/__tests__/fixtures/runRecordStore.js";
import { publishedHistory } from "../publishedHistory.js";
import { granting, saveRuntime, SAVER } from "./saveRuntime.js";

const schemaMap: CollectionSchemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]);

export const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

export function saveHook(
  over: {
    gates?: SaveGates;
    store?: RunRecordStore;
    enqueue?: ReturnType<typeof vi.fn>;
    runtime?: Partial<AutoTranslateRuntime>;
  } = {}
) {
  const enqueue = over.enqueue ?? vi.fn().mockResolvedValue(undefined);
  const store = over.store ?? storeDouble();
  const runRecordStoreFactory = vi.fn<AutoTranslateRuntime["runRecordStoreFactory"]>(() => store);
  const hook = makeAutoTranslateHook({
    resolvePolicy: makeCollectionPolicyResolver(
      new Map([["posts", { targets: ["de", "fr"], debounceMs: 0 }]])
    ),
    fingerprintOf: fingerprintsOf(schemaMap),
    ...saveRuntime({
      taskRunnerFactory: { create: () => ({ enqueue }), capabilities: {}, report: vi.fn() },
      runRecordStoreFactory,
      gates: over.gates ?? { translate: granting, publish: granting },
      ...over.runtime,
    }),
  });
  return { hook, enqueue, store, runRecordStoreFactory };
}

export type SaveRequestOptions = {
  user?: unknown;
  transactionID?: string;
  authCollections?: string[];
  history?: unknown[];
};

/** One request, as Payload builds it once per operation; a bulk hands it to every document. */
export function saveRequest(over: SaveRequestOptions = {}) {
  const user = "user" in over ? over.user : SAVER;
  const locales = ["en", "de", "fr"];
  return {
    ...(user === undefined ? {} : { user }),
    ...(over.transactionID === undefined ? {} : { transactionID: over.transactionID }),
    locale: "en",
    context: {},
    headers: new Headers(),
    payload: {
      logger,
      findVersions: publishedHistory(...(over.history ?? [])),
      config: {
        localization: { defaultLocale: "en", locales, localeCodes: locales },
        collections: (over.authCollections ?? []).map((slug) => ({ slug, auth: {} })),
      },
    },
  };
}

/**
 * A published change to the source locale of one document. `layered` is a collection with drafts,
 * `single-layer` one without: the two worlds a save can happen in.
 */
export function saveArgs(
  over: {
    id?: string;
    world?: "layered" | "single-layer";
    status?: "published" | "draft";
    req?: object;
  } & SaveRequestOptions = {}
) {
  const id = over.id ?? "1";
  const doc = { id, title: "NEW", _status: over.status ?? "published" };
  const previous = { id, title: "OLD", _status: "published" };
  const req = over.req ?? saveRequest({ ...over, history: over.history ?? [doc, previous] });
  return {
    doc,
    previousDoc: previous,
    collection:
      (over.world ?? "layered") === "layered"
        ? { slug: "posts", versions: { drafts: true } }
        : { slug: "posts" },
    operation: "update",
    req,
  } as unknown as Parameters<CollectionAfterChangeHook>[0];
}
