import type { EndpointAnswer } from "./endpointAnswer.js";

import { answerOf } from "./endpointAnswer.js";
import { readSaveRefusal } from "./fieldEdit.js";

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

const bytesOf = (body: string): number => new TextEncoder().encode(body).length;

export const directEndpointCaller = (
  getPayloadApi: () => string,
  win: Window = window
): EndpointCaller => ({
  async post(path, body) {
    try {
      const sent = JSON.stringify(body);
      const response = await win.fetch(`${getPayloadApi()}${path}`, {
        body: sent,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        keepalive: bytesOf(sent) <= KEEPALIVE_BODY_LIMIT,
        method: "POST",
      });
      return { answer: await answerOf(response), ok: response.ok };
    } catch {
      return NO_REPLY;
    }
  },
});
