import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { EditStatus } from "./editTransport.js";

import { CHANGED_ELSEWHERE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";

export type SavedDocument = { name: string; href: string; open(event: MouseEvent): void };

export type StatusNotice = {
  label: string;
  hasFailed?: boolean;
  asksToReload?: boolean;
  staysUntilDismissed?: boolean;
  document?: SavedDocument | null;
  opens?: SavedDocument | null;
  action?: { label: string; run(): void };
};

export type KeptClear = () => readonly DOMRect[];

export interface SaveStatus {
  follow(element: Element, keptClear?: KeptClear): void;
  placeAgain(): void;
  show(status: EditStatus, refusal?: SaveRefusal, saved?: SavedDocument | null): void;
  notify(notice: StatusNotice): void;
  withdrawTheAction(): void;
  remove(): void;
  withdraw(label: string): void;
}

type ShownStatus = {
  status: string;
  label: string;
  document: SavedDocument | null;
  button: { label: string; run(): void } | null;
  shownMs: number | null;
  isDismissable?: boolean;
};

export const DATA_VE_SAVE_STATUS_ATTR = "data-ve-save-status";

export const SAVED_SHOWN_MS = 2000;

export const SAVED_DOCUMENT_SHOWN_MS = SAVED_SHOWN_MS * 3;

export const NOTICE_SHOWN_MS = SAVED_SHOWN_MS * 4;

export const NOTICE_STATUS = "notice";

export const SHOWN_AFTER_HELD_MS = 1500;

const FAILED_STATUS: EditStatus = "failed";

const KEPT_OVER_A_NOTICE: ReadonlySet<EditStatus | null> = new Set<EditStatus>([
  "failed",
  "saving",
]);

const SAVED_DOCUMENT_LABEL = "Saved as a draft of";

const OPEN_LABEL = "Open";

const LABELS: Record<EditStatus, string> = {
  failed: "Not saved",
  "in-form": "In the admin form, not saved yet",
  saved: "Saved",
  saving: "Saving…",
  unsaved: "Unsaved changes",
};

export const REFUSAL_LABELS: Record<SaveRefusal, string> = {
  changed: "Changed elsewhere, reload the page",
  failed: LABELS.failed,
  locked: "Locked by another editor",
  "no-drafts": "This content has no drafts",
  "not-editable": "This field cannot be edited here",
  "signed-out": "Sign in to the admin to edit",
  unreadable: LABELS.failed,
};

const RETRY_LABEL = "Retry";

const RELOAD_LABEL = "Reload";

const labelOf = (status: EditStatus, refusal: SaveRefusal): string =>
  status === "failed" ? REFUSAL_LABELS[refusal] : LABELS[status];

const asksToReload = (status: EditStatus, refusal: SaveRefusal): boolean =>
  status === "failed" && refusal === CHANGED_ELSEWHERE;

const DISMISS_ATTR = "data-dismiss";

export const DISMISS_LABEL = "Dismiss";

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483647;
    pointer-events: none;
    --ve-surface: #ffffff;
    --ve-border: rgba(0, 0, 0, 0.1);
    --ve-text: #141414;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ve-surface: #222222;
      --ve-border: rgba(255, 255, 255, 0.1);
      --ve-text: #f5f5f5;
    }
  }
  :host,
  [role="status"] {
    box-sizing: border-box;
    width: max-content;
    max-width: calc(100vw - 16px);
  }
  [role="status"] {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
    padding: 7px 11px;
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 8px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.04), 0 8px 24px -6px rgba(0, 0, 0, 0.14);
    color: var(--ve-text);
    font: 500 13px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  [role="status"][data-status="failed"] {
    border-color: #f87171;
  }
  [role="status"][data-status="notice"] button {
    background: var(--ve-text);
    color: var(--ve-surface);
  }
  button {
    appearance: none;
    border: 0;
    margin: 0;
    padding: 4px 8px;
    border-radius: 6px;
    background: #f87171;
    color: #450a0a;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  button,
  a {
    pointer-events: auto;
  }
  button[${DISMISS_ATTR}] {
    padding: 2px 6px;
    background: transparent;
    color: inherit;
    font-size: 15px;
  }
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--ve-text);
    outline-offset: 1px;
  }
  span {
    min-width: 0;
    max-width: 22em;
    overflow: hidden;
    text-overflow: ellipsis;
    line-height: 1.2;
  }
  button,
  a {
    flex: none;
  }
  a {
    color: inherit;
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
<div role="status"><span></span><a target="_blank" rel="noopener noreferrer" hidden></a><button type="button" hidden></button><button type="button" ${DISMISS_ATTR} aria-label="${DISMISS_LABEL}" title="${DISMISS_LABEL}" hidden>×</button></div>
`;

const reloadThePage = (doc: Document) => () => doc.defaultView?.location.reload();

const GAP_PX = 8;

const CORNER_INSET_PX = 20;

const PLACED_PROPERTIES = ["top", "left", "right", "bottom"] as const;

const AUTO = "auto";

const isInView = (rect: DOMRect, view: Window): boolean =>
  (rect.width > 0 || rect.height > 0) && rect.bottom > 0 && rect.top < view.innerHeight;

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

type Place = { left: number; top: number };

const NOTHING_KEPT_CLEAR: KeptClear = () => [];

const IN_THE_CORNER = "corner";

const liesOver = ({ left, top }: Place, { height, width }: DOMRect, taken: DOMRect): boolean =>
  left < taken.right && taken.left < left + width && top < taken.bottom && taken.top < top + height;

const placesBeside = (taken: DOMRect, wanted: Place, box: DOMRect): Place[] => [
  { left: taken.right + GAP_PX, top: taken.top },
  { left: taken.left - GAP_PX - box.width, top: taken.top },
  { left: wanted.left, top: taken.bottom + GAP_PX },
  { left: wanted.left, top: taken.top - GAP_PX - box.height },
];

export function createSaveStatus(
  doc: Document,
  onRetry: () => void,
  onReload: () => void = reloadThePage(doc)
): SaveStatus {
  let host: HTMLElement | null = null;
  let hiding: ReturnType<typeof setTimeout> | null = null;
  let runButton: (() => void) | null = null;
  let shownSave: EditStatus | null = null;
  let shownKind: string | null = null;
  let shownDocument: SavedDocument | null = null;
  let edited: Element | null = null;
  let keptClear = NOTHING_KEPT_CLEAR;
  let placedAt: Place | typeof IN_THE_CORNER | null = null;
  let keepsItsPlace = false;
  let leftToShowMs: number | null = null;
  let hidesAt = 0;
  let shownLabel: string | null = null;
  let isUnderThePointer = false;
  const view = doc.defaultView ?? window;

  const placeInTheCorner = (placed: HTMLElement) => {
    for (const property of PLACED_PROPERTIES) placed.style.removeProperty(property);
  };

  const clearOfWhatIsTaken = (wanted: Place, box: DOMRect): Place | null => {
    const taken = keptClear();
    const fitsTheView = ({ left, top }: Place): boolean =>
      left >= GAP_PX &&
      top >= GAP_PX &&
      left + box.width <= view.innerWidth - GAP_PX &&
      top + box.height <= view.innerHeight - GAP_PX;
    const isFree = (at: Place): boolean => !taken.some((rect) => liesOver(at, box, rect));
    if (isFree(wanted)) return wanted;
    const beside = taken
      .filter((rect) => liesOver(wanted, box, rect))
      .flatMap((rect) => placesBeside(rect, wanted, box))
      .find((at) => fitsTheView(at) && isFree(at));
    return beside ?? null;
  };

  const freeCornerFor = (box: DOMRect): Place | null => {
    const taken = keptClear();
    const lastLeft = view.innerWidth - box.width - CORNER_INSET_PX;
    const lastTop = view.innerHeight - box.height - CORNER_INSET_PX;
    const corners: Place[] = [
      { left: lastLeft, top: lastTop },
      { left: CORNER_INSET_PX, top: lastTop },
      { left: lastLeft, top: CORNER_INSET_PX },
      { left: CORNER_INSET_PX, top: CORNER_INSET_PX },
    ];
    const [ownCorner] = corners;
    const free = corners.find((corner) => !taken.some((rect) => liesOver(corner, box, rect)));
    return free === ownCorner ? null : (free ?? null);
  };

  const fitsTheViewAt = (at: Place | typeof IN_THE_CORNER, box: DOMRect): boolean =>
    at === IN_THE_CORNER ||
    (at.left >= GAP_PX &&
      at.top >= GAP_PX &&
      at.left + box.width <= view.innerWidth - GAP_PX &&
      at.top + box.height <= view.innerHeight - GAP_PX);

  const liesClearAt = (at: Place | typeof IN_THE_CORNER, box: DOMRect): boolean =>
    at === IN_THE_CORNER || !keptClear().some((rect) => liesOver(at, box, rect));

  const staysWhereItIs = (box: DOMRect): boolean =>
    keepsItsPlace && placedAt !== null && fitsTheViewAt(placedAt, box);

  const placeFor = (box: DOMRect): Place | null => {
    const rect = edited?.isConnected ? edited.getBoundingClientRect() : null;
    if (!rect || !isInView(rect, view)) return null;
    const below = rect.bottom + GAP_PX;
    const fitsBelow = below + box.height <= view.innerHeight - GAP_PX;
    const top = fitsBelow ? below : Math.max(GAP_PX, rect.top - GAP_PX - box.height);
    const left = within(rect.left, GAP_PX, view.innerWidth - box.width - GAP_PX);
    return clearOfWhatIsTaken({ left, top }, box) ?? freeCornerFor(box);
  };

  const place = () => {
    if (!host) return;
    const box = host.getBoundingClientRect();
    if (staysWhereItIs(box)) return;
    const free = placeFor(box);
    placedAt = free ?? IN_THE_CORNER;
    if (!free) {
      placeInTheCorner(host);
      return;
    }
    Object.assign(host.style, {
      bottom: AUTO,
      left: `${free.left}px`,
      right: AUTO,
      top: `${free.top}px`,
    });
  };

  const placeTheNotice = () => {
    const box = host?.getBoundingClientRect();
    if (box && placedAt !== null && !liesClearAt(placedAt, box)) placedAt = null;
    place();
  };

  const placeAnew = () => {
    placedAt = null;
    place();
  };

  const stopHiding = () => {
    if (hiding !== null) clearTimeout(hiding);
    hiding = null;
  };

  const remove = () => {
    stopHiding();
    leftToShowMs = null;
    isUnderThePointer = false;
    view.removeEventListener("scroll", place, true);
    view.removeEventListener("resize", placeAnew);
    host?.remove();
    host = null;
    shownLabel = null;
    shownSave = null;
    placedAt = null;
    keepsItsPlace = false;
  };

  const isHeldByTheEditor = (): boolean =>
    isUnderThePointer || Boolean(host?.shadowRoot?.activeElement);

  const hideAfter = (ms: number) => {
    stopHiding();
    leftToShowMs = ms;
    if (isHeldByTheEditor()) return;
    hidesAt = Date.now() + ms;
    hiding = setTimeout(remove, ms);
  };

  const keepWhileHeld = () => {
    if (hiding === null) return;
    leftToShowMs = Math.max(hidesAt - Date.now(), 0);
    stopHiding();
  };

  const hideOnceLetGo = () => {
    if (hiding !== null || leftToShowMs === null || isHeldByTheEditor()) return;
    hideAfter(Math.max(leftToShowMs, SHOWN_AFTER_HELD_MS));
  };

  const holdUnderThePointer = (isUnder: boolean) => {
    isUnderThePointer = isUnder;
    if (isUnder) keepWhileHeld();
    else hideOnceLetGo();
  };

  const mount = (): HTMLElement => {
    const mounted = doc.createElement("div");
    mounted.setAttribute(DATA_VE_SAVE_STATUS_ATTR, "");
    mounted.setAttribute(DATA_VE_LAYER_ATTR, "status");
    const shadow = mounted.attachShadow({ mode: "open" });
    shadow.innerHTML = TEMPLATE;
    shadow.querySelector("button")?.addEventListener("click", () => runButton?.());
    shadow.querySelector(`[${DISMISS_ATTR}]`)?.addEventListener("click", () => remove());
    shadow.querySelector("a")?.addEventListener("click", (event) => {
      shownDocument?.open(event);
    });
    mounted.addEventListener("pointerenter", () => holdUnderThePointer(true));
    mounted.addEventListener("pointerleave", () => holdUnderThePointer(false));
    mounted.addEventListener("focusin", keepWhileHeld);
    mounted.addEventListener("focusout", () => queueMicrotask(hideOnceLetGo));
    doc.body.append(mounted);
    view.addEventListener("scroll", place, { capture: true, passive: true });
    view.addEventListener("resize", placeAnew, { passive: true });
    return mounted;
  };

  const takenOnce = ({ label, run }: { label: string; run(): void }) => ({
    label,
    run() {
      const control = host?.shadowRoot?.querySelector("button");
      runButton = null;
      if (control) control.hidden = true;
      run();
    },
  });

  const retryOrReload = (isReloadAsked: boolean): ShownStatus["button"] =>
    isReloadAsked ? { label: RELOAD_LABEL, run: onReload } : { label: RETRY_LABEL, run: onRetry };

  const display = ({
    button,
    document,
    isDismissable = false,
    label,
    shownMs,
    status,
  }: ShownStatus) => {
    stopHiding();
    host ??= mount();
    const shadow = host.shadowRoot;
    const text = shadow?.querySelector("span");
    const control = shadow?.querySelector("button");
    const link = shadow?.querySelector("a");
    shownDocument = document;
    runButton = button?.run ?? null;
    shownKind = status;
    shadow?.querySelector('[role="status"]')?.setAttribute("data-status", status);
    if (text) text.textContent = label;
    shownLabel = label;
    if (link) {
      link.hidden = document === null;
      link.textContent = OPEN_LABEL;
      if (document) link.href = document.href;
      else link.removeAttribute("href");
    }
    if (control) {
      control.hidden = button === null;
      control.textContent = button?.label ?? "";
    }
    const dismiss = shadow?.querySelector<HTMLButtonElement>(`[${DISMISS_ATTR}]`);
    if (dismiss) dismiss.hidden = !isDismissable;
    placeTheNotice();
    leftToShowMs = null;
    if (shownMs !== null) hideAfter(shownMs);
  };

  return {
    follow(element, clearOf = NOTHING_KEPT_CLEAR) {
      edited = element;
      keptClear = clearOf;
      place();
    },
    placeAgain: place,
    notify({
      action,
      asksToReload: isReloadAsked = false,
      document = null,
      hasFailed = false,
      label,
      opens = null,
      staysUntilDismissed = false,
    }) {
      if (KEPT_OVER_A_NOTICE.has(shownSave)) return;
      shownSave = null;
      if (!keepsItsPlace) placedAt = null;
      keepsItsPlace = true;
      display({
        button: isReloadAsked ? retryOrReload(true) : action ? takenOnce(action) : null,
        document: document ?? opens,
        isDismissable: isReloadAsked || staysUntilDismissed,
        label: document ? `${SAVED_DOCUMENT_LABEL} ${document.name}` : label,
        shownMs: isReloadAsked || staysUntilDismissed ? null : NOTICE_SHOWN_MS,
        status: hasFailed ? FAILED_STATUS : NOTICE_STATUS,
      });
    },
    remove,
    withdrawTheAction() {
      if (shownKind !== NOTICE_STATUS) return;
      runButton = null;
      const control = host?.shadowRoot?.querySelector("button");
      if (control) control.hidden = true;
    },
    withdraw(label) {
      if (shownLabel === label) remove();
    },
    show(status, refusal = SAVE_FAILED, saved = null) {
      const document = status === "saved" ? saved : null;
      const savedShownMs = document ? SAVED_DOCUMENT_SHOWN_MS : SAVED_SHOWN_MS;
      shownSave = status;
      keepsItsPlace = false;
      display({
        button: status === FAILED_STATUS ? retryOrReload(asksToReload(status, refusal)) : null,
        document,
        label: document ? `${SAVED_DOCUMENT_LABEL} ${document.name}` : labelOf(status, refusal),
        shownMs: status === "saved" ? savedShownMs : null,
        status,
      });
    },
  };
}
