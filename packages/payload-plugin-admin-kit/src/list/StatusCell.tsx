import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { DefaultServerCellComponentProps, Option } from "payload";

import type { StatusCellProps, StatusTone } from "../types.js";
import "./list.css";

export const optionLabel = (options: Option[] | undefined, value: string, i18n: I18nClient) => {
  const option = options?.find(
    (entry) => (typeof entry === "string" ? entry : entry.value) === value
  );
  if (!option || typeof option === "string") {
    return value;
  }
  return getTranslation(option.label as string, i18n);
};

export const StatusDot = ({ label, tone }: { label: string; tone: StatusTone }) => (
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
  const options = "options" in field ? field.options : undefined;
  return (
    <>
      {values.map((value) => (
        <StatusDot
          key={value}
          label={optionLabel(options, value, i18n)}
          tone={tones[value] ?? "neutral"}
        />
      ))}
    </>
  );
};
