import type { CollectionConfig } from "payload";

import { generatePreviewPath } from "@/lib/utils/generatePreviewPath";
import { shouldIncludeLocalePrefix } from "@/lib/utils/localePrefix";

export const STANDALONE_PREVIEW_COLLECTIONS = {
  footer: "footer",
  "global-block": "globalBlock",
  header: "header",
} as const;

export type StandalonePreviewSegment = keyof typeof STANDALONE_PREVIEW_COLLECTIONS;
export type StandalonePreviewCollection =
  (typeof STANDALONE_PREVIEW_COLLECTIONS)[StandalonePreviewSegment];

export const isStandalonePreviewSegment = (segment: string): segment is StandalonePreviewSegment =>
  Object.hasOwn(STANDALONE_PREVIEW_COLLECTIONS, segment);

const segmentOf = (collection: StandalonePreviewCollection): StandalonePreviewSegment => {
  const found = (Object.keys(STANDALONE_PREVIEW_COLLECTIONS) as StandalonePreviewSegment[]).find(
    (segment) => STANDALONE_PREVIEW_COLLECTIONS[segment] === collection
  );
  if (!found) {
    throw new TypeError(`Expected a standalone preview collection, got "${collection}"`);
  }

  return found;
};

const standalonePreviewPath = (
  collection: StandalonePreviewCollection,
  id: unknown,
  locale: string
): string => {
  const prefix = shouldIncludeLocalePrefix(locale) ? `/${locale}` : "";

  return generatePreviewPath(`${prefix}/preview/${segmentOf(collection)}/${id}`);
};

type AdminConfig = NonNullable<CollectionConfig["admin"]>;

export const createStandalonePreview = (
  collection: StandalonePreviewCollection
): Required<Pick<AdminConfig, "livePreview" | "preview">> => ({
  livePreview: {
    url: ({ data, locale }) =>
      standalonePreviewPath(collection, data?.id, locale.code ?? locale.fallbackLocale),
  },
  preview: (data, { locale }) => standalonePreviewPath(collection, data?.id, locale),
});
