import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CollectionConfig } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { buildTestCollections } from "./testCollections";

// Its own file: `getPayload` caches per process, so a second boot in one spec returns the first.

let ctx: TestPayload;

const restricted = (collections: CollectionConfig[]): CollectionConfig[] =>
  collections.map((c) =>
    c.slug === "docs"
      ? ({ ...c, access: { ...(c.access ?? {}), update: () => false } } as CollectionConfig)
      : c
  );

const germanTitleOf = async (id: string | number) => {
  const doc = await ctx.payload.findByID({
    collection: "docs" as "pages",
    id,
    locale: "de",
  });
  return (doc as { title?: string }).title;
};

describe("a save that carries no identity queues nothing", () => {
  beforeAll(async () => {
    ctx = await bootTestPayload({
      collections: restricted(buildTestCollections()),
      autoTranslate: { targets: ["de"] },
      anonymousSaves: true,
    });
  });
  afterAll(async () => {
    await ctx?.cleanup();
  });

  // Auto-translate asks the saver's rights, and nobody has none to ask. A script saves as a user.
  it("translates nothing for a save with no user, and does not fail the save", async () => {
    const created = await ctx.payload.create({
      collection: "docs" as "pages",
      locale: "en",
      data: { title: "Server side", _status: "published" } as never,
    });

    expect(await germanTitleOf(created.id)).toBeFalsy();
    const runs = await ctx.payload.find({ collection: "translator-runs" as never, limit: 1 });
    expect(runs.docs).toHaveLength(0);
  });

  it("writes nothing into a collection that refuses the saver's update, although the saver may translate", async () => {
    const created = await ctx.payload.create({
      collection: "docs" as "pages",
      locale: "en",
      user: ctx.editor as never,
      data: { title: "Refused", _status: "published" } as never,
    });

    expect(await germanTitleOf(created.id)).toBeFalsy();
  });
});
