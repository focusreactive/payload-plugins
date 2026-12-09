import { GuardError } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { z } from "zod";

import type { SignedInRequest } from "../server/fieldEdit/draftField.js";
import type { VeDocument } from "../shared/protocol.js";

export const MAX_SLUG = 100;
export const MAX_ID = 64;
export const MAX_PATH = 500;
export const MAX_LOCALE = 20;
export const MAX_ROWS = 1000;

export const documentShape = {
  kind: z.enum(["collection", "global"]),
  collectionSlug: z.string().max(MAX_SLUG),
  docId: z.union([z.string().max(MAX_ID), z.number().int()]).optional(),
};

export const localeShape = { locale: z.string().max(MAX_LOCALE).optional() };

export const fieldsOf = (raw: unknown) =>
  (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

export const textOf = (value: unknown, name: string, max: number): string => {
  if (typeof value !== "string" || value.length === 0 || value.length > max) {
    throw new GuardError(400, `${name} must be a text of 1 to ${max} characters`);
  }
  return value;
};

export const optionalTextOf = (value: unknown, name: string, max: number) =>
  value === undefined ? undefined : textOf(value, name, max);

export const readDocument = (raw: unknown): VeDocument & { locale?: string } => {
  const { kind, collectionSlug, docId, locale } = fieldsOf(raw);
  if (kind !== "collection" && kind !== "global") {
    throw new GuardError(400, 'kind must be "collection" or "global"');
  }
  const slug = textOf(collectionSlug, "collectionSlug", MAX_SLUG);
  const id = typeof docId === "number" && Number.isSafeInteger(docId) ? String(docId) : docId;
  if (kind === "collection" && id === undefined) {
    throw new GuardError(400, "docId is required for a collection");
  }
  const readId = optionalTextOf(id, "docId", MAX_ID);
  const readLocale = optionalTextOf(locale, "locale", MAX_LOCALE);
  return {
    kind,
    collectionSlug: slug,
    ...(readId !== undefined && { docId: readId }),
    ...(readLocale !== undefined && { locale: readLocale }),
  };
};

export const signedIn = (req: PayloadRequest): SignedInRequest => {
  if (!req.user) {
    throw new GuardError(401, "Sign in first");
  }
  return req as SignedInRequest;
};
