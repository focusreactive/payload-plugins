import type { Payload, TypedUser } from "payload";
import { describe, expect, it, vi } from "vitest";
import { getDocumentTitles } from "../../src/services/getDocumentTitles";
import type { Comment } from "../../src/types";

const USER = { id: 7, collection: "users" } as unknown as TypedUser;

function makePayload(find = vi.fn().mockResolvedValue({ docs: [{ id: 1, title: "Hello" }] })) {
  const payload = {
    config: { admin: { custom: { commentsPlugin: { documentTitleFields: { posts: "title" } } } } },
    find,
  } as unknown as Payload;

  return { payload, find };
}

const comment = (collectionSlug: string, documentId: number) =>
  ({ collectionSlug, documentId }) as unknown as Comment;

describe("getDocumentTitles", () => {
  it("reads the configured title field with the caller's access", async () => {
    const { payload, find } = makePayload();

    const res = await getDocumentTitles(
      { payload, user: USER, headers: new Headers() },
      { comments: [comment("posts", 1)] }
    );

    expect(res).toEqual({ success: true, data: { posts: { "1": "Hello" } } });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "posts",
        select: { title: true },
        user: USER,
        overrideAccess: false,
      })
    );
  });

  it("ignores a title field sent by the caller", async () => {
    const { payload, find } = makePayload();

    await getDocumentTitles({ payload, user: USER, headers: new Headers() }, {
      comments: [comment("posts", 1)],
      documentTitleFields: { posts: "secret" },
    } as Parameters<typeof getDocumentTitles>[1]);

    expect(find).toHaveBeenCalledWith(expect.objectContaining({ select: { title: true } }));
  });

  it("does not read collections without comments enabled", async () => {
    const { payload, find } = makePayload();

    const res = await getDocumentTitles(
      { payload, user: USER, headers: new Headers() },
      { comments: [comment("users", 3), comment("payload-mcp-api-keys", 4)] }
    );

    expect(find).not.toHaveBeenCalled();
    expect(res).toEqual({
      success: true,
      data: { users: { "3": "3" }, "payload-mcp-api-keys": { "4": "4" } },
    });
  });
});
