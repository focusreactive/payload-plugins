import type { PayloadRequest, Where } from "payload";

import { OTHER_GROUP } from "../../constants.js";
import { aggregate } from "../../data.js";
import type { AggregateGroup, BreakdownModel, BreakdownSpec, WidgetState } from "../../types.js";
import { type KindContext, ready, settle, specLabel } from "../context.js";
import { allOf, listHref } from "../shared.js";

export const groupHref = (
  req: PayloadRequest,
  collection: string,
  { field, key }: { field: string; key: string },
  where?: Where
) => listHref(req, collection, allOf(where, { [field]: { equals: key } }));

const ordered = (groups: AggregateGroup[], order: string[] | undefined) =>
  order
    ? [
        ...order.flatMap((key) => groups.filter((group) => group.key === key)),
        ...groups.filter((group) => !order.includes(group.key)),
      ]
    : groups;

export const loadBreakdown = (
  ctx: KindContext,
  spec: BreakdownSpec
): Promise<WidgetState<BreakdownModel>> =>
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
      const groupBy = spec.groupBy as string;
      const result = await aggregate(ctx.req, {
        collection,
        where: spec.where,
        date: spec.date,
        range: spec.date ? ctx.range : undefined,
        groupBy,
        sum: spec.sum,
        countBy: spec.countBy,
        draft: spec.draft,
      });
      if (result.total === 0) {
        return { state: "empty" };
      }

      const groups = result.groups ?? [];
      const folded = groups.find((group) => group.key === OTHER_GROUP)?.value ?? 0;
      const named = ordered(
        groups.filter((group) => group.key !== OTHER_GROUP),
        spec.order
      );
      const shown = spec.top === undefined ? named : named.slice(0, spec.top);
      const rest = named.slice(shown.length).reduce((sum, group) => sum + group.value, 0);
      const other = folded + (spec.rest ? rest : 0);
      return ready({
        total: result.total,
        groups: shown.map((group) => ({
          key: group.key,
          label: group.label,
          value: group.value,
          href: groupHref(ctx.req, collection, { field: groupBy, key: group.key }, spec.where),
        })),
        ...(other > 0 ? { other } : {}),
      });
    }
  );
