import {
  type VeBlockOption,
  type VeBlockTemplateOption,
  type VeNewRow,
  type VeRowOperation,
  type VeRowOptions,
  type VeRowSide,
  type VeDocument,
  DATA_VE_ROW_ACTIVE_ATTR,
} from "../../shared/protocol";
import {
  type PickedItem,
  type PickerItem,
  type PickerSource,
  createBlockPicker,
} from "./blockPicker";
import type { RowRenderer } from "./rowRenderer";

import type { FieldTracker } from "../overlay/fieldTracker";
import {
  type Measure,
  type Point,
  grownBy,
  hasArea,
  isOfTheOverlay,
  liveMeasure,
  pointOf,
} from "../overlay/targetGeometry";
import {
  type RowAvailability,
  availabilityOf,
  canAct,
  isHiddenIn,
  optionsAfter,
  takesNewRow,
} from "./rowAvailability";
import { type Foresight, createForeseenRows, FORESEEN_MOVE_MS } from "./foreseenRows";
import type { FieldOfRows, RowOperations, RowsDone } from "./rowOperations";
import { type PageRow, type PageRows, createRowTargets } from "./rowTargets";

import {
  refusedRows,
  ROW_OPERATION_FAILED,
  rowAddressOf,
  ROWS_CHANGED,
  ROWS_STILL_LOADING,
  rowsFieldAddressOf,
} from "../../shared/rowOperation";
import { FIELD_PATH_SEPARATOR, pathOf } from "../../shared/fieldKey";
import { documentAddressOf, veDocumentOf } from "../../shared/veDocument";
import { DATA_VE_EDITING_ATTR } from "../inlineEditing/textEditing";
import { createRowToolbar } from "./rowToolbar";
import { distanceTo, isOnTheWayTo } from "./toolbarAim";

export type RowEditingDeps = {
  operations: RowOperations;
  showStatusAt(element: Element, keptClear: () => readonly DOMRect[]): void;
  placeStatus(): void;
  ownerOf?(document: VeDocument): string | null;
  opensAddedRows?(): boolean;
  rowRenderer?: RowRenderer | null;
};

export interface RowEditing {
  dispose(): void;
}

export const ROW_CLEAR_GRACE_MS = 250;

export const ROW_FOLLOWED_MS = 10_000;

export const ROW_SHOWN_OR_TOLD_MS = 5000;

export const ROW_SHOWN_WAITS = 6;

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

export const REPEATED_PRESS_MS = 300;

export const ROWS_SHOWN_WITHIN_MS = 1500;

export const OWN_STATUS_KEPT_MS = 6000;

const NO_ROW = -1;

const EMPTY_FIELD = -1;

const SIDE_AT_THE_END: VeRowSide = "after";

const ADDS_A_ROW: ReadonlySet<VeRowOperation["type"]> = new Set(["add", "duplicate"]);

export const BLOCKS_SOURCE = "blocks";

export const PRESETS_SOURCE = "presets";

export const TEMPLATES_KEPT_MS = 60_000;

export const TEMPLATES_WAIT_MS = 1500;

const BLOCKS_LABEL = "Blocks";

const PRESETS_LABEL = "Presets";

type KnownTemplates = {
  asked: Promise<VeBlockTemplateOption[] | null>;
  until: number;
  answered: VeBlockTemplateOption[] | null;
};

const TOOLBAR_KEY = "F10";

const EDITED_TEXT = `[${DATA_VE_EDITING_ATTR}]`;

const ACTIVE_ROW = `[${DATA_VE_ROW_ACTIVE_ATTR}]`;

const addressOf = (row: PageRow): string => rowAddressOf(row, row.rowId);

const partsOfAddress = (fieldAddress: string): [string, string] => {
  const [document, path] = JSON.parse(fieldAddress) as unknown[];
  return [String(document), String(path)];
};

const isARow = (target: PageRow | PageRows): target is PageRow => "rowId" in target;

