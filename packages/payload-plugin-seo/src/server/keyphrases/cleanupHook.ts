import type { CollectionAfterDeleteHook } from "payload";
import { KEYPHRASES_COLLECTION_SLUG } from "../../constants";
import { rowWhere } from "./rows";
import type { SeoGuard } from "./types";

export function createKeyphraseCleanupHook(
  guard: SeoGuard,
  collection: string
): CollectionAfterDeleteHook {
  return guard.hook<CollectionAfterDeleteHook>(async ({ id, system }) => {
    const rows = system("remove the keyphrase rows of a deleted document");
    const { docs } = await rows.find({
      collection: KEYPHRASES_COLLECTION_SLUG,
      where: rowWhere({ collection, docId: String(id) }),
      pagination: false,
      select: {},
    });

    for (const row of docs) {
      await rows.delete({ collection: KEYPHRASES_COLLECTION_SLUG, id: row.id });
    }
  });
}
