import type { Payload } from "payload";

import type { RemovedRowOfAField } from "./restoreToken";

type RestoreTokenUse = Pick<RemovedRowOfAField, "expiresAt" | "tokenId">;

const KEY_PREFIX = "visual-editing:used-restore-token:";

const KEY_PART_SEPARATOR = ":";

const keyOf = ({ expiresAt, tokenId }: RestoreTokenUse): string =>
  `${KEY_PREFIX}${expiresAt}${KEY_PART_SEPARATOR}${tokenId}`;

const isOverAt = (key: string, now: number): boolean => {
  if (!key.startsWith(KEY_PREFIX)) return false;
  const [expiresAt] = key.slice(KEY_PREFIX.length).split(KEY_PART_SEPARATOR);
  return Number(expiresAt) <= now;
};

const FORGET_AT_MOST_EVERY_MS = 10 * 60 * 1000;

const lastForgotAt = new WeakMap<object, number>();

const isForgottenLately = (store: object, now: number): boolean => {
  const last = lastForgotAt.get(store);
  return last !== undefined && now - last < FORGET_AT_MOST_EVERY_MS;
};

export const forgetRestoreTokensOverAt = async (payload: Payload, now: number): Promise<void> => {
  if (isForgottenLately(payload.kv, now)) return;
  lastForgotAt.set(payload.kv, now);
  try {
    const keys = await payload.kv.keys();
    const over = keys.filter((key) => isOverAt(key, now));
    await Promise.all(over.map((key) => payload.kv.delete(key)));
  } catch {
    return;
  }
};

export const isUsedRestoreToken = (payload: Payload, token: RestoreTokenUse): Promise<boolean> =>
  payload.kv.has(keyOf(token));

export const markRestoreTokenUsed = (payload: Payload, token: RestoreTokenUse): Promise<void> =>
  payload.kv.set(keyOf(token), token.expiresAt);

export const markRestoreTokenUnused = (payload: Payload, token: RestoreTokenUse): Promise<void> =>
  payload.kv.delete(keyOf(token));
