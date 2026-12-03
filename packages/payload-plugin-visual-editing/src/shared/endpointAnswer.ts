import type { SaveRefusal } from "./fieldEdit.js";

import { NOT_EDITABLE, readSaveRefusal, REQUEST_UNREADABLE } from "./fieldEdit.js";
import { isPlainObject } from "./plainObject.js";

export type EndpointAnswer = { answer: unknown; refusal: SaveRefusal | null };

export const jsonOf = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const REASON_OF_REFUSED_STATUS: ReadonlyMap<number, SaveRefusal> = new Map([
  [401, "signed-out"],
  [403, NOT_EDITABLE],
  [413, REQUEST_UNREADABLE],
  [415, REQUEST_UNREADABLE],
]);

export const answerOf = async (response: Response): Promise<unknown> => {
  const answer = await jsonOf(response);
  const reason = REASON_OF_REFUSED_STATUS.get(response.status);
  if (!reason || (isPlainObject(answer) && "reason" in answer)) return answer;
  return { reason };
};

export const endpointAnswerOf = async (response: Response): Promise<EndpointAnswer> => {
  const answer = await answerOf(response);
  return { answer, refusal: response.ok ? null : readSaveRefusal(answer) };
};
