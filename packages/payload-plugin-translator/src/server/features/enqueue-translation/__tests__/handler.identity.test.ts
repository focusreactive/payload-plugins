import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AuthorisedWork } from "../../../shared/access/authorised.js";
import { asAsked } from "./asAsked.js";
import type { CollectionSlug, PayloadRequest } from "payload";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { EnqueueTranslationHandler } = await import("../handler.js");

const LOCALIZATION = { defaultLocale: "en", locales: ["en", "de"] };

const body = {
  target_lng: ["de"],
  collection_slug: "posts",
  collection_id: ["doc-1"],
  publish_on_translation: false,
};

function setup(user: unknown) {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const handler = new EnqueueTranslationHandler(
    {
      managed: { collections: new Set(["posts" as CollectionSlug]), globals: new Set<string>() },
    } as never,
    { create: vi.fn().mockReturnValue({ enqueue }) } as never,
    () => storeDouble()
  );

  const req = {
    json: () => Promise.resolve(body),
    user,
    payload: {
      config: { localization: LOCALIZATION },
      logger: { warn: vi.fn(), error: vi.fn() },
      find: vi.fn().mockResolvedValue({ docs: [{ id: "doc-1" }] }),
    },
  } as unknown as PayloadRequest;

  return { handler, enqueue, req };
}

describe("POST /enqueue — the queued run carries its caller, because an unattributed write is made with access control off", () => {
  beforeEach(() => vi.clearAllMocks());

  it("records the caller who pressed Translate", async () => {
    const { handler, enqueue, req } = setup({ id: "anna", collection: "users" });

    await handler.handleDocument(req);

    const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
    expect(asAsked(work)[0]).toMatchObject({
      requester: { userId: "anna", userCollection: "users" },
    });
  });

  it("records nobody when the request carried no session", async () => {
    const { handler, enqueue, req } = setup(null);

    await handler.handleDocument(req);

    const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
    expect(asAsked(work)[0]?.requester).toBeNull();
  });
});
