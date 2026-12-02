import { z } from "zod";
import { JobIdSchema } from "../../shared/index.js";
import type { TranslatorGuard } from "../../shared/index.js";
import type { TranslationContext } from "../../modules/translation-levels/index.js";

/**
 * Route params for reading a document's per-locale staleness.
 *
 * `collection_id` accepts any shape Payload allows as a document id — see {@link JobIdSchema}.
 */
export const GetDocumentStalenessInputSchema = z.object({
  collection_id: JobIdSchema,
  collection_slug: z.string().nonempty(),
});

/** Body for dismissing (acknowledging) staleness of one target locale. */
export const DismissStalenessInputSchema = z.object({
  collection_id: JobIdSchema,
  collection_slug: z.string().nonempty(),
  target_lng: z.string().nonempty(),
});

export type DismissStalenessInput = z.infer<typeof DismissStalenessInputSchema>;

/**
 * `provenanceServiceFactory` is absent when provenance is disabled - the handlers then report no
 * staleness (empty), so the endpoint contract stays stable either way.
 */
export type StalenessConfig = Pick<TranslationContext, "provenanceServiceFactory"> & {
  guard: TranslatorGuard;
};
