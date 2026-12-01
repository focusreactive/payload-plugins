import type { VeRowOperation, VeRowOptions } from "../../shared/protocol.js";
import type { FieldTracker } from "../overlay/fieldTracker.js";
import type { Measure } from "../overlay/targetGeometry.js";
import type { RowOperations, RowsDone } from "./rowOperations.js";
import type { PageRow } from "./rowTargets.js";

import { rowAddressOf, rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { DATA_VE_EDITING_ATTR } from "../inlineEditing/textEditing.js";
import { isOfTheOverlay, liveMeasure } from "../overlay/targetGeometry.js";
import { availabilityOf } from "./rowAvailability.js";
import { createRowTargets } from "./rowTargets.js";
import { createRowToolbar } from "./rowToolbar.js";

export type RowEditingDeps = {
  operations: RowOperations;
  showStatusAt(element: Element): void;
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

const TOOLBAR_KEY = "F10";

const EDITED_TEXT = `[${DATA_VE_EDITING_ATTR}]`;

const addressOf = (row: PageRow): string => rowAddressOf(row, row.rowId);

export function createRowEditing(
  main: HTMLElement,
  tracker: FieldTracker,
  { operations, showStatusAt }: RowEditingDeps,
  measure: Measure = liveMeasure
): RowEditing {
  const targets = createRowTargets(main, tracker);
  const optionsOfFields = new Map<string, VeRowOptions>();
  let chain: readonly PageRow[] = [];
  let level = 0;
  let isBusy = false;
  let clearing: ReturnType<typeof setTimeout> | null = null;
  let followed: Followed | null = null;
  let focusedOnThePage: HTMLElement | null = null;

  const activeRow = (): PageRow | null => chain[Math.min(level, chain.length - 1)] ?? null;

  const isTextEdited = (): boolean => main.querySelector(EDITED_TEXT) !== null;

  const stopClearing = () => {
    if (clearing !== null) clearTimeout(clearing);
    clearing = null;
  };

  const toolbar = createRowToolbar(measure);

  const clear = () => {
    stopClearing();
    chain = [];
    level = 0;
    toolbar.hide();
  };

  const showActiveRow = () => {
    const row = activeRow();
    if (!row) {
      toolbar.hide();
      return;
    }
    const options = optionsOfFields.get(rowsFieldAddressOf(row));
    toolbar.show(row.root, {
      ...availabilityOf(options, row.rowId),
      hasParent: level < chain.length - 1,
    });
  };

  const askForOptions = async () => {
    const row = activeRow();
    if (!row) return;
    const fieldAddress = rowsFieldAddressOf(row);
    const options = await operations.optionsOf(row, row.rowId);
    if (options) optionsOfFields.set(fieldAddress, options);
    else optionsOfFields.delete(fieldAddress);
    const shown = activeRow();
    if (shown && rowsFieldAddressOf(shown) === fieldAddress) showActiveRow();
  };

  const run = async (operationOf: (row: PageRow) => VeRowOperation) => {
    const row = activeRow();
    if (!row || isBusy) return;
    isBusy = true;
    showStatusAt(row.root);
    const isDone = await operations.run(row, operationOf(row));
    isBusy = false;
    if (!isDone) void askForOptions();
  };

  toolbar.listen({
    duplicate: () => void run(({ rowId }) => ({ rowId, type: "duplicate" })),
    leave() {
      if (focusedOnThePage?.isConnected) focusedOnThePage.focus();
      else clear();
    },
    move: (by) => void run(({ rowId }) => ({ by, rowId, type: "move" })),
    remove: () => void run(({ rowId }) => ({ rowId, type: "remove" })),
    selectParent() {
      level = Math.min(level + 1, chain.length - 1);
      showActiveRow();
      void askForOptions();
    },
  });

  const clearAfterGrace = () => {
    if (clearing !== null || chain.length === 0) return;
    clearing = setTimeout(clear, ROW_CLEAR_GRACE_MS);
  };

  const offeredRowsAt = (element: Element): PageRow[] =>
    targets.chainAt(element).filter((row) => operations.isOfferedFor(row));

  const activate = (rows: readonly PageRow[], rowsUp = 0) => {
    stopClearing();
    const shown = activeRow();
    chain = rows;
    level = rowsUp;
    const next = activeRow();
    showActiveRow();
    if (next && (!shown || addressOf(shown) !== addressOf(next))) void askForOptions();
  };

  const point = (element: Element) => {
    if (isTextEdited()) {
      clear();
      return;
    }
    const rows = offeredRowsAt(element);
    const [innermost] = rows;
    if (!innermost) {
      clearAfterGrace();
      return;
    }
    const [pointed] = chain;
    const isSameRow = pointed !== undefined && addressOf(pointed) === addressOf(innermost);
    if (!isSameRow) followed = null;
    activate(rows, isSameRow ? level : 0);
  };

  const followThePointer = (event: Event) => {
    const { target } = event;
    if (toolbar.holds(target)) {
      stopClearing();
      return;
    }
    if (!(target instanceof Element)) return;
    if (main.contains(target)) point(target);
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
    void askForOptions();
  };

  const focusTheToolbar = (event: KeyboardEvent) => {
    if (!event.altKey || event.key !== TOOLBAR_KEY || !activeRow()) return;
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
      toolbar.dispose();
      targets.dispose();
    },
  };
}
