import { isReservedForGlobals } from "../../../core/domain/document-address/index.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";

export function refuseASlugReservedForGlobals(collections: readonly { slug: string }[]): void {
  for (const { slug } of collections) {
    if (!isReservedForGlobals(slug)) continue;
    throw new TranslatorConfigError(
      `payload-plugin-translator: the collection "${slug}" cannot be translated, because the translator stores a Payload global under a slug that starts with "global:" and this one would share its rows. Rename the collection.`
    );
  }
}
