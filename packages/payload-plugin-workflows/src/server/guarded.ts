import { system, type System } from "@focus-reactive/payload-plugin-guard";
import { isValidID, type CollectionSlug, type PayloadRequest } from "payload";

import { EVENTS_SLUG, RUNS_SLUG } from "../constants.js";
import type { WorkflowsSettings } from "../plugin.js";

/** The plugin's own collections, as the Local API types them. */
export const RUNS = RUNS_SLUG as CollectionSlug;
export const EVENTS = EVENTS_SLUG as CollectionSlug;

const subjectSlugs = (req: PayloadRequest): CollectionSlug[] => {
  const settings = req.payload.config.custom?.workflows as WorkflowsSettings | undefined;
  return [...new Set(settings?.workflows.flatMap((def) => def.collections))];
};

/** The system's Local API, limited to the runs, their events and the documents workflows run on. */
export const systemOf = (req: PayloadRequest, reason: string): System<CollectionSlug> =>
  system(req, reason, [RUNS, EVENTS, ...subjectSlugs(req)]);

/** Whether `id` can be an id of the collection's documents, so a query on it cannot fail. */
export const isStoredID = (
  req: PayloadRequest,
  collection: string,
  id: string | number
): boolean => {
  const type =
    req.payload.collections[collection as CollectionSlug]?.customIDType ??
    req.payload.config.db.defaultIDType;
  return isValidID(type === "number" ? Number(id) : id, type);
};
