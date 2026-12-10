import { vi } from "vitest";

export type Grants = { update?: boolean; read?: boolean };

type Slugs<T> = Readonly<Record<string, T>>;

const answer = (grants: Grants | undefined) => ({
  ...(grants?.read ? { read: true } : {}),
  ...(grants?.update ? { update: true } : {}),
});

export function evaluatorsDouble(answers: {
  collections?: Slugs<Grants>;
  globals?: Slugs<Grants>;
}) {
  const asked: Array<{
    kind: "collection" | "global";
    slug: string;
    args: Record<string, unknown>;
  }> = [];
  const collection = vi.fn(async (args: { collection: { config: { slug: string } } }) => {
    asked.push({ kind: "collection", slug: args.collection.config.slug, args });
    return answer(answers.collections?.[args.collection.config.slug]);
  });
  const global = vi.fn(async (args: { globalConfig: { slug: string } }) => {
    asked.push({ kind: "global", slug: args.globalConfig.slug, args });
    return answer(answers.globals?.[args.globalConfig.slug]);
  });

  return { collection, global, asked };
}
