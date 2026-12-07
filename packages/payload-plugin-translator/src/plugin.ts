import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type { GuardedPluginOptions } from "@focus-reactive/payload-plugin-guard";
import type { CollectionConfig } from "payload";

import { CacheProviderExport } from "./client/app/cache/CacheProvider.export.js";
import { configureAutoTranslate } from "./server/modules/auto-translate/index.js";
import { configureProvenance, resolveProvenanceSlug } from "./server/modules/provenance/index.js";
import type { CollectionSchemaMap } from "./types/CollectionSchemaMap.js";
import { projectFieldsToFieldLike } from "./core/kernel/field-traversal/index.js";
import type { TranslationProvider } from "./core/domain/translation-providers/index.js";
import type { TaskRunnerProvider } from "./server/modules/task-runner/index.js";
import { wireTranslateRunner } from "./server/features/translate-document/index.js";
import type { TranslationLifecycleCallbacks } from "./server/modules/lifecycle/index.js";
import { documentLevel, collectionLevel } from "./composition/levels/index.js";
import type { TranslationLevel } from "./server/modules/translation-levels/index.js";
import { PluginConfigBuilder } from "./server/modules/translation-levels/PluginConfigBuilder.js";
import { TRANSLATOR_CAPABILITIES } from "./server/shared/access/index.js";
import type { TranslatorCapability } from "./server/shared/access/index.js";
import { resolveSettings } from "./settings.js";
import type { TranslatorSettingsOptions } from "./settings.js";

type TranslatorOptions = TranslatorSettingsOptions & {
  /**
   * Original collection configs (same objects passed to buildConfig).
   * IMPORTANT: Must be the original collection objects, NOT sanitized configs from payload.collections.
   * Original schemas preserve `localized: true` on nested fields.
   */
  collections: CollectionConfig[];
  /**
   * Translation provider implementation (e.g., OpenAI, DeepL).
   * Handles the actual text translation.
   */
  translationProvider: TranslationProvider;
  /**
   * Task runner backend for background task execution.
   * Use createPayloadJobsRunner() for Payload Jobs integration.
   */
  runner: TaskRunnerProvider;
  /**
   * Which translation surfaces to enable.
   * List each level once: a repeated level renders its admin control twice.
   * @default [documentLevel(), collectionLevel()]
   * @since 0.5.0
   */
  levels?: TranslationLevel[];
  /**
   * Records which source each translated locale came from, in a plugin-owned collection.
   * On SQL it adds a table that needs a migration, and the collection needs a policy entry.
   * @since 0.7.0
   */
  provenance?:
    | boolean
    | {
        /**
         * Slug for the sidecar collection. Change it only to resolve a collision with an existing
         * collection.
         * @default 'translator-provenance'
         */
        slug?: string;
      };
  /**
   * Optional server-side lifecycle callbacks fired around each translation task
   * (`onQueued` / `onCompleted` / `onFailed`). Always available — no schema, no migration, not gated
   * by `provenance`. A throwing callback is caught and logged, never failing the translation.
   * @since 0.7.0
   */
  lifecycle?: TranslationLifecycleCallbacks;
};

/**
 * The plugin's options; `access` is required, usually `accessPolicy.plugins.translator`.
 * @since 0.20.0 `access` takes capability gates instead of an access guard.
 */
export type TranslatorPluginConfig = GuardedPluginOptions<TranslatorOptions, TranslatorCapability>;

/** @deprecated Use `TranslatorPluginConfig` instead */
export type TranslateCollectionPluginConfig = TranslatorPluginConfig;

/** Translates localized collections; every translation acts with the requesting user's own rights. */
export const translatorPlugin = createGuardedPlugin<TranslatorOptions, TranslatorCapability>({
  name: "translator",
  capabilities: TRANSLATOR_CAPABILITIES,
  owns: ({ provenance }) => {
    const slug = resolveProvenanceSlug(provenance);
    return { collections: slug ? [slug] : [] };
  },
  manages: ({ collections }) => collections.map((collection) => collection.slug),
  setup: ({ config, options, guard }) => {
    const { access, translationProvider, runner, collections, levels, provenance, lifecycle } =
      options;
    const settings = resolveSettings(options);

    const schemaMap: CollectionSchemaMap = new Map(
      collections.map((col) => [col.slug, projectFieldsToFieldLike(col.fields, config.blocks)])
    );
    const collectionSlugs = new Set(schemaMap.keys());

    const provenanceModule = configureProvenance(provenance, schemaMap);

    const { taskRunnerFactory, configModifier: runnerConfigModifier } = wireTranslateRunner({
      access,
      inlineMarks: settings.inlineMarks,
      translationProvider,
      schemaMap,
      provenanceServiceFactory: provenanceModule.serviceFactory,
      runner,
      lifecycle: lifecycle ?? {},
      collections: Array.from(collectionSlugs),
    });
    const autoTranslateModule = configureAutoTranslate(
      collections,
      schemaMap,
      taskRunnerFactory,
      access
    );

    const builder = new PluginConfigBuilder({
      collections,
      settings,
      access,
      taskRunnerFactory,
      schemaMap,
      translationProvider,
      provenanceServiceFactory: provenanceModule.serviceFactory,
    });
    for (const level of levels ?? [documentLevel(), collectionLevel()]) level.extend(builder);

    builder.addConfigModifier(runnerConfigModifier);
    builder.addConfigModifier(provenanceModule.configure(collectionSlugs, guard));
    builder.addConfigModifier(autoTranslateModule.configure(collectionSlugs, guard));
    builder.addAdminProvider(new CacheProviderExport());

    return builder.applyTo(config, guard);
  },
});

/** @deprecated Use `translatorPlugin` instead */
export const createTranslatePlugin = translatorPlugin;
