import type { CollectionSlug, PayloadRequest } from "payload";

import { ServerResponse } from "../../shared/index.js";
import { Locales } from "../../../core/domain/locales/index.js";
import type { EnqueueAsk } from "./model.js";

type RunLocales =
  | { resolved: true; sourceLng: string; targets: string[] }
  | { resolved: false; refusal: Response };

export const runLocales = (
  req: PayloadRequest,
  collectionSlug: CollectionSlug,
  asked: EnqueueAsk["target_lng"]
): RunLocales => {
  const localization = req.payload.config?.localization;
  const knownLocales = Locales.knownCodes(localization);
  if (!localization || !knownLocales) {
    return {
      resolved: false,
      refusal: ServerResponse.badRequest(
        "Localization is not enabled in this Payload config; there are no target locales to translate into"
      ),
    };
  }

  const sourceLng = localization.defaultLocale;
  const { targets, droppedUnknown } = Locales.resolveTargets({
    target_lng: asked,
    source_lng: sourceLng,
    knownLocales,
  });
  if (droppedUnknown.length > 0) {
    req.payload.logger?.warn(
      `[payload-plugin-translator] enqueue on "${collectionSlug}": ignoring unknown target locale(s) ${droppedUnknown.join(
        ", "
      )} (configured locales: ${[...knownLocales].join(", ")}).`
    );
  }

  if (targets.length === 0) {
    return {
      resolved: false,
      refusal: ServerResponse.badRequest(
        "No valid target locales to translate into (all requested locales were the source or unknown)"
      ),
    };
  }
  return { resolved: true, sourceLng, targets };
};
