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
import { holds } from "../capabilities";
import { kitOptions } from "../options";
import { type SavedViews, savedViews } from "../saved-view";
import type { Image, SidebarEntry, SidebarSection } from "../types";
import { viewerList } from "../viewer-list";
import { type EntryRead, type ResolveArgs, resolveSidebar, visibleSidebar } from "./resolve";
import { viewerRoles } from "../roles";
import { ShellNav } from "./ShellNav";
import { SidebarClient } from "./SidebarClient";

type NavProps = { req?: PayloadRequest } & ServerProps;

const readEntry = async (
  req: PayloadRequest,
  views: SavedViews,
  entry: SidebarEntry
): Promise<EntryRead> => {
  if ("queue" in entry) {
    const view = await views.queue(entry.queue);
    if (!view) {
      return {};
    }
    return {
      href: view.list.href,
      preset: String(view.id),
      ...(entry.count ? { count: await view.list.count() } : {}),
    };
  }
  if ("collection" in entry && entry.count) {
    const list = viewerList(req, { collection: entry.collection });
    return { count: await list.count(), href: list.href };
  }
  return {};
};

const entryName = (entry: SidebarEntry) => {
  if ("queue" in entry) {
    return `queue "${entry.queue}"`;
  }
  return "collection" in entry ? `collection "${entry.collection}"` : "an entry";
};

const readSidebar = async (req: PayloadRequest, sections: SidebarSection[]) => {
  const views = savedViews(req);
  const entries = sections.flatMap((section) => section.groups.flatMap((group) => group.entries));
  const reads = await Promise.all(
    entries.map((entry) =>
      readEntry(req, views, entry).catch((error: unknown): EntryRead => {
        req.payload.logger.error({
          err: error,
          msg: `admin-kit: sidebar read failed for ${entryName(entry)}`,
        });
        return {};
      })
    )
  );
  return new Map(entries.map((entry, index) => [entry, reads[index] ?? {}]));
};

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
  const stored = urlPreset === undefined ? await listPreset(req, collection) : undefined;
  const current = await savedViews(req)
    .current({ collection, urlPreset, stored })
    .catch((error: unknown) => {
      req.payload.logger.error({ err: error, msg: "admin-kit: the open list's saved view failed" });
      return undefined;
    });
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
    readSidebar(req, visibleSidebar(args)),
    openList(req, open),
  ]);
  return { ...resolveSidebar({ ...args, reads }), current };
};

const BrandLink = ({ adminRoute, logo }: { adminRoute: string; logo: Image }) => (
  <a className="admin-kit-shell-nav__brand" href={formatAdminURL({ adminRoute, path: "" })}>
    <img alt={logo.alt} src={logo.src} />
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
    opensViews: await holds(viewerRequest, "openViews"),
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
  const navPreferences = await getNavPrefs(viewerRequest);

  const clientProps = { documentSubViewType, viewType };
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user };
  const slot = (Component: PayloadComponent | PayloadComponent[] | undefined, key?: string) =>
    RenderServerComponent({ clientProps, Component, importMap, key, serverProps });
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout, settingsMenu } =
    payload.config.admin.components;
  const adminRoute = payload.config.routes.admin;
  const { logo } = options.branding ?? {};

  return (
    <ShellNav>
      {slot(beforeNav)}
      <nav className="nav__wrap">
        {logo ? <BrandLink adminRoute={adminRoute} logo={logo} /> : null}
        {slot(beforeNavLinks)}
        <SidebarClient navPreferences={navPreferences} sidebar={sidebar} />
        {slot(afterNavLinks)}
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
      {slot(afterNav)}
      <div className="nav__header">
        <div className="nav__header-content">
          <NavHamburger baseClass="nav" />
        </div>
      </div>
    </ShellNav>
  );
};
