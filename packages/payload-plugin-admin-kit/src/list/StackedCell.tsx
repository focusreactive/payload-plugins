import type { I18nClient } from "@payloadcms/translations";
import { Link } from "@payloadcms/ui";
import type { DefaultServerCellComponentProps, Field } from "payload";
import { formatAdminURL } from "payload/shared";

import type { StackedCellProps } from "../types.js";
import { optionLabel } from "./StatusCell.js";
import "./list.css";

const SEPARATOR = " · ";

const valueAt = (row: Record<string, unknown>, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined,
      row
    );

const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value).trim() : "";

const primaryText = (value: unknown, field: Field, i18n: I18nClient): string => {
  if (field.type === "date" && (typeof value === "string" || value instanceof Date)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : new Intl.DateTimeFormat(i18n.language, { dateStyle: "long", timeZone: "UTC" }).format(date);
  }
  if (field.type === "select" && typeof value === "string") {
    return optionLabel(field.options, value, i18n);
  }
  return text(value);
};

type Props = DefaultServerCellComponentProps & StackedCellProps;

export const StackedCell = ({
  cellData,
  collectionSlug,
  field,
  i18n,
  link,
  linkURL,
  mono,
  payload,
  rowData,
  secondary,
}: Props) => {
  const primary = primaryText(cellData, field, i18n);
  const second = secondary
    .split(",")
    .map((path) => text(valueAt(rowData, path.trim())))
    .filter(Boolean)
    .join(SEPARATOR);
  const href =
    linkURL ??
    formatAdminURL({
      adminRoute: payload.config.routes.admin,
      path: `/collections/${collectionSlug}/${encodeURIComponent(String(rowData.id))}`,
    });
  return (
    <span className={mono ? "admin-kit-stacked admin-kit-stacked--mono" : "admin-kit-stacked"}>
      <span className="admin-kit-stacked__primary">
        {link ? (
          <Link href={href} prefetch={false}>
            {primary || String(rowData.id)}
          </Link>
        ) : (
          primary || "—"
        )}
      </span>
      {second ? <span className="admin-kit-stacked__secondary">{second}</span> : null}
    </span>
  );
};
