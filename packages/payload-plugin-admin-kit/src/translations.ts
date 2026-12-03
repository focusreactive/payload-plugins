import type { Config } from "payload";

import { NAMESPACE } from "./constants.js";
import { en as dashboard } from "./dashboard/translations.js";
import { en as list } from "./list/translations.js";
import { en as settings } from "./settings/translations.js";
import { en as sidebar } from "./sidebar/translations.js";
import { en as topbar } from "./topbar/translations.js";
import { en as ui } from "./ui/translations.js";

export const en = { ...sidebar, ...dashboard, ...ui, ...topbar, ...settings, ...list };

export type KitKey = keyof typeof en;

export const withTranslations = (config: Config): Config => {
  const translations = (config.i18n?.translations ?? {}) as Record<string, Record<string, unknown>>;
  const languages = new Set([
    "en",
    config.i18n?.fallbackLanguage ?? "en",
    ...Object.keys(config.i18n?.supportedLanguages ?? {}),
    ...Object.keys(translations),
  ]);
  return {
    ...config,
    i18n: {
      ...config.i18n,
      translations: Object.fromEntries(
        [...languages].map((language) => {
          const current = translations[language] ?? {};
          const own = (current[NAMESPACE] as object | undefined) ?? {};
          return [language, { ...current, [NAMESPACE]: { ...en, ...own } }];
        })
      ) as NonNullable<Config["i18n"]>["translations"],
    },
  };
};
