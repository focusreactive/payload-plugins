import type { ContentHealthSpec, HealthModel, WidgetState } from "../../types.js";
import { type KindContext, linkHref, ready, settle, specLabel } from "../context.js";
import { canRead, labelText } from "../shared.js";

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
        checks.map(async (check) => {
          const list = ctx.lists.open({ collection: check.collection, where: check.where });
          return {
            label: labelText(ctx.req, check.label, check.collection),
            count: await list.count(),
            href: (await linkHref(ctx, list, check.link, { where: check.where })) ?? list.href,
          };
        })
      ),
    });
  });
