import type { CollectionSlug, PayloadRequest } from "payload";

import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/index.js";
import { CollectionAddressSchema } from "../../shared/validation/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { isCollectionAvailable } from "../_lib/collection-utils.js";
import { visibleIds } from "../../shared/payload/collections.js";

import { latestPerTargetLocale, reportedRuns } from "../../modules/runs/index.js";

import { runToStatusItem } from "./model.js";
import type { GetDocumentStatusConfig } from "./model.js";

/** What each locale of a document is doing. */
export class GetDocumentStatusHandler {
  private readonly config: GetDocumentStatusConfig;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(config: GetDocumentStatusConfig, runRecordStoreFactory: RunRecordStoreFactory) {
    this.config = config;
    this.runRecordStoreFactory = runRecordStoreFactory;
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

    const visible = await visibleIds(
      req.payload,
      address.collection as CollectionSlug,
      [address.id],
      req.user
    );
    if (!visible.has(address.id)) return ServerResponse.success([]);

    const rows = await this.runRecordStoreFactory(req.payload).findByDocument(storedKeyOf(address));

    return ServerResponse.success(latestPerTargetLocale(reportedRuns(rows)).map(runToStatusItem));
  }
}
