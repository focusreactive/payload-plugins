import type { PayloadRequest } from "payload";

import {
  type CollectionAddress,
  type DocumentAddress,
  type GlobalAddress,
  storedKeyOf,
} from "../../../core/domain/document-address/index";
import { ServerResponse } from "../../shared/index";
import { CollectionAddressSchema, GlobalAddressSchema } from "../../shared/validation/index";
import {
  type RunRecordStoreFactory,
  latestPerTargetLocale,
  reportedRuns,
} from "../../modules/runs/index";
import {
  readLocales,
  refusalOfUnavailable,
  requireReadableDocument,
  routeAddress,
  type ReadableDocument,
} from "../_lib/index";

import { runToStatusItem, type GetDocumentStatusConfig } from "./model";

/** What each locale of a document is doing. */
export class GetDocumentStatusHandler {
  private readonly config: GetDocumentStatusConfig;
  private readonly runRecordStoreFactory: RunRecordStoreFactory;

  constructor(config: GetDocumentStatusConfig, runRecordStoreFactory: RunRecordStoreFactory) {
    this.config = config;
    this.runRecordStoreFactory = runRecordStoreFactory;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<CollectionAddress>(req, CollectionAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress<GlobalAddress>(req, GlobalAddressSchema);
    if (!parsed.parsed) return parsed.refusal;
    return await this.answer(req, parsed.address);
  }

  private async answer(req: PayloadRequest, address: DocumentAddress): Promise<Response> {
    const unavailable = refusalOfUnavailable(address, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const locales = readLocales(req);
    if (!locales) return ServerResponse.success([]);

    const found = await requireReadableDocument({
      req,
      document: address,
      sourceLocale: locales.source,
    });
    if (!found.readable) return ServerResponse.success([]);

    return ServerResponse.success(await this.statusOf(req, found.document));
  }

  private async statusOf(req: PayloadRequest, readable: ReadableDocument) {
    const rows = await this.runRecordStoreFactory(req.payload).findByDocument(
      storedKeyOf(readable.address)
    );
    return latestPerTargetLocale(reportedRuns(rows)).map(runToStatusItem);
  }
}
