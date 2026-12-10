import type { CollectionSlug, Payload } from "payload";

import type { DocumentId, LocaleCode } from "../../../types/wire/primitives.js";
import { localesHoldingContent } from "../../shared/payload/localesHoldingContent.js";
import { worldOfRegistered } from "../../shared/payload/worldOfCollection.js";

import type { EnqueueConfig } from "./model.js";
import type { LocaleScope } from "./ScopesByLocale.types.js";

type Asking = {
  payload: Payload;
  collectionSlug: CollectionSlug;
  ids: readonly DocumentId[];
  scopes: ReadonlyMap<LocaleCode, LocaleScope>;
  config: Pick<EnqueueConfig, "canHoldText" | "holdsText">;
};

export const localesHoldingNothing = async ({
  payload,
  collectionSlug,
  ids,
  scopes,
  config,
}: Asking): Promise<LocaleCode[]> => {
  const namingAddresses = [...scopes]
    .filter(([, scope]) => scope.filters.some((filter) => filter.kind === "leaves"))
    .map(([locale]) => locale);
  if (namingAddresses.length === 0) return [];

  if (!config.canHoldText(collectionSlug)) return [];

  const writeLandsInAnUnvalidatedDraft =
    worldOfRegistered(payload, { kind: "collection", collection: collectionSlug }).kind ===
    "layered";
  if (writeLandsInAnUnvalidatedDraft) return [];

  const holding = await localesHoldingContent({
    payload,
    documents: { kind: "collection", collection: collectionSlug, grantedIds: ids },
    locales: namingAddresses,
    holdsText: config.holdsText,
  });
  return namingAddresses.filter((locale) =>
    ids.some((id) => holding.get(locale)?.has(id) !== true)
  );
};
