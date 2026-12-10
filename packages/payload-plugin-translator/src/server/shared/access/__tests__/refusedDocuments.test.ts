import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

vi.mock("../permission.js", () => ({ mayInitiate: vi.fn() }));
vi.mock("../refusedTargets.js", () => ({ refusedTargets: vi.fn() }));

const { mayInitiate } = await import("../permission.js");
const { refusedTargets } = await import("../refusedTargets.js");
const { refusedDocuments } = await import("../refusedDocuments.js");

const initiate = mayInitiate as unknown as ReturnType<typeof vi.fn>;
const bulk = refusedTargets as unknown as ReturnType<typeof vi.fn>;

const COLLECTION_HEADER = {
  document: { kind: "collection", collection: "header", id: "a" },
} as const;
const GLOBAL_HEADER = { document: { kind: "global", global: "header" } } as const;
const payload = {} as Payload;

describe("refusedDocuments — one ask per document, kept apart by kind", () => {
  beforeEach(() => vi.resetAllMocks());

  it("refuses the global header and not the collection header when only the global's rule refuses", async () => {
    bulk.mockResolvedValue(new Set<string>());
    initiate.mockResolvedValue(false);

    const isRefused = await refusedDocuments(payload, null, [COLLECTION_HEADER, GLOBAL_HEADER]);

    expect(isRefused(GLOBAL_HEADER)).toBe(true);
    expect(isRefused(COLLECTION_HEADER)).toBe(false);
  });

  it("refuses the collection header and not the global header when only the collection's rule refuses", async () => {
    bulk.mockResolvedValue(new Set(["a"]));
    initiate.mockResolvedValue(true);

    const isRefused = await refusedDocuments(payload, null, [COLLECTION_HEADER, GLOBAL_HEADER]);

    expect(isRefused(COLLECTION_HEADER)).toBe(true);
    expect(isRefused(GLOBAL_HEADER)).toBe(false);
  });

  it("asks the global's rule once for a global named twice, and the bulk read never for a global", async () => {
    bulk.mockResolvedValue(new Set<string>());
    initiate.mockResolvedValue(true);

    await refusedDocuments(payload, null, [GLOBAL_HEADER, GLOBAL_HEADER]);

    expect(initiate).toHaveBeenCalledTimes(1);
    expect(initiate).toHaveBeenCalledWith(
      expect.objectContaining({ document: GLOBAL_HEADER.document })
    );
    expect(bulk).not.toHaveBeenCalled();
  });
});
