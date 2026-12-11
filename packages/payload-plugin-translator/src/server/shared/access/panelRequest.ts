import { sanitizeLocales, type Payload, type PayloadRequest, type SanitizedConfig } from "payload";

import type { PanelCollaborators } from "./PanelCollaborators.types.js";

type LocalesOfARouteWithoutAQuery = (args: {
  locale: null;
  fallbackLocale: null;
  localization: SanitizedConfig["localization"];
}) => { locale?: string | null; fallbackLocale?: PayloadRequest["fallbackLocale"] | null };

/**
 * Payload 3.90 types `locale` as `string`, but a route with no `?locale` passes `null`.
 */
const localesOfARouteWithoutAQuery = sanitizeLocales as unknown as LocalesOfARouteWithoutAQuery;

/**
 * A fresh request per gate call, so one gate's transaction or populated relationship never reaches
 * another's. `createLocalReq` always sets a locale; it is then overwritten with the one a route
 * without `?locale` gets, which may be `null`.
 */
export async function panelRequest(
  user: NonNullable<PayloadRequest["user"]>,
  panel: { headers: Headers; payload: Payload; i18n?: PayloadRequest["i18n"] },
  { buildRequest }: Pick<PanelCollaborators, "buildRequest">
): Promise<PayloadRequest> {
  const req = await buildRequest(
    { user, req: { headers: panel.headers, ...(panel.i18n ? { i18n: panel.i18n } : {}) } },
    panel.payload
  );
  const { locale, fallbackLocale } = localesOfARouteWithoutAQuery({
    locale: null,
    fallbackLocale: null,
    localization: panel.payload.config.localization,
  });
  req.locale = locale as PayloadRequest["locale"];
  req.fallbackLocale = fallbackLocale as PayloadRequest["fallbackLocale"];
  return req;
}
