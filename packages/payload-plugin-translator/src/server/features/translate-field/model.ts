import { z } from "zod";

import { DocumentIdSchema } from "../../shared/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { LanguageTable } from "../../../traversal/index.js";

/**
 * Max serialized size of the value the endpoint will translate — the value read from the
 * source-locale document (the request body no longer carries one; this is from-locale only). The
 * field endpoint is synchronous — it holds the request for the whole translation — so an unbounded
 * payload is a DoS surface. 256 KiB comfortably covers a long `richText` document; still a guard,
 * not yet configurable.
 */
export const MAX_FIELD_VALUE_BYTES = 256 * 1024;

/**
 * Request body for `POST {basePath}/field`. Snake_case to match the other translator routes.
 *
 * The server reads `field_path` from the saved document `doc_id` in the project's default locale;
 * `source_lng` may be left out, and when sent must be that locale. `doc_id` reuses
 * {@link DocumentIdSchema} — the canonical id guard, ID-format-agnostic (string UUID/ObjectId or
 * numeric autoincrement), normalized to a string.
 */
export const FieldTranslationInputSchema = z.object({
  collection_slug: z.string().nonempty(),
  field_path: z.string().nonempty(),
  target_lng: z.string().nonempty(),
  source_lng: z.string().nonempty().optional(),
  doc_id: DocumentIdSchema,
});

export type FieldTranslationInput = z.infer<typeof FieldTranslationInputSchema>;

export type FieldTranslationConfig = {
  schemaMap: CollectionSchemaMap;
  translationProvider: TranslationProvider;
  walk: LanguageTable;
};
