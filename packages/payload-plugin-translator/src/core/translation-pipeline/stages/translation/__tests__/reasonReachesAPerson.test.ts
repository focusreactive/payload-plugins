import type { IdPath } from "../../../../domain/content-projection/idPath.js";
import { describe, expect, it } from "vitest";

import { mustPropagate } from "../../../../errors/index.js";
import {
  readFailureReason,
  type UserFacingFailureReason,
} from "../../../../errors/failureReason.js";
import { askOpenAI } from "../../../../../translation-providers/openai/askOpenAI.js";
import type { OpenAIClientShape } from "../../../../../translation-providers/openai/index.js";
import { createTranslationProvider } from "../../../../../translation-providers/shared/AskModel.provider.js";
import { TranslationStage } from "../Translation.stage.js";
import type { PipelineContext } from "../../../types/index.js";
import { DEFAULT_LIST_POLICY } from "../../../../domain/row-pairing/index.js";
import type {
  TranslationOutput,
  TranslationProvider,
} from "../../../../domain/translation-providers/index.js";

const throwing = (error: unknown): TranslationProvider => ({
  translate: async (): Promise<TranslationOutput> => {
    throw error;
  },
});

const noWalkNeeded = { languages: [], hostLanguageId: "", lists: DEFAULT_LIST_POLICY };

const aContext = (): PipelineContext => ({
  ...noWalkNeeded,
  schema: [],
  sourceData: {},
  targetData: {},
  sourceLng: "en",
  targetLng: "de",
  document: { kind: "collection", collection: "docs", id: "1" },
  selection: [],
  textMap: { 0: { kind: "text", text: "Home" } },
  sentAddresses: ["title" as IdPath],
});

const failureThrownBy = async (provider: TranslationProvider): Promise<Error> => {
  try {
    await new TranslationStage(provider, { mode: "single" }).execute(aContext());
  } catch (thrown) {
    if (thrown instanceof Error) return thrown;
    throw new Error("the stage threw something that is not an Error", { cause: thrown });
  }
  throw new Error("the stage did not throw");
};

const failureOf = (error: unknown): Promise<Error> => failureThrownBy(throwing(error));

const reasonOf = async (error: unknown): Promise<UserFacingFailureReason | null> =>
  readFailureReason((await failureOf(error)).message);

const withStatus = (status: number): Error => Object.assign(new Error("vendor text"), { status });

const askingModel = (error: Error): TranslationProvider =>
  createTranslationProvider({
    askModel: async () => {
      throw error;
    },
  });

const withCode = (code: string, message: string): Error =>
  Object.assign(new Error(message), { code });

describe("a provider's failure code reaches a person", () => {
  it.each([
    ["no-content", "service-no-answer"],
    ["transport", null],
    ["unparseable-reply", "translation-damaged"],
    ["key-set-mismatch", "translation-incomplete"],
    ["config", null],
  ])("answers %s with the reason %s (null: the generic text)", async (code, reason) => {
    expect(await reasonOf(withCode(code, "vendor detail"))).toBe(reason);
  });

  it.each([
    [429, "rate-limited"],
    [503, "service-error"],
    [401, null],
  ])("answers a model that throws status %i with the reason %s", async (status, reason) => {
    const failure = await failureThrownBy(askingModel(withStatus(status)));
    expect(readFailureReason(failure.message)).toBe(reason);
  });

  it.each([
    "400 Invalid parameter: 'response_format' of type 'json_schema' is not supported with this model.",
    "400 Invalid schema for response_format 'translation': object has too many properties.",
  ])("answers an OpenAI schema advice failure with the generic text: %s", async (message) => {
    const client: OpenAIClientShape = {
      chat: {
        completions: {
          create: async () => {
            throw new Error(message);
          },
        },
      },
    };
    const provider = createTranslationProvider({
      askModel: askOpenAI({ client, params: { model: "gpt-4o" } }),
    });

    const failure = await failureThrownBy(provider);

    expect(readFailureReason(failure.message)).toBeNull();
  });

  it("answers a model that times out with service-timed-out", async () => {
    const timeout = Object.assign(new Error("vendor text"), { code: "ETIMEDOUT" });
    const failure = await failureThrownBy(askingModel(timeout));
    expect(readFailureReason(failure.message)).toBe("service-timed-out");
  });

  it("never lets the vendor's text travel in a classified message", async () => {
    const secretive = Object.assign(new Error("sk-proj-abc123"), { status: 429 });
    const failure = await failureThrownBy(askingModel(secretive));
    expect(failure.message).not.toContain("sk-proj-abc123");
  });

  it("keeps a reason the thrown error already carries", async () => {
    const alreadyMarked = withCode(
      "config",
      "[translator:model-unavailable] the model is not available to this key"
    );
    expect(await reasonOf(alreadyMarked)).toBe("model-unavailable");
  });

  it("leaves a throw that claims no code unmarked, so it is not mislabelled", async () => {
    expect(await reasonOf(new Error("something else broke"))).toBeNull();
  });

  it("does not let a provider failure read as a rolled-back write", async () => {
    expect(mustPropagate(await failureOf(withCode("transport", "ECONNRESET")))).toBe(false);
  });

  it("keeps the failure code the port promises every provider failure carries", async () => {
    const failure = await failureOf(withCode("transport", "ECONNRESET"));
    expect("code" in failure ? failure.code : undefined).toBe("transport");
  });

  it("never lets the thrown error's own text travel in the marked message", async () => {
    const secretive = withCode("config", "401 Incorrect API key provided: sk-proj-abc123");
    expect((await failureOf(secretive)).message).not.toContain("sk-proj-abc123");
  });
});
