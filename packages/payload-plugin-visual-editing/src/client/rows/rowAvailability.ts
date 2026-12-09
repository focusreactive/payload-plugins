import type { VeRowOperation, VeRowOptions } from "../../shared/protocol.js";

export type RowAvailability = {
  add: boolean;
  up: boolean;
  down: boolean;
  duplicate: boolean;
  remove: boolean;
  visibility: RowVisibilityChange | null;
};

export type RowVisibilityChange = "hide" | "show";

export const NO_ROW_ACTIONS: RowAvailability = {
  add: false,
  down: false,
  duplicate: false,
  remove: false,
  up: false,
  visibility: null,
};

const ROW_IS_GONE = -1;

const isFull = ({ maxRows, rowIds }: VeRowOptions): boolean =>
  Boolean(maxRows) && rowIds.length >= (maxRows ?? 0);

export const takesNewRow = (options: VeRowOptions | null | undefined): boolean => {
  if (!options?.addsRows || !options.canUpdate || options.readOnly || isFull(options)) return false;
  return options.kind === "array" || options.blocks.length > 0;
};

const visibilityChangeOf = (
  { hidableRowIds, hiddenRowIds }: VeRowOptions,
  rowId: string
): RowVisibilityChange | null => {
  if (!hidableRowIds.includes(rowId)) return null;
  return hiddenRowIds.includes(rowId) ? "show" : "hide";
};

export const isHiddenIn = (options: VeRowOptions | null | undefined, rowId: string): boolean =>
  Boolean(options?.hiddenRowIds.includes(rowId));

export const availabilityOf = (
  options: VeRowOptions | null | undefined,
  rowId: string
): RowAvailability => {
  if (!options?.canUpdate || options.readOnly) return NO_ROW_ACTIONS;
  const { isSortable, minRows, rowIds } = options;
  const position = rowIds.indexOf(rowId);
  if (position === ROW_IS_GONE) return NO_ROW_ACTIONS;
  return {
    add: takesNewRow(options),
    down: isSortable && position < rowIds.length - 1,
    duplicate: !isFull(options),
    remove: rowIds.length > minRows,
    up: isSortable && position > 0,
    visibility: visibilityChangeOf(options, rowId),
  };
};

export const canAct = ({
  add,
  down,
  duplicate,
  remove,
  up,
  visibility,
}: RowAvailability): boolean => add || up || down || duplicate || remove || visibility !== null;

const isAvailable = (operation: VeRowOperation, available: RowAvailability): boolean => {
  if (operation.type === "move") return operation.by === 1 ? available.down : available.up;
  if (operation.type === "duplicate") return available.duplicate;
  if (operation.type === "setVisibility") {
    return available.visibility === (operation.hidden ? "hide" : "show");
  }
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
  if (operation.type === "setVisibility") {
    const shown = options.hiddenRowIds.filter((rowId) => rowId !== operation.rowId);
    return { ...options, hiddenRowIds: operation.hidden ? [...shown, operation.rowId] : shown };
  }
  const rowIds = [...options.rowIds];
  rowIds.splice(position, 1);
  if (operation.type === "move") rowIds.splice(position + operation.by, 0, operation.rowId);
  const isLeft = (rowId: string): boolean => rowIds.includes(rowId);
  return {
    ...options,
    hidableRowIds: options.hidableRowIds.filter(isLeft),
    hiddenRowIds: options.hiddenRowIds.filter(isLeft),
    rowIds,
  };
};
