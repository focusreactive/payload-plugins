import type { CollectionAfterDeleteHook, CollectionConfig, Config } from "payload";
import { describe, expect, it, vi } from "vitest";
import {
  KEYPHRASES_COLLECTION_SLUG,
  KEYPHRASES_PATH,
  KEYPHRASE_USAGE_PATH,
  LINK_SUGGESTIONS_PATH,
} from "../../../src/constants";
import { withKeyphraseIndex } from "../../../src/server/keyphrases/withKeyphraseIndex";
import { fakeGuard } from "../fixtures/fakeGuard";

const incoming = {
  collections: [
    { slug: "posts", fields: [] },
    { slug: "media", fields: [] },
  ],
} as unknown as Config;

const options = {
  collections: [{ slug: "posts", extractContentPath: "@/x#default" }],
  access: {},
} as never;

function findCollection(config: Config, slug: string): CollectionConfig | undefined {
  return config.collections?.find((c) => c.slug === slug);
}

function indexed() {
  const { guard, definitions, tools } = fakeGuard(["posts"]);
  const config = withKeyphraseIndex(
    incoming,
    options,
    { collections: ["posts"], locales: ["en"] },
    guard
  );
  return { config, definitions, tools };
}

describe("withKeyphraseIndex", () => {
  it("adds the collection, endpoints and an afterDelete hook on indexed collections", () => {
    const { config, definitions } = indexed();

    expect(findCollection(config, KEYPHRASES_COLLECTION_SLUG)).toBeDefined();
    expect(definitions.map((d) => `${d.method} ${d.path}`)).toEqual([
      `get ${KEYPHRASES_PATH}`,
      `put ${KEYPHRASES_PATH}`,
      `get ${KEYPHRASE_USAGE_PATH}`,
      `post ${LINK_SUGGESTIONS_PATH}`,
    ]);
    expect(findCollection(config, "posts")?.hooks?.afterDelete).toHaveLength(1);
    expect(findCollection(config, "media")?.hooks?.afterDelete).toBeUndefined();
  });

  it("adds the keyphrase tools, each on the capability of its endpoint", () => {
    const { tools } = indexed();

    expect(tools.map(({ name, capability }) => `${name} ${capability}`)).toEqual([
      "getKeyphrases viewKeyphrases",
      "setKeyphrases editKeyphrases",
      "getKeyphraseUsage viewKeyphrases",
    ]);
  });

  it("the hook deletes the document's rows in every locale, one by one", async () => {
    const hook = findCollection(indexed().config, "posts")?.hooks?.afterDelete?.[0];
    const find = vi.fn(async () => ({ docs: [{ id: 3 }, { id: 4 }] }));
    const del = vi.fn(async (_args: { id: number }) => ({}));
    const req = { payload: { find, delete: del } };

    await hook?.({ id: 12, req } as unknown as Parameters<CollectionAfterDeleteHook>[0]);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: KEYPHRASES_COLLECTION_SLUG,
        where: { and: [{ docCollection: { equals: "posts" } }, { docId: { equals: "12" } }] },
        overrideAccess: true,
      })
    );
    expect(del.mock.calls.map(([args]) => args.id)).toEqual([3, 4]);
  });
});
