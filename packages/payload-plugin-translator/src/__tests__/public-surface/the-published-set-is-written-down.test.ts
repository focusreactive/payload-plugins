import ts from "typescript";
import { describe, expect, it } from "vitest";

import { ENTRY_POINTS, exportsOf, resolved } from "./entry-points.js";

const PUBLISHED = {
  "index.ts": {
    values: [
      "OPENAI_CALL_BUDGET",
      "askOpenAI",
      "bulkTranslationDashboard",
      "createPayloadJobsRunner",
      "createSyncRunner",
      "createTranslationProvider",
      "documentTranslation",
      "fieldTranslation",
      "translateDocumentControl",
      "translationStatusColumn",
      "translatorPlugin",
      "withAutoTranslate",
      "withFieldTranslation",
    ],
    types: [
      "AskModel",
      "AutoTranslateConfig",
      "ModelRequest",
      "OpenAIClientShape",
      "OpenAIParams",
      "OpenAIStructuredOutput",
      "PayloadJobsRunnerOptions",
      "SystemPromptBuilder",
      "SystemPromptContext",
      "TaskRunnerProvider",
      "TranslationLifecycleCallbacks",
      "TranslationProvider",
      "TranslationProviderConfig",
      "TranslationTask",
      "TranslatorAccess",
      "TranslatorChannel",
      "TranslatorGate",
      "TranslatorPluginConfig",
    ],
  },
  "provider/index.ts": {
    values: ["canEncodeSegments", "decodeSegments", "encodeSegments"],
    types: [
      "TranslationFailureCode",
      "TranslationInput",
      "TranslationOutput",
      "TranslationRequest",
    ],
  },
  "runner/index.ts": {
    values: [],
    types: [
      "AuthorisedHandle",
      "AuthorisedWork",
      "EnqueueAssignment",
      "RequestScope",
      "RunRef",
      "RunResult",
      "RunnerCapabilities",
      "TaskEvent",
      "TaskRunner",
      "TaskRunnerContext",
    ],
  },
  "module/index.ts": { values: [], types: [] },
  "testing/index.ts": {
    values: ["assertCallBudgetIsHonest", "assertTaskRunnerContract"],
    types: ["BudgetProbe", "MakeTaskRunner"],
  },
} satisfies Record<(typeof ENTRY_POINTS)[number], { values: string[]; types: string[] }>;

const isValue = (each: ts.Symbol): boolean => {
  return Boolean(resolved(each).flags & ts.SymbolFlags.Value);
};

const namesOf = (entry: (typeof ENTRY_POINTS)[number]): { values: string[]; types: string[] } => {
  const values: string[] = [];
  const types: string[] = [];
  for (const each of exportsOf(entry)) {
    (isValue(each) ? values : types).push(each.getName());
  }
  return { values: values.sort(), types: types.sort() };
};

describe("the published set is written down", () => {
  it.each(ENTRY_POINTS)("%s publishes exactly its list", (entry) => {
    const expected = PUBLISHED[entry];
    expect(namesOf(entry)).toEqual({
      values: [...expected.values].sort(),
      types: [...expected.types].sort(),
    });
  });
});
