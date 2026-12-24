import type { Payload, PayloadRequest } from "payload";

const EVERY_LOCALE = "all";
const NO_LOCALES: readonly string[] = [];

export const localeCodesKeyingValues = (req: PayloadRequest): readonly string[] => {
  if (req.locale !== EVERY_LOCALE) return NO_LOCALES;
  const { localization } = req.payload.config;
  return localization ? localization.localeCodes : NO_LOCALES;
};

export const localeOf = (req: PayloadRequest): string | undefined =>
  typeof req.locale === "string" && req.locale !== EVERY_LOCALE ? req.locale : undefined;

export type ProjectLocale = { locale: string | undefined };

/**
 * Reads a locale a request names. A project without localization has no locales, so a locale
 * sent to it is ignored (read as absent); a project with localization refuses an unknown one.
 * Returns null when the request must be refused.
 */
export const projectLocaleOf = (payload: Payload, asked: unknown): ProjectLocale | null => {
  if (asked === undefined) return { locale: undefined };
  if (typeof asked !== "string") return null;
  const { localization } = payload.config;
  if (!localization) return { locale: undefined };
  return localization.localeCodes.includes(asked) ? { locale: asked } : null;
};
