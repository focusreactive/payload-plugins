import "./charts.css";

import { breakdownVar } from "../../constants.js";
import type { Bucket, SeriesPoint } from "../../types.js";
import { KitText } from "../KitText.js";
import { ChartEmpty } from "./ChartEmpty.js";
import { ChartInspector } from "./ChartInspector.js";
import { ChartTable } from "./ChartTable.js";
import { bucketLabel, formatNumber } from "./scale.js";

export type ColumnsProps = {
  title: string;
  points: SeriesPoint[];
  bucket: Bucket;
  series?: { key: string; label: string }[];
  locale?: string;
  until?: string;
};

const WIDTH = 300;
const HEIGHT = 98;

const ColumnBars = ({
  stacks,
  max,
  colored,
}: {
  stacks: number[][];
  max: number;
  colored: boolean;
}) => {
  const step = WIDTH / stacks.length;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="none"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
    >
      {stacks.flatMap((stack, index) => {
        let top = HEIGHT;
        return stack.flatMap((value, layer) => {
          if (value <= 0) {
            return [];
          }
          const height = (value / max) * HEIGHT;
          top -= height;
          return [
            <rect
              fill={colored ? `var(${breakdownVar(layer)})` : undefined}
              height={height}
              key={`${index}-${layer}`}
              width={step * 0.79}
              x={index * step}
              y={top}
            />,
          ];
        });
      })}
    </svg>
  );
};

export const Columns = ({ title, points, bucket, series, locale = "en", until }: ColumnsProps) => {
  const stacks = points.map((point) =>
    series ? series.map((item) => point.values?.[item.key] ?? 0) : [point.current]
  );
  const max = Math.max(0, ...stacks.map((values) => values.reduce((sum, value) => sum + value, 0)));
  if (max === 0) {
    return <ChartEmpty />;
  }

  const labels = points.map((point) => bucketLabel(point.start, bucket, locale, until));
  const format = (value: number | undefined) => formatNumber(value ?? 0, locale);
  const compared = !series && points.some((point) => point.previous !== undefined);
  const columns = series
    ? series.map((item) => item.label)
    : [
        <KitText k="chartCurrent" key="current" />,
        ...(compared ? [<KitText k="chartPrevious" key="previous" />] : []),
      ];
  const values = (point: SeriesPoint, index: number) =>
    series
      ? (stacks[index] ?? []).map(format)
      : [format(point.current), ...(compared ? [format(point.previous)] : [])];

  return (
    <figure className="admin-kit-chart admin-kit-columns">
      <div className="admin-kit-chart__plot">
        <ColumnBars colored={Boolean(series)} max={max} stacks={stacks} />
        <ChartInspector
          points={points.map((point, index) => ({
            x: ((index + 0.5) / points.length) * 100,
            width: 100 / points.length,
            title: labels[index] ?? point.start,
            lines: values(point, index).map((value, column) => ({
              key: String(column),
              label: columns[column],
              value,
            })),
          }))}
        />
      </div>
      <div aria-hidden="true" className="admin-kit-columns__ends">
        <span>{labels[0]}</span>
        <span>{labels.at(-1)}</span>
      </div>
      {series ? (
        <div className="admin-kit-legend admin-kit-columns__legend">
          {series.map((item, index) => (
            <span key={item.key}>
              <i className="admin-kit-dot" style={{ background: `var(${breakdownVar(index)})` }} />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
      <ChartTable
        caption={title}
        columns={[<KitText k="chartDate" key="date" />, ...columns]}
        rows={points.map((point, index) => ({
          key: point.start,
          label: <time dateTime={point.start}>{labels[index]}</time>,
          values: values(point, index),
        }))}
      />
    </figure>
  );
};
