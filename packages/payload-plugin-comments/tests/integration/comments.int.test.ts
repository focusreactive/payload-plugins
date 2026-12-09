import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  MAX_COMMENT_LENGTH,
  MAX_COMMENTS_PER_WINDOW,
  MAX_MENTION_EMAILS_PER_WINDOW,
  MAX_MENTIONS,
} from "../../src/constants";
import { type Booted, boot, call, createStaff, login, SERVER_URL } from "../support/fixture";
import { type Seed, seedTenants } from "../support/seed";

const { send } = vi.hoisted(() => ({
  send: vi.fn(async (_email: { to: string; subject: string; html: string; text: string }) => ({
    data: { id: "stub" },
    error: null,
  })),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

interface ClientComment {
  id: number;
  text: string;
  author: { id: number; name?: string | null } | null;
  resolvedBy?: { id: number; name?: string | null } | null;
  isResolved: boolean;
  isReadByCurrentUser?: boolean;
  mentions?: { user: unknown; displayNameSnapshot?: string | null }[];
}

let booted: Booted;
let seed: Seed;

const onPageA = (text: string, extra: Record<string, unknown> = {}) => ({
  collectionSlug: "pages",
  documentId: seed.pages.a,
  text,
  ...extra,
});

const stored = async (id: number) =>
  (await booted.payload.findByID({
    collection: "comments" as never,
    id,
    depth: 0,
    overrideAccess: true,
  })) as unknown as Record<string, unknown> & { mentions: Record<string, unknown>[] };

const create = async (body: unknown, headers: Record<string, string>) => {
  const response = await call(booted, "/create", body, headers);
  expect(response.status).toBe(201);
  return (await response.json()) as ClientComment;
};

const list = async (body: unknown, headers: Record<string, string>) => {
  const response = await call(booted, "/list", body, headers);
  expect(response.status).toBe(200);
  return (await response.json()) as ClientComment[];
};

const unreadCount = async (headers: Record<string, string>) =>
  ((await (await call(booted, "/unread-mentions-count", {}, headers)).json()) as { count: number })
    .count;

beforeAll(async () => {
  process.env.RESEND_API_KEY = "test-key-not-real";
  process.env.RESEND_FROM_EMAIL = "comments@test.local";
  booted = await boot();
  seed = await seedTenants(booted);
});

beforeEach(() => {
  send.mockClear();
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("the normal flow", () => {
  it("creates, lists, marks read and resolves a comment that mentions colleagues", async () => {
    const { editor, viewer, colleague } = seed.headers;
    const text = `Please check @(${seed.staff.viewer.id}) and @(${seed.staff.colleague.id})`;
    const comment = await create(onPageA(text), editor);
    expect(comment.author).toEqual({ id: seed.staff.editor.id, name: "Editor A" });
    expect(comment.mentions?.map((mention) => mention.displayNameSnapshot)).toEqual([
      "Viewer A",
      "<b>Colleague</b>",
    ]);
    expect(send.mock.calls.map(([email]) => email.to).sort()).toEqual([
      "colleague@test.local",
      "viewer@test.local",
    ]);

    expect(await unreadCount(viewer)).toBe(1);
    const [listed] = await list({ collectionSlug: "pages", documentId: seed.pages.a }, viewer);
    expect(listed).toMatchObject({ id: comment.id, isReadByCurrentUser: false });

    const marked = await call(booted, "/mark-read", { commentId: comment.id }, viewer);
    expect(await marked.json()).toEqual({ alreadyRead: false });
    expect(await unreadCount(viewer)).toBe(0);
    expect((await list({}, viewer)).find(({ id }) => id === comment.id)?.isReadByCurrentUser).toBe(
      true
    );
    expect(
      (await list({}, colleague)).find(({ id }) => id === comment.id)?.isReadByCurrentUser
    ).toBe(false);

    const resolved = await call(booted, "/resolve", { id: comment.id, resolved: true }, editor);
    expect(await resolved.json()).toMatchObject({
      isResolved: true,
      resolvedBy: { id: seed.staff.editor.id, name: "Editor A" },
    });
  });

  it("answers the capability lookup per user", async () => {
    const response = await booted.request("/comments-plugin/capabilities", {
      headers: seed.headers.viewer,
    });
    expect(await response.json()).toEqual({
      view: true,
      comment: false,
      resolve: false,
      moderate: false,
    });
  });

  it("lists mentionable users of the caller's tenant by name only", async () => {
    const response = await call(booted, "/mentionable-users", {}, seed.headers.editor);
    const users = (await response.json()) as Record<string, unknown>[];
    expect(users.map((user) => user.name).sort()).toEqual(
      ["<b>Colleague</b>", "Editor A", "No Role", "Suspended", "Viewer A"].sort()
    );
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual(["id", "name"]);
    }
  });
});

describe("server-controlled fields", () => {
  it("ignores author, tenant, resolution and mention snapshots sent by the client", async () => {
    const forged = onPageA(`hi @(${seed.staff.viewer.id})`, {
      author: seed.staff.colleague.id,
      tenant: seed.tenantB,
      isResolved: true,
      resolvedBy: seed.staff.colleague.id,
      resolvedAt: "2020-01-01T00:00:00.000Z",
      mentions: [{ user: seed.staff.outsider.id, displayNameSnapshot: "Forged" }],
    });
    const comment = await call(booted, "/create", forged, {
      ...seed.headers.editor,
      cookie: `payload-tenant=${seed.tenantB}`,
    });
    const doc = await stored(((await comment.json()) as ClientComment).id);
    expect(doc).toMatchObject({
      author: seed.staff.editor.id,
      tenant: seed.tenantA,
      isResolved: false,
      resolvedBy: null,
      resolvedAt: null,
    });
    expect(doc.mentions.map((mention) => mention.user)).toEqual([seed.staff.viewer.id]);
    expect(doc.mentions[0]?.displayNameSnapshot).toBe("Viewer A");
  });

  it("never stores or returns an email address, even for a user without a display name", async () => {
    const nameless = await createStaff(booted.payload, "users", {
      email: "nameless@test.local",
      roles: ["viewer"],
      tenants: [seed.tenantA],
    });
    const comment = await create(
      onPageA(`hi @(${seed.staff.viewer.id}) @(${nameless.id})`),
      seed.headers.editor
    );
    expect(comment.mentions).toHaveLength(2);
    expect(JSON.stringify(await stored(comment.id))).not.toContain("@test.local");
    const responses = [
      await call(booted, "/list", {}, seed.headers.editor),
      await call(booted, "/mentionable-users", {}, seed.headers.editor),
    ];
    for (const response of responses) {
      expect(await response.text()).not.toContain("@test.local");
    }
  });
});

describe("targets", () => {
  it("refuses a collection or global the plugin is not configured for", async () => {
    const { admin } = seed.headers;
    const cases = [
      { collectionSlug: "secrets", documentId: seed.secret, text: "x" },
      { globalSlug: "footer", text: "x" },
      { collectionSlug: "nope", documentId: 1, text: "x" },
      { collectionSlug: "comments", documentId: 1, text: "x" },
    ];
    for (const body of cases) {
      expect((await call(booted, "/create", body, admin)).status, JSON.stringify(body)).toBe(400);
      expect((await call(booted, "/list", body, admin)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("refuses a document that does not exist", async () => {
    const response = await call(
      booted,
      "/create",
      { ...onPageA("x"), documentId: 99_999 },
      seed.headers.admin
    );
    expect(response.status).toBe(404);
  });
});

describe("tenancy", () => {
  it("keeps a comment out of other tenants' lists", async () => {
    const comment = await create(
      { collectionSlug: "pages", documentId: seed.pages.b, text: "only B" },
      seed.headers.outsider
    );
    expect((await stored(comment.id)).tenant).toBe(seed.tenantB);
    expect((await list({}, seed.headers.editor)).map(({ id }) => id)).not.toContain(comment.id);
    expect((await list({}, seed.headers.admin)).map(({ id }) => id)).toContain(comment.id);
  });

  it("fails closed for a user without tenants and for targets without a tenant", async () => {
    expect(await list({}, seed.headers.homeless)).toEqual([]);
    const onGlobal = { globalSlug: "settings", text: "x" };
    expect((await call(booted, "/create", onGlobal, seed.headers.editor)).status).toBe(403);
    expect((await call(booted, "/create", onGlobal, seed.headers.admin)).status).toBe(201);
    expect(await list({ globalSlug: "settings" }, seed.headers.editor)).toEqual([]);
  });
});

describe("editing and deleting", () => {
  it("lets the author delete their own comment and refuses another commenter", async () => {
    const comment = await create(onPageA("mine"), seed.headers.editor);
    expect((await call(booted, "/delete", { id: comment.id }, seed.headers.colleague)).status).toBe(
      403
    );
    expect((await call(booted, "/delete", { id: comment.id }, seed.headers.editor)).status).toBe(
      200
    );
  });

  it("lets a moderator delete someone else's comment", async () => {
    const comment = await create(onPageA("to moderate"), seed.headers.editor);
    expect((await call(booted, "/delete", { id: comment.id }, seed.headers.admin)).status).toBe(
      200
    );
  });

  it("records read markers only for the caller and only for a comment that mentions them", async () => {
    const comment = await create(onPageA(`ping @(${seed.staff.viewer.id})`), seed.headers.editor);
    const notMentioned = await call(
      booted,
      "/mark-read",
      { commentId: comment.id },
      seed.headers.colleague
    );
    expect(notMentioned.status).toBe(400);
    await call(
      booted,
      "/mark-read",
      { commentId: comment.id, user: seed.staff.colleague.id },
      seed.headers.viewer
    );
    const rows = await booted.payload.find({
      collection: "comment-reads" as never,
      where: { comment: { equals: comment.id } },
      depth: 0,
      overrideAccess: true,
    });
    expect(rows.docs.map((row) => (row as unknown as { user: number }).user)).toEqual([
      seed.staff.viewer.id,
    ]);
  });
});

describe("mention emails", () => {
  it("escapes the comment and the names, and links to the document from the server config", async () => {
    await create(
      onPageA(`<img src=x onerror=alert(1)> @(${seed.staff.colleague.id})`, {
        fieldPath: "title",
      }),
      seed.headers.editor
    );
    expect(send).toHaveBeenCalledTimes(1);
    const [email] = send.mock.calls[0] ?? [];
    expect(email?.html).not.toContain("<img");
    expect(email?.html).not.toContain("<b>Colleague</b>");
    expect(email?.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(email?.html).toContain(`${SERVER_URL}/admin/collections/pages/${seed.pages.a}`);
  });

  it("only mails mentionable users of the comment's tenant, once each", async () => {
    const { viewer, outsider, admin } = seed.staff;
    const text = `@(${viewer.id}) @(${viewer.id}) @(${outsider.id}) @(${admin.id}) @(99999)`;
    const comment = await create(onPageA(text), seed.headers.editor);
    expect(send.mock.calls.map(([email]) => email.to)).toEqual(["viewer@test.local"]);
    expect((await stored(comment.id)).mentions.map((mention) => mention.user)).toEqual([viewer.id]);
  });

  it("mails only the mentioned users who can read the document", async () => {
    const { viewer, noRole } = seed.staff;
    const text = `@(${viewer.id}) @(${noRole.id})`;
    const comment = await create(
      { collectionSlug: "pages", documentId: seed.pages.hidden, text },
      seed.headers.admin
    );
    expect(send).not.toHaveBeenCalled();
    expect((await stored(comment.id)).mentions).toHaveLength(2);
  });

  it(`refuses more than ${MAX_MENTIONS} mentions`, async () => {
    const text = Array.from({ length: MAX_MENTIONS + 1 }, (_, index) => `@(${index + 1})`).join(
      " "
    );
    expect((await call(booted, "/create", onPageA(text), seed.headers.editor)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("input limits", () => {
  it("refuses empty or oversized text and malformed field paths", async () => {
    const { editor } = seed.headers;
    expect((await call(booted, "/create", onPageA("   "), editor)).status).toBe(400);
    expect(
      (await call(booted, "/create", onPageA("x".repeat(MAX_COMMENT_LENGTH + 1)), editor)).status
    ).toBe(400);
    expect(
      (await call(booted, "/create", onPageA("x", { fieldPath: "a..b" }), editor)).status
    ).toBe(400);
    expect((await call(booted, "/create", onPageA("x", { locale: "xx" }), editor)).status).toBe(
      400
    );
  });
});

describe("cascades", () => {
  it("removes a deleted document's comments and their read markers", async () => {
    const page = await booted.payload.create({
      collection: "pages" as never,
      data: { title: "Doomed", tenant: seed.tenantA } as never,
      overrideAccess: true,
    });
    const comment = await create(
      { collectionSlug: "pages", documentId: page.id, text: `@(${seed.staff.viewer.id})` },
      seed.headers.editor
    );
    await call(booted, "/mark-read", { commentId: comment.id }, seed.headers.viewer);
    const kept = await create(onPageA(`@(${seed.staff.viewer.id})`), seed.headers.editor);
    await call(booted, "/mark-read", { commentId: kept.id }, seed.headers.viewer);
    await booted.payload.delete({
      collection: "pages" as never,
      id: page.id,
      overrideAccess: true,
    });
    const left = async (collection: string, where: Record<string, unknown>) =>
      (
        await booted.payload.count({
          collection: collection as never,
          where: where as never,
          overrideAccess: true,
        })
      ).totalDocs;
    expect(await left("comments", { id: { equals: comment.id } })).toBe(0);
    expect(await left("comment-reads", { comment: { equals: comment.id } })).toBe(0);
    expect(await left("comments", { id: { equals: kept.id } })).toBe(1);
    expect(await left("comment-reads", { comment: { equals: kept.id } })).toBe(1);
  });

  it("removes a deleted user's read markers", async () => {
    const comment = await create(onPageA(`@(${seed.staff.noRole.id})`), seed.headers.editor);
    await booted.payload.create({
      collection: "comment-reads" as never,
      data: {
        comment: comment.id,
        user: seed.staff.noRole.id,
        readAt: new Date().toISOString(),
      } as never,
      overrideAccess: true,
    });
    await booted.payload.delete({
      collection: "users" as never,
      id: seed.staff.noRole.id,
      overrideAccess: true,
    });
    const { totalDocs } = await booted.payload.count({
      collection: "comment-reads" as never,
      where: { user: { equals: seed.staff.noRole.id } },
      overrideAccess: true,
    });
    expect(totalDocs).toBe(0);
  });
});

describe("rate limits", () => {
  const commenter = async (email: string) => {
    await createStaff(booted.payload, "users", {
      email,
      name: email,
      roles: ["editor"],
      tenants: [seed.tenantA],
    });
    return await login(booted, "users", email);
  };

  it("refuses a user's comments past the per-window limit and leaves other users alone", async () => {
    const limited = await commenter("limited@test.local");
    for (let index = 0; index < MAX_COMMENTS_PER_WINDOW; index += 1) {
      await create(onPageA(`note ${index}`), limited);
    }
    expect((await call(booted, "/create", onPageA("one too many"), limited)).status).toBe(429);
    await create(onPageA("still fine"), seed.headers.admin);
  });

  it("stops mailing for a user past the per-window mention email limit and still stores the comment", async () => {
    const mailer = await commenter("mailer@test.local");
    const recipients = [seed.staff.viewer];
    for (let index = 0; index < 5; index += 1) {
      recipients.push(
        await createStaff(booted.payload, "users", {
          email: `recipient${index}@test.local`,
          name: `Recipient ${index}`,
          roles: ["viewer"],
          tenants: [seed.tenantA],
        })
      );
    }
    const text = recipients.map(({ id }) => `@(${id})`).join(" ");
    send.mockClear();
    const rounds = Math.ceil(MAX_MENTION_EMAILS_PER_WINDOW / recipients.length) + 1;
    for (let index = 0; index < rounds; index += 1) {
      const comment = await create(onPageA(`${text} ${index}`), mailer);
      expect((await stored(comment.id)).mentions).toHaveLength(recipients.length);
    }
    expect(send).toHaveBeenCalledTimes(MAX_MENTION_EMAILS_PER_WINDOW);
  });
});
