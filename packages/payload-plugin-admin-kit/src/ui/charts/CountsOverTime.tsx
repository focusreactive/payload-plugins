import "./CountsOverTime.css";

import { ChartTable } from "./ChartTable.js";

export type CountsOverTimeProps = {
  title: string;
  data: { date: string; count: number }[];
  locale?: string;
  dateHeading?: string;
  countHeading?: string;
};

const SLOT = 10;

export const CountsOverTime = ({
  title,
  data,
  locale = "en",
  dateHeading = "Date",
  countHeading = "Count",
}: CountsOverTimeProps) => {
  const max = Math.max(0, ...data.map((item) => item.count));
  const format = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const dateLabel = (date: string) => format.format(new Date(`${date}T00:00:00Z`));
  const first = data[0];
  const last = data.at(-1);
  return (
    <figure className="admin-kit-chart admin-kit-counts">
      <div aria-hidden="true" className="admin-kit-counts__plot">
        <span className="admin-kit-counts__max">{max}</span>
        <svg
          className="admin-kit-counts__svg"
          focusable="false"
          preserveAspectRatio="none"
          viewBox={`0 0 ${Math.max(data.length, 1) * SLOT} 100`}
        >
          {data.map((item, index) => {
            const height = max > 0 ? Math.max((item.count / max) * 100, item.count > 0 ? 2 : 0) : 0;
            return (
              <rect
                className="admin-kit-chart__bar"
                height={height}
                key={item.date}
                width={SLOT * 0.7}
                x={index * SLOT + SLOT * 0.15}
                y={100 - height}
              >
                <title>{`${dateLabel(item.date)}: ${item.count}`}</title>
              </rect>
            );
          })}
        </svg>
      </div>
      {first && last ? (
        <div aria-hidden="true" className="admin-kit-counts__axis">
          <span>{dateLabel(first.date)}</span>
          <span>{dateLabel(last.date)}</span>
        </div>
      ) : null}
      <ChartTable
        caption={title}
        columns={[dateHeading, countHeading]}
        rows={data.map((item) => ({
          key: item.date,
          label: <time dateTime={item.date}>{dateLabel(item.date)}</time>,
          values: [item.count],
        }))}
      />
    </figure>
  );
};
