import type { Block, CollectionConfig, GlobalConfig } from "payload";

import {
  bulkTranslationDashboard,
  createPayloadJobsRunner,
  createSyncRunner,
  documentTranslation,
  fieldTranslation,
  translateDocumentControl,
  translationStatusColumn,
  translatorPlugin,
  withAutoTranslate,
  withFieldTranslation,
  type AutoTranslateConfig,
  type PayloadJobsRunnerOptions,
  type TaskRunnerProvider,
  type TranslationLifecycleCallbacks,
  type TranslationProvider,
  type TranslatorAccess,
  type TranslatorPluginConfig,
} from "@focus-reactive/payload-plugin-translator";

declare const provider: TranslationProvider;
declare const access: TranslatorAccess;
declare const documentAccess: Parameters<typeof documentTranslation>[0]["access"];
declare const lifecycle: TranslationLifecycleCallbacks;
declare const quote: Block;

const Posts: CollectionConfig = {
  slug: "posts",
  fields: [
    withFieldTranslation({ name: "title", type: "text", localized: true }),
    withFieldTranslation(
      { name: "summary", type: "textarea", localized: true },
      { exclude: false }
    ),
    withFieldTranslation({ name: "price", type: "number", localized: true }, { exclude: true }),
  ],
};

const Header: GlobalConfig = {
  slug: "header",
  fields: [{ name: "tagline", type: "text", localized: true }],
};

export const everyLocale: AutoTranslateConfig = { targets: ["de", "fr"], debounceMs: 2000 };

export const serverless: PayloadJobsRunnerOptions = {
  taskName: "translate_document",
  queueName: "translations",
  autoRun: false,
  staleJobTimeoutMs: 600_000,
  retries: { attempts: 3, backoff: { type: "exponential", delay: 5000 } },
};

export const runner: TaskRunnerProvider = process.env.CI
  ? createSyncRunner()
  : createPayloadJobsRunner(serverless);

export const config: TranslatorPluginConfig = {
  collections: [withAutoTranslate(Posts, everyLocale)],
  globals: [Header],
  translationProvider: provider,
  runner,
  access,
  modules: [documentTranslation({ access: documentAccess }), fieldTranslation()],
  components: [translateDocumentControl(), bulkTranslationDashboard(), translationStatusColumn()],
  embeds: [quote],
  provenance: { slug: "translation-provenance" },
  runs: { slug: "translation-runs" },
  lifecycle,
  basePath: "/translate",
  failedWindowMs: 86_400_000,
  fieldTextLimit: 20_000,
  maxDocumentsPerRequest: 100,
  providerCallConcurrency: 2,
};

export const plugin = translatorPlugin(config);
