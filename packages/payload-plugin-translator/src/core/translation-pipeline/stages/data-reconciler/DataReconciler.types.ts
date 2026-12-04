import type {
  IdPath,
  LeafAddress,
  PathSegment,
} from "../../../domain/content-projection/idPath.js";
import type { ListAnswers, UnlinkedListsAnswer } from "../../../domain/row-pairing/index.js";

export type RowOrigin =
  | { kind: "shared"; sourceId: unknown }
  | { kind: "paired"; targetId: unknown; sourceId: unknown }
  | { kind: "inserted"; sourceId: unknown };

export type ListEntry = { kind: "walked" } | { kind: "kept"; value: unknown; origin: unknown };

export type ReconcileCursor = {
  source: Record<string, unknown>;
  target: Record<string, unknown>;
  sharedRow: boolean;
  path: readonly PathSegment[];
  insideInsertedRow: boolean;
  row: RowOrigin | null;
  entriesByListField: Map<string, ListEntry[]>;
};

export type ReconcileMode = "update" | "rebuild";

export type ReconcileRun = {
  selection: readonly LeafAddress[] | "all";
  mode: ReconcileMode;
  unlinkedLists: UnlinkedListsAnswer;
  answers: ListAnswers;
};

export type UnlinkedList = {
  address: IdPath;
  sourceRows: number;
  targetRows: number;
};

export type Reconciled = {
  data: Record<string, unknown>;
  origin: Record<string, unknown>;
  insertedRows: IdPath[];
  unlinkedLists: UnlinkedList[];
  replacedLists: IdPath[];
};
