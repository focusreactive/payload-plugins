import type { PayloadRequest } from "payload";

import { Locales } from "../../../core/domain/locales/index.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";

export type ReadLocales = {
  source: LocaleCode;
  targets: LocaleCode[];
  configured: LocaleCode[];
};

export function readLocales(req: PayloadRequest): ReadLocales | null {
  const localization = req.payload.config.localization;
  const known = Locales.knownCodes(localization);
  if (!localization || !known) return null;

  const source = localization.defaultLocale;
  const configured = [...known];
  return { source, targets: configured.filter((locale) => locale !== source), configured };
}

export type RefusalOfAnotherSource = (
  asked: LocaleCode | undefined,
  original: LocaleCode
) => string | null;

export const refusalOfAnotherSource: RefusalOfAnotherSource = (asked, original) => {
  if (asked === undefined || asked === original) return null;
  return `source_lng "${asked}" is not this project's original locale "${original}". Translations are made from the original only — leave source_lng out, or send the original.`;
};
