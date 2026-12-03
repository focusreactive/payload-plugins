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

  it("translates nothing for a server-side write with no user whose rights could bound it", async () => {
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
