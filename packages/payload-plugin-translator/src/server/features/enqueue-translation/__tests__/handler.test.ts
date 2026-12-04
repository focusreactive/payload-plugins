import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Gate } from "@focus-reactive/payload-plugin-guard";

import { EnqueueTranslationHandler } from "../handler.js";
import type { EnqueueInput } from "../model.js";
import type { TaskRunner } from "../../../modules/task-runner/index.js";
import type { TranslatorAccess } from "../../../shared/index.js";
import { EDITOR, guardManaging, panelArgs, respond } from "../../_lib/__tests__/panelHarness.js";

const allow = (() => true) as unknown as Gate;
const deny = (() => false) as unknown as Gate;

const LOCALES = { locales: ["en", "de", "fr", "es"] };

let runner: TaskRunner;
let access: TranslatorAccess;
let updatable: Set<string>;
const warn = vi.fn();

const handlerWith = (maxDocumentsPerRequest = 500) =>
  new EnqueueTranslationHandler({
    access,
    taskRunnerFactory: { create: () => runner },
    maxDocumentsPerRequest,
    guard: guardManaging("posts"),
  });

const caller = (documents: string[]) => ({
  find: vi.fn(async ({ where, limit }: { where?: { id: { in: string[] } }; limit?: number }) => {
    const ids = where ? documents.filter((id) => where.id.in.includes(id)) : documents;
    return { docs: ids.slice(0, limit).map((id) => ({ id })), totalDocs: ids.length };
  }),
  can: vi.fn(async (_operation: string, { id }: { id: string }) => updatable.has(id)),
});

const call = (input: Partial<EnqueueInput>, documents = ["doc-1", "doc-2", "doc-3"], max = 500) =>
  respond(() =>
    handlerWith(max).handle(
      panelArgs({
        input: {
          source_lng: "en",
          target_lng: "de",
          collection_slug: "posts",
          collection_id: ["doc-1"],
          strategy: "overwrite",
          publish_on_translation: false,
          ...input,
        } as EnqueueInput,
        caller: caller(documents) as never,
        req: { payload: { config: { localization: LOCALES }, logger: { warn } } } as never,
      })
    )
  );

const enqueued = () => vi.mocked(runner.enqueue).mock.calls[0];

beforeEach(() => {
  vi.clearAllMocks();
  access = { translate: allow, translateInBulk: allow, publish: allow, manageJobs: deny };
  updatable = new Set(["doc-1", "doc-2", "doc-3"]);
  runner = {
    enqueue: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn(),
    run: vi.fn(),
    findByIds: vi.fn(),
    findByCollection: vi.fn(),
  } as unknown as TaskRunner;
});

describe("who a queued translation acts as", () => {
  it("records the caller who pressed Translate as the requester", async () => {
    await call({});

    expect(enqueued()?.[1]).toEqual({
      requester: { userId: EDITOR.id, userCollection: EDITOR.collection },
    });
  });
});

describe("what the caller must hold", () => {
  it("refuses more than one document without the bulk capability", async () => {
    access.translateInBulk = deny;

    const res = await call({ collection_id: ["doc-1", "doc-2"] });

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses select-all without the bulk capability", async () => {
    access.translateInBulk = deny;

    const res = await call({ select_all: true });

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses publishing without the publish capability", async () => {
    access.publish = deny;

    const res = await call({ publish_on_translation: true });

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses the whole request when one named document is not editable by the caller", async () => {
    updatable.delete("doc-2");

    const res = await call({ collection_id: ["doc-1", "doc-2"] });

    expect(res.status).toBe(403);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses a document the caller cannot read", async () => {
    const res = await call({ collection_id: ["doc-9"] }, ["doc-1"]);

    expect(res.status).toBe(403);
  });

  it("refuses a collection the plugin does not manage", async () => {
    const res = await call({ collection_slug: "users" });

    expect(res.status).toBe(400);
  });
});

describe("how much one request may queue", () => {
  it("queues only the documents the caller may edit when selecting all", async () => {
    updatable.delete("doc-2");

    const res = await call({ select_all: true });

    expect(enqueued()?.[0].map((task: { collectionId: string }) => task.collectionId)).toEqual([
      "doc-1",
      "doc-3",
    ]);
    expect(res.body.data.documents, "the admin compares it with how many were selected").toBe(2);
  });

  it("refuses select-all over the per-request cap instead of queueing part of it", async () => {
    const res = await call({ select_all: true }, ["doc-1", "doc-2", "doc-3"], 2);

    expect(res.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("refuses more named documents than the per-request cap", async () => {
    const res = await call({ collection_id: ["doc-1", "doc-2", "doc-3"] }, undefined, 2);

    expect(res.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});

describe("locale validation", () => {
  it("rejects a source locale the project does not have", async () => {
    const res = await call({ source_lng: "xx" });

    expect(res.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("returns 400 and enqueues nothing when localization is not enabled", async () => {
    const res = await respond(() =>
      handlerWith().handle(
        panelArgs({
          input: {
            source_lng: "en",
            target_lng: "de",
            collection_slug: "posts",
            collection_id: ["doc-1"],
          } as unknown as EnqueueInput,
          caller: caller(["doc-1"]) as never,
          req: { payload: { config: {} } } as never,
        })
      )
    );

    expect(res.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });
});

describe("multi-target fan-out", () => {
  it("fans out one task per (document x target)", async () => {
    const res = await call({ target_lng: ["de", "fr"], collection_id: ["doc-1", "doc-2"] });

    expect(res.body.data.queued).toBe(4);
    expect(
      enqueued()?.[0].map(
        (task: { collectionId: string; targetLng: string }) =>
          `${task.collectionId}:${task.targetLng}`
      )
    ).toEqual(["doc-1:de", "doc-1:fr", "doc-2:de", "doc-2:fr"]);
  });

  it("drops an unknown target locale, logs it, and still runs the valid one", async () => {
    await call({ target_lng: ["de", "xx"] });

    expect(enqueued()?.[0].map((task: { targetLng: string }) => task.targetLng)).toEqual(["de"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("xx");
  });

  it("de-dups duplicate targets to one task per locale", async () => {
    await call({ target_lng: ["de", "de", "fr"] });

    expect(enqueued()?.[0].map((task: { targetLng: string }) => task.targetLng)).toEqual([
      "de",
      "fr",
    ]);
  });

  it("excludes the source locale from targets", async () => {
    await call({ target_lng: ["en", "de"] });

    expect(enqueued()?.[0].map((task: { targetLng: string }) => task.targetLng)).toEqual(["de"]);
  });

  it("returns 400 when every requested locale is the source or unknown", async () => {
    const res = await call({ target_lng: ["en", "xx"] });

    expect(res.status).toBe(400);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it("queues a scalar target as one task", async () => {
    await call({ strategy: "skip_existing" });

    expect(enqueued()?.[0]).toEqual([
      {
        collectionSlug: "posts",
        collectionId: "doc-1",
        sourceLng: "en",
        targetLng: "de",
        strategy: "skip_existing",
        publishOnTranslation: false,
      },
    ]);
  });
});
