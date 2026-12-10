import { z } from "zod";

import { DocumentIdSchema } from "../../shared/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { LanguageTable } from "../../../traversal/index.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

/**
 * The server reads `field_path` from the saved document in the project's default locale;
 * `source_lng` may be left out, and when sent must be that locale.
 */
const FieldRequestSchema = z.object({
  field_path: z.string().nonempty(),
  target_lng: z.string().nonempty(),
  source_lng: z.string().nonempty().optional(),
});

export const FieldTranslationInputSchema = FieldRequestSchema.extend({
  collection_slug: z.string().nonempty(),
  doc_id: DocumentIdSchema,
});

export const FieldTranslationGlobalInputSchema = FieldRequestSchema.strict();

export type FieldTranslationInput = z.infer<typeof FieldTranslationInputSchema>;

export type FieldRequest = z.infer<typeof FieldRequestSchema>;

export type FieldTranslationConfig = {
  managed: ManagedDocuments;
  schemaMap: CollectionSchemaMap;
  translationProvider: TranslationProvider;
  walk: LanguageTable;
  fieldTextLimit: number;
};
