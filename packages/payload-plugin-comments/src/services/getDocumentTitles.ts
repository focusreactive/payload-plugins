import type { CollectionSlug } from "payload";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";
import type { Response, Comment, BaseDocument, DocumentTitles, ServiceContext } from "../types";
import { getCommentsPluginConfig } from "../utils/access/getCommentsPluginConfig";

const DEFAULT_TITLE_FIELD = "id";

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

    const value = doc[titleField];

    result[key] = value == null ? key : String(value);
  }

  return result;
}

export async function getDocumentTitles(
  { payload, user }: ServiceContext,
  { comments, locale }: GetDocumentTitlesArgs
): Promise<Response<DocumentTitles>> {
  try {
    // Collections and title fields come from the server-side plugin config only;
    // the request decides which documents, never which collection or field.
    const pluginConfig = getCommentsPluginConfig(payload);
    const enabledCollections = new Set(pluginConfig.collections);
    const documentTitleFields = pluginConfig.documentTitleFields ?? {};

    const documentIdsMap = new Map<string, Set<number>>();

    for (const { collectionSlug, documentId } of Array.isArray(comments) ? comments : []) {
      if (!collectionSlug || documentId == null) continue;
      if (!enabledCollections.has(collectionSlug)) continue;

      if (!documentIdsMap.has(collectionSlug)) {
        documentIdsMap.set(collectionSlug, new Set());
      }

      documentIdsMap.get(collectionSlug)!.add(documentId);
    }

    const documentTitles: DocumentTitles = {};

    await Promise.all(
      [...documentIdsMap.entries()].map(async ([slug, ids]) => {
        const titleField = documentTitleFields[slug] ?? DEFAULT_TITLE_FIELD;

        try {
          const { docs } = await payload.find({
            collection: slug as CollectionSlug,
            where: {
              id: {
                in: [...ids],
              },
            },
            limit: ids.size,
            depth: 0,
            overrideAccess: false,
            user,
            locale,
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
