import type { TFunction } from "@payloadcms/translations";
import type { Config } from "payload";

import { NAMESPACE } from "./constants.js";
import { en as dashboard } from "./dashboard/translations.js";
import { en as list } from "./list/translations.js";
import { en as settings } from "./settings/translations.js";
import { en as sidebar } from "./sidebar/translations.js";
import { en as topbar } from "./topbar/translations.js";
import { en as ui } from "./ui/translations.js";

export const en = { ...sidebar, ...dashboard, ...ui, ...topbar, ...settings, ...list };

type PluralBase<K> = K extends `${infer Base}_${"one" | "other"}` ? Base : never;

export type KitKey = keyof typeof en | PluralBase<keyof typeof en>;

export const kitText = (t: TFunction<never>, key: KitKey, vars?: Record<string, unknown>): string =>
  // Payload types t() for its own keys only; withTranslations adds the kit's under NAMESPACE.
  t(`${NAMESPACE}:${key}` as never, vars);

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
