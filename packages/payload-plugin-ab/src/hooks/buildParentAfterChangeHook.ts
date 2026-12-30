import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext, isInCascade } from "../experiment/context";
import { syncExperiment } from "../experiment/syncExperiment";
import { syncInheritedFields } from "../inheritance/syncInheritedFields";
import { applyVariantPercentage } from "../utils/applyVariantPercentage";
import { pendingEntries } from "../utils/pendingEntries";
import { resolveId } from "../utils/resolveId";

type Args = HookArgs<CollectionAfterChangeHook>;

export function buildParentAfterChangeHook(context: Omit<ExperimentContext, "req" | "system">) {
  const { collection } = context;

  return async ({ doc: { id }, previousDoc, req, caller, system }: Args) => {
    if (isInCascade(req, collection, id)) return;
    const ctx: ExperimentContext = { ...context, req, system };

    // The hook's own `doc` is the response, which leaves out what the request did not select or may not read.
    const saved = (await system("read whose variant a saved page is").findByIDOrNull({
      collection,
      id,
      depth: 0,
      draft: hasDraftsEnabled(req.payload.collections[collection]?.config ?? {}),
      trash: true,
    })) as Record<string, unknown> | null;
    if (!saved) return;

    const parentId = resolveId(saved[AB_VARIANT_OF_FIELD]);
    const previousParentId = resolveId(previousDoc?.[AB_VARIANT_OF_FIELD]);
    if (previousParentId && previousParentId !== parentId) {
      await syncExperiment(ctx, previousParentId);
    }

    if (parentId) {
      await syncInheritedFields({ ...ctx, caller }, parentId, id);
      await syncExperiment(ctx, parentId);
      return;
    }

    const writer = system("apply the traffic split the caller saved on the original page");
    for (const entry of pendingEntries.take(req, collection, id)) {
      await applyVariantPercentage({
        collectionSlug: collection,
        entry,
        isPublish: saved._status !== "draft",
        system: writer,
        context: cascadeContext(ctx, [id, entry.variantId]),
      });
    }

    await syncInheritedFields({ ...ctx, caller }, id);
    await syncExperiment(ctx, id);
  };
}
