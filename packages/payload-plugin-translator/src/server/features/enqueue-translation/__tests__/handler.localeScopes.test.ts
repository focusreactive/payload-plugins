import { describe, it, expect, vi, beforeEach } from "vitest";
import { asAsked } from "./asAsked.js";
import type { CollectionSlug, PayloadRequest } from "payload";

import { EnqueueTranslationHandler } from "../handler.js";
import type { TaskRunner, TaskRunnerFactory } from "../../../modules/task-runner/index.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { DEFAULT_MAX_DOCUMENTS_PER_REQUEST } from "../../../../settings.js";

vi.mock("../../_lib/collection-utils.js", () => ({
  isCollectionAvailable: vi.fn((slug: string, available: Set<string>) =>
    available.has(slug) ? slug : null
  ),
}));

vi.mock("../../../shared/payload/collections.js", () => ({
  getAllCollectionIds: vi.fn().mockResolvedValue({ ids: ["doc-1", "doc-2"], total: 2 }),
  visibleIds: vi.fn(async (_payload, _slug, ids: string[]) => new Set(ids)),
}));

const title = [{ kind: "leaves", addresses: ["title"] }];
const stale = [{ kind: "rule", name: "stale" }];

describe("one document enqueue with a scope per locale", () => {
  let runner: TaskRunner;

  const handler = (): EnqueueTranslationHandler => {
    const factory: TaskRunnerFactory = {
      create: vi.fn().mockReturnValue(runner),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    };
    return new EnqueueTranslationHandler(
      {
        managed: {
          collections: new Set(["posts"] as CollectionSlug[]),
          globals: new Set<string>(),
        },
        maxDocumentsPerRequest: DEFAULT_MAX_DOCUMENTS_PER_REQUEST,
        canHoldText: () => true,
        holdsText: () => true,
        mayPublish: async () => true,
      },
      factory,
      () => storeDouble()
    );
  };

  const requestHolding = (holding: readonly string[], body: Record<string, unknown>) =>
    ({
      payload: {
        collections: {},
        config: { localization: { defaultLocale: "en", locales: ["en", "de", "fr", "es"] } },
        logger: { warn: vi.fn() },
        find: vi.fn(async ({ locale }: { locale: string }) => ({
          docs: holding.includes(locale) ? [{ id: "doc-1" }] : [],
        })),
      },
      json: vi.fn().mockResolvedValue({
        collection_slug: "posts",
        collection_id: ["doc-1"],
        ...body,
      }),
    }) as unknown as PayloadRequest;

  const enqueued = () => asAsked(vi.mocked(runner.enqueue).mock.calls[0]?.[0] ?? []);

  beforeEach(() => {
    runner = { enqueue: vi.fn().mockResolvedValue(undefined), stop: vi.fn(), run: vi.fn() };
  });

  it("gives each locale's task its own filters and list answers", async () => {
    const response = await handler().handleDocument(
      requestHolding(["de", "fr"], {
        target_lng: ["de", "fr"],
        unlinked_lists: "append",
        locale_scopes: {
          de: { filters: title, unlinked_list_answers: { sections: "replace" } },
          fr: { filters: stale },
        },
      })
    );

    expect(response.status).toBe(200);
    expect(enqueued()).toEqual([
      expect.objectContaining({
        targetLng: "de",
        filters: title,
        lists: { rebuild: false, unlinkedLists: "append", answers: { sections: "replace" } },
      }),
      expect.objectContaining({
        targetLng: "fr",
        filters: stale,
        lists: { rebuild: false, unlinkedLists: "append", answers: {} },
      }),
    ]);
  });

  it("translates a locale with no entry whole", async () => {
    await handler().handleDocument(
      requestHolding(["de"], {
        target_lng: ["de", "fr"],
        locale_scopes: { de: { filters: title } },
      })
    );

    expect(enqueued()).toEqual([
      expect.objectContaining({ targetLng: "de", filters: title }),
      expect.objectContaining({ targetLng: "fr", filters: [] }),
    ]);
  });

  it("refuses a leaves filter aimed at a locale holding nothing, naming only that locale", async () => {
    const response = await handler().handleDocument(
      requestHolding(["de"], {
        target_lng: ["de", "fr"],
        locale_scopes: { de: { filters: title }, fr: { filters: title } },
      })
    );

    expect(response.status).toBe(400);
    const { message } = await response.json();
    expect(message).toContain("Nothing is written yet in fr,");
    expect(message).not.toContain("de,");
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it.each([
    ["the stale rule", { filters: stale }],
    ["the whole document", {}],
  ])("takes %s into a locale holding nothing beside a leaves filter elsewhere", async (_, own) => {
    const response = await handler().handleDocument(
      requestHolding(["de"], {
        target_lng: ["de", "fr"],
        locale_scopes: { de: { filters: title }, fr: own },
      })
    );

    expect(response.status).toBe(200);
  });

  it("leaves the list route's tasks on the shared scope", async () => {
    const response = await handler().handleList(
      requestHolding(["de", "fr"], {
        target_lng: ["de", "fr"],
        collection_id: ["doc-1", "doc-2"],
        filters: stale,
      })
    );

    expect(response.status).toBe(200);
    const shared = { rebuild: false, unlinkedLists: "skip", answers: {} };
    expect(enqueued()).toEqual(
      ["doc-1", "doc-2"].flatMap((id) =>
        ["de", "fr"].map((targetLng) =>
          expect.objectContaining({
            document: expect.objectContaining({ id }),
            targetLng,
            filters: stale,
            lists: shared,
          })
        )
      )
    );
  });
});
