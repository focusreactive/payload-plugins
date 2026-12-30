import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterDeleteHook, CollectionBeforeDeleteHook } from "payload";

import { AB_VARIANT_OF_FIELD } from "../constants";
import { type ExperimentContext, isInCascade } from "../experiment/context";
import {
  rememberPage,
  removeExperiment,
  syncExperiment,
  takeDeletedPage,
} from "../experiment/syncExperiment";
import { resolveId } from "../utils/resolveId";

export function buildParentBeforeDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ id, req, system }: HookArgs<CollectionBeforeDeleteHook>) => {
    if (isInCascade(req, context.collection, id)) return;
    await rememberPage({ ...context, req, system }, id);
  };
}

export function buildParentAfterDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ id, doc, req, system }: HookArgs<CollectionAfterDeleteHook>) => {
    if (isInCascade(req, context.collection, id)) return;
    const ctx: ExperimentContext = { ...context, req, system };
    const { page, variantIds } = takeDeletedPage(ctx, id);
    const deleted = page ?? doc;
    const parentId = resolveId(deleted[AB_VARIANT_OF_FIELD]);
    if (parentId) {
      await syncExperiment(ctx, parentId);
      return;
    }
    await removeExperiment(ctx, deleted, variantIds);
  };
}
