import type { VeRowOperation, VeRowOptions } from "../../shared/protocol.js";

export type RowAvailability = {
  up: boolean;
  down: boolean;
  duplicate: boolean;
  remove: boolean;
};

export const NO_ROW_ACTIONS: RowAvailability = {
  down: false,
  duplicate: false,
  remove: false,
  up: false,
};

const ROW_IS_GONE = -1;

export const availabilityOf = (
  options: VeRowOptions | null | undefined,
  rowId: string
): RowAvailability => {
  if (!options?.canUpdate || options.readOnly) return NO_ROW_ACTIONS;
  const { isSortable, maxRows, minRows, rowIds } = options;
  const position = rowIds.indexOf(rowId);
  if (position === ROW_IS_GONE) return NO_ROW_ACTIONS;
  return {
    down: isSortable && position < rowIds.length - 1,
    duplicate: maxRows === null || rowIds.length < maxRows,
    remove: rowIds.length > minRows,
    up: isSortable && position > 0,
  };
};

export const canAct = ({ down, duplicate, remove, up }: RowAvailability): boolean =>
  up || down || duplicate || remove;

const isAvailable = (operation: VeRowOperation, available: RowAvailability): boolean => {
  if (operation.type === "move") return operation.by === 1 ? available.down : available.up;
  if (operation.type === "duplicate") return available.duplicate;
  return operation.type === "remove" && available.remove;
};

const AWAITED_COPY = "copy awaited of ";

export const optionsAfter = (
  options: VeRowOptions | null | undefined,
  operation: VeRowOperation
): VeRowOptions | null => {
  if (!options || !("rowId" in operation)) return null;
  if (!isAvailable(operation, availabilityOf(options, operation.rowId))) return null;
  const rowIds = [...options.rowIds];
  const position = rowIds.indexOf(operation.rowId);
  if (operation.type === "move") {
    rowIds.splice(position, 1);
    rowIds.splice(position + operation.by, 0, operation.rowId);
  } else if (operation.type === "duplicate") {
    rowIds.splice(position + 1, 0, `${AWAITED_COPY}${operation.rowId} ${rowIds.length}`);
  } else {
    rowIds.splice(position, 1);
  }
  return { ...options, rowIds };
};
