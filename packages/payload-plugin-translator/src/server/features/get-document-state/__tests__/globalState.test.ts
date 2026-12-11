import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { sourceFingerprinter } from "../../../../core/domain/content-projection/sourceFingerprinter.js";
import type { FieldLike } from "../../../../core/kernel/field-traversal/index.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { storeDouble } from "../../../modules/runs/__tests__/fixtures/runRecordStore.js";
import { translationLanguages } from "../../_lib/index.js";
import { GetDocumentStateHandler } from "../handler.js";

vi.mock("../../../shared/access/refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const fields: FieldLike[] = [{ name: "tagline", type: "text", localized: true }];
const schemaMap = new Map<string, FieldLike[]>([["global:pages", fields]]);
const fingerprintOf = sourceFingerprinter(schemaMap as never, translationLanguages());

type Reads = { findGlobal?: unknown; findByID?: unknown };

const requestFor = (reads: Reads, slug = "pages"): PayloadRequest => {
  const payload = {
    collections: {},
    globals: { config: [{ slug: "pages", fields: [{ name: "tagline", type: "text" }] }] },
    config: {
      localization: { defaultLocale: "en", locales: ["en", "de"] },
      collections: [{ slug: "pages", fields: [{ name: "title", type: "text" }] }],
      globals: [{ slug: "pages", fields: [{ name: "tagline", type: "text" }] }],
      blocks: [],
    },
    logger: { warn: vi.fn() },
    findGlobal: vi.fn(async () => reads.findGlobal),
    findByID: vi.fn(async () => reads.findByID),
    find: vi.fn(async () => ({ docs: [] })),
  };
  return { payload, user: null, routeParams: { global_slug: slug } } as unknown as PayloadRequest;
};

const handler = (globals = ["pages"]) => {
  return new GetDocumentStateHandler(
    {
      managed: { collections: new Set(["pages"]), globals: new Set(globals) },
      schemaMap: schemaMap as never,
      fingerprintOf,
      holdsText: () => true,
      mayManageJobs: async () => false,
      failedWindowMs: 1000,
    },
    () => storeDouble()
  );
};

const stateOf = async (reads: Reads, slug?: string) => {
  const response = await handler().handleGlobal(requestFor(reads, slug));
  return {
    status: response.status,
    body: (await response.json()) as { data: DocumentTranslationState },
  };
};

describe("the state of a global", () => {
  it("is read from the global, and a collection of the same slug is not asked", async () => {
    const request = requestFor({ findGlobal: { tagline: "Hello" }, findByID: { id: "1" } });
    const response = await handler().handleGlobal(request);

    expect(response.status).toBe(200);
    expect(request.payload.findGlobal).toHaveBeenCalled();
    expect(request.payload.findByID).not.toHaveBeenCalled();
  });

  it("answers for a global that was never saved when the read rule gives back an empty document", async () => {
    const { status, body } = await stateOf({ findGlobal: {} });

    expect(status).toBe(200);
    expect(body.data.locales.map((one) => one.locale)).toEqual(["de"]);
  });

  it("answers 404 when the read gives nothing, as it does under a read rule that answers a query", async () => {
    const { status } = await stateOf({ findGlobal: null });

    expect(status).toBe(404);
  });

  it("answers 404 for a global the project did not list, without reading it", async () => {
    const request = requestFor({ findGlobal: { tagline: "x" } }, "secret");
    const response = await handler().handleGlobal(request);

    expect(response.status).toBe(404);
    expect(request.payload.findGlobal).not.toHaveBeenCalled();
  });

  it("answers 400 for a route carrying a collection's params as well", async () => {
    const request = requestFor({ findGlobal: {} });
    (request as { routeParams: Record<string, string> }).routeParams = {
      global_slug: "pages",
      collection_id: "1",
    };

    expect((await handler().handleGlobal(request)).status).toBe(400);
  });
});
