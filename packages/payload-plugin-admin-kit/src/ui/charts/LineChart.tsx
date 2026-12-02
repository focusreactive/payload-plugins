import "./charts.css";

import { useId } from "react";

import type { Bucket, SeriesPoint } from "../../types.js";
import { KitText } from "../KitText.js";
import { ChartEmpty } from "./ChartEmpty.js";
import { ChartInspector } from "./ChartInspector.js";
import { ChartTable } from "./ChartTable.js";
import { axisMarks, bucketLabel, formatNumber, niceScale, spread } from "./scale.js";

export type LineChartProps = {
  title: string;
  points: SeriesPoint[];
  bucket: Bucket;
  locale?: string;
  until?: string;
};

const WIDTH = 700;
const HEIGHT = 165;

export const ChartLegend = ({ previous = true }: { previous?: boolean }) => (
  <div className="admin-kit-legend">
    <span>
      <i className="admin-kit-legend__line" />
      <KitText k="chartCurrent" />
    </span>
    {previous ? (
      <span>
        <i className="admin-kit-legend__line admin-kit-legend__line--previous" />
        <KitText k="chartPrevious" />
      </span>
    ) : null}
  </div>
);

const LinePaths = ({ points, compared }: { points: SeriesPoint[]; compared: boolean }) => {
  const gradient = useId();
  const max = Math.max(...points.flatMap((point) => [point.current, point.previous ?? 0]));
  const { top, ticks } = niceScale(max);
  const x = (index: number) => (spread(points.length, index) / 100) * WIDTH;
  const y = (value: number) => HEIGHT * (1 - value / top);
  const path = (values: number[]) =>
    values
      .map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(2)},${y(value).toFixed(2)}`)
      .join(" ");
  const current = path(points.map((point) => point.current));

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      <defs>
        <linearGradient id={gradient} x2="0" y2="1">
          <stop className="admin-kit-line__stop" offset="0" stopOpacity="0.25" />
          <stop className="admin-kit-line__stop" offset="1" stopOpacity="0.015" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => (
        <path
          className="admin-kit-line__grid"
          d={`M0 ${y(tick)}H${WIDTH}`}
          key={tick}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        className="admin-kit-line__area"
        d={`${current} L${x(points.length - 1)},${HEIGHT}H${x(0)}Z`}
        fill={`url(#${gradient})`}
      />
      {compared ? (
        <path
          className="admin-kit-line__previous"
          d={path(points.map((point) => point.previous ?? 0))}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <path className="admin-kit-line__current" d={current} vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

const LineAxes = ({ points, locale }: { points: SeriesPoint[]; locale: string }) => {
  const { top, ticks } = niceScale(
    Math.max(...points.flatMap((point) => [point.current, point.previous ?? 0]))
  );
  return (
    <>
      {ticks.map((tick) => (
        <span
          aria-hidden="true"
          className="admin-kit-chart__axis admin-kit-chart__axis--y"
          key={tick}
          style={{ top: `${100 * (1 - tick / top)}%` }}
        >
          {formatNumber(tick, locale)}
        </span>
      ))}
      {axisMarks(points.length).map((index) => (
        <span
          aria-hidden="true"
          className="admin-kit-chart__axis admin-kit-chart__axis--x"
          data-edge={index === 0 ? "start" : index === points.length - 1 ? "end" : undefined}
          key={index}
          style={{ left: `${spread(points.length, index)}%` }}
        >
          {bucketLabel(points[index]?.start ?? "", "day", locale)}
        </span>
      ))}
    </>
  );
};

export const LineChart = ({ title, points, bucket, locale = "en", until }: LineChartProps) => {
  const compared = points.some((point) => point.previous !== undefined);
  const max = Math.max(0, ...points.flatMap((point) => [point.current, point.previous ?? 0]));
  if (max === 0) {
    return <ChartEmpty />;
  }

  const labels = points.map((point) => bucketLabel(point.start, bucket, locale, until));
  const format = (value: number | undefined) => formatNumber(value ?? 0, locale);
  const lines = (point: SeriesPoint) => [
    { key: "current", label: <KitText k="chartCurrent" />, value: format(point.current) },
    ...(compared
      ? [{ key: "previous", label: <KitText k="chartPrevious" />, value: format(point.previous) }]
      : []),
  ];

  return (
    <figure className="admin-kit-chart admin-kit-line">
      <div className="admin-kit-chart__plot">
        <LinePaths compared={compared} points={points} />
        <LineAxes locale={locale} points={points} />
        <ChartInspector
          points={points.map((point, index) => ({
            x: spread(points.length, index),
            width: points.length <= 1 ? 100 : 100 / (points.length - 1),
            title: labels[index] ?? point.start,
            lines: lines(point),
          }))}
        />
      </div>
      <ChartTable
        caption={title}
        columns={[
          <KitText k="chartDate" key="date" />,
          <KitText k="chartCurrent" key="current" />,
          ...(compared ? [<KitText k="chartPrevious" key="previous" />] : []),
        ]}
        rows={points.map((point, index) => ({
          key: point.start,
          label: <time dateTime={point.start}>{labels[index]}</time>,
          values: [format(point.current), ...(compared ? [format(point.previous)] : [])],
        }))}
      />
    </figure>
  );
};
