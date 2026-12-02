import type { I18nClient } from "@payloadcms/translations";
import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type {
  PayloadComponent,
  Payload,
  SanitizedPermissions,
  TypedUser,
  VisibleEntities,
} from "payload";
import { formatAdminURL, PREFERENCE_KEYS } from "payload/shared";

import { SETTINGS_PATH } from "../constants.js";
import { refusal } from "../dashboard/context.js";
import { kitOptions } from "../options.js";
import { viewerRoles } from "../roles.js";
import { dashboardState } from "../settings/endpoint.js";
import { settingsEntries } from "../settings/entries.js";
import { SettingsLauncher } from "./SettingsLauncher.js";

type ActionProps = {
  i18n: I18nClient;
  payload: Payload;
  permissions?: SanitizedPermissions;
  user?: TypedUser | null;
  visibleEntities?: VisibleEntities;
  viewType?: string;
};

export const SettingsAction = async ({
  i18n,
  payload,
  permissions,
  user,
  visibleEntities,
  viewType,
}: ActionProps) => {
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
    viewer: { options, permissions, visibleEntities, roles },
    renderIcon,
  });
  const dashboard = Object.values(options.dashboard?.widgets ?? {}).some(
    (spec) => !refusal(spec, { options, roles, permissions })
  );
  if (entries.length === 0 && !dashboard) {
    return null;
  }

  const fresh =
    dashboard && viewType === "dashboard"
      ? ((await dashboardState({ payload, user, i18n, permissions, options }))?.newDefaults ?? [])
      : [];

  return (
    <SettingsLauncher
      dashboard={dashboard}
      endpoint={formatAdminURL({ apiRoute: payload.config.routes.api, path: SETTINGS_PATH })}
      entries={entries}
      hasNew={fresh.length > 0}
      preferencesEndpoint={formatAdminURL({
        apiRoute: payload.config.routes.api,
        path: `/payload-preferences/${PREFERENCE_KEYS.DASHBOARD_LAYOUT}`,
      })}
    />
  );
};
