import { vi } from "vitest";

type Doc = Record<string, unknown> & { id: string | number };

interface FakeCollection {
  docs?: Doc[];
  drafts?: boolean;
  fields?: string[];
}

/** A lookup whose caller reads from in-memory collections, like `caller.find` with the user's rights. */
export function fakeLookup(
  collections: Record<string, FakeCollection>,
  { user = { id: 1, collection: "users" }, locales }: { user?: object; locales?: string[] } = {}
) {
  const find = vi.fn(async ({ collection }: { collection: string }) => ({
    docs: collections[collection]?.docs ?? [],
  }));
  const req = {
    user,
    payload: {
      collections: Object.fromEntries(
        Object.entries(collections).map(([slug, c]) => [
          slug,
          {
            config: {
              versions: { drafts: c.drafts ?? false },
              flattenedFields: (c.fields ?? []).map((name) => ({ name })),
            },
          },
        ])
      ),
      config: {
        localization: locales ? { defaultLocale: locales[0], localeCodes: locales } : false,
      },
      logger: { warn: vi.fn() },
    },
  };

  return { req: req as never, caller: { find } };
}
