import { aggregateList, type ListTotals } from "../data";
import type { AggregateResult, Loader, WidgetLink, WidgetSpec, WidgetState } from "../types";
import type { Narrowing, ViewerList } from "../viewer-list";
import { type KindContext, ready, settle } from "./context";
import { labelText } from "./shared";

type QueryFields = {
  collection: string;
  date?: string;
  link?: WidgetLink;
} & Omit<Narrowing, "window">;

export type WidgetQuery = {
  list: ViewerList;
  totals(args: Omit<ListTotals, "date" | "range">): Promise<AggregateResult>;
  link(): Promise<string | undefined>;
};

export const widgetQuery = (
  { req, range, lists }: KindContext,
  { collection, where, draft, date, link }: QueryFields
): WidgetQuery => {
  const narrowing: Narrowing = {
    where,
    draft,
    window: date ? { field: date, from: range.from, to: range.to } : undefined,
  };
  const list = lists.open({ collection, ...narrowing });

  return {
    list,
    totals: (args) => aggregateList(req, list, { ...args, date, range }),
    link: async () => {
      if (!link) {
        return undefined;
      }
      if (link === "list") {
        return list.href;
      }
      if ("href" in link) {
        return link.href;
      }
      const view = await lists.savedViews.find({ collection, title: link.preset });
      return view ? view.list.narrow(narrowing).href : list.href;
    },
  };
};

export type QuerySpec<S> = Extract<S, { load?: undefined }>;

export const settleQuery = <M, Q extends QueryFields>(
  ctx: KindContext,
  spec: Pick<WidgetSpec, "label"> & ((Q & { load?: undefined }) | { load: Loader<M> }),
  modelOf: (query: WidgetQuery, spec: Q) => Promise<M | undefined>,
  isEmpty: (model: M) => boolean = () => false
): Promise<WidgetState<M>> => {
  let query: WidgetQuery | undefined;
  return settle(
    ctx,
    { label: labelText(ctx.req, spec.label, ctx.key), listHref: () => query?.list.href },
    async () => {
      let model: M | undefined;
      if (spec.load) {
        model = await spec.load({ req: ctx.req, range: ctx.range });
      } else {
        query = widgetQuery(ctx, spec);
        model = await modelOf(query, spec);
      }
      return model === undefined || isEmpty(model) ? { state: "empty" } : ready(model);
    }
  );
};
