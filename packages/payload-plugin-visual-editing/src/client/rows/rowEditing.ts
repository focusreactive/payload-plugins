import type { VeRowOperation, VeRowOptions, VeRowSide } from "../../shared/protocol.js";
import type { FieldTracker } from "../overlay/fieldTracker.js";
import type { Measure, Point } from "../overlay/targetGeometry.js";
import type { RowAvailability } from "./rowAvailability.js";
import type { FieldOfRows, RowOperations, RowsDone } from "./rowOperations.js";
import type { PageRow, PageRows } from "./rowTargets.js";

import { rowAddressOf, rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { DATA_VE_EDITING_ATTR } from "../inlineEditing/textEditing.js";
import { isOfTheOverlay, liveMeasure, pointOf } from "../overlay/targetGeometry.js";
import { createBlockPicker } from "./blockPicker.js";
import { availabilityOf, canAct, optionsAfter, takesNewRow } from "./rowAvailability.js";
import { createRowTargets } from "./rowTargets.js";
import { createRowToolbar } from "./rowToolbar.js";

export type RowEditingDeps = {
  operations: RowOperations;
  showStatusAt(element: Element, keptClear: () => readonly DOMRect[]): void;
  placeStatus(): void;
};

export interface RowEditing {
  dispose(): void;
}

export const ROW_CLEAR_GRACE_MS = 250;

export const ROW_FOLLOWED_MS = 10_000;

type Followed = {
  address: string;
  until: number;
  root: HTMLElement | null;
  before: Element | null;
};

export const TOOLBAR_WAY_MARGIN_PX = 24;

const NO_ROW = -1;

export const BLOCKS_SOURCE = "blocks";

const BLOCKS_LABEL = "Blocks";

const TOOLBAR_KEY = "F10";

const EDITED_TEXT = `[${DATA_VE_EDITING_ATTR}]`;

const addressOf = (row: PageRow): string => rowAddressOf(row, row.rowId);

export function createRowEditing(
  main: HTMLElement,
  tracker: FieldTracker,
  { operations, placeStatus, showStatusAt }: RowEditingDeps,
  measure: Measure = liveMeasure
): RowEditing {
  const targets = createRowTargets(main, tracker);
  const optionsOfFields = new Map<string, VeRowOptions>();
  let chain: readonly PageRow[] = [];
  let level = 0;
  let waitingOperations = 0;
  let lastOperation: Promise<void> = Promise.resolve();
  let clearing: ReturnType<typeof setTimeout> | null = null;
  let followed: Followed | null = null;
  let focusedOnThePage: HTMLElement | null = null;
  let emptyRows: PageRows | null = null;
  const picker = createBlockPicker(document);

  const activeRow = (): PageRow | null => chain[Math.min(level, chain.length - 1)] ?? null;

  const isTextEdited = (): boolean => main.querySelector(EDITED_TEXT) !== null;

  const stopClearing = () => {
    if (clearing !== null) clearTimeout(clearing);
    clearing = null;
  };

  const toolbar = createRowToolbar(measure);

  let isToolbarShown = false;

  const hideToolbar = () => {
    isToolbarShown = false;
    toolbar.hide();
  };

  const clear = () => {
    stopClearing();
    chain = [];
    level = 0;
    emptyRows = null;
    hideToolbar();
  };

  const actionsOf = (row: PageRow): RowAvailability =>
    availabilityOf(optionsOfFields.get(rowsFieldAddressOf(row)), row.rowId);

  const levelOfTheParent = (): number =>
    chain.findIndex((row, rowsUp) => rowsUp > level && canAct(actionsOf(row)));

  const optionsOf = (field: FieldOfRows): VeRowOptions | undefined =>
    optionsOfFields.get(rowsFieldAddressOf(field));

  const showEmptyRows = (rows: PageRows) => {
    const options = optionsOf(rows);
    if (!options || options.rowIds.length > 0 || !takesNewRow(options)) {
      hideToolbar();
      return;
    }
    isToolbarShown = true;
    toolbar.showEmpty(rows.root);
  };

  const showActiveRow = () => {
    const row = activeRow();
    if (!row && emptyRows) {
      showEmptyRows(emptyRows);
      return;
    }
    const actions = row && actionsOf(row);
    const hasParent = levelOfTheParent() !== NO_ROW;
    if (!row || !actions || !(canAct(actions) || hasParent)) {
      hideToolbar();
      return;
    }
    isToolbarShown = true;
    toolbar.show(row.root, { ...actions, hasParent });
  };

  const askForOptionsOf = async (field: FieldOfRows, rowId?: string) => {
    const fieldAddress = rowsFieldAddressOf(field);
    const options = await operations.optionsOf(field, rowId);
    if (waitingOperations > 0) return;
    if (options) optionsOfFields.set(fieldAddress, options);
    else optionsOfFields.delete(fieldAddress);
    showActiveRow();
  };

  const askForOptions = () => {
    const asked = new Set<string>();
    for (const row of chain) {
      const fieldAddress = rowsFieldAddressOf(row);
      if (!asked.has(fieldAddress)) void askForOptionsOf(row, row.rowId);
      asked.add(fieldAddress);
    }
    if (chain.length === 0 && emptyRows) void askForOptionsOf(emptyRows);
  };

  const runInTurn = async (
    field: FieldOfRows,
    operation: VeRowOperation,
    earlier: Promise<void>
  ) => {
    await earlier;
    await operations.run(field, operation);
    waitingOperations -= 1;
    if (waitingOperations === 0) askForOptions();
  };

  const runOn = (target: PageRow | PageRows, operation: VeRowOperation) => {
    const expected = optionsAfter(optionsOf(target), operation);
    if (!expected) return;
    optionsOfFields.set(rowsFieldAddressOf(target), expected);
    waitingOperations += 1;
    showStatusAt(target.root, toolbar.taken);
    showActiveRow();
    lastOperation = runInTurn(target, operation, lastOperation);
  };

  const run = (operationOf: (row: PageRow) => VeRowOperation) => {
    const row = activeRow();
    if (row) runOn(row, operationOf(row));
  };

  const addBeside = (side: VeRowSide) => {
    const target = activeRow() ?? emptyRows;
    const options = target && optionsOf(target);
    if (!target || !options || !takesNewRow(options)) return;
    const beside = "rowId" in target ? target.rowId : null;
    const addRow = (blockType?: string) =>
      runOn(target, { beside, side, type: "add", ...(blockType !== undefined && { blockType }) });
    const [onlyBlock, ...otherBlocks] = options.blocks;
    if (options.kind === "array") addRow();
    else if (onlyBlock && otherBlocks.length === 0) addRow(onlyBlock.slug);
    else {
      picker.open(
        [
          {
            id: BLOCKS_SOURCE,
            items: options.blocks.map(({ slug, ...block }) => ({ ...block, id: slug })),
            label: BLOCKS_LABEL,
          },
        ],
        ({ item }) => addRow(item.id)
      );
    }
  };

  toolbar.onPlaced(placeStatus);

  toolbar.listen({
    add: addBeside,
    duplicate: () => run(({ rowId }) => ({ rowId, type: "duplicate" })),
    leave() {
      if (focusedOnThePage?.isConnected) focusedOnThePage.focus();
      else clear();
    },
    move: (by) => run(({ rowId }) => ({ by, rowId, type: "move" })),
    remove: () => run(({ rowId }) => ({ rowId, type: "remove" })),
    selectParent() {
      const parent = levelOfTheParent();
      if (parent === NO_ROW) return;
      level = parent;
      showActiveRow();
    },
  });

  const clearAfterGrace = () => {
    if (clearing !== null || (chain.length === 0 && !emptyRows)) return;
    clearing = setTimeout(clear, ROW_CLEAR_GRACE_MS);
  };

  const offeredRowsAt = (element: Element): PageRow[] =>
    targets.chainAt(element).filter((row) => operations.isOfferedFor(row));

  const addressesOf = (rows: readonly PageRow[]): string => rows.map(addressOf).join(",");

  const activate = (rows: readonly PageRow[], rowsUp = 0) => {
    stopClearing();
    const isSameChain = addressesOf(rows) === addressesOf(chain);
    emptyRows = null;
    chain = rows;
    level = rowsUp;
    showActiveRow();
    if (!isSameChain && waitingOperations === 0) askForOptions();
  };

  const switchAfterGrace = (rows: readonly PageRow[]) => {
    stopClearing();
    clearing = setTimeout(() => {
      clearing = null;
      followed = null;
      activate(rows);
    }, ROW_CLEAR_GRACE_MS);
  };

  const pointAtRowsAround = (element: Element) => {
    const around = targets.rowsAround(element);
    if (!around || !operations.isOfferedFor(around)) {
      clearAfterGrace();
      return;
    }
    stopClearing();
    const isShownAlready =
      chain.length === 0 &&
      emptyRows?.root === around.root &&
      rowsFieldAddressOf(emptyRows) === rowsFieldAddressOf(around);
    chain = [];
    level = 0;
    emptyRows = around;
    showActiveRow();
    if (!isShownAlready && waitingOperations === 0) askForOptions();
  };

  const point = (element: Element, at: Point | null = null) => {
    if (isTextEdited()) {
      clear();
      return;
    }
    const rows = offeredRowsAt(element);
    const [innermost] = rows;
    if (!innermost) {
      pointAtRowsAround(element);
      return;
    }
    const [pointed] = chain;
    const isSameRow = pointed !== undefined && addressOf(pointed) === addressOf(innermost);
    if (isSameRow) {
      activate(rows, level);
      return;
    }
    if (at && toolbar.isNear(at, TOOLBAR_WAY_MARGIN_PX)) {
      switchAfterGrace(rows);
      return;
    }
    followed = null;
    activate(rows);
  };

  const followThePointer = (event: Event) => {
    const { target } = event;
    if (toolbar.holds(target)) {
      stopClearing();
      return;
    }
    if (!(target instanceof Element)) return;
    toolbar.placeAgain();
    if (main.contains(target)) point(target, event instanceof MouseEvent ? pointOf(event) : null);
    else if (!isOfTheOverlay(target)) clearAfterGrace();
  };

  const followTheFocus = (event: FocusEvent) => {
    const { target } = event;
    if (toolbar.holds(target)) {
      stopClearing();
      return;
    }
    if (!(target instanceof HTMLElement) || !main.contains(target)) return;
    focusedOnThePage = target;
    point(target);
  };

  const levelOf = (rows: readonly PageRow[], address: string | undefined): number =>
    Math.max(
      0,
      rows.findIndex((row) => addressOf(row) === address)
    );

  const showFollowedRow = (): boolean => {
    const row = followed && Date.now() <= followed.until ? targets.rowAt(followed.address) : null;
    if (!row || !followed) return false;
    const isWhereItWas =
      row.root === followed.root && row.root.previousElementSibling === followed.before;
    if (isWhereItWas) return false;
    const rows = offeredRowsAt(row.root);
    activate(rows.slice(levelOf(rows, followed.address)));
    followed = null;
    row.root.scrollIntoView?.({ block: "nearest" });
    return true;
  };

  const keepActiveRow = () => {
    if (showFollowedRow()) return;
    if (emptyRows && !emptyRows.root.isConnected) clear();
    const shown = activeRow();
    const [pointed] = chain;
    if (!shown || !pointed) return;
    const kept = targets.rowAt(addressOf(pointed)) ?? targets.rowAt(addressOf(shown));
    if (!kept) {
      clear();
      return;
    }
    const rows = offeredRowsAt(kept.root);
    activate(rows, levelOf(rows, addressOf(shown)));
  };

  const followDoneRow = ({ field, rowId }: RowsDone) => {
    const address = rowId === null ? null : rowAddressOf(field, rowId);
    const root = address === null ? null : (targets.rowAt(address)?.root ?? null);
    followed =
      address === null
        ? null
        : {
            address,
            before: root?.previousElementSibling ?? null,
            root,
            until: Date.now() + ROW_FOLLOWED_MS,
          };
    if (waitingOperations === 0) askForOptions();
  };

  const focusTheToolbar = (event: KeyboardEvent) => {
    if (!event.altKey || event.key !== TOOLBAR_KEY || !isToolbarShown) return;
    event.preventDefault();
    toolbar.focus();
  };

  document.addEventListener("pointermove", followThePointer, true);
  document.addEventListener("focusin", followTheFocus, true);
  document.addEventListener("keydown", focusTheToolbar, true);
  const stopHearingChanges = targets.onChange(keepActiveRow);
  const stopHearingDone = operations.onDone(followDoneRow);

  return {
    dispose() {
      stopClearing();
      document.removeEventListener("pointermove", followThePointer, true);
      document.removeEventListener("focusin", followTheFocus, true);
      document.removeEventListener("keydown", focusTheToolbar, true);
      stopHearingChanges();
      stopHearingDone();
      picker.remove();
      toolbar.dispose();
      targets.dispose();
    },
  };
}
