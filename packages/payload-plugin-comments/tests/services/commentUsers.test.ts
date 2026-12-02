import type { Payload, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";
import { baseCollection } from "../../src/collection";
import { baseReadsCollection } from "../../src/collection/commentReads";
import { COMMENTS_ENDPOINT_PATHS } from "../../src/constants";
import { commentsEndpoints } from "../../src/endpoints";
import { commentsPlugin } from "../../src/plugin";
import { createComment } from "../../src/services/createComment";
import { deleteComment } from "../../src/services/deleteComment";
import { fetchMentionableUsers } from "../../src/services/fetchMentionableUsers";
import { findAllComments } from "../../src/services/findAllComments";
import { resolveComment } from "../../src/services/resolveComment";
import type { ServiceContext } from "../../src/types";

const ADMIN = { id: 1, collection: "users" };
const API_KEY_USER = { id: 1, collection: "payload-mcp-api-keys" };

// Full user records as the database would hold them. Only id + name may leave the server.
const USERS = [
  { id: 1, name: "Ada", email: "ada@example.com", role: "admin", apiKey: "secret-1" },
  { id: 2, name: "Bob", email: "bob@example.com", role: "editor", apiKey: "secret-2" },
  { id: 3, name: null, email: "eve@example.com", role: "editor", apiKey: "secret-3" },
];

const FORBIDDEN = ["email", "role", "apiKey", "@example.com", "secret-", "editor"];

function expectNoPrivateUserData(value: unknown) {
  const json = JSON.stringify(value);
  for (const needle of FORBIDDEN) expect(json).not.toContain(needle);
}

const STORED_COMMENT = {
  id: 10,
  text: "Hi @(2)",
  collectionSlug: "pages",
  documentId: 5,
  author: 1,
  resolvedBy: 3,
  isResolved: true,
  mentions: [
    { id: "m1", user: 2, userIdSnapshot: 2, displayNameSnapshot: "Bob" },
    { id: "m2", user: null, userIdSnapshot: 99, displayNameSnapshot: "Gone" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const DELETED_AUTHOR_COMMENT = { ...STORED_COMMENT, id: 11, author: null, resolvedBy: null };

function makePayload(customConfig: Record<string, unknown> = {}) {
  const find = vi.fn(async (args: { collection: string }) => {
    if (args.collection === "comments") return { docs: [STORED_COMMENT, DELETED_AUTHOR_COMMENT] };
    if (args.collection === "comment-reads") return { docs: [{ comment: 10 }] };
    // Simulates a database that ignores `select` and returns full records.
    if (args.collection === "users") return { docs: USERS };
    throw new Error(`unexpected collection ${args.collection}`);
  });

  return {
    config: {
      admin: { user: "users", custom: { commentsPlugin: { ...customConfig } } },
    },
    find,
    // Payload would populate relations by default; the plugin asks for depth 0.
    create: vi.fn(async () => ({ ...STORED_COMMENT, author: USERS[0], resolvedBy: null })),
    update: vi.fn(async () => ({ ...STORED_COMMENT, resolvedBy: USERS[0] })),
    delete: vi.fn(async () => ({ ...STORED_COMMENT, author: USERS[0] })),
    logger: { error: vi.fn() },
  } as unknown as Payload & {
    find: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
}

function ctx(payload: Payload): ServiceContext {
  return { payload, user: ADMIN as never, headers: new Headers() };
}

function userLookups(payload: ReturnType<typeof makePayload>) {
  return payload.find.mock.calls
    .map(([args]) => args)
    .filter((args: { collection: string }) => args.collection === "users");
}

describe("comment list", () => {
  it("sends users as { id, name } only", async () => {
    const payload = makePayload();

    const res = await findAllComments(ctx(payload), {});

    expect(res.success).toBe(true);
    if (!res.success) return;

    const [comment, deleted] = res.data;
    expect(comment.author).toEqual({ id: 1, name: "Ada" });
    expect(comment.resolvedBy).toEqual({ id: 3, name: null });
    expect(comment.mentions).toEqual([
      { id: "m1", user: { id: 2, name: "Bob" }, userIdSnapshot: 2, displayNameSnapshot: "Bob" },
      { id: "m2", user: null, userIdSnapshot: 99, displayNameSnapshot: "Gone" },
    ]);
    expect(comment.isReadByCurrentUser).toBe(true);

    // Deleted users stay null so the UI shows "Deleted user" / mention snapshots.
    expect(deleted.author).toBeNull();
    expect(deleted.resolvedBy).toBeNull();
    expect(deleted.isReadByCurrentUser).toBe(false);

    expectNoPrivateUserData(res);
  });

  it("reads comments at depth 0 and looks up only the name field, in one query", async () => {
    const payload = makePayload();

    await findAllComments(ctx(payload), {});

    const commentsQuery = payload.find.mock.calls[0][0];
    expect(commentsQuery).toMatchObject({ collection: "comments", depth: 0 });

    const lookups = userLookups(payload);
    expect(lookups).toHaveLength(1);
    expect(lookups[0].select).toEqual({ name: true });
    expect(lookups[0].where).toEqual({ id: { in: [1, 3, 2] } });
  });

  it("uses the configured usernameFieldPath, including dot paths", async () => {
    const payload = makePayload({ usernameFieldPath: "profile.displayName" });
    payload.find.mockImplementation(async (args: { collection: string }) => {
      if (args.collection === "comments") return { docs: [STORED_COMMENT] };
      if (args.collection === "comment-reads") return { docs: [] };
      return {
        docs: [{ id: 1, email: "ada@example.com", profile: { displayName: "Ada L." } }],
      };
    });

    const res = await findAllComments(ctx(payload), {});

    expect(userLookups(payload)[0].select).toEqual({ profile: { displayName: true } });
    expect(res.success && res.data[0].author).toEqual({
      id: 1,
      profile: { displayName: "Ada L." },
    });
    // Users not found keep their id, like an unpopulated relation.
    expect(res.success && res.data[0].resolvedBy).toBe(3);
    expectNoPrivateUserData(res);
  });

  it("never uses the email as display name, even when configured as the name field", async () => {
    const payload = makePayload({ usernameFieldPath: "email" });

    const res = await findAllComments(ctx(payload), {});

    expect(res.success && res.data[0].author).toEqual({ id: 1, email: null });
    expect(JSON.stringify(res)).not.toContain("@example.com");
  });
});

describe("create and resolve responses", () => {
  it("createComment returns the same user shape as the list", async () => {
    const payload = makePayload();

    const res = await createComment(ctx(payload), {
      collectionSlug: "pages",
      documentId: 5,
      text: "Hi",
    });

    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ depth: 0, overrideAccess: false, user: ADMIN })
    );
    expect(res.success && res.data.author).toEqual({ id: 1, name: "Ada" });
    expect(res.success && res.data.mentions?.[0].user).toEqual({ id: 2, name: "Bob" });
    expectNoPrivateUserData(res);
  });

  it("resolveComment returns the same user shape as the list", async () => {
    const payload = makePayload();

    const res = await resolveComment(ctx(payload), { id: 10, resolved: true });

    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ depth: 0, overrideAccess: false, user: ADMIN })
    );
    expect(res.success && res.data.resolvedBy).toEqual({ id: 1, name: "Ada" });
    expect(res.success && res.data.author).toEqual({ id: 1, name: "Ada" });
    expectNoPrivateUserData(res);
  });
});

