import type { PhotoCardSpec, PhotoModel, WidgetState } from "../../types.js";
import { type KindContext, type QuerySpec, ready, settleQuery } from "../context.js";
import { documentTitle, labelText } from "../shared.js";
import { depthFor, displayValue, imageAt } from "../values.js";

export const loadPhoto = (
  ctx: KindContext,
  widget: PhotoCardSpec
): Promise<WidgetState<PhotoModel>> =>
  settleQuery(ctx, widget, async (spec: QuerySpec<PhotoCardSpec>) => {
    const { collection, image } = spec;
    const list = ctx.lists.open({ collection, where: spec.where, draft: spec.draft });
    const {
      docs: [doc],
    } = await list.rows({
      sort: spec.sort,
      limit: 1,
      depth: depthFor({ paths: spec.title ? [spec.title] : [], images: [image] }),
    });
    if (!doc) {
      return { state: "empty" };
    }
    const title =
      (spec.title ? displayValue(ctx.req, collection, doc, spec.title) : undefined) ??
      documentTitle(ctx.req, collection, doc);
    const picture = imageAt(doc, image, title);
    return ready({
      title,
      href: list.documentHref(doc.id as string | number),
      ...(spec.eyebrow ? { eyebrow: labelText(ctx.req, spec.eyebrow, "") } : {}),
      ...(picture ? { image: picture } : {}),
    });
  });
