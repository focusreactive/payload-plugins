import { handleEndpoints, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload } from "../audit-log/bootAuditPayload";

const PASSWORD = "dev-app-password-1";

let ctx: { payload: Payload; cleanup: () => Promise<void> };
let pageId: number | string;

const request = (path: string, init?: RequestInit) =>
  handleEndpoints({
    config: ctx.payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });

const json = (body: unknown, headers: Record<string, string> = {}, method = "POST") => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const userWith = async (email: string, roles: ("admin" | "editor")[]) => {
  await ctx.payload.create({
    collection: "users",
    data: { email, password: PASSWORD, roles },
    overrideAccess: true,
  });
  const response = await request("/users/login", json({ email, password: PASSWORD }));
  const { token } = (await response.json()) as { token: string };
  return { authorization: `JWT ${token}` };
};

beforeAll(async () => {
  ctx = await bootDevAppPayload();
  const page = await ctx.payload.create({
    collection: "pages",
    data: { title: "About", slug: "about", _status: "published" },
    overrideAccess: true,
  });
  pageId = page.id;
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("apps/dev comments with its access policy", () => {
  it("lets an editor comment and refuses anonymous callers and users without a role", async () => {
    const editor = await userWith("comments-editor@dev.local", ["editor"]);
    const noRole = await userWith("comments-norole@dev.local", []);
    const body = { collectionSlug: "pages", documentId: pageId, text: "Looks good" };
    expect((await request("/comments-plugin/create", json(body))).status).toBe(401);
    expect((await request("/comments-plugin/create", json(body, noRole))).status).toBe(403);
    expect((await request("/comments-plugin/create", json(body, editor))).status).toBe(201);
    const list = await request(
      "/comments-plugin/list",
      json({ collectionSlug: "pages", documentId: pageId }, editor)
    );
    expect(((await list.json()) as { text: string }[]).map(({ text }) => text)).toEqual([
      "Looks good",
    ]);
  });

  it("keeps the comments collections closed over REST", async () => {
    const admin = await userWith("comments-admin@dev.local", ["admin"]);
    expect((await request("/comments", { headers: admin })).status).toBe(403);
    expect((await request("/comments", json({ text: "forged" }, admin))).status).toBe(403);
    expect((await request("/comment-reads", { headers: admin })).status).toBe(403);
  });
});
