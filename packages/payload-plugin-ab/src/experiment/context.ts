import type { Caller, System } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, GlobalSlug, PayloadRequest } from "payload";

import { AB_CASCADE_CONTEXT_KEY, AB_EXPERIMENTS_SLUG } from "../constants";
import type { AbTestingPluginConfig, CollectionABConfig } from "../types/config";

export type AbSystem = System<CollectionSlug | GlobalSlug>;

export interface HookTools {
  caller: Caller;
  system: (reason: string) => AbSystem;
}

export type WithTools<H extends (args: never) => unknown> = Parameters<H>[0] & HookTools;

export interface ExperimentContext {
  req: PayloadRequest;
  system: (reason: string) => AbSystem;
  collection: CollectionSlug;
  abConfig: CollectionABConfig;
  options: AbTestingPluginConfig;
}

// Payload types `draft: true` only for collections whose generated type has `_status`; a plugin's collections are untyped.
export const LATEST_DRAFT = { draft: true } as unknown as { draft?: false };

export const experimentsSlugOf = (options: AbTestingPluginConfig) =>
  (options.experimentsCollectionSlug ?? AB_EXPERIMENTS_SLUG) as CollectionSlug;

export const inCascade = async <T>(req: PayloadRequest, run: () => Promise<T>): Promise<T> => {
  req.context[AB_CASCADE_CONTEXT_KEY] = true;
  try {
    return await run();
  } finally {
    req.context[AB_CASCADE_CONTEXT_KEY] = undefined;
  }
};
