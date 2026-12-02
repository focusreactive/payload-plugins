import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionConfig,
  CollectionSlug,
  Config,
  FieldHook,
} from "payload";

import { buildExperimentsCollection } from "./collections/buildExperimentsCollection";
import { DEFAULT_SLUG_FIELD, GUARD_NAME } from "./constants";
import { createVariant, parseCreateVariantInput } from "./endpoints/createVariant";
import { experimentsSlugOf, type WithTools } from "./experiment/context";
import { buildParentAfterChangeHook } from "./hooks/buildParentAfterChangeHook";
import {
  buildParentAfterDeleteHook,
  buildParentBeforeDeleteHook,
} from "./hooks/buildParentDeleteHooks";
import { buildParentBeforeChangeHook } from "./hooks/buildParentBeforeChangeHook";
import { buildPendingPercentagesHook } from "./hooks/pendingPercentagesHook";
import { buildVariantLinkHook } from "./hooks/variantLinkHook";
import type { AbCapability, AbTestingPluginConfig, CollectionABConfig } from "./types/config";
import { injectAdminFields } from "./utils/injectAdminFields";
import { isFieldPathExists } from "./utils/isFieldPathExists";

const checkCollections = (config: Config, options: AbTestingPluginConfig) => {
  const slugs = Object.keys(options.collections ?? {});
  if (slugs.length === 0) {
    throw new Error(`[${GUARD_NAME}] the "collections" option needs at least one collection`);
  }
  for (const slug of slugs) {
    const collection = config.collections?.find((entry) => entry.slug === slug);
    const slugField = options.collections[slug]?.slugField ?? DEFAULT_SLUG_FIELD;
    const problem = !collection
      ? "is not in the config"
      : collection.upload || collection.auth
        ? "is an upload or auth collection, which cannot have variants"
        : !slugField.includes(".") && isFieldPathExists(collection.fields, slugField)
          ? null
          : `has no top-level field "${slugField}" (set slugField)`;
    if (problem) {
      throw new Error(`[${GUARD_NAME}] the collection "${slug}" ${problem}`);
    }
  }
};

const manifestGlobal = (slug: string, debug: boolean) => ({
  slug,
  locked: ["update"] as const,
  admin: { hidden: !debug, group: "System" },
  fields: [
    {
      name: "manifest",
      type: "json" as const,
      admin: {
        description: "A/B testing manifest, written by the plugin. Anyone can read it.",
        readOnly: true,
      },
    },
  ],
});

export const abTestingPlugin = createGuardedPlugin<AbTestingPluginConfig, AbCapability>({
  name: GUARD_NAME,
  capabilities: ["createVariant", "splitTraffic"],
  owns: (options) => ({
    collections: [experimentsSlugOf(options)],
    globals: options.storage.globalSlug ? [options.storage.globalSlug] : [],
  }),
  manages: (options) => Object.keys(options.collections),
  setup: ({ config, options, guard }) => {
    const { enabled = true, debug = false, access } = options;
    const { globalSlug } = options.storage;
    const owned = {
      collections: [
        ...(config.collections ?? []),
        guard.collection({
          ...buildExperimentsCollection(debug, experimentsSlugOf(options)),
          locked: ["create", "update", "delete"],
        }),
      ],
      globals: [
        ...(config.globals ?? []),
        ...(globalSlug === undefined ? [] : [guard.global(manifestGlobal(globalSlug, debug))]),
      ],
    };
    if (!enabled) {
      return { ...config, ...owned };
    }
    checkCollections(config, options);

    guard.endpoint({
      kind: "panel",
      capability: "createVariant",
      method: "post",
      path: "/variants",
      input: parseCreateVariantInput(guard.slug),
      handler: createVariant(options),
    });

    const withTools = <H extends (args: never) => unknown>(
      fn: (args: WithTools<H>) => ReturnType<H>
    ): H => guard.hook<Parameters<H>[0], ReturnType<H>>(fn) as unknown as H;

    const withAb = (collection: CollectionConfig): CollectionConfig => {
      const abConfig: CollectionABConfig | undefined = options.collections[collection.slug];
      if (!abConfig) return collection;
      const slug = collection.slug as CollectionSlug;
      const context = { collection: slug, abConfig, options };
      const patched = injectAdminFields(collection, abConfig, {
        variantLink: withTools<FieldHook>(
          buildVariantLinkHook({ collection: slug, access, tenantField: abConfig.tenantField })
        ),
        pendingPercentages: buildPendingPercentagesHook(access),
      });
      return {
        ...patched,
        hooks: {
          ...patched.hooks,
          beforeChange: [
            ...(patched.hooks?.beforeChange ?? []),
            withTools<CollectionBeforeChangeHook>(buildParentBeforeChangeHook(slug)),
          ],
          afterChange: [
            ...(patched.hooks?.afterChange ?? []),
            withTools<CollectionAfterChangeHook>(buildParentAfterChangeHook(context)),
          ],
          beforeDelete: [
            ...(patched.hooks?.beforeDelete ?? []),
            withTools<CollectionBeforeDeleteHook>(buildParentBeforeDeleteHook(context)),
          ],
          afterDelete: [
            ...(patched.hooks?.afterDelete ?? []),
            withTools<CollectionAfterDeleteHook>(buildParentAfterDeleteHook(context)),
          ],
        },
      };
    };

    return { ...config, ...owned, collections: owned.collections.map(withAb) };
  },
});
