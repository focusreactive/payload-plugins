import type { CollectionSlug } from "payload";
import type { ResolvedPagesConfig } from "../../config/resolvePagesConfig";
import type { Lookup } from "../../types/lookup";

export interface PageLabel {
  path: string;
  title: string;
}

export const MAX_LABELS = 500;
const MAX_ID_LENGTH = 64;

function parseRef(ref: string) {
  const idx = ref.indexOf(":");

  if (idx <= 0) return null;

  return {
    collection: ref.slice(0, idx),
    id: ref.slice(idx + 1),
  };
}

// Refs come from analytics data, which site visitors can write: only refs of configured
// collections are looked up, as the caller, and a page the caller cannot read keeps its bare ref.
export async function resolvePageLabels(
  { req, caller }: Lookup,
  config: ResolvedPagesConfig,
  refs: string[]
): Promise<Map<string, PageLabel>> {
  const unique = [...new Set(refs)].slice(0, MAX_LABELS);
  const result = new Map<string, PageLabel>();
  const byCollection = new Map<string, string[]>();
  const defaultLocale =
    (req.payload.config.localization && req.payload.config.localization.defaultLocale) || undefined;

  for (const ref of unique) {
    const parsed = parseRef(ref);

    if (
      parsed &&
      parsed.id.length <= MAX_ID_LENGTH &&
      config.collections.some((c) => c.slug === parsed.collection)
    ) {
      const list = byCollection.get(parsed.collection) ?? [];

      list.push(parsed.id);
      byCollection.set(parsed.collection, list);
    }
  }

  const titleByRef = new Map<string, string>();
  const readable = new Set<string>(config.syntheticRefs);

  for (const [collection, ids] of byCollection) {
    const titleField = config.collections.find((c) => c.slug === collection)?.titleField ?? "title";

    try {
      const res = await caller.find({
        collection: collection as CollectionSlug,
        locale: defaultLocale,
        where: {
          id: {
            in: ids.map((id) => (Number.isNaN(Number(id)) ? id : Number(id))),
          },
        },
        select: {
          [titleField]: true,
        },
        depth: 0,
        limit: ids.length,
      } as never);

      for (const doc of res.docs as Array<Record<string, unknown>>) {
        const ref = `${collection}:${String(doc.id)}`;
        const title = doc[titleField];
        readable.add(ref);
        if (typeof title === "string" && title) titleByRef.set(ref, title);
      }
    } catch {
      continue;
    }
  }

  for (const ref of unique) {
    let path = "";

    if (config.resolvePagePath && readable.has(ref)) {
      try {
        path = (await config.resolvePagePath(ref, req)) || "";
      } catch {
        path = "";
      }
    }

    if (!path) path = ref;

    const title = titleByRef.get(ref) ?? (path !== ref ? path : ref);

    result.set(ref, { path, title });
  }

  return result;
}
