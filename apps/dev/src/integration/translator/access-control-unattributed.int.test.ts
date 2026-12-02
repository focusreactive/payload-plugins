import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

// Its own file: `getPayload` caches per process, so a second boot in one spec returns the first.

let ctx: TestPayload;

describe("a save that carried no identity", () => {
  beforeAll(async () => {
    ctx = await bootTestPayload({
      autoTranslate: { targets: ["de"] },
    });
  });
  afterAll(async () => {
    await ctx?.cleanup();
  });

  // Server-side code that writes with no user has nobody whose rights could bound the translation, so it queues none.
  it("translates nothing", async () => {
    const created = await ctx.payload.create({
      collection: "docs" as "pages",
      locale: "en",
      data: { title: "Server side", _status: "published" } as never,
    });

    const doc = await ctx.payload.findByID({
      collection: "docs" as "pages",
      id: created.id,
      locale: "de",
    });
    expect((doc as { title?: string }).title).toBeUndefined();
    expect(ctx.translateCount()).toBe(0);
  });
});
