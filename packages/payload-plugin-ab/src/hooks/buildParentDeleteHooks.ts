import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterOperationHook, CollectionBeforeDeleteHook } from "payload";

import { type ExperimentContext, isInCascade } from "../experiment/context";
import { deletedPages, readBeforeDelete, removePage } from "../experiment/removePage";
import { type BulkResult, runForDocuments } from "../utils/bulkResult";
import type { DocumentId } from "../utils/requestNotes";

type Args = HookArgs<CollectionAfterOperationHook>;

export function buildParentBeforeDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ id, req, system }: HookArgs<CollectionBeforeDeleteHook>) => {
    if (isInCascade(req, context.collection, id)) return;
    const page = await readBeforeDelete({ ...context, req, system }, id);
    deletedPages.save(req, context.collection, id, page);
  };
}

// An operation hook, not `afterDelete`: a bulk delete removes its documents at the same time, and a page and its variant can both be among them.
export function buildAfterDeleteHook(context: Omit<ExperimentContext, "req" | "system">) {
  return async ({ operation, req, result, system }: Args): Promise<Args["result"]> => {
    const remove = async (id: DocumentId) => {
      const page = deletedPages.take(req, context.collection, id);
      if (page) await removePage({ ...context, req, system }, page);
    };
    if (operation === "deleteByID") {
      await remove((result as { id: DocumentId }).id);
    }
    if (operation !== "delete") return result;
    const bulk = result as BulkResult;
    return (await runForDocuments(
      req,
      bulk,
      [...bulk.docs, ...bulk.errors].map(({ id }) => ({ id, run: () => remove(id) }))
    )) as Args["result"];
  };
}
