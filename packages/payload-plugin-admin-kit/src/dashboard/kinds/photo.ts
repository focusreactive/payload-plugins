import { imageAt } from "../../image";
import type { PhotoCardSpec, PhotoModel, WidgetState } from "../../types";
import { type KindContext, type QuerySpec, settleQuery } from "../context";
import { documentTitle, labelText } from "../shared";
import { depthFor, displayValue } from "../values";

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
      return undefined;
    }
    const title =
      (spec.title ? displayValue(ctx.req, collection, doc, spec.title) : undefined) ??
      documentTitle(ctx.req, collection, doc);
    const picture = imageAt(doc, image, title);
    return {
      title,
      href: list.documentHref(doc.id as string | number),
      ...(spec.eyebrow ? { eyebrow: labelText(ctx.req, spec.eyebrow, "") } : {}),
      ...(picture ? { image: picture } : {}),
    };
  });
