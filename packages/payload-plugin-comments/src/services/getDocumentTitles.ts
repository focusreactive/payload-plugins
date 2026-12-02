import type { CollectionSlug } from "payload";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import type { Response, Comment, BaseDocument, DocumentTitles, ServiceContext } from "../types";
import { getTitleFieldConfig } from "../utils/access/getCommentsPluginConfig";
import { getValueByPath } from "../utils/general/getValueByPath";
import { buildPathSelect } from "../utils/general/buildPathSelect";

export interface GetDocumentTitlesArgs {
  comments: Comment[];
  locale?: string | null;
}

function idsAsTitles(ids: Set<number>): Record<string, string> {
  return Object.fromEntries([...ids].map((id) => [String(id), String(id)]));
}

function buildDocumentTitlesFromDocs(
  docs: BaseDocument[],
  titleField: string
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const doc of docs) {
    const key = String(doc.id);

    result[key] = getValueByPath(doc, titleField) ?? key;
  }

  return result;
}

/**
 * Reads titles only for collections with a configured `titleField`, selecting
 * only that field, with the caller's access. The request picks which document
 * ids; it never picks the collection set or the field. Every other collection
 * is answered with id-as-title and no database read.
 */
export async function getDocumentTitles(
  { payload, user }: ServiceContext,
  { comments, locale }: GetDocumentTitlesArgs
): Promise<Response<DocumentTitles>> {
  try {
    const titleFields = getTitleFieldConfig(payload);

    const documentIdsMap = new Map<string, Set<number>>();

    for (const { collectionSlug, documentId } of Array.isArray(comments) ? comments : []) {
      if (!collectionSlug || documentId == null) continue;
      if (!titleFields.has(collectionSlug)) continue;

      if (!documentIdsMap.has(collectionSlug)) {
        documentIdsMap.set(collectionSlug, new Set());
      }

      documentIdsMap.get(collectionSlug)!.add(documentId);
    }

    const documentTitles: DocumentTitles = {};

    await Promise.all(
      [...documentIdsMap.entries()].map(async ([slug, ids]) => {
        const titleField = titleFields.get(slug)!;

        try {
          const { docs } = await payload.find({
            collection: slug as CollectionSlug,
            where: {
              id: {
                in: [...ids],
              },
            },
            select: buildPathSelect(titleField),
            limit: ids.size,
            pagination: false,
            depth: 0,
            overrideAccess: false,
            user,
            locale: locale ?? undefined,
          });

          documentTitles[slug] = buildDocumentTitlesFromDocs(
            docs as unknown as BaseDocument[],
            titleField
          );
        } catch {
          documentTitles[slug] = idsAsTitles(ids);
        }
      })
    );

    return {
      success: true,
      data: documentTitles,
    };
  } catch (e) {
    console.error(`Failed to fetch document titles`, e);

    return {
      success: false,
      error: getDefaultErrorMessage(e),
    };
  }
}
