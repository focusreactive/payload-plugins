import "./ChartTable.css";

import type { ReactNode } from "react";

export const ChartTable = ({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: [string, string];
  rows: { key: string; label: ReactNode; value: number }[];
}) => (
  <table className="admin-kit-chart__table">
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th scope="col">{columns[0]}</th>
        <th scope="col">{columns[1]}</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((row) => (
        <tr key={row.key}>
          <th scope="row">{row.label}</th>
          <td>{row.value}</td>
        </tr>
      ))}
    </tbody>
  </table>
);
