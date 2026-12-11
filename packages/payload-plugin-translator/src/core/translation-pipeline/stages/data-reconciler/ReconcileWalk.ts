import { isUnlinkedList } from "../../../domain/row-pairing/index.js";
import type { IdPath } from "../../../domain/content-projection/idPath.js";
import { isEmpty } from "../../../kernel/utils/isEmpty.js";
import { asObject } from "../../../kernel/utils/asObject.js";
import { isObject } from "../../../kernel/utils/isObject.js";
import type {
  ArrayFieldLike,
  BlocksFieldLike,
  ChildCursor,
  FieldWalker,
} from "../../../kernel/field-traversal/index.js";
import type { ReconcileCursor, ReconcileRun, UnlinkedList } from "./DataReconciler.types.js";
import { ListPlan } from "./ListPlan.js";
import { listNode, objectNode, stampElement } from "./reconciledNode.js";
import type { ReconciledNode } from "./ReconciledNode.types.js";

type Node = ReconciledNode;

type Walker = FieldWalker<ReconcileCursor, Node>;

export class ReconcileWalk implements Walker {
  private readonly run: ReconcileRun;
  readonly insertedRows: IdPath[] = [];
  readonly unlinkedLists: UnlinkedList[] = [];
  readonly replacedLists: IdPath[] = [];

  constructor(run: ReconcileRun) {
    this.run = run;
  }

  private touches(address: IdPath): boolean {
    if (this.run.selection === "all") return true;
    const prefix = `${address}.`;
    return this.run.selection.some((leaf) => leaf.startsWith(prefix));
  }

  enterObject(
    field: Parameters<Walker["enterObject"]>[0],
    cursor: ReconcileCursor
  ): ReconcileCursor | "skip" {
    const sourceValue = cursor.source[field.name];
    if (!isObject(sourceValue)) return "skip";
    return {
      source: sourceValue,
      target: asObject(cursor.target[field.name]),
      sharedRow: cursor.sharedRow && !field.localized,
      path: [...cursor.path, { kind: "key", name: field.name }],
      insideInsertedRow: cursor.insideInsertedRow,
      row: null,
      entriesByListField: new Map(),
    };
  }

  enterList(
    field: ArrayFieldLike | BlocksFieldLike,
    cursor: ReconcileCursor
  ): ChildCursor<ReconcileCursor>[] | "skip" {
    const source = cursor.source[field.name];
    if (!Array.isArray(source)) return "skip";
    const list = new ListPlan(field, cursor, source);
    cursor.entriesByListField.set(field.name, list.entries);
    if (cursor.sharedRow && !field.localized) list.shared();
    else this.planPerLocale(list, cursor.insideInsertedRow);
    return list.children;
  }

  private answerFor(address: IdPath): "append" | "replace" | undefined {
    const own = this.run.answers[address];
    if (own !== undefined) return own;
    return this.run.unlinkedLists === "replace" ? "replace" : undefined;
  }

  private planPerLocale(list: ListPlan, insideInsertedRow: boolean): void {
    const { address } = list;
    const addable = list.source.filter((item) => list.isAddable(item)).length;
    const unlinked = addable > 0 && isUnlinkedList(list.target);
    const answer = unlinked ? this.answerFor(address) : undefined;

    if (this.run.mode === "rebuild") return list.mirror();
    if (answer === "replace") {
      this.replacedLists.push(address);
      return list.mirror();
    }

    if (unlinked && answer === undefined && this.touches(address))
      this.unlinkedLists.push({ address, sourceRows: addable, targetRows: list.target.length });
    const mayInsert = !unlinked || answer === "append" || this.run.unlinkedLists === "append";
    list.patch((item, index) => {
      if (!mayInsert || !list.isAddable(item)) return false;
      if (insideInsertedRow) return true;
      const rowAddress = list.rowAddress(item, index);
      if (!this.touches(rowAddress)) return false;
      this.insertedRows.push(rowAddress);
      return true;
    });
  }

  leaf(field: Parameters<Walker["leaf"]>[0], cursor: ReconcileCursor): Node | undefined {
    const sourceValue = cursor.source[field.name];
    if (sourceValue === undefined) return undefined;
    const targetValue = cursor.target[field.name];
    return { value: isEmpty(targetValue) ? sourceValue : targetValue, origin: sourceValue };
  }

  combine(
    container: Parameters<Walker["combine"]>[0],
    children: Parameters<Walker["combine"]>[1],
    cursor: ReconcileCursor
  ): Node {
    if (container.kind === "list") {
      return listNode(cursor.entriesByListField.get(String(container.key)) ?? [], children);
    }
    const node = objectNode(children);
    if (container.kind !== "element") return node;
    return stampElement(node, container.field.type === "blocks", cursor);
  }
}
