import type { CollectionSlug, DataFromCollectionSlug, Where } from "payload";

import type { Locale } from "@/lib/types";
import type { User } from "@/payload-types";
import { getSite } from "@/dal/payload-client";

interface GetAllDocumentsOptions {
  where?: Where;
  select?: Record<string, boolean>;
  sort?: string;
  depth?: number;
  locale?: Locale;
  draft?: boolean;
  user?: User | null;
}

interface FindOptions {
  collection: CollectionSlug;
  where?: Where;
  select?: Record<string, boolean>;
  sort?: string;
  depth?: number;
  locale?: Locale;
  draft?: boolean;
  context?: { visualEditing?: boolean };
  pagination: false;
  user?: User | null;
}

export async function getAllDocuments<TSlug extends CollectionSlug>(
  collection: TSlug,
  options: GetAllDocumentsOptions = { locale: "en" as Locale }
): Promise<DataFromCollectionSlug<TSlug>[]> {
  const { where, select, sort = "-createdAt", depth = 0, locale, draft, user = null } = options;

  const { find } = (await getSite()) as unknown as {
    find: (args: FindOptions) => Promise<{ docs: DataFromCollectionSlug<TSlug>[] }>;
  };

  const result = await find({
    collection,
    context: { visualEditing: draft },
    depth,
    draft,
    locale,
    pagination: false,
    select,
    sort,
    user,
    where,
  });

  return result.docs;
}
