import type { CollectionSlug, Field } from "payload";
import type { Comment, GlobalFieldLabelRegistry, Response, ServiceContext } from "../../types";
import { groupFieldPathsByDocument } from "./utils/groupFieldPathsByDocument";
import { needsDocumentFetch } from "./utils/schemaUtils";
import { resolveFieldPath } from "./utils/resolveFieldPath";
import {
  getCommentableCollectionSlugs,
  getCommentableGlobalSlugs,
} from "../../utils/access/getCommentsPluginConfig";

type BasePayloadCollections = Record<
  string,
  {
    config: {
      fields: Field[];
    };
  }
>;

type BaseGlobals = Record<string, { config: { fields: Field[] } }>;

type BaseDocumentData = Record<string, unknown>;

export interface FetchFieldLabelsArgs {
  comments: Comment[];
}

/**
 * Resolves human-readable labels for commented field paths. Comments can sit on
 * any field of any collection or global, so every commentable entity is
 * served. The response only contains schema labels, array/block row ids (taken
 * from the requested path) and row positions — never a field value. Documents
 * are read (only when a path goes through an array/blocks row) with the
 * caller's access.
 */
export async function fetchFieldLabels(
  { payload, user }: ServiceContext,
  { comments: rawComments }: FetchFieldLabelsArgs
): Promise<Response<GlobalFieldLabelRegistry>> {
  const registry: GlobalFieldLabelRegistry = {};
  const comments = Array.isArray(rawComments) ? rawComments : [];

  const commentableCollections = getCommentableCollectionSlugs(payload);
  const commentableGlobals = getCommentableGlobalSlugs(payload);

  // --- Collections branch ---
  const fieldPathsMap = groupFieldPathsByDocument(comments);
  const collections = payload.collections as BasePayloadCollections;

  for (const [slug, fieldPathsMapByDocument] of fieldPathsMap.entries()) {
    if (!commentableCollections.has(slug)) continue;

    const collectionConfig = collections[slug]?.config;
    if (!collectionConfig) continue;

    const schemaFields = collectionConfig.fields;

    for (const [documentId, fieldPathsSet] of fieldPathsMapByDocument.entries()) {
      const fieldPaths = Array.from(fieldPathsSet);
      if (!fieldPaths.length) continue;

      let docData: BaseDocumentData | null = null;

      if (needsDocumentFetch(fieldPaths, schemaFields)) {
        try {
          const doc = await payload.findByID({
            collection: slug as CollectionSlug,
            id: documentId,
            overrideAccess: false,
            user,
            depth: 0,
          });

          docData = doc as unknown as BaseDocumentData;
        } catch {}
      }

      registry[slug] ??= {};
      registry[slug][documentId] ??= {};

      const documentRegistry = registry[slug][documentId];

      for (const fieldPath of fieldPaths) {
        if (!fieldPath) continue;

        documentRegistry[fieldPath] = resolveFieldPath(fieldPath.split("."), schemaFields, docData);
      }
    }
  }

  // --- Globals branch ---
  const globalFieldPathsMap = new Map<string, Set<string>>();

  for (const { globalSlug, fieldPath } of comments) {
    if (!globalSlug || !fieldPath) continue;
    if (!globalFieldPathsMap.has(globalSlug)) globalFieldPathsMap.set(globalSlug, new Set());
    globalFieldPathsMap.get(globalSlug)!.add(fieldPath);
  }

  const globals = (payload as any).globals as BaseGlobals;

  for (const [slug, fieldPathsSet] of globalFieldPathsMap.entries()) {
    if (!commentableGlobals.has(slug)) continue;

    const globalConfig = globals?.[slug]?.config;
    if (!globalConfig) continue;

    const schemaFields = globalConfig.fields;
    const fieldPaths = Array.from(fieldPathsSet);
    if (!fieldPaths.length) continue;

    let docData: BaseDocumentData | null = null;

    if (needsDocumentFetch(fieldPaths, schemaFields)) {
      try {
        const doc = await payload.findGlobal({
          slug,
          overrideAccess: false,
          user,
          depth: 0,
        });
        docData = doc as unknown as BaseDocumentData;
      } catch {}
    }

    // Use globalSlug as the first key and sentinel 0 as documentId
    registry[slug] ??= {};
    registry[slug][0] ??= {};

    const documentRegistry = registry[slug][0];

    for (const fieldPath of fieldPaths) {
      if (!fieldPath) continue;
      documentRegistry[fieldPath] = resolveFieldPath(fieldPath.split("."), schemaFields, docData);
    }
  }

  return { success: true, data: registry };
}
