import { z } from "zod";
import type { CollectionSlug } from "payload";

import { MOST_IDS_A_PAGE_MAY_ASK_ABOUT } from "../../../types/wire/ListTranslationState.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { ProvenanceAccess } from "../../modules/plugin-config/index.js";
import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText.js";

export const GetListStateInputSchema = z.object({
  collection_slug: z.string().nonempty(),
});

/**
 * Rows answer in the order asked, so a duplicate id drops to its first occurrence.
 */
export const AskedIdsSchema = z
  .string()
  .optional()
  .transform((raw) => [
    ...new Set(
      (raw ?? "")
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  ])
  .refine((ids) => ids.length <= MOST_IDS_A_PAGE_MAY_ASK_ABOUT, {
    message: `A list read answers about at most ${MOST_IDS_A_PAGE_MAY_ASK_ABOUT} documents; ask for one page at a time.`,
  });

export const AskedUnmatchedSchema = z
  .string()
  .optional()
  .transform((raw) => raw === "1");

export type GetListStateConfig = {
  availableCollections: ReadonlySet<string>;
  schemaMap: CollectionSchemaMap;
  holdsText: TranslatableTextPresence;
  failedWindowMs: number;
  provenance?: ProvenanceAccess;
};
