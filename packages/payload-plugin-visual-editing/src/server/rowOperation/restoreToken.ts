import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

import type { RestoredRow, StoredRow } from "../../shared/rowWrite";

import { isPlainObject } from "../../shared/plainObject";

export type RemovedRowOfAField = RestoredRow & {
  tokenId: string;
  expiresAt: number;
  inOtherLocales?: Record<string, StoredRow>;
};

export const RESTORE_TOKEN_TTL_MS = 10 * 60 * 1000;

export const RESTORE_TOKEN_LIMIT_BYTES = 64_000;

const KEY_CONTEXT = "visual-editing:removed-row:sealed";

const CIPHER = "aes-256-gcm";

const KEY_BYTES = 32;

const NONCE_BYTES = 12;

const TAG_BYTES = 16;

const NO_SALT = "";

const keyOf = (secret: string): Buffer =>
  Buffer.from(hkdfSync("sha256", secret, NO_SALT, KEY_CONTEXT, KEY_BYTES));

export const sealRemovedRow = (
  removed: RemovedRowOfAField,
  boundTo: string,
  secret: string
): string | null => {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv(CIPHER, keyOf(secret), nonce);
  cipher.setAAD(Buffer.from(boundTo));
  const sealed = Buffer.concat([cipher.update(JSON.stringify(removed), "utf-8"), cipher.final()]);
  const token = Buffer.concat([nonce, cipher.getAuthTag(), sealed]).toString("base64url");
  return token.length > RESTORE_TOKEN_LIMIT_BYTES ? null : token;
};

const opened = (token: string, boundTo: string, secret: string): unknown => {
  try {
    const bytes = Buffer.from(token, "base64url");
    const decipher = createDecipheriv(CIPHER, keyOf(secret), bytes.subarray(0, NONCE_BYTES));
    decipher.setAAD(Buffer.from(boundTo));
    decipher.setAuthTag(bytes.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
    const text = Buffer.concat([
      decipher.update(bytes.subarray(NONCE_BYTES + TAG_BYTES)),
      decipher.final(),
    ]);
    return JSON.parse(text.toString("utf-8"));
  } catch {
    return null;
  }
};

const rowsOfLocales = (value: unknown): Record<string, StoredRow> | undefined => {
  if (!isPlainObject(value)) return undefined;
  const rows = Object.entries(value).filter((entry): entry is [string, StoredRow] =>
    isPlainObject(entry[1])
  );
  return Object.fromEntries(rows);
};

export const openRemovedRow = (
  token: string,
  boundTo: string,
  secret: string,
  now: number = Date.now()
): RemovedRowOfAField | null => {
  if (token.length > RESTORE_TOKEN_LIMIT_BYTES) return null;
  const removed = opened(token, boundTo, secret);
  if (!isPlainObject(removed) || !isPlainObject(removed.row)) return null;
  const { after, expiresAt, row, tokenId } = removed;
  if (after !== null && typeof after !== "string") return null;
  if (typeof tokenId !== "string" || tokenId === "") return null;
  if (typeof expiresAt !== "number" || expiresAt <= now) return null;
  const inOtherLocales = rowsOfLocales(removed.inOtherLocales);
  return { after, expiresAt, row, tokenId, ...(inOtherLocales && { inOtherLocales }) };
};
