import { createHmac, timingSafeEqual } from "node:crypto";

import type { RestoredRow } from "../../shared/rowWrite.js";

import { isPlainObject } from "../../shared/plainObject.js";

export type RemovedRowOfAField = RestoredRow & { field: string; expiresAt: number };

export const RESTORE_TOKEN_TTL_MS = 10 * 60 * 1000;

export const RESTORE_TOKEN_LIMIT_BYTES = 64_000;

const KEY_LABEL = "visual-editing:removed-row";

const SEPARATOR = ".";

const signatureOf = (payload: string, secret: string): Buffer =>
  createHmac("sha256", createHmac("sha256", secret).update(KEY_LABEL).digest())
    .update(payload)
    .digest();

export const signRemovedRow = (removed: RemovedRowOfAField, secret: string): string | null => {
  const payload = Buffer.from(JSON.stringify(removed)).toString("base64url");
  if (payload.length > RESTORE_TOKEN_LIMIT_BYTES) return null;
  return `${payload}${SEPARATOR}${signatureOf(payload, secret).toString("base64url")}`;
};

const parse = (payload: string): unknown => {
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
};

export const readRemovedRow = (
  token: string,
  secret: string,
  now: number = Date.now()
): RemovedRowOfAField | null => {
  const [payload, signature, ...rest] = token.split(SEPARATOR);
  if (!payload || !signature || rest.length > 0) return null;
  const expected = signatureOf(payload, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const removed = parse(payload);
  if (!isPlainObject(removed) || !isPlainObject(removed.row)) return null;
  const { after, expiresAt, field, row } = removed;
  if (typeof field !== "string" || (after !== null && typeof after !== "string")) return null;
  if (typeof expiresAt !== "number" || expiresAt <= now) return null;
  return { after, expiresAt, field, row };
};
