import {
  createLocalReq,
  type Block,
  type CollectionConfig,
  type Config,
  type GlobalConfig,
} from "payload";

import { CacheProviderExport } from "./client/app/cache/CacheProvider.export.js";
import { GuardedTargetExport } from "./client/shared/ui/GuardedTarget/GuardedTarget.export.js";
import { collectionFacts } from "./client/app/cache/collectionFacts.js";
import { configureAutoTranslate } from "./server/modules/auto-translate/index.js";
import { configureProvenance } from "./server/modules/provenance/index.js";
import {
  embedDefinitions,
  translationLanguages,
  unknownEmbedWarning,
} from "./server/features/_lib/index.js";
import { managedDocumentsOf, managedSetOf } from "./server/shared/payload/managedDocuments.js";
import { schemaMapOf } from "./server/shared/payload/schemaMapOf.js";
import { refuseASlugReservedForGlobals } from "./server/shared/payload/refuseASlugReservedForGlobals.js";
import { sourceFingerprinter } from "./core/domain/content-projection/sourceFingerprinter.js";
import { configureRunRecord } from "./server/modules/runs/index.js";
import type { TranslatorAccess } from "./types/TranslatorAccess.types.js";
import type { TranslationProvider } from "./core/domain/translation-providers/index.js";
import type { TaskRunnerProvider } from "./server/modules/task-runner/index.js";
import { wireTranslateRunner } from "./server/features/translate-document/index.js";
import type { TranslationLifecycleCallbacks } from "./server/modules/lifecycle/index.js";
import {
  type TranslationComponent,
  type TranslationModule,
} from "./server/modules/plugin-config/index.js";
import { PluginConfigBuilder } from "./server/modules/plugin-config/PluginConfigBuilder.js";
import { setUpModules } from "./server/modules/plugin-config/setUpModule.js";
import { MANAGE_JOBS, PUBLISH, TRANSLATE } from "./server/modules/plugin-config/rights.js";
import { refuseDuplicateNames } from "./server/modules/plugin-config/refuseDuplicateNames.js";
import { withOneName } from "./server/modules/plugin-config/withOneName.js";
import { toChainMember } from "./server/modules/plugin-config/toChainMember.js";
import { configureRowLinks } from "./server/modules/row-links/index.js";
import { configureStoredOnce } from "./server/modules/stored-once/index.js";
import { TranslatorConfigError } from "./core/errors/index.js";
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
   * Original global configs (same objects passed to buildConfig), translated the same way as
   * `collections`: each one gets the translation panel, its own routes and its own run history.
   * A global listed here but not registered in `buildConfig` is skipped, and its routes answer 404.
   *
   * IMPORTANT: Must be the original global objects, NOT sanitized configs from `payload.globals`,
   * for the same reason as `collections`: a sanitized global has lost its nested `localized`.
   *
   * **On a SQL database, a global with localized lists or blocks gains a `translator_kit_source`
   * column** in those rows' tables: generate and run a migration (`payload migrate:create` +
   * `payload migrate`; dev push in development; MongoDB needs none).
   *
   * @since 2.0.0
   */
  globals?: GlobalConfig[];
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
   * Who may translate a document: the one right this plugin answers, `translate`. Required — there
   * is no default.
   *
   * The routes write to your documents and spend money at your translation provider, so who may
   * reach them is a decision rather than a detail. A request with no session gets `401 Unauthorized`
   * before any gate is asked. A gate answers yes or no and is told the request and the channel the
   * caller arrived on; `() => true` is how you grant it to every signed-in user, in writing.
   *
   * The other three rights, `translateInBulk`, `publish` and `manageJobs`, are answered by the
   * module that asks them: `documentTranslation({ access })`.
   *
   * @since 2.0.0 — a named right, replacing one guard answering about nine actions.
   */
  access: TranslatorAccess;
  /**
   * Which server modules to enable, as factories — `documentTranslation({ access })`, `fieldTranslation()`.
   * Required, and `[]` is a real answer: auto-translate needs no route at all.
   *
   * @since 2.0.0 — replaces `levels`.
   */
  modules: TranslationModule[];
  /**
   * Which admin controls to attach, as factories — `translateDocumentControl()`,
   * `bulkTranslationDashboard()`. Required, and `[]` is a real answer for a headless setup.
   *
   * A control calls its module's routes, so list that module in `modules` too.
   *
   * @since 2.0.0 — split out of `levels`.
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
   * @since 2.0.0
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
   * @since 2.0.0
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
  if (typeof pluginConfig.access?.translate !== "function") {
    throw new TranslatorConfigError(
      "payload-plugin-translator: `access` answers `translate` with a gate, and it is unanswered. " +
        "The other three rights, `translateInBulk`, `publish` and `manageJobs`, are answered at " +
        "`documentTranslation({ access })`. Refusing here rather than at each request, which " +
        "would answer 403 everywhere and say nothing about why."
    );
  }

  if (!pluginConfig.modules || !pluginConfig.components) {
    throw new TranslatorConfigError(
      "payload-plugin-translator: `modules` and `components` are both required, and `[]` is a " +
        "valid answer for either. `levels` is gone: `documentLevel()` becomes " +
        "`modules: [documentTranslation({ access })]` plus `components: [translateDocumentControl()]`, " +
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
  documents: readonly NamedCollection[],
  experiments: HostExperiments | undefined
): void {
  for (const document of documents) {
    const unsupported = unsupportedWorldOf(document, experiments);
    if (unsupported) throw new TranslatorConfigError(`payload-plugin-translator: ${unsupported}`);
  }
}

const provenanceSection = (parts: ReturnType<typeof configureProvenance>) => {
  return parts
    ? { provenance: { storeFactory: parts.storeFactory, stalenessFactory: parts.stalenessFactory } }
    : {};
};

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
 *         // What one call may carry; without it every call is unlimited.
 *         capabilities: { callBudget: OPENAI_CALL_BUDGET.json_schema },
 *       }),
 *       runner: createPayloadJobsRunner(),
 *       // Each right is yours to decide; see Access control in the README.
 *       access: { translate: fromThePanel(isStaff) },
 *       modules: [
 *         documentTranslation({
 *           access: {
 *             translateInBulk: fromThePanel(isEditor),
 *             publish: fromThePanel(isEditor),
 *             manageJobs: fromThePanel(isAdmin),
 *           },
 *         }),
 *       ],
 *       components: [translateDocumentControl(), bulkTranslationDashboard()],
 *     }),
 *   ],
 * })
 * ```
 */
