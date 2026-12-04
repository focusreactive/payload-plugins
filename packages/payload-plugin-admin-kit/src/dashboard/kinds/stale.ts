import { DAY } from "../../constants.js";
import type { RowsModel, StaleSpec, WidgetState } from "../../types.js";
import { type KindContext, ready, settle, specLabel } from "../context.js";
import { collectionName, documentHref, documentTitle, readableCollections } from "../shared.js";

const ROWS = 5;

type StaleItem = {
  key: string;
  title: string;
  href: string;
  updatedAt: Date;
  collection: string;
};

export const staleItems = async (
  { req, permissions, lists }: Pick<KindContext, "req" | "permissions" | "lists">,
  spec: StaleSpec,
  now = new Date()
): Promise<{ items: StaleItem[]; totalDocs: number }> => {
  const slugs = readableCollections(req, permissions, spec.collections);
  const before = new Date(now.getTime() - spec.days * DAY).toISOString();
  const results = await Promise.all(
    slugs.map(async (collection) => {
      const { docs, totalDocs } = await lists
        .open({ collection, where: { updatedAt: { less_than: before } }, draft: spec.draft })
        .rows({ sort: "updatedAt", limit: ROWS, depth: 0 });
      return {
        totalDocs,
        items: docs.map((doc) => ({
          key: `${collection}:${String(doc.id)}`,
          title: documentTitle(req, collection, doc),
          href: documentHref(req, collection, doc.id as string | number),
          updatedAt: new Date(doc.updatedAt as string),
          collection,
        })),
      };
    })
  );
  return {
    totalDocs: results.reduce((sum, result) => sum + result.totalDocs, 0),
    items: results
      .flatMap((result) => result.items)
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
      .slice(0, ROWS),
  };
};

export const loadStale = (ctx: KindContext, spec: StaleSpec): Promise<WidgetState<RowsModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const { items, totalDocs } = await staleItems(ctx, spec);
    if (items.length === 0) {
      return { state: "empty" };
    }
    return ready({
      total: totalDocs,
      rows: items.map((item) => ({
        id: item.key,
        title: item.title,
        href: item.href,
        meta: collectionName(ctx.req, item.collection),
        aside: { kind: "date" as const, date: item.updatedAt.toISOString() },
      })),
    });
  });
