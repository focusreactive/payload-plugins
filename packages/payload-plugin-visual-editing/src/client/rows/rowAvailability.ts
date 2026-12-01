import type { VeRowOperation, VeRowOptions } from "../../shared/protocol.js";

export type RowAvailability = {
  add: boolean;
  up: boolean;
  down: boolean;
  duplicate: boolean;
  remove: boolean;
};

export const NO_ROW_ACTIONS: RowAvailability = {
  add: false,
  down: false,
  duplicate: false,
  remove: false,
  up: false,
};

const ROW_IS_GONE = -1;

const isFull = ({ maxRows, rowIds }: VeRowOptions): boolean =>
  maxRows !== null && rowIds.length >= maxRows;

export const takesNewRow = (options: VeRowOptions | null | undefined): boolean => {
  if (!options?.addsRows || !options.canUpdate || options.readOnly || isFull(options)) return false;
  return options.kind === "array" || options.blocks.length > 0;
};

export const availabilityOf = (
  options: VeRowOptions | null | undefined,
  rowId: string
): RowAvailability => {
  if (!options?.canUpdate || options.readOnly) return NO_ROW_ACTIONS;
  const { isSortable, maxRows, minRows, rowIds } = options;
  const position = rowIds.indexOf(rowId);
  if (position === ROW_IS_GONE) return NO_ROW_ACTIONS;
  return {
    add: takesNewRow(options),
    down: isSortable && position < rowIds.length - 1,
    duplicate: maxRows === null || rowIds.length < maxRows,
    remove: rowIds.length > minRows,
    up: isSortable && position > 0,
  };
};

export const canAct = ({ add, down, duplicate, remove, up }: RowAvailability): boolean =>
  add || up || down || duplicate || remove;

const isAvailable = (operation: VeRowOperation, available: RowAvailability): boolean => {
  if (operation.type === "move") return operation.by === 1 ? available.down : available.up;
  if (operation.type === "duplicate") return available.duplicate;
  return operation.type === "remove" && available.remove;
};

const AWAITED_ROW = "row awaited beside ";

const withAwaitedRow = (options: VeRowOptions, position: number): VeRowOptions => {
  const rowIds = [...options.rowIds];
  rowIds.splice(position, 0, `${AWAITED_ROW}${position} of ${rowIds.length}`);
  return { ...options, rowIds };
};

const optionsAfterAdding = (
  options: VeRowOptions,
  { beside, side }: Extract<VeRowOperation, { type: "add" }>
): VeRowOptions | null => {
  if (!takesNewRow(options)) return null;
  const besideAt = beside === null ? ROW_IS_GONE : options.rowIds.indexOf(beside);
  if (beside !== null && besideAt === ROW_IS_GONE) return null;
  if (beside === null && options.rowIds.length > 0) return null;
  return withAwaitedRow(options, side === "after" ? besideAt + 1 : Math.max(besideAt, 0));
};

export const optionsAfter = (
  options: VeRowOptions | null | undefined,
  operation: VeRowOperation
): VeRowOptions | null => {
  if (!options) return null;
  if (operation.type === "add") return optionsAfterAdding(options, operation);
  if (!("rowId" in operation)) return null;
  if (!isAvailable(operation, availabilityOf(options, operation.rowId))) return null;
  const position = options.rowIds.indexOf(operation.rowId);
  if (operation.type === "duplicate") return withAwaitedRow(options, position + 1);
  const rowIds = [...options.rowIds];
  rowIds.splice(position, 1);
  if (operation.type === "move") rowIds.splice(position + operation.by, 0, operation.rowId);
  return { ...options, rowIds };
};