describe("delete response", () => {
  it("returns only the deleted comment's id", async () => {
    const payload = makePayload();

    const res = await deleteComment(ctx(payload), { id: 10 });

    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ id: 10, depth: 0, overrideAccess: false, user: ADMIN })
    );
    expect(res).toEqual({ success: true, data: { id: 10 } });
    expectNoPrivateUserData(res);
  });
});

describe("mentionable users", () => {
  it("queries the admin user collection for the name field only", async () => {
    const payload = makePayload();

    const res = await fetchMentionableUsers(ctx(payload));

    expect(payload.find.mock.calls[0][0]).toMatchObject({
      collection: "users",
      select: { name: true },
    });
    expect(res).toEqual({
      success: true,
      data: [
        { id: 1, name: "Ada" },
        { id: 2, name: "Bob" },
        { id: 3, name: "Unknown user" },
      ],
    });
    expectNoPrivateUserData(res);
  });
});

describe("users of other auth collections", () => {
  it.each(Object.values(COMMENTS_ENDPOINT_PATHS))(
    "%s answers 403 to an MCP API key user without reading anything",
    async (path) => {
      const payload = makePayload();
      const endpoint = commentsEndpoints.find((e) => e.path === path)!;
      const req = {
        user: API_KEY_USER,
        payload,
        headers: new Headers(),
        json: async () => ({ comments: [{ collectionSlug: "users", documentId: 1 }] }),
      } as unknown as PayloadRequest;

      const res = await endpoint.handler(req);

      expect(res.status).toBe(403);
      expect(payload.find).not.toHaveBeenCalled();
      expect(payload.create).not.toHaveBeenCalled();
      expect(payload.update).not.toHaveBeenCalled();
      expect(payload.delete).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["comments", baseCollection()],
    ["comment-reads", baseReadsCollection()],
  ])("%s collection access allows only admin-collection users", (_slug, collection) => {
    const payload = makePayload();
    const access = collection.access!;

    for (const operation of ["create", "read", "update", "delete"] as const) {
      const check = access[operation] as (args: unknown) => boolean;
      const args = (user: unknown) => ({ req: { payload, user } });

      expect(check(args(ADMIN))).toBe(true);
      expect(check(args(API_KEY_USER))).toBe(false);
      expect(check(args({ id: 1, collection: "customers" }))).toBe(false);
      expect(check(args(null))).toBe(false);
    }
  });
});

describe("plugin config", () => {
  it("stores title fields only for collections that configure one", async () => {
    const config = await commentsPlugin({
      collections: [
        { slug: "pages", titleField: "title" },
        { slug: "posts" },
        { slug: "media", titleField: "id" },
      ],
    })({
      collections: [
        { slug: "pages", fields: [] },
        { slug: "posts", fields: [] },
        { slug: "media", fields: [] },
        { slug: "users", fields: [] },
      ],
    } as never);

    const custom = config.admin?.custom as Record<string, Record<string, unknown>> | undefined;
    const stored = custom?.commentsPlugin;
    expect(stored?.documentTitleFields).toEqual({ pages: "title" });
  });
});
