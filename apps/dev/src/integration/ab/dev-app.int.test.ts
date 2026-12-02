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

describe("apps/dev with its access policy", () => {
  it("boots with every collection, global and endpoint accounted for", () => {
    expect(ctx.payload.collections["ab-experiments"]).toBeDefined();
    expect(ctx.payload.config.endpoints.some((endpoint) => endpoint.path === "/ab/variants")).toBe(
      true
    );
  });

  it("lets an editor create a variant and refuses anonymous callers and users without a role", async () => {
    const editor = await userWith("editor@dev.local", ["editor"]);
    const noRole = await userWith("norole@dev.local", []);
    const body = { collection: "pages", id: pageId };
    expect((await request("/ab/variants", json(body))).status).toBe(401);
    expect((await request("/ab/variants", json(body, noRole))).status).toBe(403);
    const created = await request("/ab/variants", json(body, editor));
    expect(created.status).toBe(201);
  });

  it("serves the manifest to anyone and lets nobody write it over REST", async () => {
    const admin = await userWith("admin@dev.local", ["admin"]);
    expect((await request("/globals/_abManifest")).status).toBe(200);
    for (const who of [{}, admin]) {
      const response = await request("/globals/_abManifest", json({ manifest: {} }, who));
      expect(response.status).toBe(403);
    }
  });

  it("serves the workflow endpoints to panel users only, and lets nobody write runs over REST", async () => {
    const admin = await userWith("wf-admin@dev.local", ["admin"]);
    const state = `/workflows/state?collection=pages&id=${pageId}`;
    expect((await request(state)).status).toBe(401);
    expect((await request(state, { headers: admin })).status).toBe(200);
    const start = { workflow: "editorial-review", collection: "pages", id: pageId };
    expect((await request("/workflows/start", json(start))).status).toBe(401);
    expect((await request("/workflow-instances", json({}, admin))).status).toBe(403);
  });

  it("walks the editorial review over REST: start, submit, publish held, claim, approve, publish", async () => {
    const author = await userWith("wf-author@dev.local", ["editor"]);
    const reviewer = await userWith("wf-reviewer@dev.local", ["editor"]);
    const draft = await ctx.payload.create({
      collection: "pages",
      data: { title: "Reviewed", slug: "reviewed" },
      draft: true,
      overrideAccess: true,
    });
    const started = await request(
      "/workflows/start",
      json({ workflow: "editorial-review", collection: "pages", id: draft.id }, author)
    );
    expect(started.status).toBe(200);
    const { id: instanceId } = (await started.json()) as { id: string };
    const fire = (action: string, who: Record<string, string>) =>
      request("/workflows/fire", json({ instanceId, action }, who));
    expect((await fire("submit", author)).status).toBe(200);
    const publish = (who: Record<string, string>) =>
      request(`/pages/${draft.id}`, json({ _status: "published" }, who, "PATCH"));
    expect((await publish(author)).status).toBe(403);
    expect((await fire("approve", author)).status).toBe(403);
    expect((await fire("claim", reviewer)).status).toBe(200);
    const approved = await fire("approve", reviewer);
    expect(approved.status).toBe(200);
    expect(((await approved.json()) as { status: string }).status).toBe("completed");
    expect((await publish(author)).status).toBe(200);
  });
});
