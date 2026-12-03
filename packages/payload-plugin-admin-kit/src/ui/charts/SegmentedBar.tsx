import "./charts.css";

import { Link } from "@payloadcms/ui";
import type { ReactNode } from "react";

import { breakdownVar } from "../../constants.js";
import type { BreakdownModel } from "../../types.js";
import { KitText } from "../KitText.js";
import { ChartEmpty } from "./ChartEmpty.js";
import { formatNumber } from "./scale.js";

export type SegmentedBarProps = { title: string; model: BreakdownModel; locale?: string };

type Row = { key: string; label: ReactNode; value: number; href?: string };

// Group keys are field values, so the Other row needs a key no value can take.
const OTHER_KEY = "\u0000other";

export const SegmentedBar = ({ title, model, locale = "en" }: SegmentedBarProps) => {
  const rows: Row[] = [
    ...model.groups,
    ...(model.other
      ? [{ key: OTHER_KEY, label: <KitText k="aggregateOther" />, value: model.other }]
      : []),
  ];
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
