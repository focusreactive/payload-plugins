import type { Block, CollectionConfig, Config } from "payload";

import { CacheProviderExport } from "./client/app/cache/CacheProvider.export.js";
import { collectionFacts } from "./client/app/cache/collectionFacts.js";
import { configureAutoTranslate } from "./server/modules/auto-translate/index.js";
import { configureProvenance } from "./server/modules/provenance/index.js";
import { translationLanguages } from "./server/features/_lib/index.js";
import { sourceFingerprinter } from "./core/domain/content-projection/sourceFingerprinter.js";
import { configureRunRecord } from "./server/modules/runs/index.js";
import type { TranslatorAccess } from "./types/TranslatorAccess.types.js";
import type { CollectionSchemaMap } from "./types/CollectionSchemaMap.js";
import { type BlockLike, projectFieldsToFieldLike } from "./core/kernel/field-traversal/index.js";
import type { TranslationProvider } from "./core/domain/translation-providers/index.js";
import type { TaskRunnerProvider } from "./server/modules/task-runner/index.js";
import { wireTranslateRunner } from "./server/features/translate-document/index.js";
import type { TranslationLifecycleCallbacks } from "./server/modules/lifecycle/index.js";
import {
  type TranslationComponent,
  type TranslationModule,
  deriveAbilities,
} from "./server/modules/plugin-config/index.js";
import { PluginConfigBuilder } from "./server/modules/plugin-config/PluginConfigBuilder.js";
import { configureRowLinks } from "./server/modules/row-links/index.js";
import { configureStoredOnce } from "./server/modules/stored-once/index.js";
import { TranslatorConfigError } from "./core/errors/index.js";
import { EVERY_CAPABILITY } from "./server/shared/access/capabilities.js";
import {
  unsupportedWorldOf,
  type HostExperiments,
  type NamedCollection,
} from "./server/shared/payload/worldOfCollection.js";
import { resolveSettings, type TranslatorSettingsOptions } from "./settings.js";

export type TranslatorPluginConfig = TranslatorSettingsOptions & {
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
   * Who may do each of the four things the plugin does. Required — there is no default.
   *
   * The routes write to your documents and spend money at your translation provider, so who may
   * reach them is a decision rather than a detail. A request with no session gets `401 Unauthorized`
   * before any gate is asked. A gate answers yes or no and is told the request and the channel the
   * caller arrived on; `() => true` is how you grant one to every signed-in user, in writing.
   *
   * @since 1.0.0 — four named capabilities, replacing one guard answering about nine actions.
   */
  access: TranslatorAccess;
  /**
   * Which server modules to enable, as factories — `documentTranslation()`, `fieldTranslation()`.
   * Required, and `[]` is a real answer: auto-translate needs no route at all.
   *
   * @since 1.0.0 — replaces `levels`.
   */
  modules: TranslationModule[];
  /**
   * Which admin controls to attach, as factories — `translateDocumentControl()`,
   * `bulkTranslationDashboard()`. Required, and `[]` is a real answer for a headless setup.
   *
   * A control calls its module's routes, so list that module in `modules` too.
   *
   * @since 1.0.0 — split out of `levels`.
   */
  components: TranslationComponent[];
  /**
   * Definitions for blocks this plugin cannot otherwise see, so their text is translated when they
   * appear inside a rich text.
   *
   * Blocks declared in `buildConfig({ blocks })` are already known and need not be repeated here.
   * A block written out as an object inside a rich-text editor's own configuration is not readable
   * from this package at any point, so pass the same object here — one list, whatever kind of embed
   * carries it:
   *
   * ```ts
   * translatorPlugin({ embeds: [cta, mention] })
   * ```
   *
   * This adds to what is translated and never narrows it; to keep something out of translation,
   * mark the field inside the block with `withFieldTranslation(field, { exclude: true })`. A block
   * declared in neither place is simply unknown, exactly as it is to Payload itself.
   *
   * @since 1.0.0
   */
  embeds?: Block[];
  /**
   * Opt-in translation provenance — a durable, per-locale record of what source state each
   * translation was derived from, stored in a plugin-managed sidecar collection. Set `true` (or `{}`)
   * to enable with the default slug, or `{ slug }` to customise it. Omit (or `false`) to disable
   * entirely — no collection, no migration, no behaviour change. **Enabling it on a SQL database adds
   * a table**: generate and run a migration (`payload migrate:create` + `payload migrate`; dev push in
   * development; MongoDB infers it with no migration). The lifecycle callbacks are unaffected by this
   * flag.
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
   * Names the plugin's own record of translation runs. The collection is always added — the status,
   * cancel and run-now routes read it — so `{ slug }` only resolves a collision with a collection you
   * already own. **On SQL this adds a table**: `payload migrate:create` + `payload migrate` (dev push
   * in development; MongoDB needs no migration).
   * @since 1.0.0
   */
  runs?: {
    /**
     * Slug for the run record collection.
     * @default 'translator-runs'
     */
    slug?: string;
  };
  /**
   * Optional server-side lifecycle callbacks fired around each translation task. Always available —
   * no schema, no migration, not gated by `provenance`. A throwing callback is caught and logged,
   * never failing the translation.
   * @since 0.7.0
   */
  lifecycle?: TranslationLifecycleCallbacks;
};

