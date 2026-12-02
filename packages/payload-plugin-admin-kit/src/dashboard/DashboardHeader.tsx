import "./dashboard.css";

import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { PayloadRequest, TypedUser } from "payload";
import type { ReactNode } from "react";

import { DEFAULT_RANGES } from "../constants.js";
import { readRange } from "../data.js";
import { kitOptions } from "../options.js";
import { viewerRoles } from "../roles.js";
import type { DashboardHeader as HeaderSpec, DashboardOptions, Range } from "../types.js";
import { RangeControl } from "./RangeControl.js";

const DAY = 24 * 60 * 60 * 1000;

export const rangeSpan = (range: Range, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(range.from, new Date(range.to.getTime() - DAY));

export const headerFor = (
  header: DashboardOptions["header"],
  roles: string[]
): HeaderSpec | undefined => {
  if (!header) {
    return undefined;
  }
  const role = roles.find((name) => Object.hasOwn(header, name));
  return (role ? header[role] : undefined) ?? header.default;
};

export const PageHeader = ({
  eyebrow,
  title,
  description,
  dashboard,
  range,
  locale,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  dashboard: DashboardOptions;
  range: Range;
  locale: string;
}) => (
  <header className="admin-kit-head">
    <div className="admin-kit-head__text">
      {eyebrow ? <p className="admin-kit-head__eyebrow">{eyebrow}</p> : null}
      <h1 className="admin-kit-head__title">{title}</h1>
      {description ? <p className="admin-kit-head__description">{description}</p> : null}
    </div>
    <RangeControl
      current={range.days}
      ranges={[...(dashboard.ranges ?? DEFAULT_RANGES)]}
      span={rangeSpan(range, locale)}
    />
  </header>
);

export const DashboardHeader = ({
  i18n,
  payload,
  searchParams,
  user,
}: {
  i18n: I18nClient;
  payload: { config: PayloadRequest["payload"]["config"] };
  searchParams?: Record<string, unknown>;
  user?: TypedUser | null;
}) => {
  const options = kitOptions(payload.config);
  const { dashboard } = options;
  if (!dashboard) {
    return null;
  }
  const range = readRange({ query: searchParams ?? {} } as unknown as PayloadRequest, dashboard);
  const header = headerFor(dashboard.header, viewerRoles(options, user));
  const text = (label: HeaderSpec["title"] | undefined) =>
    label === undefined ? undefined : getTranslation(label, i18n);
  return (
    <PageHeader
      dashboard={dashboard}
      description={text(header?.description)}
      eyebrow={text(header?.eyebrow)}
      locale={i18n.language}
      range={range}
      title={text(header?.title) ?? i18n.t("general:dashboard" as never)}
    />
  );
};
