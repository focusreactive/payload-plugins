import type { CollectionConfig } from "payload";
import { KEYPHRASES_COLLECTION_SLUG } from "../../constants";
import type { SeoGuard } from "./types";

export function createKeyphraseCollection(guard: SeoGuard): CollectionConfig {
  return guard.collection({
    slug: KEYPHRASES_COLLECTION_SLUG,
    locked: ["create", "read", "update", "delete"],
    admin: { hidden: true },
    graphQL: false,
    indexes: [{ fields: ["docCollection", "docId", "locale"], unique: true }],
    fields: [
      { name: "docCollection", type: "text", required: true },
      { name: "docId", type: "text", required: true },
      { name: "locale", type: "text", required: true },
      { name: "keyphrases", type: "json", required: true },
      { name: "intents", type: "text", hasMany: true, index: true },
    ],
  });
}
