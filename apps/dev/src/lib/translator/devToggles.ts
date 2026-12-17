import {
  createPayloadJobsRunner,
  createSyncRunner,
  createTranslationProvider,
  askOpenAI,
  documentTranslation,
  fieldTranslation,
  type AskModel,
  type TaskRunnerProvider,
  type TranslationProvider,
  type TranslatorPluginConfig,
} from "@focus-reactive/payload-plugin-translator";

import { fakeAsk, failingAsk, rateLimitedAsk } from "./fakeAsk";

// See apps/dev/docs/multi-db-verification.md.

let openAIAsk: Promise<AskModel> | undefined;

/**
 * The SDK's own default is ten minutes, which would hold a live editor request that long.
 */
const OPENAI_TIMEOUT_MS = 60_000;

const buildOpenAIAsk = async (): Promise<AskModel> => {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: OPENAI_TIMEOUT_MS });

  return askOpenAI({ client, params: { model: "gpt-5.4-mini" } });
};

/**
 * Loaded on the first translation, not at module load, so the dry-run branches below never pay the
 * ~55ms / ~7MB of evaluating the `openai` module (openai@4.104.0, measured 2026-11).
 */
const askOpenAIOnFirstUse: AskModel = async (request) => {
  openAIAsk ??= buildOpenAIAsk();

  let ask: AskModel;
  try {
    ask = await openAIAsk;
  } catch (cause) {
    openAIAsk = undefined;
    throw cause;
  }

  return await ask(request);
};

/**
 * `TRANSLATOR_SYNC=1` picks the sync runner, which translates inline on enqueue, so lifecycle
 * callbacks fire without a jobs autorun; anything else gets the Payload Jobs runner.
 * `TRANSLATOR_AUTORUN=0` keeps a queued run waiting for "Run now" or "Cancel". A failed attempt
 * waits out its retry backoff and nothing picks it up without the autorun, so `TRANSLATOR_DRY_RUN=fail`
 * allows no retries: the first failure is the final one.
 * `TRANSLATOR_ONE_AT_A_TIME=1` needs `EXCLUSIVE_QUEUE=1`, or the translator throws at boot.
 */
export function resolveTranslatorRunner(): TaskRunnerProvider {
  if (process.env.TRANSLATOR_SYNC === "1") return createSyncRunner();
  return createPayloadJobsRunner({
    ...(process.env.TRANSLATOR_AUTORUN === "0" ? { autoRun: false } : {}),
    ...(process.env.TRANSLATOR_DRY_RUN === "fail" ? { retries: { attempts: 0 } } : {}),
    ...(process.env.TRANSLATOR_ONE_AT_A_TIME === "1" ? { oneAtATime: true } : {}),
  });
}

/**
 * `TRANSLATOR_DRY_RUN=1`, `=fail`, `=rate-limit`, or no `OPENAI_API_KEY` — each keeps this
 * sandbox on a local fake and off the paid API.
 */
export function resolveTranslationProvider(): TranslationProvider {
  if (process.env.TRANSLATOR_DRY_RUN === "fail") {
    return createTranslationProvider({ askModel: failingAsk });
  }

  if (process.env.TRANSLATOR_DRY_RUN === "rate-limit") {
    return createTranslationProvider({ askModel: rateLimitedAsk });
  }

  if (process.env.TRANSLATOR_DRY_RUN === "1" || !process.env.OPENAI_API_KEY) {
    return createTranslationProvider({ askModel: fakeAsk() });
  }

  return createTranslationProvider({ askModel: askOpenAIOnFirstUse });
}

export function resolveTranslatorModules(
  access: Parameters<typeof documentTranslation>[0]["access"]
): Pick<TranslatorPluginConfig, "modules" | "provenance"> {
  return { modules: [documentTranslation({ access }), fieldTranslation()], provenance: true };
}
