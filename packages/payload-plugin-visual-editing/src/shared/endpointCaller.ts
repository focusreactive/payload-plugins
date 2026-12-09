import type { EndpointAnswer } from "./endpointAnswer.js";

import { answerOf } from "./endpointAnswer.js";
import { readSaveRefusal } from "./fieldEdit.js";
import { VE_BLOCK_TEMPLATES_PATH, VE_ROW_OPERATION_PATH, VE_ROW_OPTIONS_PATH } from "./protocol.js";

export type EndpointReply = { ok: boolean; answer: unknown };

export interface EndpointCaller {
  post(path: string, body: unknown): Promise<EndpointReply>;
}

export const KEEPALIVE_BODY_LIMIT = 60_000;

export const NO_REPLY: EndpointReply = { answer: null, ok: false };

export const answerOfReply = ({ answer, ok }: EndpointReply): EndpointAnswer => ({
  answer,
  refusal: ok ? null : readSaveRefusal(answer),
});

export const ROW_ENDPOINT_TIME_LIMIT_MS = 10_000;

const PATHS_OF_ROWS: ReadonlySet<string> = new Set([
  VE_BLOCK_TEMPLATES_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
]);

export const timeLimitOfPath = (path: string): number | undefined =>
  PATHS_OF_ROWS.has(path) ? ROW_ENDPOINT_TIME_LIMIT_MS : undefined;

const bytesOf = (body: string): number => new TextEncoder().encode(body).length;

export const directEndpointCaller = (
  getPayloadApi: () => string,
  win: Window = window
): EndpointCaller => ({
  async post(path, body) {
    try {
      const sent = JSON.stringify(body);
      const timeLimit = timeLimitOfPath(path);
      const response = await win.fetch(`${getPayloadApi()}${path}`, {
        body: sent,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        keepalive: bytesOf(sent) <= KEEPALIVE_BODY_LIMIT,
        method: "POST",
        ...(timeLimit !== undefined && { signal: AbortSignal.timeout(timeLimit) }),
      });
      return { answer: await answerOf(response), ok: response.ok };
    } catch {
      return NO_REPLY;
    }
  },
});
