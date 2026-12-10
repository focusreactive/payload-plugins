import { getAutoTranslateConfig } from "../../../../core/domain/auto-translate/index.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { AutoTranslateFacts } from "../../../../types/wire/TranslateKitConfig.js";

export function resolveAutoTranslateSummary(
  collection: { custom?: Record<string, unknown> },
  defaultLocale: LocaleCode
): AutoTranslateFacts | null {
  const config = getAutoTranslateConfig(collection);
  if (!config) return null;

  const targets = config.targets.filter((target) => target !== defaultLocale);
  if (targets.length === 0) return null;

  return { source: defaultLocale, targets };
}
