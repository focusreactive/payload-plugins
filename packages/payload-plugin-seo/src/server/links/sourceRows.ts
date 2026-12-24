import { project } from "@focus-reactive/payload-plugin-guard";
import { KEYPHRASES_COLLECTION_SLUG, LINK_SOURCE_PAGE_SIZE } from "../../constants";
import { otherRowsWhere } from "../keyphrases/rows";
import type { DocRef, KeyphraseRow, SystemFor } from "../keyphrases/types";

export type LinkSourceRow = Pick<KeyphraseRow, "docCollection" | "docId" | "keyphrases">;

const LINK_SOURCE_SELECT = { docCollection: true, docId: true, keyphrases: true } as const;

export async function* findLinkSourcePages(
  system: SystemFor,
  self: DocRef,
  collections: string[]
): AsyncGenerator<LinkSourceRow[]> {
  const rows = system(
    "match keyphrases of other documents for link suggestions; the caller sees only documents it can read"
  );
  let hasNextPage = true;

  for (let page = 1; hasNextPage; page += 1) {
    const result = await rows.find({
      collection: KEYPHRASES_COLLECTION_SLUG,
      where: otherRowsWhere(self, collections),
      select: LINK_SOURCE_SELECT,
      page,
      limit: LINK_SOURCE_PAGE_SIZE,
    });

    hasNextPage = result.hasNextPage === true;
    yield project(result, ({ docs }) => docs as LinkSourceRow[]);
  }
}
