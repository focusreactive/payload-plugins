import type { Config } from "payload";

import { en } from "./messages/en.js";
import type { Translations } from "./translate.js";
import { bundledMessages, messagesOf, TRANSLATION_NAMESPACE } from "./translate.js";

export function mergeTranslations(
  i18n: Config["i18n"],
  overrides: Translations = {}
): NonNullable<Config["i18n"]> {
  const existing = (i18n?.translations ?? {}) as Record<string, Record<string, unknown>>;
  const languages = new Set([
    ...Object.keys(i18n?.supportedLanguages ?? { en: true }),
    ...Object.keys(existing),
    ...Object.keys(overrides),
  ]);
  const translations = Object.fromEntries(
    [...languages].map((language) => {
      const current = existing[language];
      return [
        language,
        {
          ...current,
          [TRANSLATION_NAMESPACE]: {
            ...en,
            ...bundledMessages(language),
            ...messagesOf(current?.[TRANSLATION_NAMESPACE]),
            ...messagesOf(overrides[language]),
          },
        },
      ];
    })
  );
  return { ...i18n, translations };
}
