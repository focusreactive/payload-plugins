import { createHmac, timingSafeEqual } from "node:crypto";

import type { RestoredRow } from "../../shared/rowWrite.js";

import { isPlainObject } from "../../shared/plainObject.js";

export type RemovedRowOfAField = RestoredRow & { field: string };

const KEY_LABEL = "visual-editing:removed-row";

const SEPARATOR = ".";

const signatureOf = (payload: string, secret: string): Buffer =>
  createHmac("sha256", createHmac("sha256", secret).update(KEY_LABEL).digest())
    .update(payload)
    .digest();

export const signRemovedRow = (removed: RemovedRowOfAField, secret: string): string => {
  const payload = Buffer.from(JSON.stringify(removed)).toString("base64url");
  return `${payload}${SEPARATOR}${signatureOf(payload, secret).toString("base64url")}`;
};

const parse = (payload: string): unknown => {
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
};

export const readRemovedRow = (token: string, secret: string): RemovedRowOfAField | null => {
  const [payload, signature, ...rest] = token.split(SEPARATOR);
  if (!payload || !signature || rest.length > 0) return null;
  const expected = signatureOf(payload, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const removed = parse(payload);
  if (!isPlainObject(removed) || !isPlainObject(removed.row)) return null;
  const { after, field, row } = removed;
  if (typeof field !== "string" || (after !== null && typeof after !== "string")) return null;
  return { after, field, row };
};
