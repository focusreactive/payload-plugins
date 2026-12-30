import {
  createGuardedPlugin,
  type GuardedPluginOptions,
} from "@focus-reactive/payload-plugin-guard";
import {
  type CollectionConfig,
  type CollectionSlug,
  type Config,
  createLocalReq,
  type GlobalSlug,
  type Plugin,
} from "payload";
import { z } from "zod";

import { buildExperimentsCollection } from "./collections/buildExperimentsCollection";
import { DEFAULT_SLUG_FIELD, GUARD_NAME } from "./constants";
import { createVariant, parseCreateVariantInput } from "./endpoints/createVariant";
import { experimentsSlugOf } from "./experiment/context";
import { buildAfterSaveHook } from "./hooks/buildAfterSaveHook";
import { buildAfterDeleteHook, buildParentBeforeDeleteHook } from "./hooks/buildParentDeleteHooks";
import { buildParentBeforeChangeHook } from "./hooks/buildParentBeforeChangeHook";
import { buildPendingPercentagesHook } from "./hooks/pendingPercentagesHook";
import { buildVariantLinkHook } from "./hooks/variantLinkHook";
import { buildInheritedLockHook, buildSlugLockHook } from "./hooks/variantLockHook";
import type { AbCapability, AbTestingPluginConfig, CollectionABConfig } from "./types/config";
import { problemsOfInheritedFields } from "./inheritance/checkInheritedFields";
import { dataFieldsOf } from "./utils/fieldPaths";
import { createManifest } from "./manifest/store";
import { injectAdminFields } from "./utils/injectAdminFields";
import { isVariant } from "./utils/isVariant";
import { AB_SKILL } from "./mcp/skill";
import { getTest, parseSplitTrafficInput, splitTraffic } from "./mcp/test";

const checkCollections = (config: Config, options: AbTestingPluginConfig) => {
  const slugs = Object.keys(options.collections ?? {});
  if (slugs.length === 0) {
    throw new Error(`[${GUARD_NAME}] the "collections" option needs at least one collection`);
  }
  const inheritanceProblems: string[] = [];
  for (const slug of slugs) {
    const collection = config.collections?.find((entry) => entry.slug === slug);
    const abConfig = options.collections[slug];
    const slugField = abConfig?.slugField ?? DEFAULT_SLUG_FIELD;
    const problem = !collection
      ? "is not in the config"
      : collection.upload || collection.auth
        ? "is an upload or auth collection, which cannot have variants"
        : !slugField.includes(".") &&
            dataFieldsOf(collection.fields).some(({ path }) => path === slugField)
          ? null
          : `has no top-level field "${slugField}" (set slugField)`;
    if (problem) {
      throw new Error(`[${GUARD_NAME}] the collection "${slug}" ${problem}`);
    }
    const drafts = typeof collection?.versions === "object" && collection.versions.drafts;
    const hasStatusPerLocale =
      config.experimental?.localizeStatus && typeof drafts === "object" && drafts.localizeStatus;
    if (hasStatusPerLocale && Object.keys(abConfig?.inheritedFields ?? {}).length > 0) {
      inheritanceProblems.push(
        `- ${slug}: inheritedFields does not work with the experimental "localizeStatus" of drafts, because a page can then be published in one locale only; turn one of them off`
      );
    }
    if (collection && abConfig) {
      inheritanceProblems.push(
        ...problemsOfInheritedFields(collection, abConfig, config.blocks).map(
          (inheritanceProblem) => `- ${slug}: ${inheritanceProblem}`
        )
      );
    }
  }
  if (inheritanceProblems.length > 0) {
    throw new Error(
      `[${GUARD_NAME}] fix the collections option:\n${inheritanceProblems.join("\n")}`
    );
  }
};

