import { type FieldLike, walkFields } from "../../../kernel/field-traversal/index.js";
import { asObject } from "../../../kernel/utils/asObject.js";
import type { ReconcileCursor, ReconcileRun, Reconciled } from "./DataReconciler.types.js";
import { ReconcileWalk } from "./ReconcileWalk.js";

const EVERYTHING: ReconcileRun = {
  selection: "all",
  mode: "update",
  unlinkedLists: "append",
  answers: {},
};

export class DataReconciler {
  private readonly schema: FieldLike[];

  constructor(schema: FieldLike[]) {
    this.schema = schema;
  }

  reconcileRun(
    sourceData: Record<string, unknown>,
    targetData: Record<string, unknown>,
    run: ReconcileRun
  ): Reconciled {
    const walk = new ReconcileWalk(run);
    const root: ReconcileCursor = {
      source: sourceData,
      target: targetData ?? {},
      sharedRow: true,
      path: [],
      insideInsertedRow: false,
      row: null,
      entriesByListField: new Map(),
    };
    const node = walkFields(this.schema, root, walk);
    return {
      data: asObject(node?.value),
      origin: asObject(node?.origin),
      insertedRows: walk.insertedRows,
      unlinkedLists: walk.unlinkedLists,
      replacedLists: walk.replacedLists,
    };
  }

  reconcile(
    sourceData: Record<string, unknown>,
    targetData: Record<string, unknown>
  ): Record<string, unknown> {
    return this.reconcileRun(sourceData, targetData, EVERYTHING).data;
  }
}