const isInTheOrderOfThePage = (roots: readonly HTMLElement[]): boolean =>
  roots.every((root, position) => {
    const next = roots[position + 1];
    if (!next || next === root) return true;
    return (root.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });

const liesBeside = (row: DOMRect, other: DOMRect): boolean =>
  hasArea(row) &&
  hasArea(other) &&
  row.top < other.bottom &&
  other.top < row.bottom &&
  (other.left >= row.right || other.right <= row.left);

const showsNoneOfItsRowsFor = (options: VeRowOptions | undefined): boolean =>
  !options || options.rowIds.every((rowId) => options.hiddenRowIds.includes(rowId));

const presetsOf = (
  templates: readonly VeBlockTemplateOption[],
  blocks: readonly VeBlockOption[]
): PickerItem[] =>
  blocks.flatMap((block) =>
    templates
      .filter(({ blockType }) => blockType === block.slug)
      .map(({ blockType: _blockType, ...template }) => ({
        ...template,
        group: block.label,
        keywords: [block.slug],
      }))
  );

const addressesOf = (rows: readonly PageRow[]): string => rows.map(addressOf).join(",");

const levelOf = (rows: readonly PageRow[], address: string | undefined): number =>
  Math.max(
    0,
    rows.findIndex((row) => addressOf(row) === address)
  );

const endedEitherWay = async (running: Promise<void>): Promise<void> => {
  try {
    await running;
  } catch {
    return;
  }
};

export function createRowEditing(
  main: HTMLElement,
  tracker: FieldTracker,
  {
    operations,
    opensAddedRows = () => false,
    ownerOf = () => null,
    placeStatus,
    rowRenderer = null,
    showStatusAt,
  }: RowEditingDeps,
  measure: Measure = liveMeasure
): RowEditing {
  const targets = createRowTargets(main, tracker);
  const foreseen = createForeseenRows(targets, undefined, rowRenderer);
  const optionsOfFields = new Map<string, VeRowOptions>();
  const templatesOfFields = new Map<string, KnownTemplates>();
  let chain: readonly PageRow[] = [];
  let level = 0;
  let waitingOperations = 0;
  let lastOperation: Promise<void> = Promise.resolve();
  let clearing: ReturnType<typeof setTimeout> | null = null;
  let followed: Followed | null = null;
  let focusedOnThePage: HTMLElement | null = null;
  let lastPointed: Point | null = null;
  let isPointerOnTheToolbar = false;
  let operationsUnanswered = 0;
  let lastPress: { press: string; at: number } | null = null;
  const fieldsChangedHere = new Set<string>();
  const fieldsToldAsChanged = new Set<string>();
  const fieldsShownInTheOrderStored = new Set<string>();
  let ownOperationEndedAt = 0;
  let hasThePointerComeToTheToolbar = false;
  let addressOfTheToolbar: string | null = null;
  let whereThePointerIs: WhereThePointerIs = ELSEWHERE;
  let leftTheRowAt: Point | null = null;
  let nearestToTheToolbar = Number.POSITIVE_INFINITY;
  let activeRoot: HTMLElement | null = null;
  let emptyRows: PageRows | null = null;
  let focusesTheNewRow = false;
  let rowToFocus: string | null = null;
  let isWaitingForTemplates = false;
  let isDisposed = false;
  const picker = createBlockPicker(document);

  const optionsOf = (field: FieldOfRows): VeRowOptions | undefined =>
    optionsOfFields.get(rowsFieldAddressOf(field));

  const takesARowAtItsEnd = (rows: PageRows | null): rows is PageRows => {
    const options = rows && optionsOf(rows);
    return Boolean(options) && takesNewRow(options) && showsNoneOfItsRowsFor(options ?? undefined);
  };

  const shownLevel = (): number =>
    level === EMPTY_FIELD && !takesARowAtItsEnd(emptyRows) ? 0 : level;

  const activeRow = (): PageRow | null =>
    shownLevel() === EMPTY_FIELD ? null : (chain[Math.min(shownLevel(), chain.length - 1)] ?? null);

  const activeEmptyRows = (): PageRows | null => (shownLevel() === EMPTY_FIELD ? emptyRows : null);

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
    emptyRows = null;
    hideToolbar();
  };

  const actionsOf = (row: PageRow): RowAvailability =>
    availabilityOf(optionsOfFields.get(rowsFieldAddressOf(row)), row.rowId);

  const isAroundTheShownRows = (row: PageRow): boolean => {
    const empty = activeEmptyRows();
    if (!empty) return true;
    const isOfTheSameDocument = documentAddressOf(row) === documentAddressOf(empty);
    return isOfTheSameDocument && empty.path.startsWith(`${row.path}${FIELD_PATH_SEPARATOR}`);
  };

  const levelOfTheParent = (): number =>
    chain.findIndex(
      (row, rowsUp) => rowsUp > shownLevel() && isAroundTheShownRows(row) && canAct(actionsOf(row))
    );

  const liesBesideItsRows = (row: PageRow): boolean => {
    const box = measure.boxOf(row.root);
    return targets
      .rowsOfTheFieldOf(row)
      .some((other) => other.root !== row.root && liesBeside(box, measure.boxOf(other.root)));
  };

  const showActiveRow = () => {
    const row = activeRow();
    const empty = activeEmptyRows();
    const hasParent = levelOfTheParent() !== NO_ROW;
    if (empty) {
      isToolbarShown = true;
      toolbar.showEmpty(empty.root, hasParent);
      return;
    }
    const actions = row && actionsOf(row);
    if (!row || !actions || !(canAct(actions) || hasParent)) {
      hideToolbar();
      return;
    }
    isToolbarShown = true;
    if (addressOf(row) !== addressOfTheToolbar) hasThePointerComeToTheToolbar = false;
    addressOfTheToolbar = addressOf(row);
    markActive(row.root);
    toolbar.show(row.root, {
      ...actions,
      hasParent,
      isBesideItsRows: liesBesideItsRows(row),
      isHidden: isHiddenIn(optionsOf(row), row.rowId),
      owner: ownerOf(veDocumentOf(row)),
    });
    if (rowToFocus !== addressOf(row)) return;
    rowToFocus = null;
    toolbar.focus();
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

  const isChangedHere = (fieldAddress: string): boolean => {
    const [document, path] = partsOfAddress(fieldAddress);
    return [...fieldsChangedHere].some((changed) => {
      const [changedDocument, changedPath] = partsOfAddress(changed);
      return (
        document === changedDocument &&
        (path === changedPath || path.startsWith(`${changedPath}${FIELD_PATH_SEPARATOR}`))
      );
    });
  };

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

  const keepTheAnswer = async (fieldAddress: string, known: KnownTemplates) => {
    const templates = await known.asked;
    if (templates !== null) {
      known.answered = templates;
      return;
    }
    known.until = 0;
    const isTheLatest = templatesOfFields.get(fieldAddress) === known;
    if (isTheLatest && known.answered === null) templatesOfFields.delete(fieldAddress);
  };

  const knownTemplatesOf = (field: FieldOfRows): KnownTemplates => {
    const fieldAddress = rowsFieldAddressOf(field);
    const known = templatesOfFields.get(fieldAddress);
    if (known && Date.now() <= known.until) return known;
    const asked: KnownTemplates = {
      answered: known?.answered ?? null,
      asked: operations.templatesOf(field),
      until: Date.now() + TEMPLATES_KEPT_MS,
    };
    templatesOfFields.set(fieldAddress, asked);
    void keepTheAnswer(fieldAddress, asked);
    return asked;
  };

  const askForOptionsOf = async (field: FieldOfRows, rowId?: string) => {
    const fieldAddress = rowsFieldAddressOf(field);
    const options = await operations.optionsOf(field, rowId);
    if (isDisposed || waitingOperations > 0) return;
    const offered = options && offeredFor(fieldAddress, options);
    if (offered) optionsOfFields.set(fieldAddress, offered);
    else optionsOfFields.delete(fieldAddress);
    if (offered?.kind === "blocks" && takesNewRow(offered)) knownTemplatesOf(field);
    showActiveRow();
  };

  const askForOptions = async () => {
    if (isDisposed) return;
    const asked = new Map<string, Promise<void>>();
    for (const row of chain) {
      const fieldAddress = rowsFieldAddressOf(row);
      if (!asked.has(fieldAddress)) asked.set(fieldAddress, askForOptionsOf(row, row.rowId));
    }
    await Promise.all([...asked.values(), ...(emptyRows ? [askForOptionsOf(emptyRows)] : [])]);
  };

  const isARepeatedPress = (target: PageRow | PageRows, operation: VeRowOperation): boolean => {
    const pressed = operation.type === "setVisibility" ? { ...operation, hidden: null } : operation;
    const press = JSON.stringify([rowsFieldAddressOf(target), pressed]);
    const now = Date.now();
    const isRepeated = lastPress?.press === press && now - lastPress.at < REPEATED_PRESS_MS;
    lastPress = { at: now, press };
    return isRepeated;
  };

  const tellAnswered = () => {
    operationsUnanswered -= 1;
    if (operationsUnanswered === 0) toolbar.setBusy(false);
  };

  const runInTurn = async (
    field: FieldOfRows,
    operation: VeRowOperation,
    told: {
      canBeUndone: boolean;
      isOfAHiddenRow: boolean;
      foresight: Foresight;
      newRowToOpenAt: number | null;
    },
    earlier: Promise<void>
  ) => {
    await earlier;
    let isSettled = false;
    try {
      const answer = await operations.run(field, operation, told.canBeUndone, told.isOfAHiddenRow);
      isSettled = true;
      told.foresight.settle(answer);
      if (told.newRowToOpenAt !== null && answer.ok && answer.newRowId !== undefined) {
        operations.openInTheAdmin(field, {
          key: pathOf([field.key ?? field.path, answer.newRowId]),
          path: pathOf([field.path, String(told.newRowToOpenAt)]),
        });
      }
    } catch {
      if (!isSettled) told.foresight.settle(refusedRows(ROW_OPERATION_FAILED));
      operations.refuse(ROW_OPERATION_FAILED);
    } finally {
      ownOperationEndedAt = Date.now();
      if (operation.type !== "move") tellAnswered();
      waitingOperations -= 1;
    }
    if (waitingOperations === 0) await askForOptions();
  };

  let placing: ReturnType<typeof setTimeout> | null = null;
  let rowUnderThePointer: { address: string; top: number } | null = null;

  const keepTheMovedRowUnderThePointer = () => {
    const row = rowUnderThePointer && targets.rowAt(rowUnderThePointer.address);
    if (!rowUnderThePointer || !row) return;
    const shift = row.root.getBoundingClientRect().top - rowUnderThePointer.top;
    if (Math.abs(shift) >= 1) window.scrollBy({ behavior: "instant", top: shift });
  };

  const placeOnceShifted = () => {
    if (placing !== null) clearTimeout(placing);
    placing = setTimeout(() => {
      placing = null;
      keepTheMovedRowUnderThePointer();
      toolbar.placeAgain();
    }, FORESEEN_MOVE_MS);
  };

  const runOn = (target: PageRow | PageRows, operation: VeRowOperation, label?: string) => {
    const expected = optionsAfter(optionsOf(target), operation);
    if (!expected) {
      showStatusAt(target.root, toolbar.taken);
      operations.refuse(ROWS_STILL_LOADING);
      if (waitingOperations === 0) askForOptions();
      return;
    }
    if (operation.type !== "move") {
      if (isARepeatedPress(target, operation)) return;
      operationsUnanswered += 1;
      toolbar.setBusy(true);
    }
    const isOfAHiddenRow = "rowId" in operation && isHiddenIn(optionsOf(target), operation.rowId);
    const opensTheNewRow =
      operation.type === "add" && operation.templateId === undefined && opensAddedRows();
    const rowIdsBefore = optionsOf(target)?.rowIds ?? [];
    const newRowAt = expected.rowIds.findIndex((rowId) => !rowIdsBefore.includes(rowId));
    const foresight = foreseen.foresee(target, operation, {
      options: optionsOf(target),
      ...(label !== undefined && { label }),
    });
    optionsOfFields.set(rowsFieldAddressOf(target), expected);
    if (operation.type === "move" && isPointerOnTheToolbar && "rowId" in target) {
      rowUnderThePointer ??= {
        address: addressOf(target),
        top: target.root.getBoundingClientRect().top,
      };
    }
    placeOnceShifted();
    waitingOperations += 1;
    focusesTheNewRow = operation.type === "add" && toolbar.holdsFocus();
    showStatusAt(target.root, toolbar.taken);
    showActiveRow();
    const leavesARowToRemove = expected.rowIds.length > expected.minRows;
    const canBeUndone = !ADDS_A_ROW.has(operation.type) || leavesARowToRemove;
    lastOperation = endedEitherWay(
      runInTurn(
        target,
        operation,
        {
          canBeUndone,
          foresight,
          isOfAHiddenRow,
          newRowToOpenAt: opensTheNewRow && newRowAt !== NO_ROW ? newRowAt : null,
        },
        lastOperation
      )
    );
  };

  const run = (operationOf: (row: PageRow) => VeRowOperation) => {
    const row = activeRow();
    if (row) runOn(row, operationOf(row));
  };

  const templatesInTime = async (field: FieldOfRows): Promise<VeBlockTemplateOption[]> => {
    const known = knownTemplatesOf(field);
    if (known.answered !== null) return known.answered;
    let overdue: ReturnType<typeof setTimeout> | undefined;
    const noneInTime = new Promise<null>((resolve) => {
      overdue = setTimeout(resolve, TEMPLATES_WAIT_MS, null);
    });
    isWaitingForTemplates = true;
    toolbar.waitToAdd(true);
    try {
      return (await Promise.race([known.asked, noneInTime])) ?? [];
    } catch {
      return [];
    } finally {
      clearTimeout(overdue);
      isWaitingForTemplates = false;
      toolbar.waitToAdd(false);
    }
  };

  const prepareRow = (target: PageRow | PageRows, row: VeNewRow) => {
    operations.prepare(target, row);
    rowRenderer?.prefetch({ ...target, ...row });
  };

  const addBeside = async (side: VeRowSide) => {
    const target = activeRow() ?? activeEmptyRows();
    const options = target && optionsOf(target);
    if (!target || !options || !takesNewRow(options) || isWaitingForTemplates) return;
    const beside = isARow(target) ? target.rowId : (options.rowIds.at(-1) ?? null);
    const sideOfTheRow = isARow(target) || beside === null ? side : SIDE_AT_THE_END;
    const addRow = (blockType?: string, templateId?: string, label?: string) =>
      runOn(
        target,
        {
          beside,
          side: sideOfTheRow,
          type: "add",
          ...(blockType !== undefined && { blockType }),
          ...(templateId !== undefined && { templateId }),
        },
        label
      );
    if (options.kind === "array") {
      addRow();
      return;
    }
    const templates = await templatesInTime(target);
    if (isDisposed) return;
    const presets = presetsOf(templates, options.blocks);
    const [onlyBlock, ...otherBlocks] = options.blocks;
    if (presets.length === 0 && onlyBlock && otherBlocks.length === 0) {
      addRow(onlyBlock.slug, undefined, onlyBlock.label);
      return;
    }
    const blocks: PickerSource = {
      id: BLOCKS_SOURCE,
      items: options.blocks.map(({ slug, ...block }) => ({ ...block, id: slug, keywords: [slug] })),
      label: BLOCKS_LABEL,
    };
    const ofPresets: PickerSource = { id: PRESETS_SOURCE, items: presets, label: PRESETS_LABEL };
    const templateOf = ({ item, sourceId }: PickedItem) =>
      templates.find(({ id }) => sourceId === PRESETS_SOURCE && id === item.id);
    picker.open(
      presets.length > 0 ? [blocks, ofPresets] : [blocks],
      (picked) => {
        const template = templateOf(picked);
        if (template) addRow(template.blockType, template.id, picked.item.label);
        else addRow(picked.item.id, undefined, picked.item.label);
      },
      (considered) => {
        const template = templateOf(considered);
        prepareRow(
          target,
          template
            ? { blockType: template.blockType, templateId: template.id }
            : { blockType: considered.item.id }
        );
      }
    );
  };

  const prepareAdd = () => {
    const target = activeRow() ?? activeEmptyRows();
    const options = target && optionsOf(target);
    if (!target || !options || !takesNewRow(options)) return;
    const [onlyBlock, ...otherBlocks] = options.blocks;
    if (options.kind === "array") prepareRow(target, {});
    else if (onlyBlock && otherBlocks.length === 0)
      prepareRow(target, { blockType: onlyBlock.slug });
  };

  toolbar.onPlaced(placeStatus);

  toolbar.listen({
    add: (side) => {
      void addBeside(side);
    },
    prepareAdd,
    duplicate: () => run(({ rowId }) => ({ rowId, type: "duplicate" })),
    setVisibility: (hidden) => run(({ rowId }) => ({ hidden, rowId, type: "setVisibility" })),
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

  const activate = (rows: readonly PageRow[], rowsUp = 0) => {
    stopClearing();
    const isSameChain = addressesOf(rows) === addressesOf(chain);
    emptyRows = null;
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

  const emptyRowsAround = (element: Element, innermost: PageRow | undefined): PageRows | null => {
    const around = targets.rowsAround(element);
    if (!around || !operations.isOfferedFor(around)) return null;
    const isInsideTheRow = innermost?.root !== around.root && innermost?.root.contains(around.root);
    if (innermost && !isInsideTheRow) return null;
    if (targets.holdsRowIn(around.root)) return null;
    return showsNoneOfItsRowsFor(optionsOf(around)) ? around : null;
  };

  const isSameEmptyRows = (rows: readonly PageRow[], around: PageRows): boolean =>
    emptyRows?.root === around.root &&
    rowsFieldAddressOf(emptyRows) === rowsFieldAddressOf(around) &&
    addressesOf(rows) === addressesOf(chain);

  const pointAtEmptyRows = (rows: readonly PageRow[], around: PageRows, at: Point | null) => {
    stopClearing();
    whereThePointerIs = ON_THE_ROW;
    leftTheRowAt = at ?? leftTheRowAt;
    nearestToTheToolbar = Number.POSITIVE_INFINITY;
    const isShownAlready = isSameEmptyRows(rows, around);
    chain = rows;
    emptyRows = around;
    if (!isShownAlready) level = EMPTY_FIELD;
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
    const [pointed] = chain;
    const isSameRow =
      !emptyRows &&
      innermost !== undefined &&
      pointed !== undefined &&
      addressOf(pointed) === addressOf(innermost);
    if (isSameRow) {
      pointAtTheRow(rows, at, level);
      return;
    }
    toolbar.followTheBadge(false);
    const around = emptyRowsAround(element, innermost);
    const near = around ? TOOLBAR_NEAR_OVER_A_ROW_PX : nearOver(innermost);
    if (!emptyRows && headsForTheToolbar(at, near)) {
      const underThePointer = () =>
        around ? pointAtEmptyRows(rows, around, at) : pointAtTheRow(rows, at);
      waitOnTheWayToTheToolbar(innermost || around ? underThePointer : clear, near);
      return;
    }
    if (around) {
      pointAtEmptyRows(rows, around, at);
      return;
    }
    if (!innermost) {
      whereThePointerIs = ELSEWHERE;
      toolbar.holdStill(false);
      clearAfterGrace();
      return;
    }
    followed = null;
    rowToFocus = null;
    pointAtTheRow(rows, at);
  };

  const followThePointer = (event: Event) => {
    const { target } = event;
    isPointerOnTheToolbar = toolbar.holds(target);
    if (event instanceof MouseEvent) {
      const pointed = pointOf(event);
      if (lastPointed?.x !== pointed.x || lastPointed.y !== pointed.y) rowUnderThePointer = null;
      lastPointed = pointed;
    }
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
    if (toolbar.holds(target)) {
      if (whereThePointerIs !== ELSEWHERE) hasThePointerComeToTheToolbar = true;
      return;
    }
    rowUnderThePointer = null;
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

  const keepEmptyRows = (rows: PageRows) => {
    if (!rows.root.isConnected || targets.holdsRowIn(rows.root)) {
      clear();
      return;
    }
    chain = offeredRowsAt(rows.root);
    showActiveRow();
  };

  const keepActiveRow = () => {
    keepTheMovedRowUnderThePointer();
    if (pointWhereThePointerIs()) return;
    if (showFollowedRow()) return;
    if (emptyRows) {
      keepEmptyRows(emptyRows);
      return;
    }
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

  const waitsForNewRows = new Set<ReturnType<typeof setTimeout>>();

  const tellIfNeverShown = (
    field: RowsDone["field"],
    rowId: string,
    waitsLeft = ROW_SHOWN_WAITS
  ) => {
    const address = rowAddressOf(field, rowId);
    const waited = setTimeout(() => {
      waitsForNewRows.delete(waited);
      const shown = targets.rowAt(address)?.root;
      if (shown && hasArea(measure.boxOf(shown))) return;
      if (!shown && waitsLeft > 1) {
        operations.showAgain(field);
        tellIfNeverShown(field, rowId, waitsLeft - 1);
        return;
      }
      foreseen.release(field, rowId);
      const rowIds = optionsOfFields.get(rowsFieldAddressOf(field))?.rowIds ?? [];
      const index = rowIds.indexOf(rowId);
      if (index === NO_ROW) return;
      operations.tellNotShown(field, {
        key: pathOf([field.key ?? field.path, rowId]),
        path: pathOf([field.path, String(index)]),
      });
    }, ROW_SHOWN_OR_TOLD_MS);
    waitsForNewRows.add(waited);
  };

  const followDoneRow = ({ field, isNew, rowId }: RowsDone) => {
    fieldsChangedHere.add(rowsFieldAddressOf(field));
    if (isNew && rowId !== null) tellIfNeverShown(field, rowId);
    const address = rowId === null ? null : rowAddressOf(field, rowId);
    rowToFocus = focusesTheNewRow ? address : null;
    focusesTheNewRow = false;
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
    if (activeEmptyRows()) return;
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
  const stopHearingNotSaved = operations.onNotSaved((document) => {
    foreseen.takeBackTheSettled(document);
    void askForOptions();
  });
  const stopForeseeing = operations.foreseeWith((field, operation) =>
    foreseen.foresee(field, operation, { options: optionsOf(field) })
  );

  return {
    dispose() {
      isDisposed = true;
      stopClearing();
      if (placing !== null) clearTimeout(placing);
      for (const waited of waitsForNewRows) clearTimeout(waited);
      markActive(null);
      document.removeEventListener("pointerdown", leaveTheWayOnAPressElsewhere, true);
      document.removeEventListener("click", leaveAClickThatMissedItsRow, true);
      document.removeEventListener("pointermove", followThePointer, true);
      document.removeEventListener("focusin", followTheFocus, true);
      document.removeEventListener("keydown", focusTheToolbar, true);
      stopHearingChanges();
      stopHearingDone();
      stopHearingNotSaved();
      stopForeseeing();
      foreseen.dispose();
      picker.remove();
      toolbar.dispose();
      targets.dispose();
    },
  };
}