const manifestGlobal = (slug: string) => ({
  slug,
  locked: ["update"] as const,
  admin: { hidden: true },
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

const guardedAbPlugin = createGuardedPlugin<AbTestingPluginConfig, AbCapability>({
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
        ...(globalSlug === undefined ? [] : [guard.global(manifestGlobal(globalSlug))]),
      ],
    };
    if (!enabled) {
      return { ...config, ...owned };
    }
    checkCollections(config, options);

    const variantOf = createVariant(options);
    guard.endpoint({
      kind: "panel",
      capability: "createVariant",
      method: "post",
      path: "/variants",
      input: parseCreateVariantInput(guard.slug),
      handler: async (args) => Response.json(await variantOf(args), { status: 201 }),
    });
    const pageParameters = {
      collection: z.enum(Object.keys(options.collections) as [string, ...string[]]),
      id: z.union([z.string(), z.number()]),
    };
    guard.tool({
      name: "createVariant",
      capability: "createVariant",
      description:
        "Creates an A/B test variant of a page: a copy that takes 1% of the page's traffic. Read the ab skill first.",
      parameters: pageParameters,
      input: parseCreateVariantInput(guard.slug),
      handler: variantOf,
    });
    guard.tool({
      name: "getTest",
      capability: "createVariant",
      description:
        "Reads the A/B test of a page: its variants with their ids, slugs and shares of traffic, and the share the original keeps.",
      parameters: pageParameters,
      input: parseCreateVariantInput(guard.slug),
      handler: getTest(options),
    });
    guard.tool({
      name: "splitTraffic",
      capability: "splitTraffic",
      description:
        "Sets the shares of traffic of a page's variants and saves them as a draft of the original page. The split goes live when the original is published. Read the ab skill first.",
      parameters: {
        ...pageParameters,
        split: z.record(z.string().max(64), z.number().int().min(1).max(99)),
      },
      input: parseSplitTrafficInput(parseCreateVariantInput(guard.slug)),
      handler: splitTraffic(options),
    });
    guard.skill(AB_SKILL);

    const withAb = (collection: CollectionConfig): CollectionConfig => {
      const abConfig: CollectionABConfig | undefined = options.collections[collection.slug];
      if (!abConfig) return collection;
      const slug = collection.slug as CollectionSlug;
      const context = { collection: slug, abConfig, options };
      const patched = injectAdminFields(collection, abConfig, {
        hooks: {
          variantLink: guard.hook(buildVariantLinkHook({ collection: slug, access, abConfig })),
          pendingPercentages: buildPendingPercentagesHook(access),
          slugLock: guard.hook(buildSlugLockHook(context)),
          inheritedLock: (path) => guard.hook(buildInheritedLockHook(context, path)),
        },
        lockOnVariants: (field) => guard.lockField(field, isVariant),
      });
      return {
        ...patched,
        hooks: {
          ...patched.hooks,
          beforeChange: [
            ...(patched.hooks?.beforeChange ?? []),
            guard.hook(buildParentBeforeChangeHook(slug, abConfig)),
          ],
          afterOperation: [
            guard.hook(buildAfterSaveHook(context)),
            guard.hook(buildAfterDeleteHook(context)),
            ...(patched.hooks?.afterOperation ?? []),
          ],
          beforeDelete: [
            ...(patched.hooks?.beforeDelete ?? []),
            guard.hook(buildParentBeforeDeleteHook(context)),
          ],
        },
      };
    };

    return {
      ...config,
      ...owned,
      collections: owned.collections.map(withAb),
      onInit: async (payload) => {
        await config.onInit?.(payload);
        if (globalSlug === undefined) return;
        const req = await createLocalReq({}, payload);
        const system = guard.system(req, "create the manifest before the first save locks it");
        await createManifest(payload, globalSlug as GlobalSlug, system);
      },
    };
  },
});

export const abTestingPlugin: <TVariantData extends object = object>(
  options: GuardedPluginOptions<AbTestingPluginConfig<TVariantData>, AbCapability>
) => Plugin = guardedAbPlugin;
