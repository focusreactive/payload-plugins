import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import { APIError, type CollectionAfterOperationHook } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext, isInCascade } from "../experiment/context";
import { syncExperiment } from "../experiment/syncExperiment";
import { separateSlugs } from "../inheritance/separateSlugs";
import { syncInheritedFields } from "../inheritance/syncInheritedFields";
import { applyVariantPercentage } from "../utils/applyVariantPercentage";
import { type DocumentId, pendingEntries, previousParents } from "../utils/requestNotes";
import { resolveId } from "../utils/resolveId";
import { isInTransaction, runEach } from "../utils/runEach";

type Args = HookArgs<CollectionAfterOperationHook>;

interface BulkResult {
  docs: { id: DocumentId }[];
  errors: { id: DocumentId; isPublic: boolean; message: string }[];
}

const SINGLE_SAVES: ReadonlySet<string> = new Set(["create", "updateByID", "restoreVersion"]);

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
    const previousIds = previousParents.take(req, collection, id) ?? [];
    const leaveTests = previousIds
      .filter((previousId) => previousId !== parentId)
      .map((previousId) => () => syncExperiment(ctx, previousId));

    if (parentId) {
      await runEach(req, [
        ...leaveTests,
        () => separateSlugs(ctx, parentId, id),
        () => syncInheritedFields({ ...ctx, caller }, parentId, id),
        () => syncExperiment(ctx, parentId),
      ]);
      return;
    }

    const writer = system("apply the traffic split the caller saved on the original page");
    const entries = pendingEntries.take(req, collection, id) ?? [];
    await runEach(req, [
      ...leaveTests,
      ...entries.map(
        (entry) => () =>
          applyVariantPercentage({
            collectionSlug: collection,
            entry,
            isPublish: saved._status !== "draft",
            system: writer,
            context: cascadeContext(ctx, [id, entry.variantId]),
          })
      ),
      () => syncInheritedFields({ ...ctx, caller }, id),
      () => syncExperiment(ctx, id),
    ]);
  };

  const afterBulkSave = async (args: Args, result: BulkResult): Promise<BulkResult> => {
    const { req } = args;
    const isAtomic = await isInTransaction(req);
    const errors = [...result.errors];
    // A page whose own hook failed after the write is reported as an error, but its new values are stored.
    for (const { id } of [...result.docs, ...result.errors]) {
      if (isInCascade(req, collection, id)) continue;
      // The same error stands for a page that was refused before the write, and its split must not go live.
      if (result.errors.some((refused) => refused.id === id)) {
        pendingEntries.take(req, collection, id);
      }
      try {
        await afterSave(args, id);
      } catch (error) {
        if (isAtomic) throw error;
        const isPublic = error instanceof APIError && error.isPublic;
        if (!errors.some((reported) => reported.id === id)) {
          errors.push({ id, isPublic, message: (error as Error).message });
        }
      }
    }
    const failed = new Set(errors.map(({ id }) => id));
    return { ...result, docs: result.docs.filter(({ id }) => !failed.has(id)), errors };
  };

  return async (args: Args): Promise<Args["result"]> => {
    const { operation, req, result } = args;
    if (operation === "update") {
      return (await afterBulkSave(args, result as BulkResult)) as Args["result"];
    }
    if (SINGLE_SAVES.has(operation)) {
      const { id } = result as { id: DocumentId };
      if (!isInCascade(req, collection, id)) await afterSave(args, id);
    }
    return result;
  };
}
