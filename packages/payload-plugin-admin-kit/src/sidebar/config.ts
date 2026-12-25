import type { Config, SanitizedConfig } from "payload";

import type { AdminKitOptions } from "../types";
import { RSC } from "../constants";
import { unknownNames } from "../names";
import { withDependencies } from "./dependencies";

const NAV = `${RSC}#AdminKitNav`;

export const replacedNav = (config: Config, options: AdminKitOptions): string | undefined => {
  const current = config.admin?.components?.Nav;
  const path = typeof current === "object" ? current.path : current;
  return options.sidebar && path && path !== NAV ? path : undefined;
};

export const applySidebar = (config: Config, options: AdminKitOptions): Config => {
  if (!options.sidebar) {
    return config;
  }
  const groups = options.sidebar.sections.flatMap((section) => section.groups);
  const icons = [
    ...groups.flatMap((group) => [group.icon, ...group.entries.map((entry) => entry.icon)]),
    ...Object.values(options.queues ?? {}).map((queue) => queue.icon),
  ];
  return withDependencies(
    {
      ...config,
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          Nav: NAV,
        },
      },
    },
    icons
  );
};

export const sidebarWarnings = (
  config: Pick<SanitizedConfig, "collections" | "globals">,
  options: AdminKitOptions
): string[] => {
  const groups = (options.sidebar?.sections ?? []).flatMap((section) => section.groups);
  const missing = groups
    .flatMap((group) => group.entries)
    .flatMap((entry) =>
      unknownNames(config, options, {
        ...("collection" in entry ? { collection: [entry.collection] } : {}),
        ...("global" in entry ? { global: [entry.global] } : {}),
        ...("queue" in entry ? { queue: [entry.queue] } : {}),
        ...("view" in entry ? { view: [entry.view] } : {}),
      })
    );

  return [
    ...missing.map(
      (name) =>
        `admin-kit: a sidebar entry names ${name}, which does not exist, so the sidebar leaves it out. Fix it in sidebar.sections.`
    ),
    ...groups
      .filter((group) => !group.icon)
      .map(
        (group) =>
          `admin-kit: the sidebar group ${JSON.stringify(group.label)} has no icon, so the sidebar shows it with a folder. Set one with icon: kitIcon("Files").`
      ),
  ];
};
