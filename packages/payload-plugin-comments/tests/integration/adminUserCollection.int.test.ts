import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DEFAULT_COLLECTION_SLUG } from "../../src/constants";

import {
  type Booted,
  boot,
  call,
  createStaff,
  editorsFixture,
  login,
  PASSWORD,
} from "../support/fixture";

const { send, afterChange, beforeDelete } = vi.hoisted(() => ({
  send: vi.fn(async (_email: { to: string }) => ({ data: { id: "stub" }, error: null })),
  afterChange: vi.fn(),
  beforeDelete: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

let booted: Booted;
let pageId: number;
let ids: { lead: number; second: number };
let headers: { lead: Record<string, string>; member: Record<string, string> };

beforeAll(async () => {
  process.env.RESEND_API_KEY = "test-key-not-real";
  process.env.RESEND_FROM_EMAIL = "comments@test.local";
  booted = await boot(
    editorsFixture({
      fields: [{ name: "note", type: "text" }],
      hooks: { afterChange: [afterChange], beforeDelete: [beforeDelete] },
      admin: { group: "Review" },
    })
  );
  const { payload } = booted;
  const lead = await createStaff(payload, "editors", {
    email: "lead@test.local",
    displayName: "Lead Editor",
    roles: ["admin"],
  });
  const second = await createStaff(payload, "editors", {
    email: "second@test.local",
    displayName: "Second Editor",
    roles: ["editor"],
  });
  for (const email of ["member-1@test.local", "member-2@test.local"]) {
    await payload.create({
      collection: "users" as never,
      data: { email, password: PASSWORD, displayName: "Site Member" } as never,
      overrideAccess: true,
    });
  }
  pageId = (
    await payload.create({
      collection: "pages" as never,
      data: { title: "Home" } as never,
      overrideAccess: true,
    })
  ).id as number;
  ids = { lead: lead.id, second: second.id };
  headers = {
    lead: await login(booted, "editors", "lead@test.local"),
    member: await login(booted, "users", "member-1@test.local"),
  };
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("a project whose admin user collection is not users", () => {
  it("resolves authors and mentions in the admin user collection", async () => {
    const response = await call(
      booted,
      "/create",
      { collectionSlug: "pages", documentId: pageId, text: `@(${ids.second}) see this` },
      headers.lead
    );
    expect(response.status).toBe(201);
    const comment = (await response.json()) as {
      author: { displayName: string };
      mentions: { displayNameSnapshot: string }[];
    };
    expect(comment.author.displayName).toBe("Lead Editor");
    expect(comment.mentions.map((mention) => mention.displayNameSnapshot)).toEqual([
      "Second Editor",
    ]);
    expect(send.mock.calls.map(([email]) => email.to)).toEqual(["second@test.local"]);
  });

  it("lists mentionable users from the admin user collection only", async () => {
    const response = await call(booted, "/mentionable-users", {}, headers.lead);
    const names = ((await response.json()) as { displayName: string }[])
      .map(({ displayName }) => displayName)
      .sort();
    expect(names).toEqual(["Lead Editor", "Second Editor"]);
  });

  it("refuses members of the users collection", async () => {
    expect((await call(booted, "/list", {}, headers.member)).status).toBe(403);
  });
});

describe("project overrides of the comments collection", () => {
  it("keep the plugin's fields and hooks and add the project's", async () => {
    const collection = booted.payload.collections[DEFAULT_COLLECTION_SLUG as never]?.config;
    const names = collection?.fields.flatMap((field) => ("name" in field ? [field.name] : []));
    expect(names).toEqual(expect.arrayContaining(["text", "author", "note"]));
    expect(collection?.admin.group).toBe("Review");
    afterChange.mockClear();
    const response = await call(
      booted,
      "/create",
      { collectionSlug: "pages", documentId: pageId, text: `@(${ids.second})` },
      headers.lead
    );
    const { id } = (await response.json()) as { id: number };
    expect(afterChange).toHaveBeenCalledTimes(1);
    await booted.payload.create({
      collection: "comment-reads" as never,
      data: { comment: id, user: ids.second, readAt: new Date().toISOString() } as never,
      overrideAccess: true,
    });
    await call(booted, "/delete", { id }, headers.lead);
    expect(beforeDelete).toHaveBeenCalledTimes(1);
    const { totalDocs } = await booted.payload.count({
      collection: "comment-reads" as never,
      where: { comment: { equals: id } },
      overrideAccess: true,
    });
    expect(totalDocs).toBe(0);
  });

  it("do not open the collection's REST access", async () => {
    expect((await booted.request("/comments", { headers: headers.lead })).status).toBe(403);
  });
});
