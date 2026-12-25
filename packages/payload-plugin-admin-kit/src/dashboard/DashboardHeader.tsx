import "./dashboard.css";

import { getTranslation } from "@payloadcms/translations";
import type { SanitizedPermissions } from "payload";
import type { ReactNode } from "react";

import { DAY, DEFAULT_RANGES } from "../constants";
import { readRange } from "../data";
import { kitOptions } from "../options";
import { type ActionProps, viewerReq } from "../payload-compat";
import { viewerRoles } from "../roles";
import { shownSpans } from "../settings/personal-layout";
import type {
  AdminKitOptions,
  DashboardHeader as HeaderSpec,
  DashboardOptions,
  Range,
} from "../types";
import { columnsOf, gridCss } from "./grid";
import { RangeControl } from "./RangeControl";

const rangeSpan = (range: Range, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(range.from, new Date(range.to.getTime() - DAY));

const headerFor = (header: DashboardOptions["header"], roles: string[]): HeaderSpec | undefined => {
  if (!header) {
    return undefined;
  }
  const role = roles.find((name) => Object.hasOwn(header, name));
  return (role ? header[role] : undefined) ?? header.default;
};

const PageHeader = ({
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

const DashboardGrid = async ({
  options,
  locale,
  payload,
  permissions,
  user,
}: Pick<ActionProps, "locale" | "payload" | "user"> & {
  options: AdminKitOptions & { dashboard: DashboardOptions };
  permissions: SanitizedPermissions | undefined;
}) => {
  if (!(user && permissions)) {
    return null;
  }
  const req = await viewerReq({ payload, user, locale: locale?.code });
  const spans = await shownSpans({ req, user, permissions, options });
  return <style>{gridCss(spans, columnsOf(options.dashboard))}</style>;
};

export const DashboardHeader = ({
  i18n,
  locale,
  payload,
  permissions,
  searchParams,
  user,
}: Omit<ActionProps, "req" | "visibleEntities"> & {
  searchParams?: Record<string, unknown>;
}) => {
  const options = kitOptions(payload.config);
  const { dashboard } = options;
  if (!dashboard) {
    return null;
  }
  const range = readRange({ query: searchParams ?? {}, payload }, dashboard);
  const header = headerFor(dashboard.header, viewerRoles(options, user));
  const text = (label: HeaderSpec["title"] | undefined) =>
    label === undefined ? undefined : getTranslation(label, i18n);
  return (
    <>
      <PageHeader
        dashboard={dashboard}
        description={text(header?.description)}
        eyebrow={text(header?.eyebrow)}
        locale={i18n.language}
        range={range}
        title={text(header?.title) ?? i18n.t("general:dashboard")}
      />
      <DashboardGrid
        locale={locale}
        options={{ ...options, dashboard }}
        payload={payload}
        permissions={permissions}
        user={user}
      />
    </>
  );
};
