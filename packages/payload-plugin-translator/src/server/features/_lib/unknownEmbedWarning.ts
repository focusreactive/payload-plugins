import type { Payload } from "payload";

import type { ReportUnknownEmbed } from "../../../languages/index.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import { chainBefore } from "../../shared/payload/contribute.js";

const LEFT_UNTRANSLATED =
  "translator: rich text embeds a block the plugin was not given, so its text is left untranslated — declare it in buildConfig({ blocks }) or pass it in the plugin's `embeds` option";

/**
 * One warning per block slug for the life of the process: a walk meets the same embed in every
 * document that holds it. Silent until Payload's logger exists, which is before any walk can run.
 */
export function unknownEmbedWarning() {
  const warned = new Set<string>();
  let logger: Pick<Payload["logger"], "warn"> | null = null;

  const report: ReportUnknownEmbed = (slug) => {
    if (logger === null || warned.has(slug)) return;
    warned.add(slug);
    logger.warn({ block: slug, msg: LEFT_UNTRANSLATED });
  };

  const configure: ConfigModifier = (config) => {
    config.onInit = chainBefore(config.onInit, (payload) => {
      logger = payload.logger;
    });
    return config;
  };

  return { report, configure };
}
