import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, parseInput } from "../../shared/index.js";
import { actingAs } from "../../shared/payload/acting.js";

import { GetDocumentStalenessInputSchema } from "./model.js";
import type { StalenessConfig } from "./model.js";

/**
 * Reads per-locale staleness for a single document, as the caller. Best-effort: a recompute failure
 * (e.g. the consumer enabled provenance but has not run the SQL migration, so the sidecar table is
 * missing) degrades to an empty result and a log line - it must never fail the document panel.
 */
export class GetDocumentStalenessHandler {
  constructor(private readonly config: StalenessConfig) {}

  handle = async ({ params, req, principal }: PanelHandlerArgs<undefined>) => {
    const { collection_slug, collection_id } = parseInput(GetDocumentStalenessInputSchema, params);
    const collection = collectionOf(this.config.guard, collection_slug);

    try {
      const service = this.config.provenanceServiceFactory?.(req.payload);
      const locales = service
        ? await service.getStaleness(
            collection,
            collection_id,
            actingAs(req.payload, principal.user)
          )
        : [];
      return { data: { locales } };
    } catch (error) {
      req.payload.logger.error({
        err: error,
        collection,
        documentId: collection_id,
        msg: "translator: failed to compute translation staleness",
      });
      return { data: { locales: [] } };
    }
  };
}
