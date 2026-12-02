"use client";

import "./dashboard.css";

import { Link, useTranslation } from "@payloadcms/ui";
import { Component, type ReactNode, Suspense, use } from "react";

import { NAMESPACE } from "../constants.js";
import { CreateLauncher } from "../topbar/CreateLauncher.js";
import type {
  ActionsModel,
  RowGlyph,
  BreakdownModel,
  HealthModel,
  HeatmapModel,
  MetricModel,
  MetricsModel,
  PhotoModel,
  RankedModel,
  RowAside,
  RowItem,
  RowsModel,
  SeriesModel,
  WidgetState,
} from "../types.js";
import { Columns } from "../ui/charts/Columns.js";
import { Heatmap } from "../ui/charts/Heatmap.js";
import { ChartLegend, LineChart } from "../ui/charts/LineChart.js";
import { RankedBars } from "../ui/charts/RankedBars.js";
import { SegmentedBar } from "../ui/charts/SegmentedBar.js";
import { Sparkline } from "../ui/charts/Sparkline.js";
import { type FrameLink, WidgetFrame, type WidgetFrameProps } from "../ui/frame/WidgetFrame.js";
import type { DashboardKey } from "./translations.js";

type Frame = Omit<WidgetFrameProps, "state" | "children" | "noAccess" | "error" | "title"> & {
  title: string;
};

type Streamed<M> = Frame & { data: Promise<WidgetState<M>> };

const useDashText = () => {
  const { t, i18n } = useTranslation();
  return {
    locale: i18n.language,
    text: (key: DashboardKey, vars?: Record<string, string | number>) =>
      t(`${NAMESPACE}:${key}` as never, vars as never) as string,
  };
};

class Backstop extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type BodyProps<M> = {
  data: Promise<WidgetState<M>>;
  frame: Frame;
  render: (model: M) => ReactNode;
  decorate?: (model: M) => Partial<Frame>;
  shell?: (model: M) => ReactNode;
  fallback?: ReactNode;
};

const Settled = <M,>({ data, frame, render, decorate, shell }: BodyProps<M>) => {
  const result = use(data);
  switch (result.state) {
    case "ready":
      return shell ? (
        shell(result.model)
      ) : (
        <WidgetFrame {...frame} {...decorate?.(result.model)} state="ready">
          {render(result.model)}
        </WidgetFrame>
      );
    case "no-access":
      return <WidgetFrame {...frame} noAccess={result.label} state="no-access" />;
    case "error":
      return <WidgetFrame {...frame} error={result} state="error" />;
    default:
      return <WidgetFrame {...frame} state="empty" />;
  }
};

const KitBody = <M,>(props: BodyProps<M>) => (
  <Backstop fallback={<WidgetFrame {...props.frame} state="error" />}>
    <Suspense fallback={props.fallback ?? <WidgetFrame {...props.frame} state="loading" />}>
      <Settled {...props} />
    </Suspense>
  </Backstop>
);

const ChevronIcon = () => (
  <svg aria-hidden="true" className="admin-kit-row__chevron" fill="none" viewBox="0 0 16 16">
    <path d="m6 4 4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
  </svg>
);

const GLYPHS = {
  document: "M6 2.5h5.5L15 6v11.5H6zM11 2.5V6h4M8.5 10h4M8.5 13h4",
  calendar: "M4 5h12v11H4zM4 8.5h12M7.5 3v3.5M12.5 3v3.5",
  person: "M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 17c.6-3 3-4.5 6-4.5s5.4 1.5 6 4.5",
} as const;

const GlyphIcon = ({ glyph }: { glyph: RowGlyph }) => (
  <svg aria-hidden="true" fill="none" height="15" viewBox="0 0 20 20" width="15">
    <path
      d={GLYPHS[glyph]}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  </svg>
);

const age = (iso: string) => {
  const hours = Math.max(0, (Date.now() - Date.parse(iso)) / 3_600_000);
  if (hours >= 24) {
    return `${Math.floor(hours / 24)}d`;
  }
  return hours >= 1 ? `${Math.floor(hours)}h` : `${Math.floor(hours * 60)}m`;
};

const shortDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(iso)
  );

const Aside = ({ aside }: { aside: RowAside }) => {
  const { text, locale } = useDashText();
  if (aside.kind === "text") {
    return <span className="admin-kit-row__end">{aside.text}</span>;
  }
  return (
    <time className="admin-kit-row__end" dateTime={aside.date} suppressHydrationWarning>
      {aside.kind === "age"
        ? text("rowWaiting", { age: age(aside.date) })
        : shortDate(aside.date, locale)}
    </time>
  );
};

