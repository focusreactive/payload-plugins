import type { PayloadRequest } from "payload";

import type { CollectionAddress } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/index.js";
import { mayInitiate } from "../../shared/access/permission.js";
import { NOT_FOUND } from "../../shared/http/readRefusals.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";
import { readLocales } from "../_lib/readLocales.js";

import { DismissStalenessInputSchema } from "./model.js";
import type { StalenessConfig } from "./model.js";

export class DismissStalenessHandler {
  private readonly config: StalenessConfig;

  constructor(config: StalenessConfig) {
    this.config = config;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const validationResult = DismissStalenessInputSchema.safeParse(await req.json?.());
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }

    const { collection_slug, collection_id, target_lng } = validationResult.data;
    const document: CollectionAddress = {
      kind: "collection",
      collection: collection_slug,
      id: collection_id,
    };
    if (!isCollectionAvailable(document.collection, this.config.availableCollections)) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const locales = readLocales(req);
    if (!locales?.configured.includes(target_lng)) {
      return ServerResponse.badRequest(
        `target_lng "${target_lng}" is not one of this project's configured locales`
      );
    }

    const mayDismiss = await mayInitiate({
      payload: req.payload,
      document,
      user: req.user,
    });
    if (!mayDismiss) return ServerResponse.forbidden();

    const staleness = this.config.stalenessFactory(req.payload);
    const outcome = await staleness.dismiss(document, target_lng, locales.source, req.user);
    if (outcome === "source-unavailable") return ServerResponse.notFound(NOT_FOUND);
    return ServerResponse.success({ success: true });
  }
}
