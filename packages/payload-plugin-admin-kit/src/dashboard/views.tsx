"use client";

import "./dashboard.css";

import { Link, useTranslation } from "@payloadcms/ui";
import type { ReactNode } from "react";

import { CreateLauncher } from "../topbar/CreateLauncher";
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
} from "../types";
import { Columns } from "../ui/charts/Columns";
import { Heatmap } from "../ui/charts/Heatmap";
import { ChartLegend, LineChart } from "../ui/charts/LineChart";
import { RankedBars } from "../ui/charts/RankedBars";
import { dayLabel } from "../ui/charts/scale";
import { SegmentedBar } from "../ui/charts/SegmentedBar";
import { Sparkline } from "../ui/charts/Sparkline";
import { withOther } from "../ui/charts/withOther";
import { WidgetBody } from "../ui/frame/WidgetBody";
import type { FrameLink, WidgetFrameProps } from "../ui/frame/WidgetFrame";
import { useKitText } from "../ui/KitText";
import { useCurrentMinute } from "../ui/useCurrentMinute";
import { useLocalFormat } from "../ui/useLocalFormat";

type Frame = Omit<WidgetFrameProps, "state" | "children" | "noAccess" | "error" | "title"> & {
  title: string;
};

type Streamed<M> = Frame & { data: Promise<WidgetState<M>> };

const useDashText = () => {
  const { i18n } = useTranslation();
  return { locale: i18n.language, text: useKitText() };
};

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

const age = (iso: string, now: number) => {
  const hours = Math.max(0, (now - Date.parse(iso)) / 3_600_000);
  if (hours >= 24) {
    return `${Math.floor(hours / 24)}d`;
  }
  return hours >= 1 ? `${Math.floor(hours)}h` : `${Math.floor(hours * 60)}m`;
};

const Waiting = ({ date }: { date: string }) => {
  const now = useCurrentMinute();
  const { text } = useDashText();
  return now === null ? null : text("rowWaiting", { age: age(date, now) });
};

const Day = ({ date }: { date: string }) => dayLabel(new Date(date), useDashText().locale);

const DayAndTime = ({ date }: { date: string }) => {
  const format = useLocalFormat(useDashText().locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return format(new Date(date));
};

const MOMENTS = { age: Waiting, date: Day, dateTime: DayAndTime };

const Aside = ({ aside }: { aside: RowAside }) => {
  if (aside.kind === "text") {
    return <span className="admin-kit-row__end">{aside.text}</span>;
  }
  const Moment = MOMENTS[aside.kind];
  return (
    <time className="admin-kit-row__end" dateTime={aside.date}>
      <Moment date={aside.date} />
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
    <WidgetBody
      data={data}
      decorate={(model) => ({
        action: frame.action ?? viewAll(model.href, linkLabel ?? text("widgetViewAll")),
        ...(summary && !frame.description && model.total !== undefined
          ? { description: text(summary, { count: model.total }) }
          : {}),
      })}
      skeleton="list"
      {...frame}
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
  linkLabel,
  ...frame
}: Streamed<SeriesModel> &
  Linked & { compare: boolean; until: string; mark?: "line" | "columns" }) => {
  const { locale, text } = useDashText();
  return (
    <WidgetBody
      data={data}
      decorate={(model) => ({
        action: frame.action ?? viewAll(model.href, linkLabel ?? text("widgetViewAll")),
      })}
      {...frame}
      aside={<ChartLegend previous={compare} />}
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
  const { locale, text } = useDashText();
  return (
    <WidgetBody
      data={data}
      {...frame}
      render={(model) =>
        form === "bars" ? (
          <RankedBars
            locale={locale}
            model={{ rows: withOther(model, text("aggregateOther")), total: model.total }}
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
    <WidgetBody
      data={data}
      decorate={(model) => ({
        action: frame.action ?? viewAll(model.href, linkLabel ?? text("widgetViewAll")),
      })}
      {...frame}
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
    <WidgetBody
      data={data}
      {...frame}
      render={(model) => <Heatmap locale={locale} model={model} title={frame.title} />}
    />
  );
};

export const HealthView = ({ data, ...frame }: Streamed<HealthModel>) => {
  const { locale } = useDashText();
  return (
    <WidgetBody
      data={data}
      {...frame}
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
  <WidgetBody
    data={data}
    {...frame}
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
  <WidgetBody
    data={data}
    {...frame}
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
    let message = tile?.empty ?? text("frameEmpty");
    if (result.state === "no-access") {
      message = text("frameNoAccess", { label: result.label });
    } else if (result.state === "error") {
      message = result.message ?? text("frameError");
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
    style={{ "--admin-kit-band-count": count }}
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
  <WidgetBody
    data={data}
    fallback={<BandSkeleton count={Math.max(1, tiles.length)} label={frame.title} />}
    {...frame}
    render={() => null}
    shell={(model) => (
      <section
        aria-label={frame.title}
        className="admin-kit-band"
        style={{ "--admin-kit-band-count": Math.max(1, model.items.length) }}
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
