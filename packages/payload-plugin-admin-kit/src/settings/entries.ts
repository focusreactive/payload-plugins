import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { PayloadComponent, SanitizedConfig } from "payload";
import { formatAdminURL } from "payload/shared";
import type { ReactNode } from "react";

import { canSee, type Viewer } from "../sidebar/resolve.js";
import type { AdminKitOptions, SettingsEntry } from "../types.js";

export type ResolvedSettingsEntry = {
  id: string;
  href: string;
  label: string;
  description?: string;
  icon: ReactNode;
};

type Entities = Pick<SanitizedConfig, "collections" | "globals">;

const entitySlug = (entry: SettingsEntry): string =>
  "collection" in entry ? entry.collection : entry.global;

const describe = (description: unknown, i18n: I18nClient): string | undefined =>
  typeof description === "string" || (typeof description === "object" && description !== null)
    ? (getTranslation(description as Record<string, string>, i18n) as string)
    : undefined;

export const settingsEntries = ({
  config,
  i18n,
  viewer,
  renderIcon,
}: {
  config: SanitizedConfig;
  i18n: I18nClient;
  viewer: Viewer;
  renderIcon: (icon: PayloadComponent | undefined) => ReactNode;
}): ResolvedSettingsEntry[] => {
  const adminRoute = config.routes.admin;
  const text = (label: Parameters<typeof getTranslation>[0]) =>
    getTranslation(label, i18n) as string;

  return (viewer.options.settings?.entries ?? [])
    .filter((entry) => canSee(entry, viewer))
    .flatMap((entry): ResolvedSettingsEntry[] => {
      const icon = renderIcon(entry.icon);
      const own = entry.description === undefined ? undefined : text(entry.description);
      if ("collection" in entry) {
        const collection = config.collections.find(({ slug }) => slug === entry.collection);
        if (!collection) {
          return [];
        }
        return [
          {
            id: `settings-${entry.collection}`,
            href: formatAdminURL({ adminRoute, path: `/collections/${entry.collection}` }),
            label: text(entry.label ?? collection.labels.plural),
            description: own ?? describe(collection.admin?.description, i18n),
            icon,
          },
        ];
      }
      const global = config.globals.find(({ slug }) => slug === entry.global);
      if (!global) {
        return [];
      }
      return [
        {
          id: `settings-global-${entry.global}`,
          href: formatAdminURL({ adminRoute, path: `/globals/${entry.global}` }),
          label: text(entry.label ?? global.label),
          description: own ?? describe(global.admin?.description, i18n),
          icon,
        },
      ];
    });
};

export const settingsWarnings = (config: Entities, options: AdminKitOptions): string[] => {
  const inSidebar = new Set(
    (options.sidebar?.sections ?? [])
      .flatMap((section) => section.groups.flatMap((group) => group.entries))
      .flatMap((entry) => {
        if ("collection" in entry) {
          return [`collection:${entry.collection}`];
        }
        return "global" in entry ? [`global:${entry.global}`] : [];
      })
  );

  return (options.settings?.entries ?? []).flatMap((entry) => {
    const slug = entitySlug(entry);
    const kind = "collection" in entry ? "collection" : "global";
    const known =
      kind === "collection"
        ? config.collections.some((collection) => collection.slug === slug)
        : config.globals.some((global) => global.slug === slug);
    if (!known) {
      return [
        `admin-kit: settings lists the ${kind} "${slug}", which does not exist, so Settings leaves it out. Fix the slug in settings.entries.`,
      ];
    }
    return inSidebar.has(`${kind}:${slug}`)
      ? [
          `admin-kit: "${slug}" is in both settings.entries and the sidebar; it shows only in Settings. Remove it from one of them.`,
        ]
      : [];
  });
};
