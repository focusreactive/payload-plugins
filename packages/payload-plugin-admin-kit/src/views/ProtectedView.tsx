import { DefaultTemplate } from "@payloadcms/next/templates";
import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import { notFound, redirect } from "next/navigation.js";
import type { AdminViewServerProps } from "payload";
import { formatAdminURL } from "payload/shared";

import { holds } from "../capabilities";
import { viewerRoles } from "../roles";
import { kitOptions } from "../options";
import { loginRedirect, viewAccess } from "./access";

export const ProtectedView = async (props: AdminViewServerProps & { viewKey: string }) => {
  const { viewKey, ...serverProps } = props;
  const { initPageResult, params, payload, searchParams, viewActions } = props;
  const { locale, permissions, req, visibleEntities } = initPageResult;
  const { config } = payload;
  const options = kitOptions(config);
  const view = options.views?.[viewKey];
  if (!view) {
    notFound();
  }

  const decision = viewAccess({
    user: req.user ?? null,
    canAccessAdmin: Boolean(permissions.canAccessAdmin),
    opensViews: await holds(req, "openViews"),
    viewerRoles: viewerRoles(options, req.user),
    allowed: view.roles,
  });
  if (decision === "login") {
    redirect(loginRedirect(config, view.path));
  }
  if (decision === "unauthorized") {
    redirect(
      formatAdminURL({ adminRoute: config.routes.admin, path: config.admin.routes.unauthorized })
    );
  }
  if (decision === "refuse") {
    notFound();
  }

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={payload}
      permissions={permissions}
      req={req}
      searchParams={searchParams}
      user={req.user ?? undefined}
      viewActions={viewActions}
      visibleEntities={{
        collections: visibleEntities.collections,
        globals: visibleEntities.globals,
      }}
    >
      {RenderServerComponent({
        Component: view.Component,
        importMap: payload.importMap,
        serverProps,
      })}
    </DefaultTemplate>
  );
};
