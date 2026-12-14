import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, PayloadRequest, CollectionSlug } from "payload";

import { EnqueueTranslationHandler } from "../handler.js";
import type { EnqueueConfig } from "../model.js";
import type { TaskRunner, TaskRunnerFactory } from "../../../modules/task-runner/index.js";
import type { LocaleStaleness } from "../../../modules/provenance/DocumentStaleness.service.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";
import { asAsked } from "./asAsked.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

const request = (body: unknown): PayloadRequest =>
  ({
    payload: {
      collections: { posts: { config: { versions: { drafts: true } } } },
      config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr", "es"] } },
      logger: { warn: vi.fn() },
    } as unknown as Payload,
    json: vi.fn().mockResolvedValue(body),
  }) as unknown as PayloadRequest;

const behindOnly = [{ kind: "rule", name: "stale" }];
const ask = {
  collection_slug: "posts",
  collection_id: ["doc-1"],
  target_lng: ["de", "fr", "es"],
  filters: behindOnly,
};

const receipt = (targetLocale: string, changedLeaves?: string[]): LocaleStaleness => ({
  targetLocale,
  sourceLocale: "en",
  isStale: (changedLeaves?.length ?? 0) > 0,
  translatedAt: "2026-12-11T10:00:00.000Z",
  ...(changedLeaves === undefined ? {} : { changedLeaves }),
});

describe("a list enqueue with the stale rule", () => {
  let runner: TaskRunner;
  let getStaleness: ReturnType<typeof vi.fn>;
  let config: EnqueueConfig;
  let factory: TaskRunnerFactory;

  const handlerReading = (judged: LocaleStaleness[] | "no reader") => {
    getStaleness = vi.fn().mockResolvedValue(judged === "no reader" ? [] : judged);
    const withReader = {
      ...config,
      ...(judged === "no reader" ? {} : { stalenessFactory: () => ({ getStaleness }) }),
    } as EnqueueConfig;
    return new EnqueueTranslationHandler(withReader, factory, () => storeDouble());
  };

  const queuedLocales = () =>
    asAsked(vi.mocked(runner.enqueue).mock.calls[0]![0]).map((t) => t.targetLng);

  beforeEach(() => {
    runner = { enqueue: vi.fn().mockResolvedValue(undefined), stop: vi.fn(), run: vi.fn() };
    factory = {
      create: vi.fn().mockReturnValue(runner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    config = {
      managed: {
        collections: new Set(["posts"] as CollectionSlug[]),
        globals: new Set<string>(),
      },
      maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
      canHoldText: () => true,
      holdsText: () => true,
      mayPublish: async () => true,
    };
  });

  it("leaves alone a pair with a receipt and nothing drifted, and queues the rest", async () => {
    const handler = handlerReading([receipt("de", ["title"]), receipt("fr", []), receipt("es")]);

    const response = await handler.handleList(request(ask));

    const { data } = await response.json();
    expect(queuedLocales()).toEqual(["de", "es"]);
    expect(data.queued).toBe(2);
    expect(data.up_to_date).toEqual([{ collection_id: "doc-1", target_lng: "fr" }]);
  });

  it("queues a locale that was never translated", async () => {
    const handler = handlerReading([receipt("fr", [])]);

    await handler.handleList(request(ask));

    expect(queuedLocales()).toEqual(["de", "es"]);
  });

  it("reads the receipts once for each document, not once for each pair", async () => {
    const handler = handlerReading([receipt("de", [])]);

    await handler.handleList(request({ ...ask, collection_id: ["doc-1", "doc-2"] }));

    expect(getStaleness).toHaveBeenCalledTimes(2);
  });

  it("names no pair when none was left alone", async () => {
    const handler = handlerReading([receipt("de", ["title"])]);

    const { data } = await (await handler.handleList(request(ask))).json();

    expect(data.queued).toBe(3);
    expect(data).not.toHaveProperty("up_to_date");
  });

  it("queues every pair when provenance is off", async () => {
    const handler = handlerReading("no reader");

    const { data } = await (await handler.handleList(request(ask))).json();

    expect(queuedLocales()).toEqual(["de", "fr", "es"]);
    expect(data).not.toHaveProperty("up_to_date");
  });

  it("queues every pair when the receipts say nothing about the document", async () => {
    const handler = handlerReading([]);

    await handler.handleList(request(ask));

    expect(queuedLocales()).toEqual(["de", "fr", "es"]);
  });

  it("queues every pair when the receipts cannot be read", async () => {
    const handler = handlerReading([]);
    getStaleness.mockRejectedValue(new Error("the receipts are unreachable"));

    const response = await handler.handleList(request(ask));

    expect(response.status).toBe(200);
    expect(queuedLocales()).toEqual(["de", "fr", "es"]);
  });

  it("queues every pair of a request without the rule", async () => {
    const handler = handlerReading([receipt("de", []), receipt("fr", []), receipt("es", [])]);
    const { filters: _rule, ...withoutRule } = ask;

    await handler.handleList(request(withoutRule));

    expect(queuedLocales()).toEqual(["de", "fr", "es"]);
    expect(getStaleness).not.toHaveBeenCalled();
  });

  it("queues every pair of a rebuild", async () => {
    const handler = handlerReading([receipt("de", []), receipt("fr", []), receipt("es", [])]);
    const { filters: _rule, ...withoutRule } = ask;

    await handler.handleList(request({ ...withoutRule, rebuild: true }));

    expect(queuedLocales()).toEqual(["de", "fr", "es"]);
    expect(getStaleness).not.toHaveBeenCalled();
  });
});
