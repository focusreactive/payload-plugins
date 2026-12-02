import "./BarChart.css";

import { ChartTable } from "./ChartTable.js";

export type BarChartProps = {
  title: string;
  data: { label: string; value: number }[];
  labelHeading?: string;
  valueHeading?: string;
};

export const BarChart = ({
  title,
  data,
  labelHeading = "Label",
  valueHeading = "Value",
}: BarChartProps) => {
  const max = Math.max(0, ...data.map((item) => item.value));
  return (
    <figure className="admin-kit-chart admin-kit-bar-chart">
      <div aria-hidden="true" className="admin-kit-bar-chart__rows">
        {data.map((item) => (
          <div className="admin-kit-bar-chart__row" key={item.label}>
            <span className="admin-kit-bar-chart__label">{item.label}</span>
            <svg className="admin-kit-bar-chart__track" focusable="false" height="12" width="100%">
              <rect
                className="admin-kit-chart__bar"
                height="12"
                rx="2"
                width={`${max > 0 ? (item.value / max) * 100 : 0}%`}
              />
            </svg>
            <span className="admin-kit-bar-chart__value">{item.value}</span>
          </div>
        ))}
      </div>
      <ChartTable
        caption={title}
        columns={[labelHeading, valueHeading]}
        rows={data.map((item) => ({ key: item.label, label: item.label, values: [item.value] }))}
      />
    </figure>
  );
};
