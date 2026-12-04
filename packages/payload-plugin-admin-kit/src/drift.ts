import type { SanitizedConfig } from "payload";

import { kitOptions } from "./options.js";

const VIEW_PREFIX = "view:";

export const checkSidebarPlacement = (config: SanitizedConfig): { unplaced: string[] } => {
  const options = kitOptions(config);
  const { sidebar } = options;
  if (!sidebar) {
    return { unplaced: [] };
  }

  const placed = new Set([
    ...(sidebar.hidden ?? []),
    ...(options.settings?.entries ?? []).map((entry) =>
      "collection" in entry ? entry.collection : entry.global
    ),
  ]);
  const placedViews = new Set<string>();
  for (const entry of sidebar.sections.flatMap((section) =>
    section.groups.flatMap((group) => group.entries)
  )) {
    if ("collection" in entry) {
      placed.add(entry.collection);
    } else if ("global" in entry) {
      placed.add(entry.global);
    } else if ("queue" in entry) {
      placed.add(options.queues?.[entry.queue]?.collection ?? entry.queue);
    } else {
      placedViews.add(entry.view);
    }
  }

  const unplaced = [
    ...[...config.collections, ...config.globals]
      .filter((entity) => entity.admin?.hidden !== true && !placed.has(entity.slug))
      .map((entity) => entity.slug),
    ...Object.keys(options.views ?? {})
      .filter((key) => !placedViews.has(key))
      .map((key) => `${VIEW_PREFIX}${key}`),
  ];
  return { unplaced };
};

export const unplacedMessage = (unplaced: string[]): string => {
  const names = unplaced.map((name) =>
    name.startsWith(VIEW_PREFIX) ? `view "${name.slice(VIEW_PREFIX.length)}"` : `"${name}"`
  );
  const fix = unplaced.some((name) => name.startsWith(VIEW_PREFIX))
    ? "Place each in sidebar.sections; a collection or global can also go in sidebar.hidden."
    : "Place each in sidebar.sections or add it to sidebar.hidden.";
  return `admin-kit: ${names.join(", ")} ${unplaced.length === 1 ? "is" : "are"} not in the sidebar, so no one sees ${unplaced.length === 1 ? "it" : "them"} in the admin nav. ${fix}`;
};

export const assertSidebarPlacement = (config: SanitizedConfig): void => {
  const { unplaced } = checkSidebarPlacement(config);
  if (unplaced.length > 0) {
    throw new Error(unplacedMessage(unplaced));
  }
};
