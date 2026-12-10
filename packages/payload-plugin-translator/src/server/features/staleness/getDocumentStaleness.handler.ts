import type { PayloadRequest } from "payload";

import {
  type CollectionAddress,
  type DocumentAddress,
  type GlobalAddress,
  logFieldsOf,
} from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/index.js";
import { CollectionAddressSchema, GlobalAddressSchema } from "../../shared/validation/index.js";
import {
  readLocales,
  refusalOfUnavailable,
  requireReadableDocument,
  routeAddress,
  type ReadableDocument,
} from "../_lib/index.js";

import { asStalenessBody } from "./model.js";
import type { StalenessConfig } from "./model.js";

const NO_LOCALES = { locales: [] };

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
    if (!locales) return ServerResponse.success(NO_LOCALES);

    try {
      const found = await requireReadableDocument({
        req,
        document: address,
        sourceLocale: locales.source,
      });
      if (!found.readable) return ServerResponse.success(NO_LOCALES);
      return await this.stalenessOf(req, found.document, locales.source);
    } catch (error) {
      req.payload.logger.error({
        err: error,
        ...logFieldsOf(address),
        msg: "translator: failed to compute translation staleness",
      });
      return ServerResponse.success(NO_LOCALES);
    }
  }

  private async stalenessOf(
    req: PayloadRequest,
    readable: ReadableDocument,
    source: string
  ): Promise<Response> {
    const staleness = this.config.stalenessFactory(req.payload);
    const judged = await staleness.getStaleness(readable.address, source, req.user);
    return ServerResponse.success({ locales: judged.map(asStalenessBody) });
  }
}
