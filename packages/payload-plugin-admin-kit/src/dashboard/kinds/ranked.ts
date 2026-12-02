import { OTHER_GROUP } from "../../constants.js";
import { aggregate, findAsViewer } from "../../data.js";
import type { Image, RankedListSpec, RankedModel, WidgetState } from "../../types.js";
import { type KindContext, linkHref, ready, settle, specLabel } from "../context.js";
import { documentHref } from "../shared.js";
import { depthFor, imageAt, relationOf } from "../values.js";
import { groupHref } from "./breakdown.js";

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
    const image = imageAt(doc, path, "");
    if (image) {
      images.set(String(doc.id), image);
    }
  }
  return images;
};

export const loadRanked = (
  ctx: KindContext,
  spec: RankedListSpec
): Promise<WidgetState<RankedModel>> =>
  settle(
    ctx,
    {
      collection: spec.load ? undefined : spec.collection,
      label: specLabel(ctx.req, spec, ctx.key),
    },
    async () => {
      if (spec.load) {
        const model = await spec.load({ req: ctx.req, range: ctx.range });
        return model.rows.length > 0 ? ready(model) : { state: "empty" };
      }
      const collection = spec.collection as string;
      const groupBy = spec.groupBy as string;
      const result = await aggregate(ctx.req, {
        collection,
        where: spec.where,
        date: spec.date,
        range: spec.date ? ctx.range : undefined,
        compare: Boolean(spec.date) && spec.compare === "previous-period",
        groupBy,
        sum: spec.sum,
        countBy: spec.countBy,
        draft: spec.draft,
      });
      const top = (result.groups ?? [])
        .filter((group) => group.key !== OTHER_GROUP && group.value > 0)
        .slice(0, spec.top ?? DEFAULT_TOP);
      if (top.length === 0) {
        return { state: "empty" };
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
      const href = await linkHref(ctx.req, collection, spec.link, spec.where);
      return ready({
        total: result.total,
        ...(href ? { href } : {}),
        rows: top.map((group) => {
          const image = images.get(group.key);
          return {
            key: group.key,
            label: group.label,
            value: group.value,
            ...(group.previous === undefined ? {} : { previous: group.previous }),
            ...(image ? { image: { src: image.src, alt: image.alt || group.label } } : {}),
            href: related
              ? documentHref(ctx.req, related, group.key)
              : groupHref(ctx.req, collection, { field: groupBy, key: group.key }, spec.where),
          };
        }),
      });
    }
  );
