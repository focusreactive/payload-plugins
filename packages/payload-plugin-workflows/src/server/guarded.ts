import type { System } from "@focus-reactive/payload-plugin-guard";
import { isValidID, type CollectionSlug, type Payload, type PayloadRequest } from "payload";

import { EVENTS_SLUG, RUNS_SLUG } from "../constants.js";
import type { WorkflowsSettings } from "../plugin.js";

export const RUNS = RUNS_SLUG as CollectionSlug;
export const EVENTS = EVENTS_SLUG as CollectionSlug;

export const settingsOf = (payload: Payload): WorkflowsSettings => {
  const settings = payload.config.custom?.workflows as WorkflowsSettings | undefined;
  if (!settings) {
    throw new Error("payload-plugin-workflows: workflowsPlugin() is not installed in this config.");
  }
  return settings;
};

export const systemOf = (req: PayloadRequest, reason: string): System<CollectionSlug> => {
  const settings = req.payload.config.custom?.workflows as WorkflowsSettings | undefined;
  if (!settings) {
    throw new Error("[workflows] the plugin is not installed in this config");
  }
  return settings.system(req, reason);
};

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
