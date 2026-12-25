import type { ContentHealthSpec, HealthModel, WidgetState } from "../../types";
import { type KindContext, ready, settle, specLabel } from "../context";
import { widgetQuery } from "../query";
import { canRead, labelText } from "../shared";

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
          const query = widgetQuery(ctx, check);
          return {
            label: labelText(ctx.req, check.label, check.collection),
            count: await query.list.count(),
            href: (await query.link()) ?? query.list.href,
          };
        })
      ),
    });
  });
