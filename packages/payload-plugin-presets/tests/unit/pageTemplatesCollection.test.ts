import type { Guard } from "@focus-reactive/payload-plugin-guard";
import type { CollectionBeforeChangeHook, CollectionConfig } from "payload";

import { describe, expect, it } from "vitest";

import { createPageTemplatesCollection } from "../../src/pageTemplates/collection";

const CAPTURED = {
  pages: [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }],
  posts: [{ path: "body", localizedAt: null, blockSlugs: ["quote"] }],
};

const collection = createPageTemplatesCollection({
  guard: { collection: (config: CollectionConfig) => config } as unknown as Guard<never>,
  options: { collections: ["pages", "posts"] },
  captured: CAPTURED,
  localeCodes: undefined,
  mediaCollection: "media",
});

const beforeChange = (args: Record<string, unknown>): unknown => {
  const [keepContent] = collection.hooks?.beforeChange ?? [];
  return keepContent?.(args as unknown as Parameters<CollectionBeforeChangeHook>[0]);
};

describe("the page templates collection", () => {
  it("keeps the collection of a saved template", () => {
    const changed = beforeChange({
      data: { collection: "posts", content: { layout: [{ blockType: "hero" }] } },
      operation: "update",
      originalDoc: { collection: "pages" },
    });
    expect(changed).toEqual({ collection: "pages", content: { layout: [{ blockType: "hero" }] } });
  });

  it("takes the collection of a new template from its data", () => {
    const created = beforeChange({
      data: { collection: "posts", content: { body: [{ blockType: "quote" }] } },
      operation: "create",
      originalDoc: {},
    });
    expect(created).toEqual({ collection: "posts", content: { body: [{ blockType: "quote" }] } });
  });
});
