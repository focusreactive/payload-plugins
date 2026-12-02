import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import {
  createLocalReq,
  type PayloadComponent,
  type PayloadRequest,
  type ServerProps,
} from "payload";
import { formatAdminURL } from "payload/shared";

import { GALLERY_PATH, NAMESPACE } from "../constants.js";
import { countAsViewer, resolveQueue } from "../data.js";
import { DefaultNav, getNavPrefs, Logout, NavHamburger } from "../payload-compat.js";
import { SettingsMenuButton } from "../payload-compat.client.js";
import { kitOptions } from "../options.js";
import type { AdminKitOptions, Image, SidebarEntry, SidebarSection } from "../types.js";
import { positionKey, resolveSidebar, visibleSidebar } from "./resolve.js";
import { allowedFor, viewerRoles } from "../roles.js";
import { ShellNav } from "./ShellNav.js";
import { type NavLink, SidebarClient } from "./SidebarClient.js";

type NavProps = { req?: PayloadRequest } & ServerProps;
type Read = { position: string; count?: number; queue?: string; presetId?: string | number };
type Queue = Awaited<ReturnType<typeof resolveQueue>>;

type Reader = {
  req: PayloadRequest;
  options: AdminKitOptions;
  lookup: (key: string) => Promise<Queue>;
};

const readEntry = async (
  { req, options, lookup }: Reader,
  entry: SidebarEntry,
  position: string
): Promise<Read> => {
  if ("queue" in entry) {
    const resolved = await lookup(entry.queue);
    const queue = options.queues?.[entry.queue];
    if (!(queue && resolved)) {
      return { position, queue: entry.queue };
    }
    const count = entry.count
      ? await countAsViewer(req, { collection: queue.collection, where: resolved.where })
      : undefined;
    return { position, count, queue: entry.queue, presetId: resolved.presetId };
  }
  if ("collection" in entry && entry.count) {
    const where = entry.count === true ? undefined : entry.count;
    return { position, count: await countAsViewer(req, { collection: entry.collection, where }) };
  }
  return { position };
};

const readSidebar = async (
  req: PayloadRequest,
  sections: SidebarSection[],
  options: AdminKitOptions
) => {
  const queues = new Map<string, Promise<Queue>>();
  const lookup = (key: string): Promise<Queue> => {
    const queue = options.queues?.[key];
    const known = queues.get(key) ?? Promise.resolve(queue ? resolveQueue(req, queue) : undefined);
    queues.set(key, known);
    return known;
  };
  const reads = await Promise.all(
    sections.flatMap((section, sectionIndex) =>
      section.groups.flatMap((group, groupIndex) =>
        group.entries.map((entry, entryIndex) => {
          const position = positionKey(sectionIndex, groupIndex, entryIndex);
          return readEntry({ req, options, lookup }, entry, position).catch(
            (error: unknown): Read => {
              req.payload.logger.error({
                err: error,
                msg: `admin-kit: sidebar read failed for entry ${position}`,
              });
              return { position };
            }
          );
        })
      )
    )
  );
  const counts: Record<string, number> = {};
  const presets: Record<string, string | number | undefined> = {};
  for (const read of reads) {
    if (read.count !== undefined) {
      counts[read.position] = read.count;
    }
    if (read.queue !== undefined) {
      presets[read.queue] = read.presetId;
    }
  }
  return { counts, presets };
};

const BrandLink = ({ adminRoute, logo }: { adminRoute: string; logo: Image }) => (
  <a className="admin-kit-shell-nav__brand" href={formatAdminURL({ adminRoute, path: "" })}>
    <img alt={logo.alt} src={logo.src} />
  </a>
);

const galleryLink = (
  options: AdminKitOptions,
  roles: string[],
  adminRoute: string,
  i18n: NavProps["i18n"]
): NavLink | undefined => {
  const gallery = options.dashboard?.gallery;
  if (!(gallery && allowedFor(gallery.roles ?? ["admin"], roles))) {
    return undefined;
  }
  return {
    href: formatAdminURL({ adminRoute, path: gallery.path ?? GALLERY_PATH }),
    label: i18n.t(`${NAMESPACE}:widgetGallery` as never),
  };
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
  const viewerReq =
    req ??
    (user && payload ? await createLocalReq({ user, locale: locale?.code }, payload) : undefined);
  if (!(options.sidebar && viewerReq && permissions && visibleEntities)) {
    return <DefaultNav {...props} />;
  }

  const viewer = {
    options,
    permissions,
    visibleEntities,
    roles: viewerRoles(options, viewerReq.user),
  };
  const { importMap } = payload;
  const renderIcon = (icon: PayloadComponent | undefined) =>
    icon ? RenderServerComponent({ Component: icon, importMap }) : null;
  const readAndResolve = async () => {
    const { counts, presets } = await readSidebar(viewerReq, visibleSidebar(viewer), options);
    return resolveSidebar({ ...viewer, config: payload.config, i18n, counts, presets, renderIcon });
  };
  // Not awaited: a nav that suspends on these reads makes Next 16's dev debug channel fail the page.
  const sidebar = readAndResolve();
  const navPreferences = await getNavPrefs(viewerReq);

  const clientProps = { documentSubViewType, viewType };
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user };
  const slot = (Component: PayloadComponent | PayloadComponent[] | undefined, key?: string) =>
    RenderServerComponent({ clientProps, Component, importMap, key, serverProps });
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout, settingsMenu } =
    payload.config.admin.components;
  const adminRoute = payload.config.routes.admin;
  const { logo } = options.branding ?? {};
  const gallery = galleryLink(options, viewer.roles, adminRoute, i18n);

  return (
    <ShellNav>
      {slot(beforeNav)}
      <nav className="nav__wrap">
        {logo ? <BrandLink adminRoute={adminRoute} logo={logo} /> : null}
        {slot(beforeNavLinks)}
        <SidebarClient gallery={gallery} navPreferences={navPreferences} sidebar={sidebar} />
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
