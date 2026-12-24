import "./charts.css";

import { Link } from "@payloadcms/ui";

import { breakdownVar } from "../../constants";
import type { BreakdownModel } from "../../types";
import { KitText } from "../KitText";
import { ChartEmpty } from "./ChartEmpty";
import { formatNumber } from "./scale";
import { withOther } from "./withOther";

export type SegmentedBarProps = { title: string; model: BreakdownModel; locale?: string };

export const SegmentedBar = ({ title, model, locale = "en" }: SegmentedBarProps) => {
  const rows = withOther(model, <KitText k="aggregateOther" />);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) {
    return <ChartEmpty />;
  }

  return (
    <figure className="admin-kit-chart admin-kit-segments">
      <div aria-hidden="true" className="admin-kit-segments__bar">
        {rows.map((row, index) =>
          row.value > 0 ? (
            <span
              className="admin-kit-segments__segment"
              key={row.key}
              style={{ flex: row.value, background: `var(${breakdownVar(index)})` }}
            />
          ) : null
        )}
      </div>
      <ul aria-label={title} className="admin-kit-segments__list">
        {rows.map((row, index) => {
          const content = (
            <>
              <i
                aria-hidden="true"
                className="admin-kit-dot"
                style={{ background: `var(${breakdownVar(index)})` }}
              />
              <span className="admin-kit-segments__label">{row.label}</span>
              <strong className="admin-kit-segments__value">
                {formatNumber(row.value, locale)}
              </strong>
              <span className="admin-kit-segments__share">
                {Math.round((100 * row.value) / total)}%
              </span>
            </>
          );
          return (
            <li key={row.key}>
              {row.href ? (
                <Link className="admin-kit-segments__row" href={row.href} prefetch={false}>
                  {content}
                </Link>
              ) : (
                <div className="admin-kit-segments__row">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
};
