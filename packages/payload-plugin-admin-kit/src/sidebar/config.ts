import type { Config, StaticLabel } from "payload";

import type { AdminKitOptions } from "../types.js";
import { RSC } from "../constants.js";
import { withDependencies } from "./dependencies.js";

const labelKeys = (label: StaticLabel): string[] =>
  typeof label === "string"
    ? [label]
    : Object.entries(label).map(([locale, text]) => `${locale}:${text}`);

const assertUniqueGroupLabels = (options: AdminKitOptions) => {
  const seen = new Set<string>();
  for (const group of (options.sidebar?.sections ?? []).flatMap((section) => section.groups)) {
    for (const key of labelKeys(group.label)) {
      if (seen.has(key)) {
        throw new Error(
          `admin-kit: two sidebar groups are labelled "${key}". Payload keeps a group's open state by its label, so each group label must be unique.`
        );
      }
      seen.add(key);
    }
  }
};

const NAV = `${RSC}#AdminKitNav`;

export const replacedNav = (config: Config, options: AdminKitOptions): string | undefined => {
  const current = config.admin?.components?.Nav;
  const path = typeof current === "object" ? current.path : current;
  return options.sidebar && path && path !== NAV ? path : undefined;
};

export const applySidebar = (config: Config, options: AdminKitOptions): Config => {
  assertUniqueGroupLabels(options);
  const projectNav = config.admin?.components?.Nav;
  const groups = (options.sidebar?.sections ?? []).flatMap((section) => section.groups);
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
          Nav: projectNav && !options.sidebar ? projectNav : NAV,
        },
      },
    },
    icons
  );
};
