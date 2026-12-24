import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";
import { MAX_REQUESTED_TARGETS } from "../constants";
import type { BaseDocument, Comment, DocumentTitles } from "../types";
import { buildPathSelect } from "../utils/general/buildPathSelect";
import { getValueByPath } from "../utils/general/getValueByPath";
import type { CommentsServer } from "./context";
import { isId, listOf, optionalString, recordOf } from "./input";

export interface GetDocumentTitlesArgs {
  comments: Pick<Comment, "collectionSlug" | "documentId">[];
  locale?: string | null;
}

export interface TitlesInput {
  documents: Map<string, Set<number>>;
  locale: string | null;
}

export const parseTitlesInput =
  (server: CommentsServer) =>
  (raw: unknown): TitlesInput => {
    const input = recordOf(raw);
    const documents = new Map<string, Set<number>>();
    for (const { collectionSlug, documentId } of listOf(input.comments, MAX_REQUESTED_TARGETS)) {
      if (
        typeof collectionSlug === "string" &&
        server.titleFields.has(collectionSlug) &&
        isId(documentId)
      ) {
        documents.set(collectionSlug, (documents.get(collectionSlug) ?? new Set()).add(documentId));
      }
    }
    return { documents, locale: optionalString(input.locale, 64, "locale") };
  };

const idsAsTitles = (ids: Set<number>) =>
  Object.fromEntries([...ids].map((id) => [String(id), String(id)]));

export const getDocumentTitles =
  (server: CommentsServer) =>
  async ({ input, caller }: PanelHandlerArgs<TitlesInput>): Promise<DocumentTitles> => {
    const titles: DocumentTitles = {};
    await Promise.all(
      [...input.documents].map(async ([slug, ids]) => {
        const titleField = server.titleFields.get(slug) as string;
        const { docs } = await caller.find({
          collection: slug as CollectionSlug,
          where: { id: { in: [...ids] } },
          select: buildPathSelect(titleField),
          limit: ids.size,
          pagination: false,
          depth: 0,
          locale: input.locale ?? undefined,
        });
        titles[slug] = idsAsTitles(ids);
        for (const doc of docs as unknown as BaseDocument[]) {
          titles[slug][String(doc.id)] = getValueByPath(doc, titleField) ?? String(doc.id);
        }
      })
    );
    return titles;
  };