/** Each field is required by the type, so only a plain-JavaScript caller reaches these. */
function refuseAnUnusableConfig(pluginConfig: TranslatorPluginConfig): void {
  const unanswered = EVERY_CAPABILITY.filter(
    (capability) => typeof pluginConfig.access?.[capability] !== "function"
  );
  if (unanswered.length > 0) {
    throw new TranslatorConfigError(
      "payload-plugin-translator: `access` answers every capability with a gate, and these are " +
        `unanswered: ${unanswered.join(", ")}. Refusing here rather than at each request, which ` +
        "would answer 403 everywhere and say nothing about why."
    );
  }

  if (!pluginConfig.modules || !pluginConfig.components) {
    throw new TranslatorConfigError(
      "payload-plugin-translator: `modules` and `components` are both required, and `[]` is a " +
        "valid answer for either. `levels` is gone: `documentLevel()` becomes " +
        "`modules: [documentTranslation()]` plus `components: [translateDocumentControl()]`, " +
        "`collectionLevel()` becomes the same module plus " +
        "`components: [bulkTranslationDashboard()]`, and `fieldLevel()` becomes " +
        "`modules: [fieldTranslation()]`."
    );
  }
}

/**
 * Read here rather than at boot because this is where the host's own words are still visible: a
 * world the host wrote itself should stop the application before it serves, at the moment the
 * configuration is read.
 */
function refuseAWorldWeCannotServe(
  collections: readonly NamedCollection[],
  experiments: HostExperiments | undefined
): void {
  for (const collection of collections) {
    const unsupported = unsupportedWorldOf(collection, experiments);
    if (unsupported) throw new TranslatorConfigError(`payload-plugin-translator: ${unsupported}`);
  }
}

/**
 * A module's name keys its slot in the run's `moduleState`, so two modules sharing one would share
 * the slot: the second overwrites, and the first reads back a value that is not its own.
 */
function refuseDuplicateNames(chain: readonly TranslationModule[]): void {
  const seen = new Set<string>();
  for (const member of chain) {
    if (seen.has(member.name)) {
      throw new TranslatorConfigError(
        `payload-plugin-translator: two modules are named "${member.name}". ` +
          "Module names must differ — each one keys its own state for the duration of a run."
      );
    }
    seen.add(member.name);
  }
}

/**
 * Both sources of block definitions, projected by value and keyed by slug.
 *
 * Projected here rather than read later because `sanitizeFields` deletes `localized` in place on
 * fields under a localized ancestor, and a rich-text field that embeds blocks is localized — by the
 * time a walk runs, the originals no longer say what is translatable.
 *
 * A slug in both sources resolves to the option's definition: passing one is the more deliberate
 * statement than having it in the config-wide list.
 */
function embedDefinitions(
  configBlocks: readonly BlockLike[] | undefined,
  embeds: readonly BlockLike[] | undefined
): BlockLike[] {
  // Deduplicated before anything is projected, and projected against itself: a block that reaches
  // another by slug must resolve it against the same table a top-level lookup would, or one slug
  // ends up meaning two things and a block reached only through a reference is dropped in silence.
  const merged = [
    ...new Map(
      [...(configBlocks ?? []), ...(embeds ?? [])].map((block) => [block.slug, block])
    ).values(),
  ];

  return merged.map((block) => ({
    slug: block.slug,
    fields: projectFieldsToFieldLike(block.fields, merged),
  }));
}

