import type { DefaultServerCellComponentProps } from "payload";

import { optionLabel, optionsOf } from "../option-label";
import type { StatusCellProps, StatusTone } from "../types";
import "./list.css";

const StatusDot = ({ label, tone }: { label: string; tone: StatusTone }) => (
  <span className="admin-kit-status" data-tone={tone}>
    <i aria-hidden="true" className="admin-kit-status__dot" />
    {label}
  </span>
);

type Props = DefaultServerCellComponentProps & StatusCellProps;

export const StatusCell = ({ cellData, field, i18n, tones = {} }: Props) => {
  const values = (Array.isArray(cellData) ? cellData : [cellData]).filter(
    (value): value is string => typeof value === "string" && value !== ""
  );
  if (values.length === 0) {
    return null;
  }
  return (
    <>
      {values.map((value) => (
        <StatusDot
          key={value}
          label={optionLabel(optionsOf(field), value, i18n)}
          tone={tones[value] ?? "neutral"}
        />
      ))}
    </>
  );
};
