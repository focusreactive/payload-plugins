import { project } from "@focus-reactive/payload-plugin-guard";
import type { Where } from "payload";
import { KEYPHRASES_COLLECTION_SLUG } from "../../constants";
import type { DocTarget } from "../../keyphrases/docTarget";
import type { DocRef, KeyphraseRow, SystemFor } from "./types";

export function rowWhere(target: DocTarget): Where {
  return {
    and: [{ docCollection: { equals: target.collection } }, { docId: { equals: target.docId } }],
  };
}

export async function findRow(system: SystemFor, ref: DocRef): Promise<KeyphraseRow | undefined> {
  const result = await system("read the keyphrase row of a document the caller can read").find({
    collection: KEYPHRASES_COLLECTION_SLUG,
    where: { and: [rowWhere(ref), { locale: { equals: ref.locale } }] },
    limit: 1,
  });

  return project(result, ({ docs }) => docs[0] as KeyphraseRow | undefined);
}

export function otherRowsWhere(self: DocRef, collections: string[], where: Where[] = []): Where {
  return {
    and: [
      { locale: { equals: self.locale } },
      { docCollection: { in: collections } },
      {
        or: [
          { docCollection: { not_equals: self.collection } },
          { docId: { not_equals: self.docId } },
        ],
      },
      ...where,
    ],
  };
}

export async function findRowsSharingIntent(
  system: SystemFor,
  self: DocRef,
  intent: string,
  collections: string[]
): Promise<KeyphraseRow[]> {
  const result = await system(
    "find the documents whose keyphrases share an intent; the caller sees only those it can read"
  ).find({
    collection: KEYPHRASES_COLLECTION_SLUG,
    where: otherRowsWhere(self, collections, [{ intents: { equals: intent } }]),
    pagination: false,
  });

  return project(result, ({ docs }) => docs as KeyphraseRow[]);
}
