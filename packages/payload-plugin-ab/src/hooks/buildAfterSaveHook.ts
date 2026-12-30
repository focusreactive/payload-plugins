import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterOperationHook } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext, isInCascade } from "../experiment/context";
import { syncExperiment } from "../experiment/syncExperiment";
import { syncInheritedFields } from "../inheritance/syncInheritedFields";
import { applyVariantPercentage } from "../utils/applyVariantPercentage";
import { type DocumentId, pendingEntries, previousParents } from "../utils/requestNotes";
import { resolveId } from "../utils/resolveId";

type Args = HookArgs<CollectionAfterOperationHook>;

const savedIds = ({ operation, result }: Args): DocumentId[] => {
  if (operation === "update") return result.docs.map(({ id }) => id);
  return operation === "create" || operation === "updateByID" || operation === "restoreVersion"
    ? [(result as { id: DocumentId }).id]
    : [];
};

// An operation hook, not `afterChange`: a bulk update writes its documents at the same time in one transaction, and a page and its variant can both be among them.
export function buildAfterSaveHook(context: Omit<ExperimentContext, "req" | "system">) {
  const { collection } = context;

  const afterSave = async ({ req, caller, system }: Args, id: DocumentId) => {
    const ctx: ExperimentContext = { ...context, req, system };
    // Read again, because the result leaves out what the request did not select or may not read.
    const saved = (await system("read whose variant a saved page is").findByIDOrNull({
      collection,
      id,
      depth: 0,
      draft: hasDraftsEnabled(req.payload.collections[collection]?.config ?? {}),
      trash: true,
    })) as Record<string, unknown> | null;
    if (!saved) return;

    const parentId = resolveId(saved[AB_VARIANT_OF_FIELD]);
    for (const previousId of previousParents.take(req, collection, id) ?? []) {
      if (previousId !== parentId) await syncExperiment(ctx, previousId);
    }

    if (parentId) {
      await syncInheritedFields({ ...ctx, caller }, parentId, id);
      await syncExperiment(ctx, parentId);
      return;
    }

    const writer = system("apply the traffic split the caller saved on the original page");
    for (const entry of pendingEntries.take(req, collection, id) ?? []) {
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

  return async (args: Args): Promise<Args["result"]> => {
    for (const id of savedIds(args)) {
      if (!isInCascade(args.req, collection, id)) await afterSave(args, id);
    }
    return args.result;
  };
}
