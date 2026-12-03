import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf, parseInput } from "../../shared/index.js";
import { actingAs } from "../../shared/payload/acting.js";

import { GetDocumentStalenessInputSchema } from "./model.js";
import type { StalenessConfig } from "./model.js";

/** Best-effort: a recompute failure, such as an unmigrated sidecar table, must not fail the panel. */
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
