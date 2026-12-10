import type { CollectionSlug, Payload } from "payload";

import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { DocumentId, LocaleCode } from "../../../types/wire/primitives.js";
import { enforcedAtTheRead } from "../../shared/payload/enforcedAtTheRead.js";
import type { DocumentsHoldingContent } from "../../shared/payload/localesHoldingContent.js";
import { latestOf } from "../../shared/payload/worldOfCollection.js";
import { localeRowsOf } from "../_lib/index.js";

export type UnmatchedCounts = ReadonlyMap<DocumentId, ReadonlyMap<LocaleCode, number>>;

type UnmatchedQuestion = {
  payload: Payload;
  collection: CollectionSlug;
  user: Record<string, unknown> | null;
  ids: readonly DocumentId[];
  source: LocaleCode;
  targets: readonly LocaleCode[];
  holding: DocumentsHoldingContent;
  schema: FieldLike[];
};

type Documents = ReadonlyMap<DocumentId, Record<string, unknown>>;

async function readLocale(
  question: UnmatchedQuestion,
  locale: LocaleCode,
  ids: readonly DocumentId[]
): Promise<Documents> {
  const { payload, collection, user } = question;
  // security-allow local-api: enforcedAtTheRead reads as the caller, so the host's read and field rules decide what is counted (with no user the read is unchecked); only numbers leave
  const found = await payload.find({
    collection,
    locale,
    depth: 0,
    pagination: false,
    where: { id: { in: [...ids] } },
    ...enforcedAtTheRead(user),
    ...latestOf(payload, { kind: "collection", collection }),
  });
  return new Map(found.docs.map((doc) => [String(doc.id), doc as Record<string, unknown>]));
}

/**
 * Reads as the caller at the latest version, as `fetchDocumentLocale` does for the document's panel, so the two counts agree.
 */
export async function unmatchedCounts(question: UnmatchedQuestion): Promise<UnmatchedCounts> {
  const { ids, source, targets, holding, schema } = question;
  const filled = targets.filter((locale) => ids.some((id) => holding.get(locale)?.has(id)));
  const [originals, ...translated] = await Promise.all([
    readLocale(question, source, ids),
    ...filled.map((locale) =>
      readLocale(
        question,
        locale,
        ids.filter((id) => holding.get(locale)?.has(id))
      )
    ),
  ]);

  const counts = new Map<DocumentId, Map<LocaleCode, number>>();
  filled.forEach((locale, index) => {
    for (const [id, target] of translated[index] ?? []) {
      const original = originals.get(id);
      if (!original) continue;
      const { unlinkedLists } = localeRowsOf({ schema, source: original, target });
      counts.set(id, (counts.get(id) ?? new Map()).set(locale, unlinkedLists.length));
    }
  });
  return counts;
}
