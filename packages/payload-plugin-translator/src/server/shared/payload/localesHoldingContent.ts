import type { CollectionSlug, GlobalSlug, Payload } from "payload";

import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText.js";
import type { GlobalAddress } from "../../../core/domain/document-address/DocumentAddress.types.js";
import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import type { DocumentId, LocaleCode } from "../../../types/wire/primitives.js";

import type { RequestScope } from "./RequestScope.shapes.js";
import { freshReq } from "./RequestScope.shapes.js";
import { latestOf } from "./worldOfCollection.js";

/**
 * The values are read past the host's field rules and never leave this function — only the set of
 * document ids does. A caller who may not read a field must still be told that the locale holds
 * something, or the same locale would read as empty for one editor and filled for another.
 */
const ON_DOCUMENTS_ALREADY_GRANTED = { overrideAccess: true } as const;

export type DocumentsAsked =
  | { kind: "collection"; collection: CollectionSlug; grantedIds: readonly DocumentId[] }
  | GlobalAddress;

export const storedAs = (
  documents: DocumentsAsked
): { slug: string; ids: readonly DocumentId[] } => {
  if (documents.kind === "collection") {
    return { slug: documents.collection, ids: documents.grantedIds };
  }
  const { slug, id } = storedKeyOf(documents);
  return { slug, ids: [id] };
};

type LocaleContentQuery = {
  payload: Payload;
  documents: DocumentsAsked;
  locales: readonly LocaleCode[];
  holdsText: TranslatableTextPresence;
  scope?: RequestScope;
};

export type DocumentsHoldingContent = ReadonlyMap<LocaleCode, ReadonlySet<DocumentId>>;

async function documentsInLocale(
  query: LocaleContentQuery,
  locale: LocaleCode
): Promise<Array<Record<string, unknown>>> {
  const { payload, documents, scope } = query;
  const read = {
    req: freshReq(scope ?? {}),
    locale,
    depth: 0,
    ...ON_DOCUMENTS_ALREADY_GRANTED,
    ...latestOf(payload, documents),
  } as const;

  switch (documents.kind) {
    case "collection": {
      // security-allow local-api: asked only of ids a read has already granted, and what leaves is one yes or no per locale, never a field value — the reason the rights are overridden is on the constant above
      const found = await payload.find({
        ...read,
        collection: documents.collection,
        pagination: false,
        where: { id: { in: [...documents.grantedIds] } },
      });
      return found.docs as Array<Record<string, unknown>>;
    }
    case "global": {
      // security-allow local-api: the one global the caller's read already granted, and what leaves is one yes or no per locale, never a field value — the reason the rights are overridden is on the constant above
      const found = await payload.findGlobal({ ...read, slug: documents.global as GlobalSlug });
      return [found as Record<string, unknown>];
    }
    default:
      return documents satisfies never;
  }
}

type Identified = { slug: string; idOf(doc: Record<string, unknown>): DocumentId };

function identify(documents: DocumentsAsked): Identified {
  if (documents.kind === "collection") {
    return { slug: documents.collection, idOf: (doc) => String(doc.id) };
  }
  const { slug, id } = storedKeyOf(documents);
  return { slug, idOf: () => id };
}

/**
 * Per locale, the ids of the documents holding translatable text; a global appears under its fixed
 * stored id.
 *
 * Asked of the documents rather than of the database: there is no way to ask Payload whether a
 * locale holds anything, and assembling the question out of one condition per translatable field
 * fails outright once two of those fields sit in the same block — the adapter joins that block's
 * table twice under one alias.
 */
export async function localesHoldingContent(
  query: LocaleContentQuery
): Promise<DocumentsHoldingContent> {
  const { documents, locales, holdsText } = query;
  if (documents.kind === "collection" && documents.grantedIds.length === 0) return new Map();

  const { slug, idOf } = identify(documents);
  const answers = await Promise.all(
    locales.map(async (locale) => {
      const found = await documentsInLocale(query, locale);
      const held: ReadonlySet<DocumentId> = new Set(
        found.filter((doc) => holdsText(slug, doc)).map(idOf)
      );
      return [locale, held] as const;
    })
  );

  return new Map(answers);
}
