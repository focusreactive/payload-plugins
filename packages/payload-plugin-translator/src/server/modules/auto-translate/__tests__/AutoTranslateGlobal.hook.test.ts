import { TransportError } from "../../../../translation-providers/shared/errors/index.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Field } from "payload";

import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { AUTO_TRANSLATE_SKIP_CONTEXT_KEY } from "../../../../types/AutoTranslateContext.js";
import { askOf, type AuthorisedWork } from "../../../shared/access/authorised.js";
import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import type { NormalizedAutoTranslatePolicy } from "../AutoTranslate.policy.js";
import { injectAutoTranslateHook, makeAutoTranslateHook } from "../AutoTranslateEnqueue.hook.js";
import { makeCollectionPolicyResolver } from "../AutoTranslate.policy.js";
import {
  injectAutoTranslateGlobalHook,
  makeAutoTranslateGlobalHook,
} from "../AutoTranslateGlobal.hook.js";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter.js";
import { inMemoryRunRecordStore } from "../../runs/__tests__/fixtures/inMemoryRunRecordStore.js";
import { runRow, storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { publishedHistory } from "./publishedHistory.js";
import { saveRuntime, SAVER } from "./fixtures/saveRuntime.js";

const schema: Field[] = [{ name: "title", type: "text", localized: true }];
const schemaMap: CollectionSchemaMap = new Map([
  ["global:header" as CollectionSlug, schema],
  ["header" as CollectionSlug, schema],
]);
const policy: NormalizedAutoTranslatePolicy = { targets: ["de", "fr"], debounceMs: 0 };
const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

const GLOBAL_KEY = storedKeyOf({ kind: "global", global: "header" });
const live = (over: Parameters<typeof runRow>[0]) => runRow({ settledAt: null, ...over });
const globalRow = (over: Parameters<typeof runRow>[0] = {}) => {
  return live({
    collectionSlug: GLOBAL_KEY.slug as CollectionSlug,
    collectionId: "global",
    ...over,
  });
};

function setup(
  over: { store?: ReturnType<typeof storeDouble>; enqueue?: ReturnType<typeof vi.fn> } = {}
) {
  const enqueue = over.enqueue ?? vi.fn().mockResolvedValue(undefined);
  const store = over.store ?? storeDouble();
  const hook = makeAutoTranslateGlobalHook({
    resolvePolicy: makeCollectionPolicyResolver(new Map([[GLOBAL_KEY.slug, policy]])),
    fingerprintOf: fingerprintsOf(schemaMap),
    ...saveRuntime({
      taskRunnerFactory: { create: vi.fn().mockReturnValue({ enqueue }) } as never,
      runRecordStoreFactory: () => store,
    }),
  });
  return { hook, enqueue, store };
}

function hookArgs(over: Record<string, unknown> = {}) {
  const doc = (over.doc as object) ?? { title: "NEW", _status: "published" };
  const previousDoc =
    "previousDoc" in over ? over.previousDoc : { title: "OLD", _status: "published" };
  const history = ("history" in over ? over.history : [doc, previousDoc]) as unknown[];
  return {
    doc,
    previousDoc,
    global: (over.global as object) ?? { slug: "header", versions: { drafts: true } },
    req: {
      user: SAVER,
      locale: over.locale ?? "en",
      context: over.context ?? {},
      payload: {
        logger,
        findGlobalVersions: publishedHistory(...history),
        config: {
          localization:
            over.localization === undefined
              ? {
                  defaultLocale: "en",
                  locales: ["en", "de", "fr"],
                  localeCodes: ["en", "de", "fr"],
                }
              : over.localization,
        },
      },
    },
  } as never;
}

const plain = { slug: "header" };
const own = () => {};

describe("makeAutoTranslateGlobalHook", () => {
  beforeEach(() => vi.clearAllMocks());

  it("queues one run per target, addressed by the global's slug, with a doc that has no id", async () => {
    const { hook, enqueue } = setup();
    await hook(hookArgs({ global: plain, doc: { title: "NEW" }, previousDoc: { title: "OLD" } }));

    const tasks = enqueue.mock.calls[0][0] as Array<{ targetLng: string; document: unknown }>;
    expect(tasks.map((task) => task.targetLng)).toEqual(["de", "fr"]);
    expect(
      tasks.every(
        (task) =>
          JSON.stringify(task.document) === JSON.stringify({ kind: "global", global: "header" })
      )
    ).toBe(true);
  });

  it("queues on the first save of a never-saved global", async () => {
    const { hook, enqueue } = setup();
    await hook(hookArgs({ global: plain, doc: { title: "NEW" }, previousDoc: {} }));
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("sets waitUntil when the rule debounces", async () => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    const hook = makeAutoTranslateGlobalHook({
      resolvePolicy: makeCollectionPolicyResolver(
        new Map([[GLOBAL_KEY.slug, { ...policy, debounceMs: 500 }]])
      ),
      fingerprintOf: fingerprintsOf(schemaMap),
      ...saveRuntime({
        taskRunnerFactory: { create: vi.fn().mockReturnValue({ enqueue }) } as never,
        runRecordStoreFactory: () => storeDouble(),
      }),
    });
    await hook(hookArgs({ global: plain, doc: { title: "NEW" }, previousDoc: { title: "OLD" } }));
    const work = enqueue.mock.calls[0][0] as AuthorisedWork[];
    expect(work.every((one) => askOf(one).waitUntil instanceof Date)).toBe(true);
  });

  it("returns the saved doc", async () => {
    const { hook } = setup();
    const args = hookArgs({ global: plain });
    expect(await hook(args)).toBe((args as { doc: unknown }).doc);
  });

  it("carries the marker the injector reads", () => {
    const { hook } = setup();
    expect((hook as { __translatorAutoTranslate?: boolean }).__translatorAutoTranslate).toBe(true);
  });

  describe("the gates", () => {
    it("queues nothing for a save in another locale", async () => {
      const { hook, enqueue } = setup();
      await hook(hookArgs({ global: plain, locale: "de" }));
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("queues nothing when the request carries the skip key", async () => {
      const { hook, enqueue } = setup();
      await hook(hookArgs({ global: plain, context: { [AUTO_TRANSLATE_SKIP_CONTEXT_KEY]: true } }));
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("warns once and queues nothing when localization is disabled", async () => {
      const { hook, enqueue } = setup();
      await hook(hookArgs({ global: plain, localization: false }));
      expect(enqueue).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledTimes(1);
    });

    it("queues nothing when the translatable content is unchanged", async () => {
      const { hook, enqueue } = setup();
      await hook(
        hookArgs({ global: plain, doc: { title: "SAME" }, previousDoc: { title: "SAME" } })
      );
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("queues nothing for a draft save under drafts", async () => {
      const { hook, enqueue } = setup();
      await hook(hookArgs({ doc: { title: "NEW", _status: "draft" } }));
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("queues on a publish, comparing against the previous published version", async () => {
      const { hook, enqueue } = setup();
      const published = { title: "NEW", _status: "published" };
      await hook(
        hookArgs({
          doc: published,
          previousDoc: { title: "NEW", _status: "draft" },
          history: [published, { title: "OLD", _status: "published" }],
        })
      );
      expect(enqueue).toHaveBeenCalledTimes(1);
    });

    it("queues nothing when the previous publish held the same text", async () => {
      const { hook, enqueue } = setup();
      const published = { title: "SAME", _status: "published" };
      await hook(
        hookArgs({
          doc: published,
          previousDoc: { title: "OTHER", _status: "draft" },
          history: [published, { title: "SAME", _status: "published" }],
        })
      );
      expect(enqueue).not.toHaveBeenCalled();
    });

    it("queues nothing and logs when the actor cannot be named", async () => {
      const { hook, enqueue } = setup();
      const args = hookArgs({ global: plain }) as { req: Record<string, unknown> };
      args.req.user = { id: 1 };
      await hook(args as never);
      expect(enqueue).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  describe("the busy check", () => {
    it("skips with a warning when a live run of the global exists", async () => {
      const store = inMemoryRunRecordStore();
      store.rows.push(globalRow());
      const { hook, enqueue } = setup({ store: store as never });
      await hook(hookArgs({ global: plain }));
      expect(enqueue).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalled();
    });

    it("does not count a settled run of the global", async () => {
      const store = inMemoryRunRecordStore();
      store.rows.push(globalRow({ settledAt: "2026-10-27T10:00:00.000Z", outcome: "delivered" }));
      const { hook, enqueue } = setup({ store: store as never });
      await hook(hookArgs({ global: plain }));
      expect(enqueue).toHaveBeenCalledTimes(1);
    });

    it("does not count a live run of a collection with the same slug", async () => {
      const store = inMemoryRunRecordStore();
      store.rows.push(live({ collectionSlug: "header" as CollectionSlug, collectionId: "1" }));
      const { hook, enqueue } = setup({ store: store as never });
      await hook(hookArgs({ global: plain }));
      expect(enqueue).toHaveBeenCalledTimes(1);
    });

    it("asks the database for live rows of the stored key and never reads every row", async () => {
      const store = storeDouble();
      const { hook } = setup({ store });
      await hook(hookArgs({ global: plain }));
      expect(store.findLiveByDocument).toHaveBeenCalledWith(GLOBAL_KEY);
      expect(store.findByDocument).not.toHaveBeenCalled();
    });
  });

  describe("failure isolation", () => {
    it("logs a failing enqueue, names the global, and lets the save stand", async () => {
      const { hook } = setup({
        enqueue: vi.fn().mockRejectedValue(new TransportError("runner down")),
      });
      const args = hookArgs({ global: plain });
      await expect(Promise.resolve(hook(args))).resolves.toBe((args as { doc: unknown }).doc);
      expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ global: "header" }));
    });
  });
});

describe("injectAutoTranslateGlobalHook", () => {
  const hook = (() => {}) as never;
  const marked = Object.assign(() => {}, { __translatorAutoTranslate: true }) as never;

  it("puts the hook on each enabled global once and keeps the host's own hooks", () => {
    const header = { slug: "header", hooks: { afterChange: [own] } };
    const footer = { slug: "footer" };
    const config = { globals: [header, footer] };

    injectAutoTranslateGlobalHook(config, new Set(["header", "footer"]), marked);
    injectAutoTranslateGlobalHook(config, new Set(["header", "footer"]), marked);

    expect(header.hooks.afterChange).toEqual([own, marked]);
    expect((footer as { hooks?: { afterChange?: unknown[] } }).hooks?.afterChange).toEqual([
      marked,
    ]);
  });

  it("touches no global that is not enabled", () => {
    const other = { slug: "other" };
    injectAutoTranslateGlobalHook({ globals: [other] }, new Set(["header"]), hook);
    expect(other).toEqual({ slug: "other" });
  });

  it("leaves a config with no globals alone", () => {
    expect(() => injectAutoTranslateGlobalHook({}, new Set(["header"]), hook)).not.toThrow();
  });
});

describe("injection into hooks one array shares between a collection and a global", () => {
  it("gives each its own hook and does not write into the shared array", async () => {
    const { makeAutoTranslateHook, injectAutoTranslateHook } =
      await import("../AutoTranslateEnqueue.hook.js");
    const shared = { afterChange: [] as unknown[] };
    const config = {
      collections: [{ slug: "header", hooks: shared }],
      globals: [{ slug: "header", hooks: shared }],
    };
    const collectionHook = makeAutoTranslateHook({} as never);
    const globalHook = makeAutoTranslateGlobalHook({} as never);

    injectAutoTranslateHook(config as never, new Set(["header"]), collectionHook);
    injectAutoTranslateGlobalHook(config as never, new Set(["header"]), globalHook);

    expect(config.collections[0].hooks.afterChange).toEqual([collectionHook]);
    expect(config.globals[0].hooks.afterChange).toEqual([globalHook]);
    expect(shared.afterChange).toEqual([]);
  });
});
