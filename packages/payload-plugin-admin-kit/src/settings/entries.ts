import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type {
  EntityDescription,
  LabelFunction,
  PayloadComponent,
  SanitizedConfig,
  StaticLabel,
} from "payload";
import { formatAdminURL } from "payload/shared";
import type { ReactNode } from "react";

import { canSee, collectionHref, type Viewer } from "../sidebar/resolve";
import type { AdminKitOptions, SettingsEntry } from "../types";

export type ResolvedSettingsEntry = {
  id: string;
  href: string;
  label: string;
  description?: string;
  icon: ReactNode;
};

type Entities = Pick<SanitizedConfig, "collections" | "globals">;

const lookup = (config: Entities, entry: SettingsEntry) => {
  if ("collection" in entry) {
    const collection = config.collections.find(({ slug }) => slug === entry.collection);
    return {
      kind: "collection",
      slug: entry.collection,
      id: `settings-${entry.collection}`,
      entity: collection && {
        label: collection.labels.plural,
        description: collection.admin?.description,
      },
    } as const;
  }
  const global = config.globals.find(({ slug }) => slug === entry.global);
  return {
    kind: "global",
    slug: entry.global,
    id: `settings-global-${entry.global}`,
    entity: global && { label: global.label, description: global.admin?.description },
  } as const;
};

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
  const text = (label: StaticLabel | LabelFunction | EntityDescription) =>
    getTranslation(label as string, i18n);

  return (viewer.options.settings?.entries ?? [])
    .filter((entry) => canSee(entry, viewer))
    .flatMap((entry): ResolvedSettingsEntry[] => {
      const icon = renderIcon(entry.icon);
      const { kind, slug, id, entity } = lookup(config, entry);
      if (!entity) {
        return [];
      }
      const description = entry.description ?? entity.description;
      return [
        {
          id,
          href:
            kind === "collection"
              ? collectionHref(config, viewer.options, slug)
              : formatAdminURL({ adminRoute: config.routes.admin, path: `/globals/${slug}` }),
          label: text(entry.label ?? entity.label),
          description: description && text(description),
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
    const { kind, slug, entity } = lookup(config, entry);
    if (!entity) {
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
