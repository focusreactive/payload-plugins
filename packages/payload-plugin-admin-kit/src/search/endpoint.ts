import { getTranslation } from "@payloadcms/translations";
import { Forbidden, type Endpoint, type PayloadRequest, type SelectIncludeType } from "payload";
import { formatAdminURL } from "payload/shared";

import { SEARCH_LIMIT, SEARCH_PATH, SEARCH_QUERY } from "../constants.js";
import { findAsViewer } from "../data.js";
import { allowedFor, viewerRoles } from "../roles.js";
import type { AdminKitOptions, Image, SearchGroup, SearchSource } from "../types.js";

type Doc = Record<string, unknown>;

const valueAt = (doc: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => {
    const current = Array.isArray(value) ? value[0] : value;
    return current && typeof current === "object" ? (current as Doc)[key] : undefined;
  }, doc);

const selectFor = (paths: string[]): SelectIncludeType => {
  const select: SelectIncludeType = {};
  for (const path of paths) {
    const keys = path.split(".");
    let level = select;
    keys.forEach((key, index) => {
      if (index === keys.length - 1) {
        level[key] = true;
        return;
      }
      const next = level[key];
      const child = next && typeof next === "object" ? next : {};
      level[key] = child;
      level = child;
    });
  }
  return select;
};

const text = (value: unknown): string | undefined =>
  typeof value === "string" || typeof value === "number" ? String(value) : undefined;

const imageOf = (value: unknown, alt: string): Image | undefined => {
  const upload = (Array.isArray(value) ? value[0] : value) as Doc | undefined;
  if (!(upload && typeof upload === "object")) {
    return undefined;
  }
  const thumbnail = valueAt(upload, "sizes.thumbnail.url");
  const src = text(thumbnail) ?? text(upload.url);
  return src ? { src, alt: text(upload.alt) ?? alt } : undefined;
};

const searchSource = async (
  req: PayloadRequest,
  source: SearchSource,
  q: string
): Promise<SearchGroup | undefined> => {
  const config = req.payload.collections[source.collection]?.config;
  if (!config) {
    return undefined;
  }
  const titlePath = source.title ?? config.admin?.useAsTitle ?? "id";
  const paths = [titlePath, source.subtitle, source.image].filter(
    (path): path is string => Boolean(path) && path !== "id"
  );
  const { docs } = await findAsViewer(req, {
    collection: source.collection,
    where: { or: source.fields.map((field) => ({ [field]: { like: q } })) },
    limit: Math.min(source.limit ?? SEARCH_LIMIT, SEARCH_LIMIT),
    depth: source.image ? 1 : 0,
    select: selectFor(paths),
  });
  if (docs.length === 0) {
    return undefined;
  }
  const adminRoute = req.payload.config.routes.admin;
  return {
    group: source.collection,
    label: getTranslation(source.label ?? config.labels.plural, req.i18n),
    items: docs.map((doc: Doc) => {
      const id = String(doc.id);
      const title = text(valueAt(doc, titlePath)) ?? id;
      const subtitle = source.subtitle ? text(valueAt(doc, source.subtitle)) : undefined;
      const image = source.image ? imageOf(valueAt(doc, source.image), title) : undefined;
      return {
        id,
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(image ? { image } : {}),
        href: formatAdminURL({
          adminRoute,
          path: `/collections/${source.collection}/${encodeURIComponent(id)}`,
        }),
      };
    }),
  };
};

export const searchEndpoint = (options: AdminKitOptions): Endpoint & { method: "get" } => ({
  path: SEARCH_PATH,
  method: "get",
  handler: async (req) => {
    const { user } = req;
    if (!user || user.collection !== req.payload.config.admin.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const q = (req.searchParams?.get("q") ?? "").trim().slice(0, SEARCH_QUERY.max);
    if (q.length < SEARCH_QUERY.min) {
      return Response.json({ groups: [] });
    }
    const roles = viewerRoles(options, user);
    const sources = (options.search?.sources ?? []).filter((source) =>
      allowedFor(source.roles, roles)
    );
    const groups = await Promise.all(
      sources.map((source) =>
        searchSource(req, source, q).catch((error: unknown) => {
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
    return Response.json({
      groups: groups.filter((group): group is SearchGroup => group !== undefined),
    });
  },
});
