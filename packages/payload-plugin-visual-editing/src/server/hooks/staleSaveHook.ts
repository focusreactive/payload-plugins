import type { CollectionBeforeChangeHook, GlobalBeforeChangeHook, PayloadRequest } from "payload";

import { APIError } from "payload";

import { isPlainObject } from "../../shared/plainObject.js";

export const STALE_SAVE_STATUS = 409;

export const STALE_SAVE_MESSAGE =
  "This document was changed in another window. Reload the page to see those changes: what you changed here was not saved.";

const timeOf = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

const formBaseOf = (req: PayloadRequest): number | null =>
  req.payloadAPI === "REST" && isPlainObject(req.data) ? timeOf(req.data.updatedAt) : null;

export const createStaleSaveHook = (): CollectionBeforeChangeHook & GlobalBeforeChangeHook =>
  (({ data, originalDoc, req }: { data: unknown; originalDoc?: unknown; req: PayloadRequest }) => {
    const savedFrom = formBaseOf(req);
    const stored = isPlainObject(originalDoc) ? timeOf(originalDoc.updatedAt) : null;
    if (savedFrom !== null && stored !== null && savedFrom < stored) {
      throw new APIError(STALE_SAVE_MESSAGE, STALE_SAVE_STATUS, null, true);
    }
    return data;
  }) as CollectionBeforeChangeHook & GlobalBeforeChangeHook;
