import type { Config } from "payload";
import type { SeoPluginOptions } from "../../types/config";
import { registerLinkSuggestionsEndpoint } from "../links/endpoint";
import { createKeyphraseCleanupHook } from "./cleanupHook";
import { createKeyphraseCollection } from "./collection";
import { registerKeyphraseEndpoints } from "./endpoints";
import { registerKeyphraseTools } from "./tools";
import type { KeyphraseScope, SeoGuard } from "./types";

export function withKeyphraseIndex(
  incoming: Config,
  options: SeoPluginOptions,
  scope: KeyphraseScope,
  guard: SeoGuard
): Config {
  registerKeyphraseEndpoints(guard, scope, options.access);
  registerKeyphraseTools(guard, scope, options.access);
  registerLinkSuggestionsEndpoint(guard, scope);

  const collections = (incoming.collections ?? []).map((collection) => {
    if (!scope.collections.includes(collection.slug)) return collection;

    return {
      ...collection,
      hooks: {
        ...collection.hooks,
        afterDelete: [
          ...(collection.hooks?.afterDelete ?? []),
          createKeyphraseCleanupHook(guard, collection.slug),
        ],
      },
    };
  });

  return { ...incoming, collections: [...collections, createKeyphraseCollection(guard)] };
}