/**
 * Creates a translation plugin for Payload CMS collections.
 *
 * @example
 * ```ts
 * export default buildConfig({
 *   plugins: [
 *     translatorPlugin({
 *       collections: [Posts, Pages],
 *       translationProvider: createTranslationProvider({
 *         askModel: askOpenAI({
 *           // 60s, because the SDK's own default is ten minutes.
 *           client: new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 60_000 }),
 *           params: { model: 'gpt-5.4-mini' },
 *         }),
 *       }),
 *       runner: createPayloadJobsRunner(),
 *       // Each right is yours to decide; see Access control in the README.
 *       access: { translate: fromThePanel(isStaff), translateInBulk: fromThePanel(isEditor), publish: fromThePanel(isEditor), manageJobs: fromThePanel(isAdmin) },
 *     }),
 *   ],
 * })
 * ```
 */
const schemaMapOf = (
  collections: CollectionConfig[],
  blocks: Config["blocks"]
): CollectionSchemaMap => {
  return new Map(
    collections.map((col) => [col.slug, projectFieldsToFieldLike(col.fields, blocks)])
  );
};

const provenanceSection = (parts: ReturnType<typeof configureProvenance>) => {
  return parts
    ? { provenance: { storeFactory: parts.storeFactory, stalenessFactory: parts.stalenessFactory } }
    : {};
};

export function translatorPlugin(
  pluginConfig: TranslatorPluginConfig
): (config: Config) => Promise<Config> {
  return async (payloadConfig) => {
    const { access, translationProvider, runner, collections, provenance, lifecycle, runs } =
      pluginConfig;
    const { modules, components } = pluginConfig;
    const settings = resolveSettings(pluginConfig);

    refuseAnUnusableConfig(pluginConfig);
    refuseAWorldWeCannotServe(collections, payloadConfig.experimental);

    const schemaMap = schemaMapOf(collections, payloadConfig.blocks);
    const collectionSlugs = new Set(schemaMap.keys());

    const embeds = embedDefinitions(payloadConfig.blocks, pluginConfig.embeds);
    const walk = translationLanguages(embeds);
    const fingerprintOf = sourceFingerprinter(schemaMap, walk);
    const provenanceParts = configureProvenance(provenance, fingerprintOf);
    const runRecord = configureRunRecord(runs);

    const chain: TranslationModule[] = provenanceParts
      ? [provenanceParts.module, ...modules]
      : modules;
    refuseDuplicateNames(chain);

    const { taskRunnerFactory, configModifier: runnerConfigModifier } = wireTranslateRunner({
      translation: {
        translationProvider,
        schemaMap,
        embeds,
        modules: chain,
        criteria: provenanceParts?.criteria,
        providerCallConcurrency: settings.providerCallConcurrency,
      },
      runner,
      lifecycle: lifecycle ?? {},
      storeFactory: runRecord.storeFactory,
    });
    const autoTranslateModule = configureAutoTranslate(
      collections,
      fingerprintOf,
      taskRunnerFactory,
      runRecord.storeFactory
    );

    const builder = new PluginConfigBuilder({
      collections,
      settings,
      access,
      taskRunnerFactory,
      runRecordStoreFactory: runRecord.storeFactory,
      ...provenanceSection(provenanceParts),
      schemaMap,
      translationProvider,
      walk,
    });
    builder.addConfigModifier(configureStoredOnce(schemaMap));
    for (const member of chain) member.setup?.(builder);
    for (const component of components) component.attach(builder);

    builder.addConfigModifier(runnerConfigModifier);
    builder.addConfigModifier(autoTranslateModule.configure(collectionSlugs));
    builder.addConfigModifier(runRecord.refuseACollidingSlug);
    builder.addConfigModifier(runRecord.addTheCollection);
    builder.addConfigModifier(runRecord.cleanUpOnDelete(collectionSlugs));
    builder.addConfigModifier(configureRowLinks(collectionSlugs));
    builder.addAdminProvider(
      ({ config, endpoints }) =>
        new CacheProviderExport({
          basePath: settings.basePath,
          maxDocumentsPerRequest: settings.maxDocumentsPerRequest,
          abilities: deriveAbilities(endpoints, settings.basePath),
          collections: collectionFacts(
            (config.collections ?? []).filter((collection) => collectionSlugs.has(collection.slug)),
            config.localization ? config.localization.defaultLocale : undefined
          ),
        })
    );

    return builder.applyTo(payloadConfig);
  };
}