export function translatorPlugin(
  pluginConfig: TranslatorPluginConfig
): (config: Config) => Promise<Config> {
  return async (payloadConfig) => {
    const { access, translationProvider, runner, provenance, lifecycle, runs } = pluginConfig;
    const { modules, components } = pluginConfig;
    const settings = resolveSettings(pluginConfig);

    refuseAnUnusableConfig(pluginConfig);
    const managed = managedSetOf(pluginConfig);
    const documents = managedDocumentsOf(pluginConfig, managed);
    refuseAWorldWeCannotServe(
      documents.map((entry) => ({ ...entry.config, kind: entry.kind })),
      payloadConfig.experimental
    );
    refuseASlugReservedForGlobals(pluginConfig.collections);

    const schemaMap = schemaMapOf(documents, payloadConfig.blocks);

    const embeds = embedDefinitions(payloadConfig.blocks, pluginConfig.embeds);
    const unknownEmbeds = unknownEmbedWarning();
    const walk = translationLanguages(embeds, unknownEmbeds.report);
    const fingerprintOf = sourceFingerprinter(schemaMap, walk);
    const provenanceParts = configureProvenance(provenance, fingerprintOf);
    const runRecord = configureRunRecord(runs);

    const chain: TranslationModule[] = (
      provenanceParts ? [provenanceParts.module, ...modules] : modules
    ).map(withOneName);
    refuseDuplicateNames(chain);

    const { taskRunnerFactory, configModifier: runnerConfigModifier } = wireTranslateRunner({
      translation: {
        translationProvider,
        schemaMap,
        walk,
        modules: chain.map(toChainMember),
        criteria: provenanceParts?.criteria,
        providerCallConcurrency: settings.providerCallConcurrency,
      },
      runner,
      lifecycle: lifecycle ?? {},
      storeFactory: runRecord.storeFactory,
    });
    const builder = new PluginConfigBuilder({
      managed,
      settings,
      access,
      taskRunnerFactory,
      runRecordStoreFactory: runRecord.storeFactory,
      ...provenanceSection(provenanceParts),
      schemaMap,
      translationProvider,
      walk,
      guardedEntry: (source) => new GuardedTargetExport(source),
    });
    builder.addConfigModifier(configureStoredOnce(schemaMap, managed));
    builder.addConfigModifier(unknownEmbeds.configure);
    const rights = setUpModules(chain, builder);
    builder.addComponents(components, rights, new Set(chain.map((member) => member.name)));
    const autoTranslateModule = configureAutoTranslate(pluginConfig, fingerprintOf, {
      taskRunnerFactory,
      runRecordStoreFactory: runRecord.storeFactory,
      gates: { translate: rights.resolve(TRANSLATE), publish: rights.resolve(PUBLISH) },
      buildRequest: createLocalReq,
    });

    builder.addConfigModifier(runnerConfigModifier);
    builder.addConfigModifier(autoTranslateModule.configure(managed));
    builder.addConfigModifier(runRecord.refuseACollidingSlug);
    builder.addConfigModifier(runRecord.addTheCollection);
    builder.addConfigModifier(runRecord.cleanUpOnDelete(managed.collections));
    builder.addConfigModifier(configureRowLinks(managed));
    builder.addAdminProvider(
      ({ config, endpoints, routeCutOff }) =>
        new CacheProviderExport({
          basePath: settings.basePath,
          maxDocumentsPerRequest: settings.maxDocumentsPerRequest,
          registered: endpoints.map(({ method, path }) => ({ method, path })),
          routeCutOff,
          rightGates: {
            translate: rights.resolve(TRANSLATE),
            manageJobs: rights.resolve(MANAGE_JOBS),
          },
          ...collectionFacts(
            managedDocumentsOf(config, managed),
            config.localization ? config.localization.defaultLocale : undefined
          ),
        })
    );

    return builder.applyTo(payloadConfig);
  };
}
