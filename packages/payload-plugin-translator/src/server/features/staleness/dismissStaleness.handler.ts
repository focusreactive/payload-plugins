import type { PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { mayInitiate } from "../../shared/access/permission.js";
import { NOT_FOUND } from "../../shared/http/readRefusals.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";
import { Locales } from "../../../core/domain/locales/index.js";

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
    const collectionSlug = isCollectionAvailable(collection_slug, this.config.availableCollections);
    if (!collectionSlug) {
      return ServerResponse.badRequest("Collection not available for translation");
    }

    const knownLocales = Locales.knownCodes(req.payload.config.localization);
    if (!knownLocales?.has(target_lng)) {
      return ServerResponse.badRequest(
        `target_lng "${target_lng}" is not one of this project's configured locales`
      );
    }

    const mayDismiss = await mayInitiate({
      payload: req.payload,
      collection: collectionSlug,
      id: collection_id,
      user: req.user,
    });
    if (!mayDismiss) return ServerResponse.forbidden();

    const staleness = this.config.stalenessFactory(req.payload);
    const outcome = await staleness.dismiss(
      {
        collectionSlug: collectionSlug,
        documentId: collection_id,
        targetLocale: target_lng,
      },
      req.user
    );
    if (outcome === "source-unavailable") return ServerResponse.notFound(NOT_FOUND);
    return ServerResponse.success({ success: true });
  }
}
