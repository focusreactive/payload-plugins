// Main plugin
export { translatorPlugin } from "./plugin.js";
export type { TranslatorPluginConfig } from "./plugin.js";

export type {
  TranslationTask,
  TranslationLifecycleCallbacks,
} from "./server/modules/lifecycle/index.js";

// Access control
export type {
  TranslatorAccess,
  TranslatorChannel,
  TranslatorGate,
} from "./types/TranslatorAccess.types.js";

// Translation provider port (from the host-neutral core)
export type { TranslationProvider } from "./core/index.js";

export { askOpenAI, OPENAI_CALL_BUDGET } from "./translation-providers/index.js";
export type {
  OpenAIClientShape,
  OpenAIParams,
  OpenAIStructuredOutput,
} from "./translation-providers/index.js";

export { createTranslationProvider } from "./translation-providers/index.js";
export type {
  AskModel,
  ModelRequest,
  TranslationProviderConfig,
  SystemPromptBuilder,
  SystemPromptContext,
} from "./translation-providers/index.js";

// Task runners
export { createPayloadJobsRunner, createSyncRunner } from "./server/modules/task-runner/index.js";
export type {
  TaskRunnerProvider,
  PayloadJobsRunnerOptions,
} from "./server/modules/task-runner/index.js";
export { documentTranslation, fieldTranslation } from "./composition/modules/index.js";
export {
  bulkTranslationDashboard,
  translateDocumentControl,
  translationStatusColumn,
} from "./composition/components/index.js";

// Field config
export { withFieldTranslation } from "./field-config.js";

// Auto-translate — opt-in, per-collection auto-translation on source-locale change (#51). Wrap a
// collection with `withAutoTranslate`; requires a working task runner/autorun to execute (see the
// JSDoc for the Vercel/serverless caveat). Since v0.9.0.
export { withAutoTranslate } from "./auto-translate-config.js";
export type { AutoTranslateConfig } from "./auto-translate-config.js";
