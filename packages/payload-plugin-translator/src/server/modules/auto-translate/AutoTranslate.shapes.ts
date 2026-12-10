import type { CollectionAfterChangeHook } from "payload";

import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

/** The slice of a Payload collection that auto-translate's config-time wiring reads and mutates. */
type AutoTranslateManagedEntry = {
  slug: string;
  hooks?: { afterChange?: CollectionAfterChangeHook[] };
  custom?: Record<string, unknown>;
};

export type AutoTranslateManagedConfig = {
  collections?: AutoTranslateManagedEntry[];
};

export type AutoTranslateModule = {
  configure(managed: ManagedDocuments): ConfigModifier;
};
