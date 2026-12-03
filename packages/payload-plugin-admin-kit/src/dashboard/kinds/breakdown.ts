import { OTHER_GROUP } from "../../constants.js";
import { aggregateList } from "../../data.js";
import type { AggregateGroup, BreakdownModel, BreakdownSpec, WidgetState } from "../../types.js";
import type { ViewerList } from "../../viewer-list.js";
import { type KindContext, type QuerySpec, ready, settleQuery, windowOf } from "../context.js";

export const groupHref = (list: ViewerList, field: string, key: string) =>
  list.narrow({ where: { [field]: { equals: key } } }).href;

const ordered = (groups: AggregateGroup[], order: string[] | undefined) =>
  order
    ? [
        ...order.flatMap((key) => groups.filter((group) => group.key === key)),
        ...groups.filter((group) => !order.includes(group.key)),
      ]
    : groups;

export const loadBreakdown = (
  ctx: KindContext,
  widget: BreakdownSpec
): Promise<WidgetState<BreakdownModel>> =>
  settleQuery(
    ctx,
    widget,
    async (spec: QuerySpec<BreakdownSpec>) => {
      const { collection, groupBy } = spec;
      const list = ctx.lists.open({
        collection,
        where: spec.where,
        window: windowOf(ctx, spec.date),
        draft: spec.draft,
      });
      const result = await aggregateList(ctx.req, list, {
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
          href: groupHref(list, groupBy, group.key),
        })),
        ...(other > 0 ? { other } : {}),
      });
    },
    (model) => model.total === 0
  );
