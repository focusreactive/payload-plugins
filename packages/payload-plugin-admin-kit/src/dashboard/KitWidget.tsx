import { principalOf } from "@focus-reactive/payload-plugin-guard";
import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type { PayloadRequest, SanitizedPermissions, WidgetServerProps } from "payload";
import { isValidElement } from "react";

import { SLUG_PREFIX } from "../constants";
import { readRange } from "../data";
import { kitOptions } from "../options";
import { viewerRoles } from "../roles";
import type {
  AdminKitOptions,
  MetricModel,
  MetricSpec,
  MetricsModel,
  PhotoCardSpec,
  TimeSeriesSpec,
  WidgetSpec,
  WidgetState,
} from "../types";
import { WidgetBoundary } from "../ui/frame/WidgetBoundary";
import { WidgetFrame } from "../ui/frame/WidgetFrame";
import { savedViews } from "../saved-view";
import { viewerList } from "../viewer-list";
import { bandMembers, type KindContext, ready, refusal, specLabel } from "./context";
import { loadActions } from "./kinds/actions";
import { loadBreakdown } from "./kinds/breakdown";
import { loadHealth } from "./kinds/health";
import { loadHeatmap } from "./kinds/heatmap";
import { loadMetric, loadMetrics } from "./kinds/metric";
import { loadPhoto } from "./kinds/photo";
import { loadQueue } from "./kinds/queue";
import { loadRanked } from "./kinds/ranked";
import { loadRecent } from "./kinds/recent";
import { loadRecords } from "./kinds/records";
import { loadScheduled } from "./kinds/scheduled";
import { seriesBucket, loadSeries } from "./kinds/series";
import { loadStale } from "./kinds/stale";
import { collectionName, labelText, translate } from "./shared";
import {
  ActionsView,
  BreakdownView,
  HealthView,
  HeatmapView,
  type MetricTile,
  MetricsView,
  PhotoView,
  RankedView,
  RowsView,
  SeriesView,
} from "./views";

type RenderArgs = {
  req: PayloadRequest;
  permissions: SanitizedPermissions | undefined;
  options: AdminKitOptions;
  key: string;
  spec: WidgetSpec;
  serverProps: Record<string, unknown>;
};

const tileOf = (req: PayloadRequest, key: string, spec: MetricSpec): MetricTile => ({
  key,
  ...(spec.icon
    ? { icon: RenderServerComponent({ Component: spec.icon, importMap: req.payload.importMap }) }
    : {}),
  ...(spec.description ? { caption: labelText(req, spec.description, "") } : {}),
  ...(spec.empty ? { empty: labelText(req, spec.empty, "") } : {}),
});

const asBand = async (
  key: string,
  label: string,
  result: Promise<WidgetState<MetricModel>>
): Promise<WidgetState<MetricsModel>> => {
  const settled = await result;
  return settled.state === "ready" ? ready({ items: [{ key, label, result: settled }] }) : settled;
};

type Frame = { title: string; description?: string; emptyText?: string };

type Links = { linkLabel?: string };

const collectionIcons = ({ req, options }: KindContext) =>
  Object.fromEntries(
    (options.sidebar?.sections ?? []).flatMap((section) =>
      section.groups.flatMap((group) =>
        group.entries.flatMap((entry) =>
          "collection" in entry && entry.icon
            ? [
                [
                  entry.collection,
                  RenderServerComponent({
                    Component: entry.icon,
                    importMap: req.payload.importMap,
                  }),
                ],
              ]
            : []
        )
      )
    )
  );

const seriesView = (ctx: KindContext, spec: TimeSeriesSpec, frame: Frame & Links) => (
  <SeriesView
    {...frame}
    compare={spec.compare === "previous-period"}
    data={loadSeries(ctx, spec)}
    description={
      frame.description ??
      translate(ctx.req)(seriesBucket(spec, ctx.range) === "day" ? "seriesDaily" : "seriesWeekly")
    }
    mark={spec.mark ?? "line"}
    skeleton="chart"
    tone={spec.tone ?? "feature"}
    until={ctx.range.to.toISOString().slice(0, 10)}
  />
);

const photoView = (ctx: KindContext, spec: PhotoCardSpec, frame: Frame) => {
  const { req } = ctx;
  const label = spec.collection
    ? collectionName(req, spec.collection, "singular").toLocaleLowerCase(req.i18n.language)
    : "";
  return (
    <PhotoView
      {...frame}
      data={loadPhoto(ctx, spec)}
      editLabel={translate(req)("photoEdit", { label })}
    />
  );
};

type RowsSpec = Extract<
  WidgetSpec,
  { kind: "recordList" | "queue" | "recent" | "scheduled" | "stale" }
>;

