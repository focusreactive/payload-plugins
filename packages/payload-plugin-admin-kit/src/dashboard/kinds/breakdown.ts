import type { PayloadRequest } from "payload";

import { aggregateList } from "../../data";
import { optionLabel, optionsOf, optionValue } from "../../option-label";
import { fieldAt } from "../../paths";
import type { AggregateGroup, BreakdownModel, BreakdownSpec, WidgetState } from "../../types";
import type { ViewerList } from "../../viewer-list";
import { type KindContext, narrowingOf, type QuerySpec, settleQuery } from "../context";

export const groupHref = (list: ViewerList, field: string, key: string) =>
  list.narrow({ where: { [field]: { equals: key } } }).href;

const ordered = (
  req: PayloadRequest,
  {
    collection,
    groupBy,
    order,
  }: Pick<QuerySpec<BreakdownSpec>, "collection" | "groupBy" | "order">,
  groups: AggregateGroup[]
): AggregateGroup[] => {
  if (!order) {
    return groups;
  }

  const options = optionsOf(fieldAt(req, collection, groupBy));
  const listed = order.flatMap((key) => {
    const found = groups.filter((group) => group.key === key);
    const known = options?.some((option) => optionValue(option) === key);
    return found.length === 0 && known
      ? [{ key, label: optionLabel(options, key, req.i18n), value: 0 }]
      : found;
  });
  return [...listed, ...groups.filter((group) => !order.includes(group.key))];
};

export const loadBreakdown = (
  ctx: KindContext,
  widget: BreakdownSpec
): Promise<WidgetState<BreakdownModel>> =>
  settleQuery(
    ctx,
    widget,
    async (spec: QuerySpec<BreakdownSpec>) => {
      const { collection, groupBy } = spec;
      const list = ctx.lists.open({ collection, ...narrowingOf(ctx, spec) });
      const result = await aggregateList(ctx.req, list, {
        collection,
        date: spec.date,
        range: spec.date ? ctx.range : undefined,
        groupBy,
        sum: spec.sum,
        countBy: spec.countBy,
      });

      const named = ordered(ctx.req, spec, result.groups ?? []);
      const shown = spec.top === undefined ? named : named.slice(0, spec.top);
      const rest = named.slice(shown.length).reduce((sum, group) => sum + group.value, 0);
      const other = (result.other?.value ?? 0) + (spec.rest ? rest : 0);
      return {
        total: result.total,
        groups: shown.map((group) => ({
          key: group.key,
          label: group.label,
          value: group.value,
          href: groupHref(list, groupBy, group.key),
        })),
        ...(other > 0 ? { other } : {}),
      };
    },
    (model) => model.total === 0
  );
