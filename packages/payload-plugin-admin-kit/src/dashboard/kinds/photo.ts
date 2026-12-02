import { findAsViewer, listWhere } from "../../data.js";
import type { PhotoCardSpec, PhotoModel, WidgetState } from "../../types.js";
import { type KindContext, ready, settle, specLabel } from "../context.js";
import { documentHref, documentTitle, hasDrafts, labelText } from "../shared.js";
import { depthFor, displayValue, imageAt } from "../values.js";

export const loadPhoto = (
  ctx: KindContext,
  spec: PhotoCardSpec
): Promise<WidgetState<PhotoModel>> =>
  settle(
    ctx,
    {
      collection: spec.load ? undefined : spec.collection,
      label: specLabel(ctx.req, spec, ctx.key),
    },
    async () => {
      if (spec.load) {
        return ready(await spec.load({ req: ctx.req, range: ctx.range }));
      }
      const collection = spec.collection as string;
      const image = spec.image as string;
      const { docs } = await findAsViewer(ctx.req, {
        collection,
        where: await listWhere(ctx.req, collection, spec.where),
        sort: spec.sort,
        limit: 1,
        pagination: false,
        draft: spec.draft ?? hasDrafts(ctx.req, collection),
        depth: depthFor({ paths: spec.title ? [spec.title] : [], images: [image] }),
      });
      const doc = docs[0] as Record<string, unknown> | undefined;
      if (!doc) {
        return { state: "empty" };
      }
      const title =
        (spec.title ? displayValue(ctx.req, collection, doc, spec.title) : undefined) ??
        documentTitle(ctx.req, collection, doc);
      const picture = imageAt(doc, image, title);
      return ready({
        title,
        href: documentHref(ctx.req, collection, doc.id as string | number),
        ...(spec.eyebrow ? { eyebrow: labelText(ctx.req, spec.eyebrow, "") } : {}),
        ...(picture ? { image: picture } : {}),
      });
    }
  );
