import type { CollectionSlug, Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootDevAppPayload, createUser } from "../audit-log/bootAuditPayload";
import { callEndpoint } from "./callEndpoint";

const MCP_KEYS = "payload-mcp-api-keys";
const COLLECTION_STATUS = "/translator/collection/:collection_slug";
const routeParams = { collection_slug: "pages" };

let ctx: { payload: Payload; cleanup: () => Promise<void> };
beforeAll(async () => {
  ctx = await bootDevAppPayload();
});
afterAll(async () => {
  await ctx?.cleanup();
});

describe("apps/dev translator access", () => {
  it("lets a user of the admin user collection through", async () => {
    const user = await createUser(ctx.payload, "translator-caller@test.dev");

    const res = await callEndpoint(ctx.payload, "get", COLLECTION_STATUS, {
      routeParams,
      user: { ...user, collection: "users" },
    });

    expect(res.status).toBe(200);
  });

  it("refuses a signed-in caller of another auth collection", async () => {
    const owner = await createUser(ctx.payload, "mcp-key-owner@test.dev");
    const key = await ctx.payload.create({
      collection: MCP_KEYS as CollectionSlug,
      data: { user: owner.id, label: "translator" } as never,
    });

    const res = await callEndpoint(ctx.payload, "get", COLLECTION_STATUS, {
      routeParams,
      user: { ...key, collection: MCP_KEYS },
    });

    expect(res.status).toBe(403);
  });
});