const rowsView = (ctx: KindContext, spec: RowsSpec, frame: Frame & Links) => {
  switch (spec.kind) {
    case "recordList":
      return <RowsView {...frame} data={loadRecords(ctx, spec)} glyph={spec.row?.glyph} />;
    case "queue":
      return (
        <RowsView
          {...frame}
          data={loadQueue(ctx, spec)}
          glyph={spec.row?.glyph}
          summary="queueWaiting"
        />
      );
    case "recent":
      return <RowsView {...frame} data={loadRecent(ctx, spec)} />;
    case "scheduled":
      return <RowsView {...frame} data={loadScheduled(ctx, spec)} glyph="calendar" />;
    case "stale":
      return (
        <RowsView
          {...frame}
          data={loadStale(ctx, spec)}
          description={frame.description ?? translate(ctx.req)("staleTitle", { days: spec.days })}
        />
      );
    default:
      spec satisfies never;
      return null;
  }
};

const kindView = (
  ctx: KindContext,
  spec: WidgetSpec,
  {
    frame,
    links,
    serverProps,
  }: { frame: Frame; links: Links; serverProps: Record<string, unknown> }
) => {
  const { req, range, key } = ctx;

  switch (spec.kind) {
    case "metric":
      return (
        <MetricsView
          {...frame}
          data={asBand(key, frame.title, loadMetric(ctx, spec))}
          days={range.days}
          tiles={[tileOf(req, key, spec)]}
        />
      );
    case "metrics":
      return (
        <MetricsView
          {...frame}
          data={loadMetrics(ctx, spec)}
          days={range.days}
          tiles={bandMembers(spec, ctx).map((member) => tileOf(req, member.key, member.item))}
        />
      );
    case "timeSeries":
      return seriesView(ctx, spec, { ...frame, ...links });
    case "breakdown":
      return <BreakdownView {...frame} data={loadBreakdown(ctx, spec)} form={spec.form} />;
    case "rankedList":
      return (
        <RankedView
          {...frame}
          {...links}
          data={loadRanked(ctx, spec)}
          thumbnails={Boolean(spec.image)}
        />
      );
    case "recordList":
    case "queue":
    case "recent":
    case "scheduled":
    case "stale":
      return rowsView(ctx, spec, { ...frame, ...links });
    case "contentHealth":
      return <HealthView {...frame} data={loadHealth(ctx, spec)} />;
    case "quickActions":
      return <ActionsView {...frame} data={loadActions(ctx, spec)} icons={collectionIcons(ctx)} />;
    case "photoCard":
      return photoView(ctx, spec, frame);
    case "heatmap":
      return <HeatmapView {...frame} data={loadHeatmap(ctx, spec)} />;
    case "custom":
      return (
        <WidgetBoundary frame={frame}>
          {RenderServerComponent({
            Component: spec.Component,
            importMap: req.payload.importMap,
            serverProps: { ...serverProps, range, spec },
          })}
        </WidgetBoundary>
      );
    default:
      spec satisfies never;
      return null;
  }
};

const renderWidget = ({ req, permissions, options, key, spec, serverProps }: RenderArgs) => {
  const title = specLabel(req, spec, key);
  const viewer = { options, permissions, roles: viewerRoles(options, req.user) };
  const refused = refusal(spec, viewer);
  if (refused) {
    const label = refused.collection ? collectionName(req, refused.collection) : title;
    return <WidgetFrame noAccess={label} state="no-access" title={title} />;
  }

  const range = readRange(req, options.dashboard);
  const frame: Frame = {
    title,
    ...(spec.description ? { description: labelText(req, spec.description, "") } : {}),
    ...(spec.empty ? { emptyText: labelText(req, spec.empty, "") } : {}),
  };
  const links: Links = spec.linkLabel ? { linkLabel: labelText(req, spec.linkLabel, "") } : {};
  const lists = {
    open: (args: Parameters<typeof viewerList>[1]) => viewerList(req, args),
    savedViews: savedViews(req),
  };
  return kindView({ ...viewer, req, range, key, lists }, spec, {
    frame,
    links,
    serverProps,
  });
};

const widgetView = (props: WidgetServerProps, key: string) => {
  const { req, permissions } = props;
  const options = kitOptions(req.payload.config);
  const widgets = options.dashboard?.widgets ?? {};
  const spec = Object.hasOwn(widgets, key) ? widgets[key] : undefined;
  if (!spec) {
    return (
      <WidgetFrame
        error={{ message: translate(req)("widgetMissing", { key }) }}
        state="error"
        title={key}
      />
    );
  }
  return renderWidget({ req, permissions, options, key, spec, serverProps: props });
};

const settled = async (data: unknown) => {
  try {
    await data;
  } catch {
    // WidgetBody shows the error frame for a failed read.
  }
};

export const KitWidget = async (props: WidgetServerProps) => {
  const { req, widgetSlug } = props;
  const key = widgetSlug.startsWith(SLUG_PREFIX)
    ? widgetSlug.slice(SLUG_PREFIX.length)
    : widgetSlug;
  // Payload's render-widget action asks only for a session, so the panel check is the kit's.
  if ((await principalOf(req)).kind !== "panel") {
    return <WidgetFrame noAccess={key} state="no-access" title={key} />;
  }

  const view = widgetView(props, key);
  // Next 16 dev only: widget reads that finish after the shell has flushed break React's debug channel.
  if (process.env.NODE_ENV === "development" && isValidElement<{ data?: unknown }>(view)) {
    await settled(view.props.data);
  }
  return view;
};
