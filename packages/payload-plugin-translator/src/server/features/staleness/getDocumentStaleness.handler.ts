import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { CollectionAddressSchema } from "../../shared/validation/index.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";
import { readLocales } from "../_lib/readLocales.js";

import { asStalenessBody } from "./model.js";
import type { StalenessConfig } from "./model.js";

/**
 * Never 500s the document panel: a failure to compute, a missing provenance table included,
 * answers an empty list and a log line.
 */
export class GetDocumentStalenessHandler {
  private readonly config: StalenessConfig;

  constructor(config: StalenessConfig) {
    this.config = config;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = CollectionAddressSchema.safeParse(req.routeParams);
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }

    const address = validationResult.data;
    if (!isCollectionAvailable(address.collection, this.config.availableCollections)) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const locales = readLocales(req);
    if (!locales) return ServerResponse.success({ locales: [] });

    try {
      const staleness = this.config.stalenessFactory(req.payload);
      const judged = await staleness.getStaleness(address, locales.source, req.user);
      return ServerResponse.success({ locales: judged.map(asStalenessBody) });
    } catch (error) {
      req.payload.logger.error({
        err: error,
        collection: address.collection,
        documentId: address.id,
        msg: "translator: failed to compute translation staleness",
      });
      return ServerResponse.success({ locales: [] });
    }
  }
}
