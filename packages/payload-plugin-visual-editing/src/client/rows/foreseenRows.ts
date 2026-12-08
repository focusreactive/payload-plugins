import type {
  VeDocument,
  VeRowOperation,
  VeRowOperationAnswer,
  VeRowOptions,
} from "../../shared/protocol.js";
import type { RowRenderer } from "./rowRenderer.js";
import type { PageRow, RowTargets } from "./rowTargets.js";

import { DATA_VE_ROW_HIDDEN_ATTR } from "../../shared/protocol.js";
import { rowsFieldAddressOf } from "../../shared/rowOperation.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { withoutMarker } from "../../shared/stegaText.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";

export type FieldOfForeseenRows = VeDocument & { path: string };

export type Foresight = { settle(answer: VeRowOperationAnswer): void };

export type ForeseenOperation = { options?: VeRowOptions | null; label?: string };

export interface ForeseenRows {
  foresee(
    field: FieldOfForeseenRows,
    operation: VeRowOperation,
    told?: ForeseenOperation
  ): Foresight;
  isForeseeing(field: FieldOfForeseenRows): boolean;
  takeBackTheSettled(document: VeDocument): void;
  release(field: FieldOfForeseenRows, rowId: string): void;
  dispose(): void;
}

export type Box = { x: number; y: number; width: number; height: number };

export type LayoutOf = (element: HTMLElement) => Box;

export const DATA_VE_FORESEEN_ATTR = "data-ve-foreseen";

export const DATA_VE_FORESEEN_MOVE_ATTR = "data-ve-foreseen-move";

export const DATA_VE_FORESEEN_GROW_ATTR = "data-ve-foreseen-grow";

export const DATA_VE_GHOST_ATTR = "data-ve-ghost";

export const GHOST_LAYER = "ghost";

export const FORESEEN_GONE = "gone";

export const FORESEEN_HIDDEN = "hidden";

export const FORESEEN_SHOWN = "shown";

export const FORESEEN_KEPT_MS = 8000;

export const FORESEEN_MOVE_MS = 180;

const STYLE_LAYER = "foreseen";

const NEW_ROW = "\u0000new-row-";

const LEAST_SHIFT_PX = 0.5;

const LAYOUT_SLACK_PX = 1;

const SKELETON_MIN_HEIGHT_PX = 48;

const SKELETON_MAX_HEIGHT_PX = 240;

const ROW_IS_GONE = -1;

type StoredRows = { order: readonly string[]; hidden: ReadonlySet<string> };

type Removal = { rowId: string; before: string | null; after: string | null };

type Step = {
  operation: VeRowOperation;
  newRowId: string | null;
  removal: Removal | null;
  settledAt: number | null;
  awaitsItsRow: boolean;
};

type FieldView = {
  base: StoredRows;
  unshown: Set<string>;
  steps: Step[];
};

type Drawing = () => HTMLElement;

type Offset = { x: number; y: number };

type Growth = { from: number; to: number; hasStarted: boolean };

const isNewRow = (rowId: string): boolean => rowId.startsWith(NEW_ROW);

const AWAITS_ITS_ROW: ReadonlySet<VeRowOperation["type"]> = new Set(["add", "duplicate"]);

const settledCountOf = ({ steps }: FieldView): number => {
  const unsettled = steps.findIndex(({ settledAt }) => settledAt === null);
  return unsettled === ROW_IS_GONE ? steps.length : unsettled;
};

const givenUpCountOf = ({ steps }: FieldView): number => {
  const held = steps.findIndex(({ awaitsItsRow, settledAt }) => settledAt === null || awaitsItsRow);
  return held === ROW_IS_GONE ? steps.length : held;
};

const pageBoxOf: LayoutOf = (element) => {
  let x = 0;
  let y = 0;
  for (
    let at: HTMLElement | null = element;
    at;
    at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null
  ) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return { height: element.offsetHeight, width: element.offsetWidth, x, y };
};

