import "./charts.css";

import type { HeatmapModel } from "../../types.js";
import { ChartEmpty } from "./ChartEmpty.js";
import { formatNumber } from "./scale.js";

export type HeatmapProps = { title: string; model: HeatmapModel; locale?: string };

export const Heatmap = ({ title, model, locale = "en" }: HeatmapProps) => {
  if (model.max <= 0) {
    return <ChartEmpty />;
  }
  return (
    <table className="admin-kit-chart admin-kit-heatmap">
      <caption className="admin-kit-chart__sr">{title}</caption>
      <thead>
        <tr>
          <td />
          {model.columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {model.rows.map((row, rowIndex) => (
          <tr key={row}>
            <th scope="row">{row}</th>
            {model.columns.map((column, columnIndex) => {
              const value = model.cells[rowIndex]?.[columnIndex] ?? 0;
              return (
                <td key={column}>
                  <span
                    className="admin-kit-heatmap__cell"
                    data-level={Math.ceil((4 * value) / model.max)}
                    title={`${row} ${column} · ${formatNumber(value, locale)}`}
                  >
                    {value > 0 ? formatNumber(value, locale) : <span aria-hidden="true">·</span>}
                    {value > 0 ? null : <span className="admin-kit-chart__sr">0</span>}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
};
