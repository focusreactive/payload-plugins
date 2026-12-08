import { askOpenAI } from "../../translation-providers/openai/askOpenAI.js";
import type { Connect } from "./Measurement.types.js";

const OPENAI_TIMEOUT_MS = 60_000;

export const connectOpenAI: Connect = async (apiKey, model) => {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey, timeout: OPENAI_TIMEOUT_MS });
  return askOpenAI({ client, params: { model } });
};
