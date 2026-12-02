import type { Payload } from "payload";
import type { CommentsPluginConfigStorage } from "../../types";

export function getCommentsPluginConfig(payload: Payload): CommentsPluginConfigStorage {
  return (payload.config.admin?.custom?.commentsPlugin as CommentsPluginConfigStorage) ?? {};
}

/**
 * Every collection that can carry comments: all collections in the Payload
 * config when the plugin was applied (resolved server-side, never from the
 * request). This is NOT an allow-list of "configured" collections — use
 * `getTitleFieldConfig` for that.
 */
export function getCommentableCollectionSlugs(payload: Payload): Set<string> {
  return new Set(getCommentsPluginConfig(payload).collections);
}

/** Every global that can carry comments (all globals in the Payload config). */
export function getCommentableGlobalSlugs(payload: Payload): Set<string> {
  return new Set(getCommentsPluginConfig(payload).globals);
}

/**
 * Collections with an explicitly configured title field (`collections[].titleField`
 * in the plugin options), keyed by slug. Only these are ever read for document titles.
 */
export function getTitleFieldConfig(payload: Payload): Map<string, string> {
  const titleFields = getCommentsPluginConfig(payload).documentTitleFields ?? {};

  return new Map(
    Object.entries(titleFields).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""
    )
  );
}
