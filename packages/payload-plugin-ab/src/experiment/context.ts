import type { HookTools, System } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, GlobalSlug, PayloadRequest } from "payload";

import {
  AB_CASCADE_CONTEXT_KEY,
  AB_EXPERIMENTS_SLUG,
  RESTORING_VERSION_CONTEXT_KEY,
  WORKFLOW_BYPASS_CONTEXT_KEY,
} from "../constants";
import type { AbTestingPluginConfig, CollectionABConfig } from "../types/config";

export type AbSystem = System<CollectionSlug | GlobalSlug>;

export interface ExperimentContext {
  req: PayloadRequest;
  system: HookTools["system"];
  collection: CollectionSlug;
  abConfig: CollectionABConfig;
  options: AbTestingPluginConfig;
}

export const experimentsSlugOf = (options: AbTestingPluginConfig) =>
  (options.experimentsCollectionSlug ?? AB_EXPERIMENTS_SLUG) as CollectionSlug;

const documentKey = (collection: string, id: unknown) => `${collection}:${String(id)}`;

const cascadeOf = (req: PayloadRequest) =>
  (req.context?.[AB_CASCADE_CONTEXT_KEY] as readonly string[] | undefined) ?? [];

/** The context of a write the plugin makes for other documents: its hooks skip the listed ones, whose save it already handles. */
export const cascadeContext = (
  { req, collection }: Pick<ExperimentContext, "req" | "collection">,
  ids: readonly unknown[]
) => ({
  [AB_CASCADE_CONTEXT_KEY]: [...cascadeOf(req), ...ids.map((id) => documentKey(collection, id))],
  // Payload leaves this set after a restore, and a nested partial update would then clear every omitted field.
  [RESTORING_VERSION_CONTEXT_KEY]: false,
});

/** Like `cascadeContext`, for a value that was approved on the original page: a workflow that asks for an approval before publishing does not ask for the same value again on each variant. */
export const inheritedWriteContext = (
  ctx: Pick<ExperimentContext, "req" | "collection">,
  { parentId, variantId }: { parentId: unknown; variantId: unknown }
) => ({
  ...cascadeContext(ctx, [parentId, variantId]),
  // Only this variant: a hook of the project can save other documents on the same request.
  [WORKFLOW_BYPASS_CONTEXT_KEY]: [documentKey(ctx.collection, variantId)],
});

export const isInCascade = (req: PayloadRequest, collection: string, id: unknown) =>
  cascadeOf(req).includes(documentKey(collection, id));
