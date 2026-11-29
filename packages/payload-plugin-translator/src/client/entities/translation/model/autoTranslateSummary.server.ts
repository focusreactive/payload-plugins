import { getAutoTranslateConfig } from "../../../../core/domain/auto-translate/index.js";
import type { AutoTranslateFacts } from "../../../../types/wire/TranslateKitConfig.js";

export function resolveAutoTranslateSummary(
  collection: { custom?: Record<string, unknown> } | undefined,
  defaultLocale: string | undefined
): AutoTranslateFacts | null {
  if (!collection) return null;

  const config = getAutoTranslateConfig(collection);
  if (!config) return null;

  if (defaultLocale === undefined) return null;

  const targets = config.targets.filter((target) => target !== defaultLocale);
  if (targets.length === 0) return null;

  return { source: defaultLocale, targets };
}
