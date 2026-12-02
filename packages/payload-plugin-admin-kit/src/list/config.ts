import type { CollectionConfig, Config, PayloadComponent } from "payload";

import { RSC } from "../constants.js";
import type { AdminKitOptions } from "../types.js";

const CHIPS = `${RSC}#PresetChips`;

const isChips = (component: PayloadComponent) =>
  typeof component === "object" && component !== null && component.path === CHIPS;

const withChips = (collection: CollectionConfig, presets: string[]): CollectionConfig => {
  if (!collection.enableQueryPresets) {
    throw new Error(
      `admin-kit: lists.${collection.slug}.chips reads shared query presets, so the "${collection.slug}" collection needs enableQueryPresets: true.`
    );
  }
  const own = collection.admin?.components?.beforeListTable ?? [];
  return {
    ...collection,
    admin: {
      ...collection.admin,
      components: {
        ...collection.admin?.components,
        beforeListTable: [
          ...own.filter((component) => !isChips(component)),
          { path: CHIPS, clientProps: { presets } },
        ],
      },
    },
  };
};

export const applyLists = (config: Config, options: AdminKitOptions): Config => {
  const chips = new Map(
    Object.entries(options.lists ?? {}).flatMap(([slug, list]) =>
      list.chips && list.chips.presets.length > 0 ? [[slug, list.chips.presets] as const] : []
    )
  );
  if (chips.size === 0) {
    return config;
  }
  const slugs = new Set((config.collections ?? []).map((collection) => collection.slug));
  for (const slug of chips.keys()) {
    if (!slugs.has(slug)) {
      throw new Error(`admin-kit: lists.${slug} names no collection. Use a collection slug.`);
    }
  }
  return {
    ...config,
    collections: config.collections?.map((collection) => {
      const presets = chips.get(collection.slug);
      return presets ? withChips(collection, presets) : collection;
    }),
  };
};
