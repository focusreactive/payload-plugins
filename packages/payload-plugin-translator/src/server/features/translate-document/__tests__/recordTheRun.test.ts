import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Payload } from "payload";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { markFailureReason } from "../../../../core/errors/failureReason.js";
import { TranslationFailed } from "../../../../core/translation-pipeline/stages/translation/TranslationFailed.js";
import { TransportError } from "../../../../translation-providers/shared/errors/index.js";
import { wireTranslateRunner } from "../wireTranslateRunner.js";
import { runRow, storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { RunRecordStoreDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import type { TaskRunnerContext, TaskRunnerProvider } from "../../../modules/task-runner/index.js";
import { authorisedByTheSave } from "../../../shared/access/authorised.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";
import {
  asRequester,
  type RequestScope,
  type Requester,
} from "../../../shared/payload/RequestScope.shapes.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TranslationLifecycleCallbacks } from "../../../modules/lifecycle/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";

const { translateDocument } = vi.hoisted(() => ({
  translateDocument: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../translateDocument.js", () => ({ translateDocument }));

const theRun = { handle: "run-7", targetLng: "de" };

const work = (over: { publishOnTranslation?: boolean; requester?: Requester } = {}) => {
  const { requester = null, ...ask } = over;
  return authorisedByTheSave(
    [
      {
        document: { kind: "collection", collection: "posts", id: "doc-1" },
        sourceLng: "en",
        targetLng: "de",
        lists: DEFAULT_LIST_POLICY,
        publishOnTranslation: false,
        ...ask,
      },
    ],
    requester
  )[0];
};

const idleRunner = (keep: (context: TaskRunnerContext) => void): TaskRunnerProvider => ({
  capabilities: { stop: false, run: false },
  create: (_payload, context) => {
    keep(context);
    return { enqueue: async () => [] };
  },
  configure: (context) => {
    keep(context);
    return (config) => config;
  },
});

describe("the plugin's own record of a run", () => {
  let store: RunRecordStoreDouble;
  let openedWith: RequestScope[];
  let context: TaskRunnerContext;
  let payload: Payload;
  let logged: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    store = storeDouble({ find: vi.fn().mockResolvedValue(runRow({ handle: "run-7" })) });
    openedWith = [];
    logged = vi.fn();
    payload = { logger: { error: logged } } as unknown as Payload;

    let captured: TaskRunnerContext | undefined;
    wireTranslateRunner({
      translation: {
        translationProvider: {} as TranslationProvider,
        schemaMap: new Map() as CollectionSchemaMap,
        modules: [],
      },
      runner: idleRunner((handed) => {
        captured = handed;
      }),
      lifecycle: {},
      storeFactory: (_payload, scope) => {
        openedWith.push(scope ?? {});
        return store;
      },
    });
    if (!captured) throw new Error("the runner was never handed a context");
    context = captured;
  });

  describe("when a locale is queued", () => {
    it("writes one row carrying the work and whoever asked for it", async () => {
      await context.report(payload, theRun, {
        state: "queued",
        work: work({ publishOnTranslation: true, requester: asRequester(7, "users") }),
      });

      expect(store.recordQueued).toHaveBeenCalledTimes(1);
      expect(store.recordQueued).toHaveBeenCalledWith(
        expect.objectContaining({
          handle: "run-7",
          targetLng: "de",
          document: storedKeyOf({ kind: "collection", collection: "posts", id: "doc-1" }),
          sourceLng: "en",
          publishOnTranslation: true,
          requesterId: "7",
          requesterCollection: "users",
        })
      );
    });

    it("stamps the moment it was queued", async () => {
      await context.report(payload, theRun, { state: "queued", work: work() });

      const [written] = store.recordQueued.mock.calls[0];
      expect(Number.isNaN(Date.parse(written.queuedAt))).toBe(false);
    });

    it("records nobody when the request carried no requester", async () => {
      await context.report(payload, theRun, { state: "queued", work: work() });

      expect(store.recordQueued).toHaveBeenCalledWith(
        expect.objectContaining({ requesterId: null, requesterCollection: null })
      );
    });

    it("fails the report when the row cannot be written, rather than losing the run", async () => {
      const boom = new Error("the database said no");
      store.recordQueued.mockRejectedValue(boom);

      await expect(context.report(payload, theRun, { state: "queued", work: work() })).rejects.toBe(
        boom
      );
    });

    it("opens the store on the caller's transaction", async () => {
      await context.report(
        payload,
        theRun,
        { state: "queued", work: work() },
        {
          transactionID: "tx-9",
        }
      );

      expect(openedWith).toContainEqual(expect.objectContaining({ transactionID: "tx-9" }));
    });
  });

  describe("when a locale settles", () => {
    it("records a delivery with no failure text", async () => {
      await context.report(payload, theRun, { state: "delivered" });

      expect(store.recordSettled).toHaveBeenCalledWith(
        theRun,
        expect.objectContaining({ outcome: "delivered", error: null })
      );
    });

    it("records a cancellation with no failure text", async () => {
      await context.report(payload, theRun, { state: "cancelled" });

      expect(store.recordSettled).toHaveBeenCalledWith(
        theRun,
        expect.objectContaining({ outcome: "cancelled", error: null })
      );
    });

    describe("a failure", () => {
      const rateLimited = () => {
        return new TransportError(markFailureReason("rate-limited", "detail"), {
          cause: new Error("429 Incorrect API key provided: sk-proj-9f3a"),
          facts: { status: 429, requestId: "req_abc" },
        });
      };

      const failWith = (error: unknown) => {
        return context.report(payload, theRun, { state: "failed", error });
      };

      it.each(["production", "development"])(
        "stores the reason code and nothing else in %s",
        async (env) => {
          vi.stubEnv("NODE_ENV", env);

          await failWith(rateLimited());

          expect(store.recordSettled).toHaveBeenCalledWith(
            theRun,
            expect.objectContaining({ outcome: "failed", error: "rate-limited" })
          );
        }
      );

      it("stores the reason of a no-content failure", async () => {
        await failWith(new TranslationFailed("no-content", new Error("empty")));

        expect(store.recordSettled).toHaveBeenCalledWith(
          theRun,
          expect.objectContaining({ error: "service-no-answer" })
        );
      });

      it.each(["production", "development"])(
        "stores nothing for a failure that carries no reason, in %s",
        async (env) => {
          vi.stubEnv("NODE_ENV", env);

          await failWith(new Error("401 Incorrect API key provided: sk-proj-9f3a"));

          const [, settlement] = store.recordSettled.mock.calls[0];
          expect(settlement.error).toBeNull();
        }
      );

      it("writes one log line naming the reason, the facts, the document and the locale", async () => {
        await failWith(rateLimited());

        expect(logged).toHaveBeenCalledTimes(1);
        expect(logged).toHaveBeenCalledWith({
          reason: "rate-limited",
          status: 429,
          requestId: "req_abc",
          collection: "posts",
          id: "doc-1",
          targetLng: "de",
          errors: [
            { name: "TransportError", code: "transport", message: expect.any(String) },
            { name: "Error" },
          ],
          msg: expect.any(String),
        });
      });

      it("takes the facts from a cause under a failure that has none of its own", async () => {
        await failWith(new TranslationFailed("transport", rateLimited()));

        expect(logged).toHaveBeenCalledWith(
          expect.objectContaining({ reason: null, status: 429, requestId: "req_abc" })
        );
      });

      it("names every failure of ours down the chain, and only the class of a foreign one", async () => {
        await failWith(new TranslationFailed("transport", rateLimited()));

        const [line] = logged.mock.calls[0];
        expect(line.errors).toEqual([
          { name: "TranslationFailed", code: "transport", message: expect.any(String) },
          { name: "TransportError", code: "transport", message: expect.any(String) },
          { name: "Error" },
        ]);
        expect(JSON.stringify(line)).not.toContain("sk-proj");
      });

      it("keeps the message of a configuration failure, which names what the host got wrong", async () => {
        await failWith(new TranslatorConfigError('Collection "posts" not found in schemaMap'));

        expect(logged).toHaveBeenCalledWith(
          expect.objectContaining({
            reason: null,
            errors: [
              {
                name: "TranslatorConfigError",
                message: 'Collection "posts" not found in schemaMap',
              },
            ],
          })
        );
      });

      it("names a foreign failure by its class and never logs its message", async () => {
        await failWith(
          new TypeError("Cannot read properties of undefined (reading 'sk-proj-9f3a')")
        );

        const [line] = logged.mock.calls[0];
        expect(line.errors).toEqual([{ name: "TypeError" }]);
        expect(JSON.stringify(line)).not.toContain("sk-proj");
      });

      it("names a global by its slug", async () => {
        store.find.mockResolvedValue(
          runRow({
            handle: "run-7",
            collectionSlug: "global:header" as CollectionSlug,
            collectionId: "global",
          })
        );

        await failWith(rateLimited());

        expect(logged).toHaveBeenCalledWith(
          expect.objectContaining({ global: "header", targetLng: "de" })
        );
      });

      it("never lets the vendor text, the cause or the error into the line", async () => {
        await failWith(rateLimited());

        const [line] = logged.mock.calls[0];
        expect(JSON.stringify(line)).not.toContain("sk-proj");
        expect(line).not.toHaveProperty("err");
        expect(line).not.toHaveProperty("cause");
        expect(line).not.toHaveProperty("message");
      });

      it("writes nothing for a report of a row that already settled", async () => {
        store.find.mockResolvedValue(
          runRow({ handle: "run-7", outcome: "failed", settledAt: "2026-10-27T10:02:00.000Z" })
        );

        await failWith(rateLimited());

        expect(logged).not.toHaveBeenCalled();
        expect(store.recordSettled).not.toHaveBeenCalled();
      });

      it("still writes the line, without a document, when the row cannot be found", async () => {
        store.find.mockResolvedValue(null);

        await expect(failWith(rateLimited())).resolves.toBeUndefined();

        expect(logged).toHaveBeenCalledTimes(1);
        const [line] = logged.mock.calls[0];
        expect(line).toMatchObject({ reason: "rate-limited", status: 429 });
        expect(line).not.toHaveProperty("collection");
        expect(line).not.toHaveProperty("id");
        expect(line).not.toHaveProperty("global");
      });

      it.each(["delivered", "cancelled", "abandoned"] as const)(
        "writes no failure line for a %s run",
        async (state) => {
          await context.report(payload, theRun, { state });

          expect(logged).not.toHaveBeenCalled();
        }
      );
    });

    it("stamps when the plugin was told, not when it happened", async () => {
      await context.report(payload, theRun, { state: "delivered" });

      const [, settlement] = store.recordSettled.mock.calls[0];
      expect(Number.isNaN(Date.parse(settlement.settledAt))).toBe(false);
    });

    it("finds the document in the record, because the runner no longer knows it", async () => {
      await context.report(payload, theRun, { state: "delivered" });

      expect(store.find).toHaveBeenCalledWith(theRun);
    });

    it("settles a locale whose row has been pruned, and tells the host nothing it cannot name", async () => {
      store.find.mockResolvedValue(null);

      await expect(
        context.report(payload, theRun, { state: "delivered" })
      ).resolves.toBeUndefined();
      expect(store.recordSettled).toHaveBeenCalled();
    });

    it("logs and carries on when the settlement cannot be written outside a transaction", async () => {
      store.recordSettled.mockRejectedValue(new Error("the database said no"));

      await expect(
        context.report(payload, theRun, { state: "delivered" })
      ).resolves.toBeUndefined();
      expect(logged).toHaveBeenCalled();
    });

    it("lets the failure out inside the caller's transaction, which it has already killed", async () => {
      const boom = new Error("the database said no");
      store.recordSettled.mockRejectedValue(boom);

      await expect(
        context.report(payload, theRun, { state: "delivered" }, { transactionID: "tx-9" })
      ).rejects.toBe(boom);
    });
  });
});

describe("a locale the run never attempted", () => {
  const wire = (lifecycle: TranslationLifecycleCallbacks, store: RunRecordStoreDouble) => {
    let captured: TaskRunnerContext | undefined;
    wireTranslateRunner({
      translation: {
        translationProvider: {} as TranslationProvider,
        schemaMap: new Map() as CollectionSchemaMap,
        modules: [],
      },
      runner: idleRunner((handed) => {
        captured = handed;
      }),
      lifecycle,
      storeFactory: () => store,
    });
    if (!captured) throw new Error("the runner was never handed a context");
    return captured;
  };

  const payload = { logger: { error: vi.fn() } } as unknown as Payload;

  it("settles the row with no reason at all", async () => {
    const store = storeDouble({ find: vi.fn().mockResolvedValue(runRow({ handle: "run-7" })) });

    await wire({}, store).report(payload, theRun, { state: "abandoned" });

    expect(store.recordSettled).toHaveBeenCalledWith(
      theRun,
      expect.objectContaining({ outcome: "abandoned", error: null })
    );
  });

  it("tells the host through onAbandoned, and not through onFailed", async () => {
    const store = storeDouble({ find: vi.fn().mockResolvedValue(runRow({ handle: "run-7" })) });
    const onAbandoned = vi.fn();
    const onFailed = vi.fn();

    await wire({ onAbandoned, onFailed }, store).report(payload, theRun, { state: "abandoned" });

    expect(onAbandoned).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("still tells the host about a locale that really failed", async () => {
    const store = storeDouble({ find: vi.fn().mockResolvedValue(runRow({ handle: "run-7" })) });
    const onAbandoned = vi.fn();
    const onFailed = vi.fn();

    await wire({ onAbandoned, onFailed }, store).report(payload, theRun, {
      state: "failed",
      error: new Error("the model refused"),
    });

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onAbandoned).not.toHaveBeenCalled();
  });
});
