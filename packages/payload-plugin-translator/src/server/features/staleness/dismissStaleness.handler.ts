import type { PayloadRequest } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index";
import { ServerResponse } from "../../shared/index";
import { mayInitiate } from "../../shared/access/permission";
import { NOT_FOUND } from "../../shared/http/readRefusals";
import { GlobalAddressSchema } from "../../shared/validation/index";
import { readLocales } from "../_lib/readLocales";
import { refusalOfUnavailable } from "../_lib/refusalOfUnavailable";
import { routeAddress } from "../_lib/routeAddress";

import {
  DismissGlobalStalenessInputSchema,
  DismissStalenessInputSchema,
  type StalenessConfig,
} from "./model";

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
    return await this.dismiss(
      req,
      { kind: "collection", collection: collection_slug, id: collection_id },
      target_lng
    );
  }

  async handleGlobal(req: PayloadRequest): Promise<Response> {
    const parsed = routeAddress(req, GlobalAddressSchema);
    if (!parsed.parsed) return parsed.refusal;

    const validationResult = DismissGlobalStalenessInputSchema.safeParse(await req.json?.());
    if (validationResult.error) {
      return ServerResponse.validationError(validationResult.error.issues);
    }
    return await this.dismiss(req, parsed.address, validationResult.data.target_lng);
  }

  private async dismiss(
    req: PayloadRequest,
    document: DocumentAddress,
    targetLng: string
  ): Promise<Response> {
    const unavailable = refusalOfUnavailable(document, this.config.managed, req.payload);
    if (unavailable) return unavailable;

    const locales = readLocales(req);
    if (!locales?.configured.includes(targetLng)) {
      return ServerResponse.badRequest(
        `target_lng "${targetLng}" is not one of this project's configured locales`
      );
    }

    const mayDismiss = await mayInitiate({
      payload: req.payload,
      document,
      user: req.user,
    });
    if (!mayDismiss) return ServerResponse.forbidden();

    const staleness = this.config.stalenessFactory(req.payload);
    const outcome = await staleness.dismiss(document, targetLng, locales.source, req.user);
    if (outcome === "source-unavailable") return ServerResponse.notFound(NOT_FOUND);
    return ServerResponse.success({ success: true });
  }
}
