import type { SanitizedConfig } from "payload";

import { kitOptions } from "./options.js";

export const checkSidebarPlacement = (config: SanitizedConfig): { unplaced: string[] } => {
  const options = kitOptions(config);
  const { sidebar } = options;
  if (!sidebar) {
    return { unplaced: [] };
  }

  const placed = new Set(sidebar.hidden);
  for (const entry of sidebar.sections.flatMap((section) =>
    section.groups.flatMap((group) => group.entries)
  )) {
    if ("collection" in entry) {
      placed.add(entry.collection);
    } else if ("global" in entry) {
      placed.add(entry.global);
    } else if ("queue" in entry) {
      placed.add(options.queues?.[entry.queue]?.collection ?? entry.queue);
    }
  }

  const unplaced = [...config.collections, ...config.globals]
    .filter((entity) => entity.admin?.hidden !== true && !placed.has(entity.slug))
    .map((entity) => entity.slug);
  return { unplaced };
};

export const unplacedMessage = (unplaced: string[]): string =>
  `admin-kit: ${unplaced.map((slug) => `"${slug}"`).join(", ")} ${unplaced.length === 1 ? "is" : "are"} not in the sidebar, so no one sees ${unplaced.length === 1 ? "it" : "them"} in the admin nav. Place each in sidebar.sections or add it to sidebar.hidden.`;

export const assertSidebarPlacement = (config: SanitizedConfig): void => {
  const { unplaced } = checkSidebarPlacement(config);
  if (unplaced.length > 0) {
    throw new Error(unplacedMessage(unplaced));
  }
};
