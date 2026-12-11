import type { Payload } from "payload";

import type { VeDocument } from "../shared/protocol.js";

import { isPlainObject } from "../shared/plainObject.js";
import { documentAddressOf } from "../shared/veDocument.js";

const keyOf = (document: VeDocument): string =>
  `visual-editing:written-on-the-page:${documentAddressOf(document)}`;

export const timeOf = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

export async function rememberPageWrite(
  payload: Payload,
  document: VeDocument,
  saved: unknown
): Promise<void> {
  const savedAt = isPlainObject(saved) ? saved.updatedAt : undefined;
  if (typeof savedAt !== "string") return;
  try {
    await payload.kv.set(keyOf(document), savedAt);
  } catch {
    return;
  }
}

export async function isWrittenOnThePage(
  payload: Payload,
  document: VeDocument,
  savedAt: number
): Promise<boolean> {
  try {
    return timeOf(await payload.kv.get<string>(keyOf(document))) === savedAt;
  } catch {
    return false;
  }
}
