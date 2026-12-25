import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import type { PayloadComponent, PayloadRequest, ServerProps } from "payload";
import { formatAdminURL } from "payload/shared";

import {
  DefaultNav,
  getNavPrefs,
  listPreset,
  Logout,
  NavHamburger,
  viewerReq,
} from "../payload-compat";
import { SettingsMenuButton } from "../payload-compat.client";
import { openViewsOf } from "../capabilities";
import { kitOptions } from "../options";
import { savedViews } from "../saved-view";
import { viewerRoles } from "../roles";
import { BrandImage } from "../branding/BrandImage";
import type { BrandGraphic } from "../types";
import { readOrLog, readSidebar } from "./read";
import { type ResolveArgs, resolveSidebar, visibleSidebar } from "./resolve";
import { ShellNav } from "./ShellNav";
import { SidebarClient } from "./SidebarClient";
import { SidebarToggle } from "./SidebarToggle";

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
) => {
  const [reads, current] = await Promise.all([
    readSidebar(req, visibleSidebar(args), { counts: true }),
    openList(req, open),
  ]);
  return { ...resolveSidebar({ ...args, reads }), current };
};

const BrandLink = ({ adminRoute, logo }: { adminRoute: string; logo: BrandGraphic }) => (
  <a className="admin-kit-shell-nav__brand" href={formatAdminURL({ adminRoute, path: "" })}>
    <BrandImage {...logo} variant="logo" />
  </a>
);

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
  if (!(options.sidebar && viewerRequest && permissions && visibleEntities)) {
    return <DefaultNav {...props} />;
  }

  const viewer = {
    options,
    permissions,
    visibleEntities,
    roles: viewerRoles(options, viewerRequest.user),
    openViews: await openViewsOf(viewerRequest, options),
  };
  const { importMap } = payload;
  const renderIcon = (icon: PayloadComponent | undefined) =>
    icon ? RenderServerComponent({ Component: icon, importMap }) : null;
  // Not awaited: a nav that suspends on these reads makes Next 16's dev debug channel fail the page.
  const sidebar = readNav(
    viewerRequest,
    { ...viewer, config: payload.config, i18n, renderIcon },
    { params, searchParams }
  );
  const navPreferences = await readOrLog(
    viewerRequest,
    "the open groups",
    getNavPrefs(viewerRequest)
  );

  const clientProps = { documentSubViewType, viewType };
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user };
  const slot = (Component: PayloadComponent | PayloadComponent[] | undefined, key?: string) =>
    RenderServerComponent({ clientProps, Component, importMap, key, serverProps });
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout, settingsMenu } =
    payload.config.admin.components;
  const adminRoute = payload.config.routes.admin;
  const { logo } = options.branding ?? {};

  return (
    <ShellNav startCollapsed={navPreferences?.open === false}>
      <div className="admin-kit-shell-nav__slot">{slot(beforeNav)}</div>
      <nav className="nav__wrap">
        <div className="admin-kit-shell-nav__top">
          {logo ? <BrandLink adminRoute={adminRoute} logo={logo} /> : null}
          <SidebarToggle />
        </div>
        <div className="admin-kit-shell-nav__slot">{slot(beforeNavLinks)}</div>
        <SidebarClient navPreferences={navPreferences} sidebar={sidebar} />
        <div className="admin-kit-shell-nav__slot">{slot(afterNavLinks)}</div>
        <div className="nav__controls">
          <SettingsMenuButton
            settingsMenu={(settingsMenu ?? []).map((item, index) =>
              slot(item, `settings-menu-item-${index}`)
            )}
          />
          {RenderServerComponent({
            clientProps,
            Component: logout?.Button,
            Fallback: Logout,
            importMap,
            serverProps,
          })}
        </div>
      </nav>
      <div className="admin-kit-shell-nav__slot">{slot(afterNav)}</div>
      <div className="nav__header">
        <div className="nav__header-content">
          <NavHamburger baseClass="nav" />
        </div>
      </div>
    </ShellNav>
  );
};
