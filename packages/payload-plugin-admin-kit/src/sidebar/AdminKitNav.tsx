import { RenderServerComponent } from "@payloadcms/ui/elements/RenderServerComponent";
import {
  createLocalReq,
  type PayloadComponent,
  type PayloadRequest,
  type ServerProps,
} from "payload";

import { countAsViewer, resolveQueue } from "../data.js";
import { DefaultNav, getNavPrefs, Logout, NavHamburger, NavWrapper } from "../payload-compat.js";
import { SettingsMenuButton } from "../payload-compat.client.js";
import { kitOptions } from "../options.js";
import type { AdminKitOptions, SidebarEntry, SidebarSection } from "../types.js";
import { entryKey, resolveSidebar, visibleSidebar } from "./resolve.js";
import { viewerRoles } from "../roles.js";
import { SidebarClient } from "./SidebarClient.js";

type NavProps = { req?: PayloadRequest } & ServerProps;
type Read = { key: string; count?: number; queue?: string; presetId?: string | number };

const readEntry = async (
  req: PayloadRequest,
  options: AdminKitOptions,
  entry: SidebarEntry
): Promise<Read> => {
  const key = entryKey(entry);
  if ("queue" in entry) {
    const queue = options.queues?.[entry.queue];
    const resolved = queue ? await resolveQueue(req, queue) : undefined;
    if (!(queue && resolved)) {
      return { key, queue: entry.queue };
    }
    const count = entry.count
      ? await countAsViewer(req, { collection: queue.collection, where: resolved.where })
      : undefined;
    return { key, count, queue: entry.queue, presetId: resolved.presetId };
  }
  if ("collection" in entry && entry.count) {
    const where = entry.count === true ? undefined : entry.count;
    return { key, count: await countAsViewer(req, { collection: entry.collection, where }) };
  }
  return { key };
};

const readSidebar = async (
  req: PayloadRequest,
  sections: SidebarSection[],
  options: AdminKitOptions
) => {
  const entries = new Map(
    sections
      .flatMap((section) => section.groups.flatMap((group) => group.entries))
      .map((entry) => [entryKey(entry), entry])
  );
  const reads = await Promise.all(
    [...entries.values()].map((entry) =>
      readEntry(req, options, entry).catch((error: unknown): Read => {
        req.payload.logger.error({
          err: error,
          msg: `admin-kit: sidebar read failed for ${entryKey(entry)}`,
        });
        return { key: entryKey(entry) };
      })
    )
  );
  const counts: Record<string, number> = {};
  const presets: Record<string, string | number | undefined> = {};
  for (const read of reads) {
    if (read.count !== undefined) {
      counts[read.key] = read.count;
    }
    if (read.queue !== undefined) {
      presets[read.queue] = read.presetId;
    }
  }
  return { counts, presets };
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
  const { counts, presets } = await readSidebar(viewerReq, visibleSidebar(viewer), options);

  const { importMap } = payload;
  const renderIcon = (icon: PayloadComponent | undefined) =>
    icon ? RenderServerComponent({ Component: icon, importMap }) : null;
  const sidebar = resolveSidebar({
    ...viewer,
    config: payload.config,
    i18n,
    counts,
    presets,
    renderIcon,
  });
  const navPreferences = await getNavPrefs(viewerReq);

  const clientProps = { documentSubViewType, viewType };
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user };
  const slot = (Component: PayloadComponent | PayloadComponent[] | undefined, key?: string) =>
    RenderServerComponent({ clientProps, Component, importMap, key, serverProps });
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout, settingsMenu } =
    payload.config.admin.components;

  return (
    <NavWrapper baseClass="nav">
      {slot(beforeNav)}
      <nav className="nav__wrap">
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
    </NavWrapper>
  );
};
