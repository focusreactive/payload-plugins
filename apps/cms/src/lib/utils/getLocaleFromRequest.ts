import { hasLocale } from "next-intl";
import type { PayloadRequest } from "payload";

import { I18N_CONFIG } from "@/lib/config/i18n";
import type { Locale } from "@/lib/types";
import { routing } from "@/lib/i18n/routing";

export function getLocaleFromRequest(req: PayloadRequest): Locale {
  const locale = [req.locale, req.searchParams?.get("locale")].find((candidate) =>
    hasLocale(routing.locales, candidate)
  );

  return (locale ?? I18N_CONFIG.defaultLocale) as Locale;
}
