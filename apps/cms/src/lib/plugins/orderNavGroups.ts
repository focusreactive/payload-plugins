import type { CollectionConfig, Config, Plugin } from "payload";

import { ADMIN_GROUPS } from "@/lib/config/adminGroups";

const GROUP_ORDER: string[] = Object.values(ADMIN_GROUPS).map((group) => group.en);

const rankOf = ({ admin }: CollectionConfig): number => {
  const group = admin?.group;
  const rank = GROUP_ORDER.indexOf(typeof group === "object" ? group.en : String(group));
  return rank === -1 ? GROUP_ORDER.length : rank;
};

/**
 * Payload orders nav groups by their first collection and plugins append theirs, so a plugin
 * collection of an early group (Editorial, Site) would land after System. Runs after every plugin.
 */
export const orderNavGroups: Plugin = Object.assign(
  (config: Config): Config => ({
    ...config,
    collections: config.collections?.toSorted((a, b) => rankOf(a) - rankOf(b)),
  }),
  { order: Number.MAX_SAFE_INTEGER }
);
