import { findAsViewer } from "../../data";
import { thumbnailAt } from "../../image";
import type { Image, RankedListSpec, RankedModel, WidgetState } from "../../types";
import type { KindContext } from "../context";
import { type QuerySpec, settleQuery } from "../query";
import { documentHref } from "../shared";
import { depthFor, relationOf } from "../values";
import { groupHref } from "./breakdown";

const DEFAULT_TOP = 5;

const imagesOf = async (
  ctx: KindContext,
  related: string,
  keys: string[],
  path: string
): Promise<Map<string, Image>> => {
  const { docs } = await findAsViewer(ctx.req, {
    collection: related,
    where: { id: { in: keys } },
    depth: depthFor({ images: [path] }),
    limit: keys.length,
    pagination: false,
  });
  const images = new Map<string, Image>();
  for (const doc of docs as Record<string, unknown>[]) {
    const image = thumbnailAt(doc, path, "");
    if (image) {
      images.set(String(doc.id), image);
    }
  }
  return images;
};

export const loadRanked = (
  ctx: KindContext,
  widget: RankedListSpec
): Promise<WidgetState<RankedModel>> =>
  settleQuery(
    ctx,
    widget,
    async (query, spec: QuerySpec<RankedListSpec>) => {
      const { collection, groupBy, sum, countBy } = spec;
      const result = await query.totals({ groupBy, sum, countBy });
      const top = (result.groups ?? [])
        .filter((group) => group.value > 0)
        .slice(0, spec.top ?? DEFAULT_TOP);
      if (top.length === 0) {
        return undefined;
      }

      const related = relationOf(ctx.req, collection, groupBy);
      const images =
        related && spec.image
          ? await imagesOf(
              ctx,
              related,
              top.map((group) => group.key),
              spec.image
            )
          : new Map<string, Image>();
      const href = await query.link();
      return {
        total: result.total,
        ...(href ? { href } : {}),
        rows: top.map((group) => {
          const image = images.get(group.key);
          return {
            key: group.key,
            label: group.label,
            value: group.value,
            ...(image ? { image: { src: image.src, alt: image.alt || group.label } } : {}),
            href: related
              ? documentHref(ctx.req, related, group.key)
              : groupHref(query.list, groupBy, group.key),
          };
        }),
      };
    },
    (model) => model.rows.length === 0
  );
