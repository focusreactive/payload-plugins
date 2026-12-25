import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type { PayloadComponent } from "payload";
import { formatAdminURL } from "payload/shared";

import { holds } from "../capabilities";
import { SETTINGS_PATH } from "../constants";
import { refusal } from "../dashboard/context";
import { kitOptions } from "../options";
import { type ActionProps, viewerReq } from "../payload-compat";
import { viewerRoles } from "../roles";
import { settingsEntries } from "../settings/entries";
import { personalLayout } from "../settings/personal-layout";
import { SettingsLauncher } from "./SettingsLauncher";

export const SettingsAction = async ({
  i18n,
  locale,
  payload,
  permissions,
  req: pageReq,
  user,
  visibleEntities,
  viewType,
}: ActionProps & { viewType?: string }) => {
  if (!(permissions && visibleEntities && user)) {
    return null;
  }
  const options = kitOptions(payload.config);
  const roles = viewerRoles(options, user);
  const renderIcon = (icon: PayloadComponent | undefined) =>
    icon ? RenderServerComponent({ Component: icon, importMap: payload.importMap }) : null;

  const entries = settingsEntries({
    config: payload.config,
    i18n,
    viewer: { options, permissions, visibleEntities, roles, openViews: new Set() },
    renderIcon,
  });
  const req = await viewerReq({ req: pageReq, payload, user, locale: locale?.code });
  const { dashboard } = options;
  const customizable =
    dashboard !== undefined &&
    Object.values(dashboard.widgets).some(
      (spec) => !refusal(spec, { options, roles, permissions })
    ) &&
    (await holds(req, "customizeDashboard"));
  if (entries.length === 0 && !customizable) {
    return null;
  }

  const { widgets } =
    customizable && viewType === "dashboard"
      ? await personalLayout({ req, user, permissions, options: { ...options, dashboard } })
      : { widgets: [] };

  return (
    <SettingsLauncher
      dashboard={customizable}
      endpoint={formatAdminURL({ apiRoute: payload.config.routes.api, path: SETTINGS_PATH })}
      entries={entries}
      hasNew={widgets.some(({ isNew }) => isNew)}
    />
  );
};
