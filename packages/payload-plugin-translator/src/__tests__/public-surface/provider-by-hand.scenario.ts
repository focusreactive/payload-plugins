import {
  OPENAI_CALL_BUDGET,
  type TranslationProvider,
} from "@focus-reactive/payload-plugin-translator";
import {
  canEncodeSegments,
  decodeSegments,
  encodeSegments,
  type TranslationInput,
  type TranslationOutput,
  type TranslationRequest,
} from "@focus-reactive/payload-plugin-translator/provider";

declare const deepl: (text: string, instruction: string, targetLng: string) => Promise<string>;

async function translateAll(
  input: TranslationInput,
  request: TranslationRequest
): Promise<TranslationOutput> {
  const out: TranslationOutput = {};
  for (const [key, value] of Object.entries(input)) {
    if (value.kind === "text") {
      out[Number(key)] = { kind: "text", text: await deepl(value.text, "", request.targetLng) };
      continue;
    }
    if (!canEncodeSegments(value.segments)) {
      out[Number(key)] = { kind: "failed", code: "untranslatable" };
      continue;
    }
    const marked = encodeSegments(value.segments);
    const decoded = decodeSegments(await deepl(marked, "keep every <n> mark", request.targetLng));
    out[Number(key)] = decoded.ok
      ? { kind: "segments", segments: decoded.segments }
      : { kind: "failed", code: "malformed", message: "marks did not survive" };
  }
  return out;
}

export const asObject: TranslationProvider = {
  translate: translateAll,
  capabilities: { callBudget: OPENAI_CALL_BUDGET.json_schema },
};

export class Deepl implements TranslationProvider {
  readonly capabilities = { callBudget: OPENAI_CALL_BUDGET.json_object };

  async translate(
    input: TranslationInput,
    request: TranslationRequest
  ): Promise<TranslationOutput> {
    if (request.document.kind === "collection" && request.document.collection === "") {
      throw new Error("no collection");
    }
    return translateAll(input, request);
  }
}
