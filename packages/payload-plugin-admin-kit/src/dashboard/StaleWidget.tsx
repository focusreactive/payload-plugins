import type { PayloadRequest, SanitizedPermissions, WidgetServerProps } from "payload";

import { findAsViewer, listWhere } from "../data.js";
import { kitOptions } from "../options.js";
import { WidgetFrame } from "../ui/WidgetFrame.js";
import { failedFrame, Rows, When } from "./parts.js";
import {
  canRead,
  collectionConfig,
  documentHref,
  documentTitle,
  translate,
  visibleCollections,
} from "./shared.js";

const ROWS = 5;
const DEFAULT_DAYS = 90;
const DAY = 24 * 60 * 60 * 1000;

export type StaleItem = { key: string; title: string; href: string; updatedAt: Date };

export const loadStale = async (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined,
  now = new Date()
): Promise<{ days: number; items: StaleItem[]; totalDocs: number }> => {
  const stale = kitOptions(req.payload.config).dashboard?.stale;
  const days = stale?.days ?? DEFAULT_DAYS;
  const slugs =
    stale?.collections ??
    visibleCollections(req)
      .filter(({ timestamps }) => timestamps !== false)
      .map(({ slug }) => slug);
  const before = new Date(now.getTime() - days * DAY).toISOString();
  const results = await Promise.all(
    slugs
      .filter((slug) => collectionConfig(req, slug) && canRead(permissions, slug))
      .map(async (collection) => {
        const { docs, totalDocs } = await findAsViewer(req, {
          collection,
          where: await listWhere(req, collection, { updatedAt: { less_than: before } }),
          sort: "updatedAt",
          limit: ROWS,
          draft: true,
          depth: 0,
        });
        return {
          totalDocs,
          items: (docs as Record<string, unknown>[]).map((doc) => ({
            key: `${collection}:${String(doc.id)}`,
            title: documentTitle(req, collection, doc),
            href: documentHref(req, collection, doc.id as string | number),
            updatedAt: new Date(doc.updatedAt as string),
          })),
        };
      })
  );
  return {
    days,
    totalDocs: results.reduce((sum, result) => sum + result.totalDocs, 0),
    items: results
      .flatMap((result) => result.items)
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
      .slice(0, ROWS),
  };
};

export const StaleWidget = async ({ req, permissions }: WidgetServerProps) => {
  const t = translate(req);
  const now = new Date();
  let stale: Awaited<ReturnType<typeof loadStale>>;
  try {
    stale = await loadStale(req, permissions, now);
  } catch (error) {
    return failedFrame(req, t("staleWidget"), error);
  }
  return (
    <WidgetFrame
      count={stale.totalDocs}
      empty={t("staleEmpty", { days: stale.days })}
      title={t("staleTitle", { days: stale.days })}
    >
      {stale.items.length > 0 ? (
        <Rows
          rows={stale.items.map((item) => ({
            key: item.key,
            href: item.href,
            title: item.title,
            meta: (
              <When
                date={item.updatedAt}
                now={now}
                req={req}
                text={(when) => t("staleUpdated", { when })}
              />
            ),
          }))}
        />
      ) : null}
    </WidgetFrame>
  );
};
