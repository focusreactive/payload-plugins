import type { Payload } from "payload";
import type { CommentsPluginConfigStorage } from "../../types";

export function getCommentsPluginConfig(payload: Payload): CommentsPluginConfigStorage {
  return (payload.config.admin?.custom?.commentsPlugin as CommentsPluginConfigStorage) ?? {};
}

/**
 * Collections the plugin was configured for (resolved from the server-side
 * Payload config, never from the request).
 */
export function getEnabledCollectionSlugs(payload: Payload): Set<string> {
  return new Set(getCommentsPluginConfig(payload).collections);
}

export function getEnabledGlobalSlugs(payload: Payload): Set<string> {
  return new Set(getCommentsPluginConfig(payload).globals);
}
