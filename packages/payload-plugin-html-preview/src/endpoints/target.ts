import { type Caller, type Guard, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";

import { MAX_ID_LENGTH } from "../lib/constants.js";
import type { HtmlPreviewCapability } from "../types.js";

export type Target = { collection: CollectionSlug; id: string };

export const readId = (id: unknown): string => {
  const value = typeof id === "number" ? String(id) : id;
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_ID_LENGTH) {
    throw new GuardError(400, "Invalid document id");
  }
  return value;
};

// A document the caller cannot read answers like a missing one.
export const readableTarget = async (caller: Caller, target: Target): Promise<Target> => {
  await caller.findByID({ collection: target.collection, id: target.id, depth: 0, draft: true });
  return target;
};

export const readTarget =
  (guard: Guard<HtmlPreviewCapability>) =>
  (raw: unknown): Target => {
    const { collection, id } = (raw ?? {}) as Record<string, unknown>;
    return { collection: guard.slug(collection) as CollectionSlug, id: readId(id) };
  };
