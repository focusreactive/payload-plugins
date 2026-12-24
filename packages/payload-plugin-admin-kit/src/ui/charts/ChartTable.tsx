import "./ChartTable.css";

import type { ReactNode } from "react";

export const ChartTable = ({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: ReactNode[];
  rows: { key: string; label: ReactNode; values: ReactNode[] }[];
}) => (
  <div className="admin-kit-chart__table">
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((column, index) => (
            <th key={index} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{row.label}</th>
            {row.values.map((value, index) => (
              <td key={index}>{value}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
