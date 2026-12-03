import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { collectionOf } from "../../shared/index.js";
import { extractLocaleCodes } from "../../modules/auto-translate/index.js";
import type { LocalizationLike } from "../../modules/auto-translate/index.js";
import { actingAs } from "../../shared/payload/acting.js";
import { mayWrite } from "../translate-document/translationPermission.js";

import type { DismissStalenessInput, StalenessConfig } from "./model.js";

/**
 * Dismisses (acknowledges) staleness of one target locale for a document. Dismissing changes what
 * editors are told about that locale, so it takes the right to edit the document in that locale.
 */
export class DismissStalenessHandler {
  constructor(private readonly config: StalenessConfig) {}

  handle = async ({ input, req, principal }: PanelHandlerArgs<DismissStalenessInput>) => {
    const { collection_slug, collection_id, target_lng } = input;
    const collection = collectionOf(this.config.guard, collection_slug);
    const knownLocales = extractLocaleCodes(
      req.payload.config?.localization as LocalizationLike | undefined
    );
    if (!knownLocales?.has(target_lng)) {
      throw new GuardError(400, "The target locale is not one of this project's locales");
    }
    const acting = actingAs(req.payload, principal.user);

    const allowed = await mayWrite({
      acting,
      collection,
      id: collection_id,
      data: {},
      locale: target_lng,
    });
    if (!allowed) throw new GuardError(403, "Forbidden");

    const service = this.config.provenanceServiceFactory?.(req.payload);
    await service?.dismiss(
      { collectionSlug: collection, documentId: collection_id, targetLocale: target_lng },
      acting
    );
    return { data: { success: true } };
  };
}
