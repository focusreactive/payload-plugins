import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterChangeHook } from "payload";

import { AB_CASCADE_CONTEXT_KEY, AB_PENDING_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import { type ExperimentContext, inCascade } from "../experiment/context";
import { syncExperiment } from "../experiment/syncExperiment";
import { syncInheritedFields } from "../inheritance/syncInheritedFields";
import { applyVariantPercentage } from "../utils/applyVariantPercentage";
import type { VariantPercentageEntry } from "../utils/buildPercentagePlan";
import { resolveId } from "../utils/resolveId";

type Args = HookArgs<CollectionAfterChangeHook>;

export function buildParentAfterChangeHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ doc, previousDoc, req, caller, system }: Args) => {
    if (req.context?.[AB_CASCADE_CONTEXT_KEY]) return;
    const ctx: ExperimentContext = { ...context, req, system };

    const parentId = resolveId(doc[AB_VARIANT_OF_FIELD]);
    const previousParentId = resolveId(previousDoc?.[AB_VARIANT_OF_FIELD]);
    if (previousParentId && previousParentId !== parentId) {
      await syncExperiment(ctx, previousParentId);
    }

    if (parentId) {
      await syncInheritedFields({ ...ctx, caller }, parentId, doc.id);
      await syncExperiment(ctx, parentId);
      return;
    }

    const entries = req.context?.[AB_PENDING_CONTEXT_KEY] as VariantPercentageEntry[] | undefined;
    if (req.context) Reflect.deleteProperty(req.context, AB_PENDING_CONTEXT_KEY);

    if (entries && entries.length > 0) {
      const writer = system("apply the traffic split the caller saved on the original page");
      await inCascade(req, async () => {
        for (const entry of entries) {
          await applyVariantPercentage({
            collectionSlug: context.collection,
            entry,
            isPublish: doc._status !== "draft",
            system: writer,
          });
        }
      });
    }

    await syncInheritedFields({ ...ctx, caller }, doc.id);
    await syncExperiment(ctx, doc.id);
  };
}
