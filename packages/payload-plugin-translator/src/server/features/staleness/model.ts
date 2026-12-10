import { z } from "zod";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import { DocumentIdSchema } from "../../shared/index.js";
import type { LeafAddress } from "../../../core/domain/content-projection/idPath.js";
import type { DocumentStalenessFactory, LocaleStaleness } from "../../modules/provenance/index.js";

export const DismissStalenessInputSchema = z.object({
  collection_id: DocumentIdSchema,
  collection_slug: z.string().nonempty(),
  target_lng: z.string().nonempty(),
});

export const DismissGlobalStalenessInputSchema = z
  .object({ target_lng: z.string().nonempty() })
  .strict();

/** One locale's staleness on the wire. `changed_leaves` is absent, not empty, when nothing is known about which leaves moved. */
type StalenessLocaleBody = {
  target_lng: string;
  source_lng: string;
  is_stale: boolean;
  translated_at: string;
  changed_leaves?: LeafAddress[];
};

export const asStalenessBody = (locale: LocaleStaleness): StalenessLocaleBody => ({
  target_lng: locale.targetLocale,
  source_lng: locale.sourceLocale,
  is_stale: locale.isStale,
  translated_at: locale.translatedAt,
  ...(locale.changedLeaves === undefined ? {} : { changed_leaves: locale.changedLeaves }),
});

export type StalenessConfig = {
  stalenessFactory: DocumentStalenessFactory;
  managed: ManagedDocuments;
};
