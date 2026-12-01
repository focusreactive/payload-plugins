import type { Config } from "payload";

import { NAMESPACE } from "./constants.js";
import { en as dashboard } from "./dashboard/translations.js";
import { en as sidebar } from "./sidebar/translations.js";

export const en = { ...sidebar, ...dashboard };

export const withTranslations = (config: Config): Config => {
  const translations = (config.i18n?.translations ?? {}) as Record<string, Record<string, unknown>>;
  return {
    ...config,
    i18n: {
      ...config.i18n,
      translations: Object.fromEntries(
        [...new Set(["en", ...Object.keys(translations)])].map((locale) => {
          const current = translations[locale] ?? {};
          const own = (current[NAMESPACE] as object | undefined) ?? {};
          return [locale, { ...current, [NAMESPACE]: { ...en, ...own } }];
        })
      ) as NonNullable<Config["i18n"]>["translations"],
    },
  };
};
