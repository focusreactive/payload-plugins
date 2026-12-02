import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type {
  PayloadComponent,
  SanitizedConfig,
  SanitizedPermissions,
  VisibleEntities,
} from "payload";
import { formatAdminURL } from "payload/shared";
import type { ReactNode } from "react";

import type {
  AdminKitOptions,
  ResolvedEntry,
  ResolvedGroup,
  ResolvedSidebar,
  SidebarEntry,
  SidebarSection,
} from "../types.js";
import { queueHref } from "../data.js";
import { allowedFor } from "../roles.js";

export type Viewer = {
  options: AdminKitOptions;
  permissions: SanitizedPermissions;
  visibleEntities: VisibleEntities;
  roles: string[];
};

export type ResolveArgs = Viewer & {
  config: SanitizedConfig;
  i18n: I18nClient;
  counts: Record<string, number>;
  presets: Record<string, string | number | undefined>;
  renderIcon: (icon: PayloadComponent | undefined) => ReactNode;
};

export const positionKey = (section: number, group: number, entry: number): string =>
  `${section}.${group}.${entry}`;

export const canSee = (entry: SidebarEntry, viewer: Viewer): boolean => {
  const { options, permissions, visibleEntities, roles } = viewer;
  const readableCollection = (slug: string) =>
    visibleEntities.collections.includes(slug) && Boolean(permissions.collections?.[slug]?.read);
  if (!allowedFor(entry.roles, roles)) {
    return false;
  }
  if ("collection" in entry) {
    return readableCollection(entry.collection);
  }
  if ("global" in entry) {
    return (
      visibleEntities.globals.includes(entry.global) &&
      Boolean(permissions.globals?.[entry.global]?.read)
    );
  }
  if ("queue" in entry) {
    const queue = options.queues?.[entry.queue];
    return Boolean(queue) && readableCollection(queue?.collection ?? "");
  }
  const view = options.views?.[entry.view];
  return Boolean(view) && allowedFor(view?.roles ?? [], roles);
};

const settingsMatcher = (options: AdminKitOptions): ((entry: SidebarEntry) => boolean) => {
  const slugs = new Set(
    (options.settings?.entries ?? []).map((entry) =>
      "collection" in entry ? `collection:${entry.collection}` : `global:${entry.global}`
    )
  );
  return (entry) =>
    ("collection" in entry && slugs.has(`collection:${entry.collection}`)) ||
    ("global" in entry && slugs.has(`global:${entry.global}`));
};

export const visibleSidebar = (viewer: Viewer): SidebarSection[] => {
  const inSettings = settingsMatcher(viewer.options);
  return (viewer.options.sidebar?.sections ?? [])
    .filter((section) => allowedFor(section.roles, viewer.roles))
    .map((section) => ({
      ...section,
      groups: section.groups
        .filter((group) => allowedFor(group.roles, viewer.roles))
        .map((group) => ({
          ...group,
          entries: group.entries.filter((entry) => !inSettings(entry) && canSee(entry, viewer)),
        }))
        .filter((group) => group.entries.length > 0),
    }))
    .filter((section) => section.groups.length > 0);
};

const queuedCollections = (options: AdminKitOptions): Set<string> =>
  new Set(
    (options.sidebar?.sections ?? [])
      .flatMap((section) => section.groups.flatMap((group) => group.entries))
      .flatMap((entry) =>
        "queue" in entry ? [options.queues?.[entry.queue]?.collection ?? ""] : []
      )
  );

const entryResolver = (args: ResolveArgs) => {
  const { options, config, i18n, counts, presets, renderIcon } = args;
  const adminRoute = config.routes.admin;
  const url = (path: `/${string}`) => formatAdminURL({ adminRoute, path });
  const queued = queuedCollections(options);
  const ids = new Map<string, number>();
  const text = (label: Parameters<typeof getTranslation>[0]) =>
    getTranslation(label, i18n) as string;
  const uniqueId = (id: string) => {
    const uses = (ids.get(id) ?? 0) + 1;
    ids.set(id, uses);
    return uses === 1 ? id : `${id}-${uses}`;
  };

  const resolveEntry = (entry: SidebarEntry, position: string): ResolvedEntry | undefined => {
    const count = "count" in entry && entry.count ? counts[position] : undefined;
    const base = { count, icon: renderIcon(entry.icon) };
    const label = (fallback: Parameters<typeof getTranslation>[0]) => text(entry.label ?? fallback);

    if ("collection" in entry) {
      const collection = config.collections.find(({ slug }) => slug === entry.collection);
      return {
        ...base,
        id: uniqueId(`nav-${entry.collection}`),
        href:
          url(`/collections/${entry.collection}`) +
          // The list view keeps the last ?preset= in preferences; only an empty value clears it.
          (queued.has(entry.collection) ? "?preset=" : ""),
        label: label(collection?.labels.plural ?? entry.collection),
        active: "path",
      };
    }
    if ("global" in entry) {
      const global = config.globals.find(({ slug }) => slug === entry.global);
      return {
        ...base,
        id: uniqueId(`nav-global-${entry.global}`),
        href: url(`/globals/${entry.global}`),
        label: label(global?.label ?? entry.global),
        active: "path",
      };
    }
    if ("queue" in entry) {
      const queue = options.queues?.[entry.queue];
      const presetId = presets[entry.queue];
      if (!queue || presetId === undefined) {
        return undefined;
      }
      return {
        ...base,
        icon: renderIcon(entry.icon ?? queue.icon),
        id: uniqueId(`nav-queue-${entry.queue}`),
        href: queueHref(adminRoute, queue.collection, presetId),
        label: label(queue.label),
        active: { preset: String(presetId) },
      };
    }
    const view = options.views?.[entry.view];
    if (!view) {
      return undefined;
    }
    return {
      ...base,
      icon: renderIcon(entry.icon ?? view.icon),
      id: uniqueId(`nav-view-${entry.view}`),
      href: url(view.path),
      label: label(view.label),
      active: "path",
    };
  };

  return { resolveEntry, text };
};

export const resolveSidebar = (args: ResolveArgs): ResolvedSidebar => {
  const { resolveEntry, text } = entryResolver(args);
  const { renderIcon } = args;

  return {
    sections: visibleSidebar(args)
      .map((section, sectionIndex) => ({
        title: section.title === undefined ? undefined : text(section.title),
        groups: section.groups
          .map((group, groupIndex): ResolvedGroup => {
            const entries = group.entries
              .map((entry, entryIndex) =>
                resolveEntry(entry, positionKey(sectionIndex, groupIndex, entryIndex))
              )
              .filter((entry): entry is ResolvedEntry => entry !== undefined);
            return {
              label: text(group.label),
              icon: renderIcon(group.icon),
              reserveIcon: entries.some((entry) => entry.icon),
              collapsible: group.collapsible ?? true,
              entries,
            };
          })
          .filter((group) => group.entries.length > 0),
      }))
      .filter((section) => section.groups.length > 0),
  };
};
