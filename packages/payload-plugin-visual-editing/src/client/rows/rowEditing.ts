import type { VeRowOperation, VeRowOptions } from "../../shared/protocol.js";

import { DATA_VE_ROW_ACTIVE_ATTR } from "../../shared/protocol.js";
import type { FieldTracker } from "../overlay/fieldTracker.js";
import type { Measure, Point } from "../overlay/targetGeometry.js";
import type { RowAvailability } from "./rowAvailability.js";
import type { RowOperations, RowsDone } from "./rowOperations.js";
import type { PageRow } from "./rowTargets.js";

import { FIELD_PATH_SEPARATOR } from "../../shared/fieldKey.js";
import { rowAddressOf, ROWS_CHANGED, rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { DATA_VE_EDITING_ATTR } from "../inlineEditing/textEditing.js";
import { grownBy, isOfTheOverlay, liveMeasure, pointOf } from "../overlay/targetGeometry.js";
import { availabilityOf, canAct, optionsAfter } from "./rowAvailability.js";
import { createRowTargets } from "./rowTargets.js";
import { createRowToolbar } from "./rowToolbar.js";
import { distanceTo, isOnTheWayTo } from "./toolbarAim.js";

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

export const TOOLBAR_AIM_STALL_MS = 500;

export const TOOLBAR_AIM_SLACK_PX = 12;

export const TOOLBAR_NEAR_PX = 16;

export const TOOLBAR_NEAR_OVER_A_ROW_PX = 10;

const TOOLBAR_AIM_JITTER_PX = 8;

const ON_THE_ROW = "on the row";

const ON_ITS_WAY = "on its way to the toolbar";

const ELSEWHERE = "elsewhere";

type WhereThePointerIs = typeof ON_THE_ROW | typeof ON_ITS_WAY | typeof ELSEWHERE;

export const ONE_OPERATION_HELD_MS = 400;

export const ROWS_SHOWN_WITHIN_MS = 1500;

export const OWN_STATUS_KEPT_MS = 6000;

const ROWS_SHOWN_CHECK_MS = 50;

const NO_ROW = -1;

const TOOLBAR_KEY = "F10";

const EDITED_TEXT = `[${DATA_VE_EDITING_ATTR}]`;

const ACTIVE_ROW = `[${DATA_VE_ROW_ACTIVE_ATTR}]`;

const addressOf = (row: PageRow): string => rowAddressOf(row, row.rowId);

const isInTheOrderOfThePage = (roots: readonly HTMLElement[]): boolean =>
  roots.every((root, position) => {
    const next = roots[position + 1];
    if (!next || next === root) return true;
    return (root.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });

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
  let lastPointed: Point | null = null;
  let isPointerOnTheToolbar = false;
  let isBusyWithOneOperation = false;
  const fieldsChangedHere = new Set<string>();
  const fieldsToldAsChanged = new Set<string>();
  const fieldsShownInTheOrderStored = new Set<string>();
  let rendersOfRows = 0;
  let ownOperationEndedAt = 0;
  let hasThePointerComeToTheToolbar = false;
  let addressOfTheToolbar: string | null = null;
  let whereThePointerIs: WhereThePointerIs = ELSEWHERE;
  let leftTheRowAt: Point | null = null;
  let nearestToTheToolbar = Number.POSITIVE_INFINITY;
  let activeRoot: HTMLElement | null = null;

  const activeRow = (): PageRow | null => chain[Math.min(level, chain.length - 1)] ?? null;

  const isTextEdited = (): boolean => main.querySelector(EDITED_TEXT) !== null;

  const stopClearing = () => {
    if (clearing !== null) clearTimeout(clearing);
    clearing = null;
  };

  const toolbar = createRowToolbar(measure);

  let isToolbarShown = false;

  const markActive = (root: HTMLElement | null) => {
    for (const marked of document.querySelectorAll(ACTIVE_ROW)) {
      if (marked !== root) marked.removeAttribute(DATA_VE_ROW_ACTIVE_ATTR);
    }
    activeRoot = root;
    root?.setAttribute(DATA_VE_ROW_ACTIVE_ATTR, "");
  };

  const hideToolbar = () => {
    isToolbarShown = false;
    markActive(null);
    toolbar.hide();
  };

  const clear = () => {
    stopClearing();
    chain = [];
    level = 0;
    hideToolbar();
  };

  const actionsOf = (row: PageRow): RowAvailability =>
    availabilityOf(optionsOfFields.get(rowsFieldAddressOf(row)), row.rowId);

  const levelOfTheParent = (): number =>
    chain.findIndex((row, rowsUp) => rowsUp > level && canAct(actionsOf(row)));

  const showActiveRow = () => {
    const row = activeRow();
    const actions = row && actionsOf(row);
    const hasParent = levelOfTheParent() !== NO_ROW;
    if (!row || !actions || !(canAct(actions) || hasParent)) {
      hideToolbar();
      return;
    }
    isToolbarShown = true;
    if (addressOf(row) !== addressOfTheToolbar) hasThePointerComeToTheToolbar = false;
    addressOfTheToolbar = addressOf(row);
    markActive(row.root);
    toolbar.show(row.root, { ...actions, hasParent });
  };

  const showsNoRowItsOwnerLacks = (fieldAddress: string, { rowIds }: VeRowOptions): boolean =>
    targets.rowsOf(fieldAddress).every(({ rowId }) => rowIds.includes(rowId));

  const showsItsRowsInTheOrderStored = (fieldAddress: string, { rowIds }: VeRowOptions) => {
    const shown = targets.rowsOf(fieldAddress);
    return isInTheOrderOfThePage(
      rowIds.flatMap((rowId) => shown.find((row) => row.rowId === rowId)?.root ?? [])
    );
  };

  const showsTheStatusOfItsOwnOperation = (): boolean =>
    Date.now() - ownOperationEndedAt < OWN_STATUS_KEPT_MS;

  const tellChangedElsewhere = (fieldAddress: string) => {
    if (fieldsToldAsChanged.has(fieldAddress) || showsTheStatusOfItsOwnOperation()) return;
    operations.refuse(ROWS_CHANGED);
    fieldsToldAsChanged.add(fieldAddress);
  };

  const isChangedHere = (fieldAddress: string): boolean =>
    [...fieldsChangedHere].some(
      (changed) =>
        fieldAddress === changed || fieldAddress.startsWith(`${changed}${FIELD_PATH_SEPARATOR}`)
    );

  const takeBackChangedElsewhere = (fieldAddress: string) => {
    if (!fieldsToldAsChanged.delete(fieldAddress)) return;
    if (fieldsToldAsChanged.size === 0) operations.takeBack(ROWS_CHANGED);
  };

  const offeredFor = (fieldAddress: string, options: VeRowOptions): VeRowOptions | null => {
    if (!options.canUpdate || options.readOnly) return options;
    const isAsStored =
      showsNoRowItsOwnerLacks(fieldAddress, options) &&
      showsItsRowsInTheOrderStored(fieldAddress, options);
    if (isAsStored) {
      fieldsChangedHere.delete(fieldAddress);
      takeBackChangedElsewhere(fieldAddress);
      fieldsShownInTheOrderStored.add(fieldAddress);
      return options;
    }
    if (isChangedHere(fieldAddress)) return options;
    const isOrderedByTheSite =
      showsNoRowItsOwnerLacks(fieldAddress, options) &&
      !fieldsShownInTheOrderStored.has(fieldAddress);
    if (isOrderedByTheSite) return { ...options, isSortable: false };
    tellChangedElsewhere(fieldAddress);
    return null;
  };

  const askForOptionsOf = async (row: PageRow) => {
    const fieldAddress = rowsFieldAddressOf(row);
    const options = await operations.optionsOf(row, row.rowId);
    if (waitingOperations > 0) return;
    const offered = options && offeredFor(fieldAddress, options);
    if (offered) optionsOfFields.set(fieldAddress, offered);
    else optionsOfFields.delete(fieldAddress);
    showActiveRow();
  };

  const askForOptions = async () => {
    const asked = new Map<string, Promise<void>>();
    for (const row of chain) {
      const fieldAddress = rowsFieldAddressOf(row);
      if (!asked.has(fieldAddress)) asked.set(fieldAddress, askForOptionsOf(row));
    }
    await Promise.all(asked.values());
  };

  const letTheNextOperationIn = () => {
    isBusyWithOneOperation = false;
    toolbar.setBusy(false);
  };

  const hasThePageShownTheRows = async (rendersBefore: number, pressedAt: number) => {
    const until = Date.now() + ROWS_SHOWN_WITHIN_MS;
    const isShown = () => rendersOfRows > rendersBefore || Date.now() >= until;
    while (!isShown() || Date.now() - pressedAt < ONE_OPERATION_HELD_MS) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, ROWS_SHOWN_CHECK_MS);
      });
    }
  };

  const letTheNextInOnceShown = async (rendersBefore: number, pressedAt: number) => {
    await hasThePageShownTheRows(rendersBefore, pressedAt);
    letTheNextOperationIn();
  };

  const runInTurn = async (row: PageRow, operation: VeRowOperation, earlier: Promise<void>) => {
    const pressedAt = Date.now();
    const rendersBefore = rendersOfRows;
    await earlier;
    await operations.run(row, operation);
    ownOperationEndedAt = Date.now();
    if (operation.type !== "move") void letTheNextInOnceShown(rendersBefore, pressedAt);
    waitingOperations -= 1;
    if (waitingOperations === 0) await askForOptions();
  };

  const run = (operationOf: (row: PageRow) => VeRowOperation) => {
    const row = activeRow();
    const operation = row && operationOf(row);
    const fieldAddress = row && rowsFieldAddressOf(row);
    const expected = operation && optionsAfter(optionsOfFields.get(fieldAddress ?? ""), operation);
    if (!row || !operation || !fieldAddress || !expected) return;
    const runsAlone = operation.type !== "move";
    if (runsAlone && isBusyWithOneOperation) return;
    if (runsAlone) {
      isBusyWithOneOperation = true;
      toolbar.setBusy(true);
    }
    optionsOfFields.set(fieldAddress, expected);
    waitingOperations += 1;
    showStatusAt(row.root, toolbar.taken);
    showActiveRow();
    lastOperation = runInTurn(row, operation, lastOperation);
  };

  toolbar.onPlaced(placeStatus);

  toolbar.listen({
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
    if (clearing !== null || chain.length === 0) return;
    clearing = setTimeout(clear, ROW_CLEAR_GRACE_MS);
  };

  const offeredRowsAt = (element: Element): PageRow[] =>
    targets.chainAt(element).filter((row) => operations.isOfferedFor(row));

  const addressesOf = (rows: readonly PageRow[]): string => rows.map(addressOf).join(",");

  const activate = (rows: readonly PageRow[], rowsUp = 0) => {
    stopClearing();
    const isSameChain = addressesOf(rows) === addressesOf(chain);
    chain = rows;
    level = rowsUp;
    showActiveRow();
    if (!isSameChain && waitingOperations === 0) void askForOptions();
  };

  const headsForTheToolbar = (at: Point | null, near = TOOLBAR_NEAR_PX): boolean => {
    const placed = toolbar.rect();
    if (!at || !leftTheRowAt || !placed || whereThePointerIs === ELSEWHERE) return false;
    const distance = distanceTo(placed, at);
    const isOnItsWay =
      distance <= near ||
      (isOnTheWayTo(grownBy(TOOLBAR_AIM_SLACK_PX, placed), leftTheRowAt, at) &&
        distance <= nearestToTheToolbar + TOOLBAR_AIM_JITTER_PX);
    nearestToTheToolbar = Math.min(nearestToTheToolbar, distance);
    return isOnItsWay;
  };

  const restsAtTheToolbar = (near: number): boolean => {
    const placed = toolbar.rect();
    return placed !== null && lastPointed !== null && distanceTo(placed, lastPointed) <= near;
  };

  const nearOver = (innermost: PageRow | undefined): number => {
    const isAnotherRow =
      innermost !== undefined && !chain.some((row) => addressOf(row) === addressOf(innermost));
    return isAnotherRow ? TOOLBAR_NEAR_OVER_A_ROW_PX : TOOLBAR_NEAR_PX;
  };

  const waitOnTheWayToTheToolbar = (leaveTheRow: () => void, near = TOOLBAR_NEAR_PX) => {
    whereThePointerIs = ON_ITS_WAY;
    toolbar.holdStill(true);
    stopClearing();
    clearing = setTimeout(() => {
      clearing = null;
      if (restsAtTheToolbar(near)) return;
      followed = null;
      whereThePointerIs = ELSEWHERE;
      toolbar.holdStill(false);
      leaveTheRow();
    }, TOOLBAR_AIM_STALL_MS);
  };

  const pointAtTheRow = (rows: readonly PageRow[], at: Point | null, rowsUp = 0) => {
    whereThePointerIs = ON_THE_ROW;
    toolbar.holdStill(false);
    leftTheRowAt = at ?? leftTheRowAt;
    nearestToTheToolbar = Number.POSITIVE_INFINITY;
    toolbar.followTheBadge(true);
    activate(rows, rowsUp);
    toolbar.placeAgain();
  };

  const point = (element: Element, at: Point | null = null) => {
    if (isTextEdited()) {
      clear();
      return;
    }
    const rows = offeredRowsAt(element);
    const [innermost] = rows;
    const [pointed] = chain;
    const isSameRow =
      innermost !== undefined &&
      pointed !== undefined &&
      addressOf(pointed) === addressOf(innermost);
    if (isSameRow) {
      pointAtTheRow(rows, at, level);
      return;
    }
    toolbar.followTheBadge(false);
    const near = nearOver(innermost);
    if (headsForTheToolbar(at, near)) {
      waitOnTheWayToTheToolbar(innermost ? () => pointAtTheRow(rows, at) : clear, near);
      return;
    }
    if (!innermost) {
      whereThePointerIs = ELSEWHERE;
      toolbar.holdStill(false);
      clearAfterGrace();
      return;
    }
    followed = null;
    pointAtTheRow(rows, at);
  };

  const followThePointer = (event: Event) => {
    const { target } = event;
    isPointerOnTheToolbar = toolbar.holds(target);
    if (event instanceof MouseEvent) lastPointed = pointOf(event);
    if (isPointerOnTheToolbar) {
      if (whereThePointerIs !== ELSEWHERE) hasThePointerComeToTheToolbar = true;
      stopClearing();
      return;
    }
    if (!(target instanceof Element) || isOfTheOverlay(target)) return;
    hasThePointerComeToTheToolbar = false;
    const at = event instanceof MouseEvent ? pointOf(event) : null;
    if (main.contains(target)) {
      point(target, at);
      return;
    }
    toolbar.followTheBadge(false);
    if (headsForTheToolbar(at)) {
      waitOnTheWayToTheToolbar(clear);
      return;
    }
    whereThePointerIs = ELSEWHERE;
    toolbar.holdStill(false);
    clearAfterGrace();
  };

  const leaveTheWayOnAPressElsewhere = ({ target }: Event) => {
    if (toolbar.holds(target)) return;
    const isOnTheActiveRow = target instanceof Node && activeRoot?.contains(target) === true;
    if (isOnTheActiveRow) return;
    whereThePointerIs = ELSEWHERE;
    hasThePointerComeToTheToolbar = false;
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

  const pointWhereThePointerIs = (): boolean => {
    if (isPointerOnTheToolbar || whereThePointerIs === ON_ITS_WAY || !lastPointed) return false;
    const under = document.elementsFromPoint?.(lastPointed.x, lastPointed.y) ?? [];
    const onThePage = under.find((element) => main.contains(element));
    const [innermost] = onThePage ? offeredRowsAt(onThePage) : [];
    const [pointed] = chain;
    if (!onThePage || !innermost || !pointed) return false;
    if (addressOf(innermost) === addressOf(pointed)) return false;
    followed = null;
    activate(offeredRowsAt(onThePage));
    return true;
  };

  const keepActiveRow = () => {
    rendersOfRows += 1;
    if (pointWhereThePointerIs()) return;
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
    fieldsChangedHere.add(rowsFieldAddressOf(field));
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
    if (waitingOperations === 0) void askForOptions();
  };

  const focusTheToolbar = (event: KeyboardEvent) => {
    if (!event.altKey || event.key !== TOOLBAR_KEY || !isToolbarShown) return;
    event.preventDefault();
    toolbar.focus();
  };

  const leaveAClickThatMissedItsRow = (event: MouseEvent) => {
    const isByThePointer = event.detail > 0;
    if (!isByThePointer || !toolbar.holds(event.target) || hasThePointerComeToTheToolbar) return;
    event.preventDefault();
    event.stopPropagation();
    isPointerOnTheToolbar = false;
    lastPointed = pointOf(event);
    pointWhereThePointerIs();
  };

  document.addEventListener("pointerdown", leaveTheWayOnAPressElsewhere, true);
  document.addEventListener("click", leaveAClickThatMissedItsRow, true);
  document.addEventListener("pointermove", followThePointer, true);
  document.addEventListener("focusin", followTheFocus, true);
  document.addEventListener("keydown", focusTheToolbar, true);
  const stopHearingChanges = targets.onChange(keepActiveRow);
  const stopHearingDone = operations.onDone(followDoneRow);

  return {
    dispose() {
      stopClearing();
      markActive(null);
      document.removeEventListener("pointerdown", leaveTheWayOnAPressElsewhere, true);
      document.removeEventListener("click", leaveAClickThatMissedItsRow, true);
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
