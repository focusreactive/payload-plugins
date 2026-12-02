import { countAsViewer } from "../../data.js";
import type { ContentHealthSpec, HealthModel, WidgetState } from "../../types.js";
import { type KindContext, linkHref, ready, settle, specLabel } from "../context.js";
import { canRead, labelText, listHref } from "../shared.js";

export const loadHealth = (
  ctx: KindContext,
  spec: ContentHealthSpec
): Promise<WidgetState<HealthModel>> =>
  settle(ctx, { label: specLabel(ctx.req, spec, ctx.key) }, async () => {
    const checks = spec.checks.filter((check) => canRead(ctx.permissions, check.collection));
    if (checks.length === 0) {
      return { state: "no-access", label: specLabel(ctx.req, spec, ctx.key) };
    }
    return ready({
      checks: await Promise.all(
        checks.map(async (check) => ({
          label: labelText(ctx.req, check.label, check.collection),
          count: await countAsViewer(ctx.req, { collection: check.collection, where: check.where }),
          href:
            (await linkHref(ctx.req, check.collection, check.link, check.where)) ??
            listHref(ctx.req, check.collection, check.where),
        }))
      ),
    });
  });
