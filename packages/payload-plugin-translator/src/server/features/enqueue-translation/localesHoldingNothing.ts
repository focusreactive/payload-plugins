import type { Payload } from "payload";

import type { LocaleCode } from "../../../types/wire/primitives.js";
import {
  localesHoldingContent,
  storedAs,
  type DocumentsAsked,
} from "../../shared/payload/localesHoldingContent.js";
import { worldOfRegistered } from "../../shared/payload/worldOfCollection.js";

import type { EnqueueConfig } from "./model.js";
import type { LocaleScope } from "./ScopesByLocale.types.js";

type Asking = {
  payload: Payload;
  documents: DocumentsAsked;
  scopes: ReadonlyMap<LocaleCode, LocaleScope>;
  config: Pick<EnqueueConfig, "canHoldText" | "holdsText">;
};

export const localesHoldingNothing = async ({
  payload,
  documents,
  scopes,
  config,
}: Asking): Promise<LocaleCode[]> => {
  const namingAddresses = [...scopes]
    .filter(([, scope]) => scope.filters.some((filter) => filter.kind === "leaves"))
    .map(([locale]) => locale);
  if (namingAddresses.length === 0) return [];

  const { slug, ids } = storedAs(documents);
  if (!config.canHoldText(slug)) return [];

  const writeLandsInAnUnvalidatedDraft = worldOfRegistered(payload, documents).kind === "layered";
  if (writeLandsInAnUnvalidatedDraft) return [];

  const holding = await localesHoldingContent({
    payload,
    documents,
    locales: namingAddresses,
    holdsText: config.holdsText,
  });
  return namingAddresses.filter((locale) =>
    ids.some((id) => holding.get(locale)?.has(id) !== true)
  );
};
