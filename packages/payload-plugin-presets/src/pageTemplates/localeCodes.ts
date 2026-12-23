interface Localization {
  locales: readonly (string | { code: string })[];
}

export const localeCodesOf = (
  localization: Localization | false | undefined
): string[] | undefined =>
  localization
    ? localization.locales.map((locale) => (typeof locale === "string" ? locale : locale.code))
    : undefined;
