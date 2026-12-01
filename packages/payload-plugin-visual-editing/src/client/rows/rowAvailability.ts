import type { VeRowOptions } from "../../shared/protocol.js";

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
