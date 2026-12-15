import type { Comment } from "../../../types";

type FieldPathsMap = Map<string, Map<number, Set<string>>>;

export function groupFieldPathsByDocument(comments: Comment[]) {
  const fieldPathsMap: FieldPathsMap = new Map();

  for (const { collectionSlug, documentId, fieldPath } of comments) {
    if (!collectionSlug || !documentId || !fieldPath) continue;

    let fieldPathsMapByDocument = fieldPathsMap.get(collectionSlug);

    if (!fieldPathsMapByDocument) {
      fieldPathsMapByDocument = new Map();
      fieldPathsMap.set(collectionSlug, fieldPathsMapByDocument);
    }

    const docId = Number(documentId);

    let fieldPaths = fieldPathsMapByDocument.get(docId);

    if (!fieldPaths) {
      fieldPaths = new Set();
      fieldPathsMapByDocument.set(docId, fieldPaths);
    }

    fieldPaths.add(fieldPath);
  }

  return fieldPathsMap;
}
