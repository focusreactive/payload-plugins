import { OpenAI } from "openai";

import {
  askOpenAI,
  createTranslationProvider,
  OPENAI_CALL_BUDGET,
  type AskModel,
  type ModelRequest,
  type OpenAIClientShape,
  type OpenAIParams,
  type OpenAIStructuredOutput,
  type SystemPromptBuilder,
  type SystemPromptContext,
  type TranslationProviderConfig,
} from "@focus-reactive/payload-plugin-translator";

declare const myService: {
  chat(request: { system: string; user: string; schema: object }): Promise<string | null>;
};

async function askMyService(request: ModelRequest): Promise<string> {
  const reply = await myService.chat({
    system: request.systemPrompt,
    user: request.userContent,
    schema: request.responseSchema,
  });
  if (reply === null)
    throw Object.assign(new Error("my service did not answer"), { code: "transport" });
  return reply;
}

function formalRegister(context: SystemPromptContext): string {
  const { document } = context;
  const where = document.kind === "global" ? document.global : document.collection;
  return `${context.defaultPrompt}\nFormal register for ${where}.`;
}

export const viaAnnotations: { ask: AskModel; prompt: SystemPromptBuilder } = {
  ask: askMyService,
  prompt: formalRegister,
};

export const withMyService = createTranslationProvider({
  askModel: askMyService,
  systemPrompt: formalRegister,
});

export const recordingClient: OpenAIClientShape = {
  chat: { completions: { create: async () => ({ choices: [{ message: { content: "{}" } }] }) } },
};
export const params: OpenAIParams = { model: "gpt-5.4-mini", temperature: 0 };
export const structuredOutput: OpenAIStructuredOutput = "json_object";

export const largeDocuments: TranslationProviderConfig = {
  askModel: askOpenAI({ client: new OpenAI({ apiKey: "key" }), params, structuredOutput }),
  systemPrompt: formalRegister,
  capabilities: { callBudget: OPENAI_CALL_BUDGET.json_object },
};

export const withOpenAI = createTranslationProvider(largeDocuments);
