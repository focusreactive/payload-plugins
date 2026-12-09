import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

let ctx: TestPayload;
let docId: string;

const asked: string[] = [];
const byUser =
  (name: string, answers: Record<string, boolean | "throws">) =>
  ({ req }: { req: { user?: { id?: string | number } | null } }) => {
    asked.push(`${name}:${String(req.user?.id)}`);
    const answer = answers[String(req.user?.id)];
    if (answer === "throws") throw new Error("the gate failed");
    return answer ?? false;
  };

const caller = (id: string) => ({ id, collection: "users", _strategy: "local-jwt" });

beforeAll(async () => {
  ctx = await bootTestPayload({
    access: { translate: byUser("translate", { staff: true, editor: true, flaky: true }) },
    documentAccess: {
      translateInBulk: byUser("translateInBulk", { editor: true, flaky: "throws" }),
      publish: () => true,
      manageJobs: () => true,
    },
    components: [],
  });
  const created = await ctx.payload.create({
    collection: "docs" as "pages",
    locale: "en",
    data: { title: "Hello" } as never,
  });
  docId = String(created.id);
});

afterAll(async () => {
  await ctx?.cleanup();
});

const enqueueList = (id: string) =>
  callEndpoint(ctx.payload, "post", "/translator/enqueue-list", {
    user: caller(id),
    body: { target_lng: ["de"], collection_slug: "docs", collection_id: [docId] },
  });

const listState = (id: string) =>
  callEndpoint(ctx.payload, "get", "/translator/list-state/:collection_slug", {
    user: caller(id),
    routeParams: { collection_slug: "docs" },
    query: `ids=${docId}`,
  });

describe("the rights of the document translation are answered where it is listed", () => {
  it("refuses enqueue-list for a user the module's translateInBulk refuses, and reads state for them", async () => {
    asked.length = 0;

    const bulk = await enqueueList("staff");
    const read = await listState("staff");

    expect(bulk.status).toBe(403);
    expect(read.status).toBe(200);
    expect(asked).toEqual(["translateInBulk:staff", "translate:staff"]);
  });

  it("admits a user every gate admits, to both", async () => {
    const bulk = await enqueueList("editor");
    const read = await listState("editor");

    expect(bulk.status).not.toBe(403);
    expect(read.status).toBe(200);
  });

  it("refuses when the module's gate throws", async () => {
    const bulk = await enqueueList("flaky");

    expect(bulk.status).toBeGreaterThanOrEqual(403);
    expect(bulk.status).not.toBe(200);
  });
});
