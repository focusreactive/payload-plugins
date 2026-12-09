import { caller } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";
import { createServerResolveDocs } from "../../../src/server/generate/serverResolveDocs";

const USER = { id: 1, collection: "users" };

function fakeRequest(docsByCollection: Record<string, Array<Record<string, unknown>>>) {
  const find = vi.fn(async ({ collection }: { collection: string }) => ({
    docs: docsByCollection[collection] ?? [],
  }));
  return { find, req: { user: USER, payload: { find } } as unknown as PayloadRequest };
}

describe("createServerResolveDocs", () => {
  it("resolves docs by collection and id with the caller's rights", async () => {
    const { find, req } = fakeRequest({ media: [{ id: 1, url: "/a.jpg" }] });
    const store = await createServerResolveDocs(
      caller(req),
      undefined
    )([{ collection: "media", ids: [1] }]);
    expect(store.get("media", 1)).toMatchObject({ url: "/a.jpg" });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "media", overrideAccess: false, user: USER, req })
    );
  });

  it("returns undefined for missing ids and skips empty queries", async () => {
    const { find, req } = fakeRequest({});
    const store = await createServerResolveDocs(
      caller(req),
      "en"
    )([{ collection: "media", ids: [] }]);
    expect(store.get("media", 99)).toBeUndefined();
    expect(find).not.toHaveBeenCalled();
  });
});
