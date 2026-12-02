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
   * Which translation surfaces to enable, as level factories — `documentLevel()`,
   * `collectionLevel()`, `fieldLevel()`. Omit for the
   * default `[documentLevel(), collectionLevel()]`, which is exactly today's behaviour.
   * Each level should appear at most once: endpoints are registered once, but admin
   * components are not deduplicated, so a duplicated level renders a duplicated control.
   * @default [documentLevel(), collectionLevel()]
   * @since 0.5.0
   */
  levels?: TranslationLevel[];
  /**
   * Opt-in translation provenance — a durable, per-locale record of what source state each
   * translation was derived from, stored in a plugin-managed sidecar collection. Set `true` (or `{}`)
   * to enable with the default slug, or `{ slug }` to customise it. Omit (or `false`) to disable
   * entirely — no collection, no migration, no behaviour change. **Enabling it on a SQL database adds
   * a table**: generate and run a migration (`payload migrate:create` + `payload migrate`; dev push in
   * development; MongoDB infers it with no migration). The sidecar needs an entry in the project's
   * access policy. The lifecycle callbacks are unaffected by this flag.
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
 * The plugin's options. `access` is required and has no default: it maps each translator capability
 * (`translate`, `translateInBulk`, `publish`, `manageJobs`) to a gate from the project's access
 * policy, usually `accessPolicy.plugins.translator`.
 *
 * @since 1.0.0 `access` takes capability gates instead of an access guard.
 */
export type TranslatorPluginConfig = GuardedPluginOptions<TranslatorOptions, TranslatorCapability>;

/** @deprecated Use `TranslatorPluginConfig` instead */
export type TranslateCollectionPluginConfig = TranslatorPluginConfig;

/**
 * Creates a translation plugin for Payload CMS collections. Its endpoints live under
 * `/api/translator/`, and every translation acts with the requesting user's own rights.
 *
 * @example
 * ```ts
 * export default withAccessPolicy(
 *   accessPolicy,
 *   buildConfig({
 *     plugins: [
 *       translatorPlugin({
 *         collections: [Posts, Pages],
 *         translationProvider: createTranslationProvider({
 *           complete: openAIComplete({ client: new OpenAI(), model: 'gpt-5.4-mini' }),
 *         }),
 *         runner: createPayloadJobsRunner(),
 *         access: accessPolicy.plugins.translator,
 *       }),
 *     ],
 *   })
 * )
 * ```
 */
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
