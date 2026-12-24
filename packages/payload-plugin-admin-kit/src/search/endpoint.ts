import type { PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import { getTranslation } from "@payloadcms/translations";
import { Forbidden, type PayloadRequest } from "payload";

import { READ_LIMIT_MS, SEARCH_LIMIT, SEARCH_QUERY } from "../constants";
import { thumbnailAt } from "../image";
import { selectOf, valueAt } from "../paths";
import { allowedFor, viewerRoles } from "../roles";
import { withTimeLimit } from "../time-limit";
import type { AdminKitOptions, SearchGroup, SearchResponse, SearchSource } from "../types";
import { viewerList } from "../viewer-list";

const textAt = (doc: unknown, path: string): string | undefined => {
  const value = valueAt(doc, path);
  return typeof value === "string" || typeof value === "number" ? String(value) : undefined;
};

const searchSource = async (
  req: PayloadRequest,
  source: SearchSource,
  q: string
): Promise<SearchGroup | undefined> => {
  const { collection, fields, subtitle, image } = source;
  const config = req.payload.collections[collection]?.config;
  if (!config) {
    return undefined;
  }
  const titlePath = source.title ?? config.admin?.useAsTitle ?? "id";
  const list = viewerList(req, {
    collection,
    where: { or: fields.map((field) => ({ [field]: { like: q } })) },
  });
  const { docs } = await list.rows({
    limit: Math.min(source.limit ?? SEARCH_LIMIT, SEARCH_LIMIT),
    depth: image ? 1 : 0,
    select: selectOf([titlePath, subtitle, image]),
  });
  if (docs.length === 0) {
    return undefined;
  }

  return {
    group: collection,
    label: getTranslation(source.label ?? config.labels.plural, req.i18n),
    items: docs.map((doc) => {
      const id = String(doc.id);
      const title = textAt(doc, titlePath) ?? id;
      const below = subtitle ? textAt(doc, subtitle) : undefined;
      const thumbnail = image ? thumbnailAt(doc, image, title) : undefined;
      return {
        id,
        title,
        ...(below ? { subtitle: below } : {}),
        ...(thumbnail ? { image: thumbnail } : {}),
        href: list.documentHref(id),
      };
    }),
  };
};

// Payload passes on a locale it does not know when fallback is off, and "all" gives objects for titles.
const singleLocale = ({ locale, payload }: PayloadRequest): PayloadRequest["locale"] => {
  const { localization } = payload.config;
  return localization && !localization.localeCodes.includes(String(locale))
    ? localization.defaultLocale
    : locale;
};

export const parseSearchQuery = (query: unknown): string => {
  const { q } = (query ?? {}) as { q?: unknown };
  return typeof q === "string" ? q.trim().slice(0, SEARCH_QUERY.max) : "";
};

export const searchHandler =
  (options: AdminKitOptions) =>
  async ({ input: q, req }: PanelHandlerArgs<string>): Promise<SearchResponse> => {
    if (q.length < SEARCH_QUERY.min) {
      return { groups: [] };
    }
    req.locale = singleLocale(req);

    const roles = viewerRoles(options, req.user);
    const sources = (options.search?.sources ?? []).filter((source) =>
      allowedFor(source.roles, roles)
    );
    const groups = await Promise.all(
      sources.map((source) =>
        withTimeLimit(searchSource(req, source, q), READ_LIMIT_MS.page).catch((error: unknown) => {
          if (!(error instanceof Forbidden)) {
            req.payload.logger.error({
              err: error,
              msg: `admin-kit: search failed for "${source.collection}"`,
            });
          }
          return undefined;
        })
      )
    );
    return { groups: groups.filter((group): group is SearchGroup => group !== undefined) };
  };
