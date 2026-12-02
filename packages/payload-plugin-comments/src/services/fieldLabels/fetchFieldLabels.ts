import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, Field, GlobalSlug } from "payload";
import { MAX_FIELD_PATH_LENGTH, MAX_REQUESTED_TARGETS } from "../../constants";
import type { Comment, GlobalFieldLabelRegistry } from "../../types";
import type { CommentsServer } from "../context";
import { isId, listOf, recordOf } from "../input";
import { groupFieldPathsByDocument } from "./utils/groupFieldPathsByDocument";
import { resolveFieldPath } from "./utils/resolveFieldPath";
import { needsDocumentFetch } from "./utils/schemaUtils";

type BaseDocumentData = Record<string, unknown>;

export interface FetchFieldLabelsArgs {
  comments: Pick<Comment, "collectionSlug" | "documentId" | "globalSlug" | "fieldPath">[];
}

export interface FieldLabelsInput {
  comments: Comment[];
}

const isFieldPath = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && value.length <= MAX_FIELD_PATH_LENGTH;

export const parseFieldLabelsInput =
  (server: CommentsServer) =>
  (raw: unknown): FieldLabelsInput => ({
    comments: listOf(recordOf(raw).comments, MAX_REQUESTED_TARGETS).flatMap(
      ({ collectionSlug, documentId, globalSlug, fieldPath }) => {
        if (!isFieldPath(fieldPath)) return [];
        if (globalSlug != null) {
          return typeof globalSlug === "string" && server.globals.has(globalSlug)
            ? [{ globalSlug, fieldPath } as Comment]
            : [];
        }
        return typeof collectionSlug === "string" &&
          server.collections.has(collectionSlug) &&
          isId(documentId)
          ? [{ collectionSlug, documentId, fieldPath } as Comment]
          : [];
      }
    ),
  });

const readOrNull = async (read: () => Promise<unknown>) => {
  try {
    return (await read()) as BaseDocumentData;
  } catch {
    return null;
  }
};

/**
 * Resolves human-readable labels for commented field paths of the configured
 * collections and globals. The response only contains schema labels, array or
 * block row ids taken from the requested path, and row positions, never a field
 * value. Documents are read, only when a path goes through a row, as the caller.
 */
export const fetchFieldLabels = async ({
  input,
  caller,
  req,
}: PanelHandlerArgs<FieldLabelsInput>) => {
  const registry: GlobalFieldLabelRegistry = {};
  const { comments } = input;

  for (const [slug, byDocument] of groupFieldPathsByDocument(comments).entries()) {
    const schemaFields = req.payload.collections[slug as CollectionSlug]?.config.fields as
      | Field[]
      | undefined;
    if (!schemaFields) continue;

    for (const [documentId, pathSet] of byDocument.entries()) {
      const fieldPaths = [...pathSet];
      const docData = needsDocumentFetch(fieldPaths, schemaFields)
        ? await readOrNull(() =>
            caller.findByID({ collection: slug as CollectionSlug, id: documentId, depth: 0 })
          )
        : null;
      registry[slug] ??= {};
      const documentRegistry = (registry[slug][documentId] ??= {});
      for (const fieldPath of fieldPaths) {
        documentRegistry[fieldPath] = resolveFieldPath(fieldPath.split("."), schemaFields, docData);
      }
    }
  }

  const globalPaths = new Map<string, Set<string>>();
  for (const { globalSlug, fieldPath } of comments) {
    if (globalSlug && fieldPath) {
      globalPaths.set(globalSlug, (globalPaths.get(globalSlug) ?? new Set()).add(fieldPath));
    }
  }

  for (const [slug, pathSet] of globalPaths.entries()) {
    const schemaFields = req.payload.globals.config.find((global) => global.slug === slug)
      ?.fields as Field[] | undefined;
    if (!schemaFields) continue;

    const fieldPaths = [...pathSet];
    const docData = needsDocumentFetch(fieldPaths, schemaFields)
      ? await readOrNull(() => caller.findGlobal({ slug: slug as GlobalSlug, depth: 0 }))
      : null;
    registry[slug] ??= {};
    const documentRegistry = (registry[slug][0] ??= {});
    for (const fieldPath of fieldPaths) {
      documentRegistry[fieldPath] = resolveFieldPath(fieldPath.split("."), schemaFields, docData);
    }
  }

  return registry;
};