const inDocumentOrder = <Item extends { root: HTMLElement }>(items: readonly Item[]): Item[] =>
  [...items].sort((one, other) =>
    one.root === other.root
      ? 0
      : one.root.compareDocumentPosition(other.root) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1
  );

const inserted = (
  order: readonly string[],
  rowId: string,
  beside: string | null,
  side: "before" | "after"
): string[] => {
  const at = beside === null ? ROW_IS_GONE : order.indexOf(beside);
  if (at === ROW_IS_GONE) return side === "before" ? [rowId, ...order] : [...order, rowId];
  const index = side === "before" ? at : at + 1;
  return [...order.slice(0, index), rowId, ...order.slice(index)];
};

const removalOf = (order: readonly string[], rowId: string): Removal => {
  const at = order.indexOf(rowId);
  return { after: order[at + 1] ?? null, before: order[at - 1] ?? null, rowId };
};

const withHidden = (hidden: ReadonlySet<string>, rowId: string, isHidden: boolean) => {
  const next = new Set(hidden);
  if (isHidden) next.add(rowId);
  else next.delete(rowId);
  return next;
};

type Removals = ReadonlyMap<string, Removal>;

const applied = (rows: StoredRows, step: Step, removals: Removals): StoredRows => {
  const { operation, newRowId } = step;
  const { hidden, order } = rows;
  if (operation.type === "move") {
    const from = order.indexOf(operation.rowId);
    const to = from + operation.by;
    if (from === ROW_IS_GONE || to < 0 || to >= order.length) return rows;
    const next = [...order];
    next[from] = order[to] as string;
    next[to] = operation.rowId;
    return { hidden, order: next };
  }
  if (operation.type === "setVisibility") {
    return { hidden: withHidden(hidden, operation.rowId, operation.hidden), order };
  }
  if (operation.type === "remove") {
    return { hidden, order: order.filter((rowId) => rowId !== operation.rowId) };
  }
  if (newRowId === null) return rows;
  if (operation.type === "duplicate") {
    if (!order.includes(operation.rowId)) return rows;
    return {
      hidden: hidden.has(operation.rowId) ? withHidden(hidden, newRowId, true) : hidden,
      order: inserted(order, newRowId, operation.rowId, "after"),
    };
  }
  if (operation.type === "add") {
    return { hidden, order: inserted(order, newRowId, operation.beside, operation.side) };
  }
  const removal = removals.get(operation.token);
  if (!removal) return rows;
  const placed =
    removal.before !== null && order.includes(removal.before)
      ? inserted(order, newRowId, removal.before, "after")
      : inserted(order, newRowId, removal.after, "before");
  return { hidden, order: placed };
};

const strippedCopyOf = (root: HTMLElement): HTMLElement => {
  const copy = root.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("*")]) {
    for (const { name, value } of [...element.attributes]) {
      if (name.startsWith("data-ve") || name === "id" || name === "autoplay") {
        element.removeAttribute(name);
      } else {
        const cleaned = withoutMarker(value);
        if (cleaned !== value) element.setAttribute(name, cleaned);
      }
    }
  }
  const walker = root.ownerDocument.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const cleaned = withoutMarker(text.nodeValue ?? "");
    if (cleaned !== text.nodeValue) text.nodeValue = cleaned;
  }
  return copy;
};

const skeletonOf = (label: string, beside: HTMLElement | null, layoutOf: LayoutOf) => {
  const skeleton = document.createElement("div");
  const height = beside ? layoutOf(beside).height : 0;
  skeleton.textContent = label;
  Object.assign(skeleton.style, {
    alignItems: "center",
    border: "1px dashed currentColor",
    borderRadius: "4px",
    boxSizing: "border-box",
    display: "flex",
    font: "500 14px/1.4 system-ui, sans-serif",
    height: `${Math.min(Math.max(height, SKELETON_MIN_HEIGHT_PX), SKELETON_MAX_HEIGHT_PX)}px`,
    justifyContent: "center",
    opacity: "0.6",
  });
  return skeleton;
};

