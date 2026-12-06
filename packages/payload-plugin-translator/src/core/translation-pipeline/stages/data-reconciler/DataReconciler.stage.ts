import type { PipelineContext, PipelineStage } from "../../types/index.js";
import { DataReconciler } from "./DataReconciler.js";
import type { Reconciled } from "./DataReconciler.types.js";

/**
 * Builds the document the run writes, and widens the selection to every leaf of a row it inserts,
 * of a list it replaces, and of the whole document under a rebuild.
 */
export class DataReconcilerStage implements PipelineStage {
  execute(ctx: PipelineContext): PipelineContext {
    const reconciler = new DataReconciler(ctx.schema);
    const reconcile = (rebuild: boolean): Reconciled => {
      return reconciler.reconcileRun(ctx.sourceData, ctx.targetData, {
        selection: ctx.selection,
        mode: rebuild ? "rebuild" : "update",
        unlinkedLists: ctx.lists.unlinkedLists,
        answers: ctx.lists.answers,
      });
    };

    const update = reconcile(ctx.lists.rebuild);
    const unlinkedAskForRebuild =
      ctx.lists.unlinkedLists === "rebuild" && update.unlinkedLists.length > 0;
    const rebuild = ctx.lists.rebuild || unlinkedAskForRebuild;
    const reconciled = rebuild && !ctx.lists.rebuild ? reconcile(true) : update;

    return {
      ...ctx,
      reconciled: { data: reconciled.data, origin: reconciled.origin },
      widened: {
        everything: rebuild,
        subtrees: [...reconciled.insertedRows, ...reconciled.replacedLists],
      },
    };
  }
}