const Row = ({ row, glyph }: { row: RowItem; glyph: RowGlyph }) => (
  <li>
    <Link
      className="admin-kit-row"
      data-late={row.late ? "" : undefined}
      href={row.href}
      prefetch={false}
    >
      {row.image ? (
        // oxlint-disable-next-line next/no-img-element -- a 48px admin thumbnail, next/image adds nothing
        <img
          alt={row.image.alt}
          className="admin-kit-row__thumb"
          loading="lazy"
          src={row.image.src}
        />
      ) : (
        <span className="admin-kit-row__glyph">
          <GlyphIcon glyph={glyph} />
        </span>
      )}
      <span className="admin-kit-row__main">
        <span className="admin-kit-row__title">{row.title}</span>
        {row.meta ? <span className="admin-kit-row__meta">{row.meta}</span> : null}
      </span>
      {row.status ? (
        <span className="admin-kit-badge" data-tone={row.status.tone ?? "neutral"}>
          {row.status.label}
        </span>
      ) : null}
      {row.aside ? <Aside aside={row.aside} /> : null}
      <ChevronIcon />
    </Link>
  </li>
);

const viewAll = (href: string | undefined, label: string): FrameLink | undefined =>
  href ? { href, label } : undefined;

type Linked = { linkLabel?: string };

export const RowsView = ({
  data,
  glyph = "document",
  linkLabel,
  summary,
  ...frame
}: Streamed<RowsModel> & Linked & { glyph?: RowGlyph; summary?: "queueWaiting" }) => {
  const { text } = useDashText();
  return (
    <KitBody
      data={data}
      decorate={(model) => ({
        action: frame.action ?? viewAll(model.href, linkLabel ?? text("widgetViewAll")),
        ...(summary && !frame.description && model.total !== undefined
          ? { description: text(summary, { count: model.total }) }
          : {}),
      })}
      frame={{ skeleton: "list", ...frame }}
      render={(model) => (
        <ul className="admin-kit-rows">
          {model.rows.map((row) => (
            <Row glyph={glyph} key={row.id} row={row} />
          ))}
        </ul>
      )}
    />
  );
};

export const SeriesView = ({
  data,
  compare,
  until,
  mark = "line",
  ...frame
}: Streamed<SeriesModel> & { compare: boolean; until: string; mark?: "line" | "columns" }) => {
  const { locale } = useDashText();
  return (
    <KitBody
      data={data}
      frame={{ ...frame, aside: <ChartLegend previous={compare} /> }}
      render={(model) =>
        mark === "columns" ? (
          <Columns
            bucket={model.bucket}
            locale={locale}
            points={model.points}
            series={model.series}
            title={frame.title}
            until={until}
          />
        ) : (
          <LineChart
            bucket={model.bucket}
            locale={locale}
            points={model.points}
            title={frame.title}
            until={until}
          />
        )
      }
    />
  );
};

export const BreakdownView = ({
  data,
  form = "segmented",
  ...frame
}: Streamed<BreakdownModel> & { form?: "segmented" | "bars" }) => {
  const { locale } = useDashText();
  return (
    <KitBody
      data={data}
      frame={frame}
      render={(model) =>
        form === "bars" ? (
          <RankedBars
            locale={locale}
            model={{ rows: model.groups, total: model.total }}
            title={frame.title}
          />
        ) : (
          <SegmentedBar locale={locale} model={model} title={frame.title} />
        )
      }
    />
  );
};

export const RankedView = ({
  data,
  thumbnails = false,
  linkLabel,
  ...frame
}: Streamed<RankedModel> & Linked & { thumbnails?: boolean }) => {
  const { locale, text } = useDashText();
  return (
    <KitBody
      data={data}
      decorate={(model) => ({
        action: frame.action ?? viewAll(model.href, linkLabel ?? text("widgetViewAll")),
      })}
      frame={frame}
      render={(model) => (
        <RankedBars
          locale={locale}
          model={model}
          thumbnails={thumbnails || model.rows.some((row) => row.image !== undefined)}
          title={frame.title}
        />
      )}
    />
  );
};

export const HeatmapView = ({ data, ...frame }: Streamed<HeatmapModel>) => {
  const { locale } = useDashText();
  return (
    <KitBody
      data={data}
      frame={frame}
      render={(model) => <Heatmap locale={locale} model={model} title={frame.title} />}
    />
  );
};

export const HealthView = ({ data, ...frame }: Streamed<HealthModel>) => {
  const { locale } = useDashText();
  return (
    <KitBody
      data={data}
      frame={frame}
      render={(model) => (
        <ul className="admin-kit-rows">
          {model.checks.map((check) => (
            <li key={check.label}>
              <Link className="admin-kit-row" href={check.href ?? "#"} prefetch={false}>
                <span className="admin-kit-row__main">
                  <span className="admin-kit-row__title">{check.label}</span>
                </span>
                <span
                  className="admin-kit-health__count"
                  data-clear={check.count === 0 ? "" : undefined}
                >
                  {new Intl.NumberFormat(locale).format(check.count)}
                </span>
                <ChevronIcon />
              </Link>
            </li>
          ))}
        </ul>
      )}
    />
  );
};

export const ActionsView = ({
  data,
  icons,
  ...frame
}: Streamed<ActionsModel> & { icons?: Record<string, ReactNode> }) => (
  <KitBody
    data={data}
    frame={frame}
    render={(model) => (
      <div className="admin-kit-actions">
        <CreateLauncher collections={model.items} icons={icons} variant="tiles" />
      </div>
    )}
  />
);