const placeGhost = (ghost: HTMLElement, after: HTMLElement | null, before: HTMLElement | null) => {
  if (after) {
    if (after.nextElementSibling !== ghost) after.after(ghost);
    return;
  }
  if (before && before.previousElementSibling !== ghost) before.before(ghost);
};

const mark = (element: HTMLElement, value: string | null) => {
  if (element.getAttribute(DATA_VE_FORESEEN_ATTR) === value) return;
  if (value === null) element.removeAttribute(DATA_VE_FORESEEN_ATTR);
  else element.setAttribute(DATA_VE_FORESEEN_ATTR, value);
};

const visibilityMarkOf = (root: HTMLElement, isHidden: boolean): string | null => {
  const isShownHidden = root.hasAttribute(DATA_VE_ROW_HIDDEN_ATTR);
  if (isHidden === isShownHidden) return null;
  return isHidden ? FORESEEN_HIDDEN : FORESEEN_SHOWN;
};

const desiredPlaces = (natural: readonly Box[], desired: readonly Box[]): Offset[] => {
  const [first] = natural;
  if (!first) return [];
  const isColumn = natural.every((box, position) => {
    const previous = natural[position - 1];
    return !previous || box.y >= previous.y + previous.height - LAYOUT_SLACK_PX;
  });
  const isRow = natural.every((box, position) => {
    const previous = natural[position - 1];
    return !previous || box.x >= previous.x + previous.width - LAYOUT_SLACK_PX;
  });
  if (!isColumn && !isRow) return desired.map((_box, position) => natural[position] ?? first);
  const gapAfter = (position: number): number => {
    const box = natural[position] as Box;
    const next = natural[position + 1];
    if (!next) return 0;
    return isColumn ? next.y - (box.y + box.height) : next.x - (box.x + box.width);
  };
  let at = isColumn ? first.y : first.x;
  return desired.map((box, position) => {
    const place = isColumn ? { x: box.x, y: at } : { x: at, y: box.y };
    at += (isColumn ? box.height : box.width) + gapAfter(position);
    return place;
  });
};

const STYLE = (isStill: boolean, moves: readonly string[], grows: readonly string[]) => `
[${DATA_VE_FORESEEN_ATTR}="${FORESEEN_GONE}"] { display: none !important; }
[${DATA_VE_FORESEEN_ATTR}="${FORESEEN_HIDDEN}"] { opacity: 0.45 !important; filter: grayscale(1) !important; }
[${DATA_VE_FORESEEN_ATTR}="${FORESEEN_SHOWN}"] { opacity: 1 !important; border-style: solid !important; }
[${DATA_VE_GHOST_ATTR}] { pointer-events: none !important; user-select: none !important; opacity: 0.6; }
@media (prefers-reduced-motion: no-preference) {
  [${DATA_VE_GHOST_ATTR}] { animation: ve-foreseen-pulse 1.2s ease-in-out infinite; }
  ${isStill ? "" : `[${DATA_VE_FORESEEN_MOVE_ATTR}] { transition: transform ${FORESEEN_MOVE_MS}ms ease !important; }`}
  ${isStill ? "" : `[${DATA_VE_FORESEEN_GROW_ATTR}] { transition: height ${FORESEEN_MOVE_MS}ms ease !important; }`}
  ${grows.join("\n  ")}
}
@keyframes ve-foreseen-pulse { 50% { opacity: 0.35; } }
${moves.join("\n")}
`;

