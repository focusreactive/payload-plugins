import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { requireReadableDocument } from "../requireReadableDocument.js";

const reqOf = (find: ReturnType<typeof vi.fn>, findGlobal = vi.fn()) => {
  return {
    payload: { findByID: find, findGlobal, collections: {}, globals: { config: [] } },
    user: { id: 7 },
  } as unknown as PayloadRequest;
};

describe("requireReadableDocument", () => {
  it("answers the document with the address it was asked for", async () => {
    const find = vi.fn().mockResolvedValue({ id: "1", title: "Hello" });
    const address = { kind: "collection", collection: "posts", id: "1" } as const;

    const found = await requireReadableDocument({
      req: reqOf(find),
      document: address,
      sourceLocale: "en",
    });

    expect(found.readable).toBe(true);
    if (!found.readable) return;
    expect(found.document.address).toEqual(address);
    expect(found.document.content).toEqual({ id: "1", title: "Hello" });
  });

  it("answers not-found when the caller cannot read the document", async () => {
    const find = vi.fn().mockResolvedValue(null);

    const found = await requireReadableDocument({
      req: reqOf(find),
      document: { kind: "collection", collection: "posts", id: "1" },
      sourceLocale: "en",
    });

    expect(found.readable).toBe(false);
    if (found.readable) return;
    expect(found.refusal.status).toBe(404);
  });
});
