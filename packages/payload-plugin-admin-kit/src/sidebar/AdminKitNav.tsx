import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type { PayloadComponent, PayloadRequest, ServerProps } from "payload";
import { formatAdminURL } from "payload/shared";

import { holds, openViewsOf } from "../capabilities";
import { SIDEBAR_PATH } from "../constants";
import { documentTitle } from "../dashboard/shared";
import { kitOptions } from "../options";
import { DefaultNav, listPreset, startsCollapsed, viewerReq } from "../payload-compat";
import { viewerRoles } from "../roles";
import { savedViews } from "../saved-view";
import type { ResolvedSidebar } from "../types";
import { readPersonal } from "./personal";
import { readOrLog, readSidebar } from "./read";
import { type ResolveArgs, resolveSections, visibleSidebar } from "./resolve";
import { SidebarNav } from "./SidebarNav";

type NavProps = { req?: PayloadRequest } & ServerProps;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const openList = async (
  req: PayloadRequest,
  { params, searchParams }: Pick<ServerProps, "params" | "searchParams">
) => {
  const segments = params?.segments;
  const [area, collection, ...rest] = Array.isArray(segments) ? segments : [];
  if (area !== "collections" || !collection || rest.length > 0) {
    return undefined;
  }
  const urlPreset =
    searchParams && Object.hasOwn(searchParams, "preset")
      ? (first(searchParams.preset) ?? "")
      : undefined;
  const currentPreset = async () => {
    const stored = urlPreset === undefined ? await listPreset(req, collection) : undefined;
    return savedViews(req).current({ collection, urlPreset, stored });
  };
  const current = await readOrLog(req, "the open list's saved view", currentPreset());
  return {
    path: formatAdminURL({
      adminRoute: req.payload.config.routes.admin,
      path: `/collections/${collection}`,
    }),
    preset: current === undefined ? "" : String(current),
  };
};

const readNav = async (
  req: PayloadRequest,
  args: Omit<ResolveArgs, "reads">,
  open: Pick<ServerProps, "params" | "searchParams">
): Promise<ResolvedSidebar> => {
  const readAt = Date.now();
  const placed = { options: args.options, sections: visibleSidebar(args) };
  const readOwn = async () =>
    (await holds(req, "personalizeSidebar")) ? readPersonal(req, placed) : undefined;
  const [reads, current, personal] = await Promise.all([
    readSidebar(req, placed.sections, { counts: true }),
    openList(req, open),
    readOrLog(req, "the viewer's pins and recent documents", readOwn()),
  ]);
  return { readAt, sections: resolveSections({ ...args, reads }), current, personal };
};

export const AdminKitNav = async (props: NavProps) => {
  const {
    documentSubViewType,
    i18n,
    locale,
    params,
    payload,
    permissions,
    req,
    searchParams,
    user,
    viewType,
    visibleEntities,
  } = props;
  const options = kitOptions(payload?.config);
  // Payload's not-found page renders the nav without `req`.
  const viewerRequest =
    user && payload ? await viewerReq({ req, payload, user, locale: locale?.code }) : req;
  if (!(options.sidebar && viewerRequest?.user && permissions && visibleEntities)) {
    return <DefaultNav {...props} />;
  }

  const viewer = viewerRequest.user;
  const { importMap } = payload;
  const args = {
    options,
    permissions,
    visibleEntities,
    roles: viewerRoles(options, viewer),
    openViews: await openViewsOf(viewerRequest, options),
    config: payload.config,
    i18n,
    renderIcon: (icon: PayloadComponent | undefined) =>
      icon ? RenderServerComponent({ Component: icon, importMap }) : null,
  };
  // Not awaited: a nav that suspends on these reads makes Next 16's dev debug channel fail the page.
  const sidebar = readNav(viewerRequest, args, { params, searchParams });
  const startCollapsed = await readOrLog(
    viewerRequest,
    "the collapsed state",
    startsCollapsed(viewerRequest)
  );

  const clientProps = { documentSubViewType, viewType };
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user };
  const slot = (Component: PayloadComponent | PayloadComponent[] | undefined, key?: string) =>
    RenderServerComponent({ clientProps, Component, importMap, key, serverProps });
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout, settingsMenu } =
    payload.config.admin.components;
  const endpoint = formatAdminURL({ apiRoute: payload.config.routes.api, path: SIDEBAR_PATH });

  return (
    <SidebarNav
      afterLinks={[slot(afterNavLinks, "links"), slot(afterNav, "nav")]}
      beforeLinks={[slot(beforeNav, "nav"), slot(beforeNavLinks, "links")]}
      endpoint={locale ? `${endpoint}?locale=${encodeURIComponent(locale.code)}` : endpoint}
      logo={options.branding?.logo}
      logoutButton={logout?.Button ? slot(logout.Button) : null}
      outline={resolveSections({ ...args, reads: new Map() })}
      settingsMenu={(settingsMenu ?? []).map((item, index) =>
        slot(item, `settings-menu-item-${index}`)
      )}
      sidebar={sidebar}
      startCollapsed={startCollapsed}
      viewer={{
        key: `${viewer.collection}:${viewer.id}`,
        name: documentTitle(viewerRequest, viewer.collection, viewer),
      }}
    />
  );
};