export function createForeseenRows(
  targets: RowTargets,
  layoutOf: LayoutOf = pageBoxOf,
  renderer: RowRenderer | null = null
): ForeseenRows {
  const views = new Map<string, FieldView>();
  const removals = new Map<string, Removal>();
  const drawings = new Map<string, Drawing>();
  const ghosts = new Map<string, HTMLElement>();
  const offsets = new Map<HTMLElement, Offset>();
  const grows = new Map<HTMLElement, Growth>();
  const keptUntil = new Map<string, ReturnType<typeof setTimeout>>();
  let newRows = 0;
  let isStill = true;
  let calming: number | null = null;
  let growing: ReturnType<typeof setTimeout> | null = null;

  const style = document.createElement("style");
  style.setAttribute(DATA_VE_LAYER_ATTR, STYLE_LAYER);
  document.head.append(style);

  const writeStyle = () => {
    let token = 0;
    const moves: string[] = [];
    for (const [element, { x, y }] of offsets) {
      token += 1;
      const name = String(token);
      if (element.getAttribute(DATA_VE_FORESEEN_MOVE_ATTR) !== name) {
        element.setAttribute(DATA_VE_FORESEEN_MOVE_ATTR, name);
      }
      moves.push(
        `[${DATA_VE_FORESEEN_MOVE_ATTR}="${name}"] { transform: translate(${x}px, ${y}px) !important; }`
      );
    }
    const growRules = [...grows].map(([element, { from, hasStarted, to }]) => {
      token += 1;
      const name = String(token);
      if (element.getAttribute(DATA_VE_FORESEEN_GROW_ATTR) !== name) {
        element.setAttribute(DATA_VE_FORESEEN_GROW_ATTR, name);
      }
      return `[${DATA_VE_FORESEEN_GROW_ATTR}="${name}"] { height: ${hasStarted ? to : from}px !important; overflow: hidden !important; }`;
    });
    const text = STYLE(isStill, moves, growRules);
    if (style.textContent !== text) style.textContent = text;
  };

  const stopGrowing = () => {
    if (growing !== null) clearTimeout(growing);
    growing = null;
    for (const element of grows.keys()) element.removeAttribute(DATA_VE_FORESEEN_GROW_ATTR);
    grows.clear();
  };

  const calmDown = () => {
    if (calming !== null) cancelAnimationFrame(calming);
    calming = requestAnimationFrame(() => {
      calming = requestAnimationFrame(() => {
        calming = null;
        isStill = false;
        for (const growth of grows.values()) growth.hasStarted = true;
        writeStyle();
        if (grows.size === 0) return;
        if (growing !== null) clearTimeout(growing);
        growing = setTimeout(() => {
          stopGrowing();
          writeStyle();
        }, FORESEEN_MOVE_MS);
      });
    });
  };

  const shownRowsOf = (fieldAddress: string): PageRow[] =>
    inDocumentOrder(targets.rowsOf(fieldAddress));

  const expectedOf = (view: FieldView, upTo = view.steps.length): StoredRows =>
    view.steps.slice(0, upTo).reduce((rows, step) => applied(rows, step, removals), view.base);

  const rowsOfThePage = (shown: readonly PageRow[]): StoredRows => ({
    hidden: new Set(
      shown
        .filter(({ root }) => root.hasAttribute(DATA_VE_ROW_HIDDEN_ATTR))
        .map(({ rowId }) => rowId)
    ),
    order: shown.map(({ rowId }) => rowId),
  });

  const showsThe = (view: FieldView, expected: StoredRows, shown: readonly PageRow[]): boolean => {
    const shownIds = shown.map(({ rowId }) => rowId);
    const awaited = expected.order.filter(
      (rowId) => !view.unshown.has(rowId) && !expected.hidden.has(rowId)
    );
    if (awaited.some(isNewRow)) return false;
    const isInOrder = shownIds
      .filter((rowId) => expected.order.includes(rowId))
      .every((rowId, position, all) => {
        const next = all[position + 1];
        return next === undefined || expected.order.indexOf(rowId) < expected.order.indexOf(next);
      });
    const changedVisibility = new Set(
      view.steps.flatMap(({ operation }) =>
        operation.type === "setVisibility" ? [operation.rowId] : []
      )
    );
    return (
      isInOrder &&
      shownIds.every((rowId) => expected.order.includes(rowId)) &&
      awaited.every((rowId) => shownIds.includes(rowId)) &&
      shown.every(
        ({ root, rowId }) =>
          !changedVisibility.has(rowId) ||
          root.hasAttribute(DATA_VE_ROW_HIDDEN_ATTR) === expected.hidden.has(rowId)
      )
    );
  };

  const forgetSteps = (view: FieldView, count: number) => {
    view.base = expectedOf(view, count);
    view.steps = view.steps.slice(count);
  };

  const reconcile = (fieldAddress: string, view: FieldView) => {
    const shown = shownRowsOf(fieldAddress);
    for (let count = settledCountOf(view); count > 0; count -= 1) {
      if (showsThe(view, expectedOf(view, count), shown)) {
        forgetSteps(view, count);
        return;
      }
    }
  };

  const dropGhost = (rowId: string, ghost: HTMLElement) => {
    ghost.remove();
    renderer?.release(ghost);
    ghosts.delete(rowId);
  };

  const ghostOf = (rowId: string, drawing: Drawing): HTMLElement => {
    const known = ghosts.get(rowId);
    if (known) return known;
    const ghost = drawing();
    ghost.setAttribute(DATA_VE_GHOST_ATTR, "");
    ghost.setAttribute(DATA_VE_LAYER_ATTR, GHOST_LAYER);
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghosts.set(rowId, ghost);
    return ghost;
  };

  const drawField = (fieldAddress: string, view: FieldView, moved: Map<HTMLElement, Offset>) => {
    const shown = shownRowsOf(fieldAddress);
    const desired = expectedOf(view);
    const rootOf = new Map(shown.map(({ root, rowId }) => [rowId, root]));
    for (const { root, rowId } of shown) {
      mark(
        root,
        desired.order.includes(rowId)
          ? visibilityMarkOf(root, desired.hidden.has(rowId))
          : FORESEEN_GONE
      );
    }
    const placed = new Map<string, HTMLElement>();
    desired.order.forEach((rowId, position) => {
      const root = rootOf.get(rowId);
      if (root) {
        placed.set(rowId, root);
        return;
      }
      const drawing = drawings.get(rowId);
      if (!drawing) return;
      const ghost = ghostOf(rowId, drawing);
      const after = [...desired.order.slice(0, position)]
        .reverse()
        .map((earlier) => placed.get(earlier))
        .find((element) => element !== undefined);
      const before = desired.order
        .slice(position + 1)
        .map((later) => rootOf.get(later))
        .find((element) => element !== undefined);
      placeGhost(ghost, after ?? null, after ? null : (before ?? null));
      placed.set(rowId, ghost);
    });
    const items = [...placed.values()].filter((element) => element.isConnected);
    const natural = inDocumentOrder(items.map((root) => ({ root }))).map(({ root }) => root);
    const naturalBoxes = natural.map(layoutOf);
    const boxOf = new Map(
      natural.map((element, position) => [element, naturalBoxes[position] as Box])
    );
    const desiredBoxes = items.map((element) => boxOf.get(element) as Box);
    const places = desiredPlaces(naturalBoxes, desiredBoxes);
    items.forEach((element, position) => {
      const box = boxOf.get(element) as Box;
      const place = places[position];
      if (!place) return;
      const offset = { x: place.x - box.x, y: place.y - box.y };
      if (Math.abs(offset.x) > LEAST_SHIFT_PX || Math.abs(offset.y) > LEAST_SHIFT_PX) {
        moved.set(element, offset);
      }
    });
  };

  const draw = (isCausedByThePage: boolean) => {
    const moved = new Map<HTMLElement, Offset>();
    const kept = new Set<string>();
    const rowsOfTheViews = [...views.keys()].flatMap((fieldAddress) =>
      targets.rowsOf(fieldAddress)
    );
    for (const [fieldAddress, view] of views) {
      if (view.steps.length === 0) {
        views.delete(fieldAddress);
        continue;
      }
      drawField(fieldAddress, view, moved);
      for (const rowId of expectedOf(view).order) kept.add(rowId);
    }
    const handedOver = new Map<HTMLElement, number>();
    for (const [rowId, ghost] of ghosts) {
      const isStillAwaited = kept.has(rowId);
      const shownByThePage = rowsOfTheViews.find((row) => row.rowId === rowId)?.root;
      if (!isStillAwaited || shownByThePage) {
        if (shownByThePage && ghost.isConnected) {
          handedOver.set(shownByThePage, layoutOf(ghost).height);
        }
        dropGhost(rowId, ghost);
      }
    }
    for (const [root, from] of handedOver) {
      const to = layoutOf(root).height;
      if (Math.abs(to - from) > LEAST_SHIFT_PX) grows.set(root, { from, hasStarted: false, to });
    }
    for (const element of offsets.keys()) {
      if (!moved.has(element)) element.removeAttribute(DATA_VE_FORESEEN_MOVE_ATTR);
    }
    offsets.clear();
    for (const [element, offset] of moved) offsets.set(element, offset);
    for (const element of document.querySelectorAll<HTMLElement>(`[${DATA_VE_FORESEEN_ATTR}]`)) {
      const isOfAView = [...views.keys()].some((fieldAddress) =>
        targets.rowsOf(fieldAddress).some(({ root }) => root === element)
      );
      if (!isOfAView) element.removeAttribute(DATA_VE_FORESEEN_ATTR);
    }
    if (isCausedByThePage) {
      isStill = true;
      writeStyle();
      calmDown();
      return;
    }
    writeStyle();
  };

  const keepNoLongerThan = (fieldAddress: string) => {
    const known = keptUntil.get(fieldAddress);
    if (known !== undefined) clearTimeout(known);
    keptUntil.delete(fieldAddress);
    const view = views.get(fieldAddress);
    const settledAt = view?.steps[0]?.settledAt;
    if (!view || settledAt === undefined || settledAt === null || givenUpCountOf(view) === 0) {
      return;
    }
    const giveUp = setTimeout(
      () => {
        keptUntil.delete(fieldAddress);
        forgetSteps(view, givenUpCountOf(view));
        draw(true);
        keepNoLongerThan(fieldAddress);
      },
      Math.max(settledAt + FORESEEN_KEPT_MS - Date.now(), 0)
    );
    keptUntil.set(fieldAddress, giveUp);
  };

  const followThePage = () => {
    for (const [fieldAddress, view] of views) {
      reconcile(fieldAddress, view);
      keepNoLongerThan(fieldAddress);
    }
    draw(true);
  };

  const stopFollowing = targets.onChange(followThePage);

  const viewOf = (field: FieldOfForeseenRows, options: VeRowOptions | null | undefined) => {
    const fieldAddress = rowsFieldAddressOf(field);
    const known = views.get(fieldAddress);
    if (known) return known;
    const shown = shownRowsOf(fieldAddress);
    const ofThePage = rowsOfThePage(shown);
    const base = options
      ? { hidden: new Set(options.hiddenRowIds), order: options.rowIds }
      : ofThePage;
    const view: FieldView = {
      base,
      steps: [],
      unshown: new Set(base.order.filter((rowId) => !ofThePage.order.includes(rowId))),
    };
    views.set(fieldAddress, view);
    return view;
  };

  const drawingFor = (
    field: FieldOfForeseenRows,
    operation: VeRowOperation,
    label: string | undefined
  ): Drawing | null => {
    const shown = shownRowsOf(rowsFieldAddressOf(field));
    const rootOf = (rowId: string | null) =>
      shown.find((row) => row.rowId === rowId)?.root ?? ghosts.get(rowId ?? "") ?? null;
    if (operation.type === "duplicate") {
      const source = rootOf(operation.rowId);
      return source ? () => strippedCopyOf(source) : null;
    }
    if (operation.type === "add") {
      const beside = rootOf(operation.beside) ?? shown.at(-1)?.root ?? null;
      const { blockType, templateId } = operation;
      return () => {
        const skeleton = skeletonOf(label ?? "", beside, layoutOf);
        renderer?.fill(skeleton, {
          ...field,
          ...(blockType !== undefined && { blockType }),
          ...(templateId !== undefined && { templateId }),
        });
        return skeleton;
      };
    }
    if (operation.type !== "restore") return null;
    const removal = removals.get(operation.token);
    return removal ? (drawings.get(removal.rowId) ?? null) : null;
  };

  return {
    dispose() {
      stopFollowing();
      for (const giveUp of keptUntil.values()) clearTimeout(giveUp);
      if (calming !== null) cancelAnimationFrame(calming);
      stopGrowing();
      views.clear();
      for (const ghost of ghosts.values()) {
        ghost.remove();
        renderer?.release(ghost);
      }
      for (const element of document.querySelectorAll(
        `[${DATA_VE_FORESEEN_ATTR}], [${DATA_VE_FORESEEN_MOVE_ATTR}]`
      )) {
        element.removeAttribute(DATA_VE_FORESEEN_ATTR);
        element.removeAttribute(DATA_VE_FORESEEN_MOVE_ATTR);
      }
      style.remove();
    },
    foresee(field, operation, { label, options } = {}) {
      const fieldAddress = rowsFieldAddressOf(field);
      const view = viewOf(field, options);
      const makesARow =
        operation.type === "add" || operation.type === "duplicate" || operation.type === "restore";
      newRows += 1;
      const newRowId = makesARow ? `${NEW_ROW}${newRows}` : null;
      const drawing = drawingFor(field, operation, label);
      if (newRowId !== null && drawing) drawings.set(newRowId, drawing);
      const before = expectedOf(view);
      const step: Step = {
        newRowId,
        operation,
        awaitsItsRow: false,
        removal: operation.type === "remove" ? removalOf(before.order, operation.rowId) : null,
        settledAt: null,
      };
      if (operation.type === "remove") {
        const root = shownRowsOf(fieldAddress).find(({ rowId }) => rowId === operation.rowId)?.root;
        if (root) {
          const copy = strippedCopyOf(root);
          drawings.set(operation.rowId, () => copy.cloneNode(true) as HTMLElement);
        }
      }
      view.steps.push(step);
      isStill = false;
      draw(false);
      let isSettled = false;
      return {
        settle(answer) {
          if (isSettled) return;
          isSettled = true;
          if (!answer.ok) {
            view.steps = view.steps.filter((kept) => kept !== step);
          } else {
            step.settledAt = Date.now();
            if (step.removal && answer.restoreToken !== undefined) {
              removals.set(answer.restoreToken, step.removal);
            }
            if (newRowId !== null && answer.newRowId !== undefined) {
              const drawn = drawings.get(newRowId);
              const ghost = ghosts.get(newRowId);
              drawings.delete(newRowId);
              ghosts.delete(newRowId);
              step.newRowId = answer.newRowId;
              step.awaitsItsRow = AWAITS_ITS_ROW.has(operation.type);
              if (drawn) drawings.set(answer.newRowId, drawn);
              if (ghost) ghosts.set(answer.newRowId, ghost);
            }
            reconcile(fieldAddress, view);
          }
          keepNoLongerThan(fieldAddress);
          draw(answer.ok);
        },
      };
    },
    isForeseeing: (field) => (views.get(rowsFieldAddressOf(field))?.steps.length ?? 0) > 0,
    takeBackTheSettled(document) {
      const documentAddress = documentAddressOf(document);
      for (const [fieldAddress, view] of views) {
        const [ofTheDocument] = JSON.parse(fieldAddress) as [string, string];
        if (ofTheDocument !== documentAddress) continue;
        view.steps = view.steps.filter(({ settledAt }) => settledAt === null);
        keepNoLongerThan(fieldAddress);
      }
      draw(false);
    },
    release(field, rowId) {
      const fieldAddress = rowsFieldAddressOf(field);
      const view = views.get(fieldAddress);
      const step = view?.steps.find((awaiting) => awaiting.newRowId === rowId);
      if (!view || !step) return;
      step.awaitsItsRow = false;
      view.unshown.add(rowId);
      drawings.delete(rowId);
      const ghost = ghosts.get(rowId);
      if (ghost) dropGhost(rowId, ghost);
      reconcile(fieldAddress, view);
      keepNoLongerThan(fieldAddress);
      draw(true);
    },
  };
}
