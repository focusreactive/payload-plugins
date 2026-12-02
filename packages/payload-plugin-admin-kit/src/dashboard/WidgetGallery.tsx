import "./dashboard.css";

import { getTranslation } from "@payloadcms/translations";
import type { AdminViewServerProps, PayloadRequest } from "payload";

import { readRange } from "../data.js";
import { kitOptions } from "../options.js";
import type { DashboardOptions, FrameState, WidgetKind } from "../types.js";
import { WidgetFrame } from "../ui/frame/WidgetFrame.js";
import { PageHeader } from "./DashboardHeader.js";
import { renderWidget } from "./KitWidget.js";
import { translate } from "./shared.js";
import type { DashboardKey } from "./translations.js";

const KINDS: WidgetKind[] = [
  "metrics",
  "metric",
  "timeSeries",
  "breakdown",
  "rankedList",
  "recordList",
  "queue",
  "contentHealth",
  "heatmap",
  "photoCard",
  "recent",
  "scheduled",
  "stale",
  "quickActions",
  "custom",
];

const STATES: { state: FrameState; key: DashboardKey }[] = [
  { state: "loading", key: "galleryStateLoading" },
  { state: "empty", key: "galleryStateEmpty" },
  { state: "no-access", key: "galleryStateNoAccess" },
  { state: "error", key: "galleryStateError" },
];

const kindKey = (kind: WidgetKind) =>
  `kind${kind.charAt(0).toUpperCase()}${kind.slice(1)}` as DashboardKey;

const defaultsFor = (dashboard: DashboardOptions, key: string): string[] =>
  Object.entries(dashboard.layouts)
    .filter(([, layout]) =>
      layout.some((item) => {
        if (!("widget" in item)) {
          return false;
        }
        const spec = dashboard.widgets[item.widget];
        return item.widget === key || (spec?.kind === "metrics" && spec.items.includes(key));
      })
    )
    .map(([role]) => role);

const roleName = (req: PayloadRequest, dashboard: DashboardOptions, role: string) => {
  if (role === "default") {
    return translate(req)("galleryEveryone");
  }
  const eyebrow = dashboard.header?.[role]?.eyebrow;
  return eyebrow ? getTranslation(eyebrow, req.i18n) : role;
};

const skeletonOf = (kind: WidgetKind) => {
  if (kind === "timeSeries") {
    return "chart";
  }
  return kind.startsWith("metric") ? "metric" : "list";
};

const StatePreviews = ({ req, kinds }: { req: PayloadRequest; kinds: WidgetKind[] }) => {
  const t = translate(req);
  return (
    <section className="admin-kit-gallery__section">
      <h2 className="admin-kit-gallery__heading">{t("galleryStates")}</h2>
      {STATES.map(({ state, key }) => (
        <div className="admin-kit-gallery__strip" key={state}>
          <h3 className="admin-kit-gallery__subheading">{t(key)}</h3>
          <div className="admin-kit-gallery__grid">
            {kinds
              .filter((kind) => kind !== "custom")
              .map((kind) => (
                <WidgetFrame
                  key={kind}
                  noAccess={t(kindKey(kind))}
                  skeleton={skeletonOf(kind)}
                  state={state}
                  title={t(kindKey(kind))}
                  tone={kind === "timeSeries" ? "feature" : "default"}
                />
              ))}
          </div>
        </div>
      ))}
    </section>
  );
};

export const WidgetGallery = (props: AdminViewServerProps) => {
  const { req, permissions } = props.initPageResult;
  const options = kitOptions(req.payload.config);
  const { dashboard } = options;
  if (!dashboard) {
    return null;
  }
  const t = translate(req);
  const range = readRange(req, dashboard);
  const entries = Object.entries(dashboard.widgets);
  const kinds = KINDS.filter((kind) => entries.some(([, spec]) => spec.kind === kind));

  return (
    <div className="admin-kit-gallery">
      <PageHeader
        dashboard={dashboard}
        description={t("galleryIntro", { count: entries.length })}
        locale={req.i18n.language}
        range={range}
        title={t("galleryTitle")}
      />
      {kinds.map((kind) => (
        <section className="admin-kit-gallery__section" key={kind}>
          <h2 className="admin-kit-gallery__heading">{t(kindKey(kind))}</h2>
          <div className="admin-kit-gallery__grid">
            {entries
              .filter(([, spec]) => spec.kind === kind)
              .map(([key, spec]) => {
                const roles = defaultsFor(dashboard, key);
                return (
                  <div
                    className="admin-kit-gallery__item"
                    data-wide={kind === "metrics" ? "" : undefined}
                    key={key}
                  >
                    {renderWidget({
                      req,
                      permissions,
                      options,
                      key,
                      spec,
                      serverProps: {
                        req,
                        permissions,
                        widgetData: {},
                        widgetSlug: key,
                        user: req.user,
                        locale: props.initPageResult.locale,
                      },
                    })}
                    <p className="admin-kit-gallery__meta">
                      {roles.length > 0
                        ? t("galleryOnFor", {
                            roles: roles.map((role) => roleName(req, dashboard, role)).join(", "),
                          })
                        : t("galleryAvailable")}
                    </p>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
      <StatePreviews kinds={kinds} req={req} />
    </div>
  );
};
