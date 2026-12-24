// Main plugin
export { translatorPlugin } from "./plugin";
export type { TranslatorPluginConfig } from "./plugin";

export type {
  TranslationTask,
  TranslationLifecycleCallbacks,
} from "./server/modules/lifecycle/index";

// Access control
export type {
  TranslatorAccess,
  TranslatorChannel,
  TranslatorGate,
} from "./types/TranslatorAccess.types";

// Translation provider port (from the host-neutral core)
export type { TranslationProvider } from "./core/index";

export { askOpenAI, OPENAI_CALL_BUDGET } from "./translation-providers/index";
export type {
  OpenAIClientShape,
  OpenAIParams,
  OpenAIStructuredOutput,
} from "./translation-providers/index";

export { createTranslationProvider } from "./translation-providers/index";
export type {
  AskModel,
  ModelRequest,
  TranslationProviderConfig,
  SystemPromptBuilder,
  SystemPromptContext,
} from "./translation-providers/index";

// Task runners
export { createPayloadJobsRunner, createSyncRunner } from "./server/modules/task-runner/index";
export type {
  TaskRunnerProvider,
  PayloadJobsRunnerOptions,
} from "./server/modules/task-runner/index";
export { documentTranslation, fieldTranslation } from "./composition/modules/index";
export {
  bulkTranslationDashboard,
  translateDocumentControl,
  translationStatusColumn,
} from "./composition/components/index";

// Field config
export { withFieldTranslation } from "./field-config";

// Auto-translate — opt-in, per-collection auto-translation on source-locale change (#51). Wrap a
// collection with `withAutoTranslate`; requires a working task runner/autorun to execute (see the
// JSDoc for the Vercel/serverless caveat). Since v0.9.0.
export { withAutoTranslate } from "./auto-translate-config";
export type { AutoTranslateConfig } from "./auto-translate-config";
