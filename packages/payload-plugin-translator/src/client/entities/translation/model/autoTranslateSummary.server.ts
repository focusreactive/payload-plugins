import { getAutoTranslateConfig } from "../../../../core/domain/auto-translate/index.js";
import { Locales } from "../../../../core/domain/locales/index.js";
import type { AutoTranslateFacts } from "../../../../types/wire/TranslateKitConfig.js";

export function resolveAutoTranslateSummary(
  collection: { custom?: Record<string, unknown> } | undefined,
  defaultLocale: string | undefined
): AutoTranslateFacts | null {
  if (!collection) return null;

  const config = getAutoTranslateConfig(collection);
  if (!config) return null;

  const source = Locales.resolveSource({
    configured: config.sourceLocale,
    localization: defaultLocale === undefined ? undefined : { defaultLocale },
  });
  if (!source) return null;

  const targets = config.targets.filter((target) => target !== source);
  if (targets.length === 0) return null;

  return { source, targets };
}