const ArrowIcon = () => (
  <svg aria-hidden="true" fill="none" height="13" viewBox="0 0 16 16" width="13">
    <path d="M3 8h10m-4-4 4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
  </svg>
);

export const PhotoView = ({
  data,
  editLabel,
  ...frame
}: Streamed<PhotoModel> & { editLabel: string }) => (
  <KitBody
    data={data}
    frame={frame}
    render={() => null}
    shell={(model) => (
      <section className="admin-kit-photo" data-has-image={model.image ? "" : undefined}>
        {model.image ? (
          // oxlint-disable-next-line next/no-img-element -- a cover photo from the project's media, sized by CSS
          <img alt={model.image.alt} className="admin-kit-photo__image" src={model.image.src} />
        ) : null}
        <div className="admin-kit-photo__copy">
          <p className="admin-kit-photo__eyebrow">{model.eyebrow ?? frame.title}</p>
          <h2 className="admin-kit-photo__title">{model.title}</h2>
          {model.meta ? <p className="admin-kit-photo__meta">{model.meta}</p> : null}
          <Link className="admin-kit-photo__link" href={model.href} prefetch={false}>
            {editLabel}
            <ArrowIcon />
          </Link>
        </div>
      </section>
    )}
  />
);

export type MetricTile = {
  key: string;
  icon?: ReactNode;
  caption?: string;
  empty?: string;
};

const Delta = ({ value, previous }: { value: number; previous: number }) => {
  const diff = value - previous;
  const sign = diff < 0 ? "−" : "+";
  const amount =
    previous >= 10 ? `${Math.round((Math.abs(diff) / previous) * 100)}%` : String(Math.abs(diff));
  return (
    <span className="admin-kit-metric__delta" data-down={diff < 0 ? "" : undefined}>
      {sign}
      {amount}
    </span>
  );
};

const Tile = ({
  label,
  result,
  tile,
  days,
}: {
  label: string;
  result: WidgetState<MetricModel>;
  tile: MetricTile | undefined;
  days: number;
}) => {
  const { text, locale } = useDashText();
  const { t } = useTranslation();
  let body: ReactNode;
  if (result.state === "ready") {
    const { value, previous, spark, href } = result.model;
    const caption =
      value === 0 && previous === undefined ? (tile?.empty ?? tile?.caption) : tile?.caption;
    body = (
      <>
        <span className="admin-kit-metric__figure">
          {href ? (
            <Link href={href} prefetch={false}>
              {new Intl.NumberFormat(locale).format(value)}
            </Link>
          ) : (
            new Intl.NumberFormat(locale).format(value)
          )}
        </span>
        <p className="admin-kit-metric__change">
          {previous === undefined ? null : <Delta previous={previous} value={value} />}
          <span>{previous === undefined ? caption : text("metricVsPrevious", { days })}</span>
        </p>
        {spark ? <Sparkline values={spark} /> : null}
      </>
    );
  } else {
    const ui = (key: string, vars?: Record<string, string>) =>
      t(`${NAMESPACE}:${key}` as never, vars as never) as string;
    let message = tile?.empty ?? ui("frameEmpty");
    if (result.state === "no-access") {
      message = ui("frameNoAccess", { label: result.label });
    } else if (result.state === "error") {
      message = result.message ?? ui("frameError");
    }
    body = <p className="admin-kit-metric__state">{message}</p>;
  }
  return (
    <div className="admin-kit-metric" data-state={result.state}>
      <div className="admin-kit-metric__top">
        <h2 className="admin-kit-metric__title">{label}</h2>
        {tile?.icon ? <span className="admin-kit-metric__icon">{tile.icon}</span> : null}
      </div>
      {body}
    </div>
  );
};

const BandSkeleton = ({ count, label }: { count: number; label: string }) => (
  <section
    aria-busy="true"
    aria-label={label}
    className="admin-kit-band"
    style={{ "--admin-kit-band-count": count } as never}
  >
    {Array.from({ length: count }, (_, index) => (
      <div className="admin-kit-metric" key={index}>
        <div className="admin-kit-frame__skeleton admin-kit-frame__skeleton--metric">
          <span />
          <span />
        </div>
      </div>
    ))}
  </section>
);

export const MetricsView = ({
  data,
  tiles,
  days,
  ...frame
}: Streamed<MetricsModel> & { tiles: MetricTile[]; days: number }) => (
  <KitBody
    data={data}
    fallback={<BandSkeleton count={Math.max(1, tiles.length)} label={frame.title} />}
    frame={frame}
    render={() => null}
    shell={(model) => (
      <section
        aria-label={frame.title}
        className="admin-kit-band"
        style={{ "--admin-kit-band-count": Math.max(1, model.items.length) } as never}
      >
        {model.items.map((item) => (
          <Tile
            days={days}
            key={item.key}
            label={item.label}
            result={item.result}
            tile={tiles.find((tile) => tile.key === item.key)}
          />
        ))}
      </section>
    )}
  />
);
