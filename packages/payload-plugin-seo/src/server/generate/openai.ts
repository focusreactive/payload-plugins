import { safeFetch } from "@focus-reactive/payload-plugin-guard";
import { GENERATE_TIMEOUT_MS, OPENAI_HOST } from "../../constants/generation";

export interface OpenAIChatArgs {
  apiKey: string;
  model: string;
  system: string;
  user: string;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

const ENDPOINT = `https://${OPENAI_HOST}/v1/chat/completions`;

async function errorKind(res: Response): Promise<string> {
  try {
    const errBody = (await res.json()) as { error?: { type?: string; code?: string } };
    return errBody.error?.code ?? errBody.error?.type ?? "";
  } catch {
    return "";
  }
}

export async function callOpenAIChat({
  apiKey,
  model,
  system,
  user,
}: OpenAIChatArgs): Promise<string> {
  const res = await safeFetch(ENDPOINT, {
    allowedHosts: [OPENAI_HOST],
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
  });

  if (!res.ok) {
    const kind = await errorKind(res);
    throw new Error(`OpenAI request failed (${res.status}${kind ? `, ${kind}` : ""})`);
  }

  const body = (await res.json()) as ChatCompletionResponse;

  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("OpenAI returned an empty completion");

  return text;
}
