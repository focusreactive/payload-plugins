import type { CollectionAfterDeleteHook, CollectionBeforeDeleteHook } from "payload";

import { AB_CASCADE_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import type { ExperimentContext, WithTools } from "../experiment/context";
import { rememberVariants, removeExperiment, syncExperiment } from "../experiment/syncExperiment";
import { resolveId } from "../utils/resolveId";

type Args = WithTools<CollectionAfterDeleteHook>;

export function buildParentBeforeDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ id, req, system }: WithTools<CollectionBeforeDeleteHook>) => {
    if (req.context?.[AB_CASCADE_CONTEXT_KEY]) return;
    await rememberVariants({ ...context, req, system }, id);
  };
}

export function buildParentAfterDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ doc, req, system }: Args) => {
    if (req.context?.[AB_CASCADE_CONTEXT_KEY]) return;
    const ctx: ExperimentContext = { ...context, req, system };
    const parentId = resolveId(doc[AB_VARIANT_OF_FIELD]);
    if (parentId) {
      await syncExperiment(ctx, parentId);
      return;
    }
    await removeExperiment(ctx, doc);
  };
}
