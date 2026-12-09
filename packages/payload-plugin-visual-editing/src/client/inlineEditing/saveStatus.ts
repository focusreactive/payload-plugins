import { type MessageKey, type Translate, translateEnglish } from "../../translations/translate.js";
import { en } from "../../translations/messages/en.js";
import { translateMarkup } from "../translateMarkup.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { EditStatus } from "./editTransport.js";

import { CHANGED_ELSEWHERE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";

export type SavedDocument = { name: string; href: string; open(event: MouseEvent): void };

export type StatusNotice = {
  id?: string;
  label: string;
  hasFailed?: boolean;
  isPending?: boolean;
  asksToReload?: boolean;
  staysUntilDismissed?: boolean;
  document?: SavedDocument | null;
  opens?: SavedDocument | null;
  action?: NoticeAction;
};

export type NoticeAction = {
  label: string;
  run(): void;
  until?: number;
  isOfANewRow?: boolean;
};

export type KeptClear = () => readonly DOMRect[];

export interface SaveStatus {
  follow(element: Element, keptClear?: KeptClear): void;
  placeAgain(): void;
  show(status: EditStatus, refusal?: SaveRefusal, saved?: SavedDocument | null): void;
  notify(notice: StatusNotice): void;
  withdrawTheAction(): void;
  remove(): void;
  withdraw(id: string): void;
}

type Tone = "default" | "success" | "error" | "info";

type StatusAction = { label: string; run(): void };

type ShownStatus = {
  id?: string;
  status: string;
  tone: Tone;
  label: string;
  document: SavedDocument | null;
  button: StatusAction | null;
  shownMs: number | null;
};

type KeptAction = { action: StatusAction; until: number; isOfANewRow: boolean };

const TONES: Record<EditStatus, Tone> = {
  failed: "error",
  "in-form": "info",
  saved: "success",
  saving: "default",
  unsaved: "info",
};

export const DATA_VE_SAVE_STATUS_ATTR = "data-ve-save-status";

export const SAVED_SHOWN_MS = 2000;

export const SAVED_DOCUMENT_SHOWN_MS = SAVED_SHOWN_MS * 3;

export const NOTICE_SHOWN_MS = SAVED_SHOWN_MS * 4;

export const NOTICE_STATUS = "notice";

export const SHOWN_AFTER_HELD_MS = 1500;

const FAILED_STATUS: EditStatus = "failed";

const TYPED_STATUSES: ReadonlySet<EditStatus> = new Set<EditStatus>(["unsaved", "in-form"]);

const KEPT_OVER_A_NOTICE: ReadonlySet<EditStatus | null> = new Set<EditStatus>(["failed"]);

const LABELS: Record<EditStatus, MessageKey> = {
  failed: "save.failed",
  "in-form": "save.inForm",
  saved: "save.saved",
  saving: "save.saving",
  unsaved: "save.unsaved",
};

const REFUSAL_LABELS: Record<SaveRefusal, MessageKey> = {
  changed: "save.changed",
  failed: LABELS.failed,
  locked: "save.locked",
  "no-drafts": "save.noDrafts",
  "not-editable": "save.notEditable",
  "signed-out": "save.signedOut",
  unreadable: LABELS.failed,
};

const asksToReload = (status: EditStatus, refusal: SaveRefusal): boolean =>
  status === "failed" && refusal === CHANGED_ELSEWHERE;

const DISMISS_ATTR = "data-dismiss";

const GAP_PX = 8;

const CORNER_INSET_PX = 30;

const NARROW_INSET_PX = 16;

const TOAST_WIDTH_PX = 356;

export const DISMISS_LABEL = en["common.dismiss"];

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    right: ${CORNER_INSET_PX}px;
    bottom: ${CORNER_INSET_PX}px;
    z-index: 2147483647;
    pointer-events: none;
    --ve-toast-text: #2f2f2f;
    --ve-toast-border: #dddddd;
    --ve-toast-bg: #ffffff;
    --ve-toast-success-text: rgb(18, 66, 90);
    --ve-toast-success-border: rgb(125, 204, 248);
    --ve-toast-success-bg: rgb(218, 237, 248);
    --ve-toast-error-text: rgb(105, 39, 37);
    --ve-toast-error-border: rgb(253, 177, 170);
    --ve-toast-error-bg: rgb(252, 229, 227);
    --ve-toast-info-text: #2f2f2f;
    --ve-toast-info-border: #c3c3c3;
    --ve-toast-info-bg: #ebebeb;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ve-toast-text: #ebebeb;
      --ve-toast-border: #3c3c3c;
      --ve-toast-bg: #222222;
      --ve-toast-success-text: rgb(156, 216, 253);
      --ve-toast-success-border: rgb(17, 76, 105);
      --ve-toast-success-bg: rgb(19, 44, 58);
      --ve-toast-error-text: rgb(254, 193, 188);
      --ve-toast-error-border: rgb(123, 41, 39);
      --ve-toast-error-bg: rgb(64, 32, 29);
      --ve-toast-info-text: #ebebeb;
      --ve-toast-info-border: #575757;
      --ve-toast-info-bg: #2f2f2f;
    }
  }
  @media (max-width: 600px) {
    :host {
      right: ${NARROW_INSET_PX}px;
      bottom: ${NARROW_INSET_PX}px;
    }
  }
  :host,
  [role="status"] {
    box-sizing: border-box;
    width: max-content;
    max-width: min(${TOAST_WIDTH_PX}px, calc(100vw - ${NARROW_INSET_PX * 2}px));
  }
  [role="status"] {
    --ve-text: var(--ve-toast-text);
    --ve-border: var(--ve-toast-border);
    --ve-bg: var(--ve-toast-bg);
    display: flex;
    align-items: center;
    gap: 12px;
    white-space: nowrap;
    padding: 16px;
    background: var(--ve-bg);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    box-shadow: 0 10px 4px -8px rgba(0, 2, 4, 0.02), 0 2px 3px rgba(0, 2, 4, 0.05);
    color: var(--ve-text);
    font: 600 13px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif;
    animation: ve-toast-in 0.4s ease;
  }
  [role="status"][data-tone="success"] {
    --ve-text: var(--ve-toast-success-text);
    --ve-border: var(--ve-toast-success-border);
    --ve-bg: var(--ve-toast-success-bg);
  }
  [role="status"][data-tone="error"] {
    --ve-text: var(--ve-toast-error-text);
    --ve-border: var(--ve-toast-error-border);
    --ve-bg: var(--ve-toast-error-bg);
  }
  [role="status"][data-tone="info"] {
    --ve-text: var(--ve-toast-info-text);
    --ve-border: var(--ve-toast-info-border);
    --ve-bg: var(--ve-toast-info-bg);
  }
  @keyframes ve-toast-in {
    from {
      opacity: 0;
      transform: translateY(100%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    [role="status"] {
      animation: none;
    }
  }
  button {
    appearance: none;
    margin: 0;
    padding: 2px 8px;
    border: 1px solid currentColor;
    border-radius: 3px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button,
  a {
    pointer-events: auto;
  }
  button:hover {
    background: var(--ve-border);
  }
  button[${DISMISS_ATTR}] {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    margin-left: auto;
    font-size: 16px;
    line-height: 1;
    opacity: 0.7;
  }
  button[${DISMISS_ATTR}]:hover {
    background: transparent;
    opacity: 1;
  }
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  span {
    min-width: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  button,
  a {
    flex: none;
  }
  a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
</style>
<div role="status"><span></span><a target="_blank" rel="noopener noreferrer" hidden></a><button type="button" hidden></button><button type="button" ${DISMISS_ATTR} data-ve-label="common.dismiss" data-ve-title="common.dismiss">×</button></div>
`;

const reloadThePage = (doc: Document) => () => doc.defaultView?.location.reload();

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

const toneOf = ({ hasFailed, isPending, staysUntilDismissed }: StatusNotice): Tone => {
  if (hasFailed) return "error";
  if (isPending) return "default";
  return staysUntilDismissed ? "info" : "success";
};

export function createSaveStatus(
  doc: Document,
  onRetry: () => void,
  onReload: () => void = reloadThePage(doc),
  t: Translate = translateEnglish
): SaveStatus {
  let host: HTMLElement | null = null;
  let hiding: ReturnType<typeof setTimeout> | null = null;
  let runButton: (() => void) | null = null;
  let shownSave: EditStatus | null = null;
  let kept: KeptAction | null = null;
  let actionExpiry: ReturnType<typeof setTimeout> | undefined;
  let shownDocument: SavedDocument | null = null;
  let edited: Element | null = null;
  let keptClear = NOTHING_KEPT_CLEAR;
  let placedAt: Place | typeof IN_THE_CORNER | null = null;
  let keepsItsPlace = false;
  let leftToShowMs: number | null = null;
  let hidesAt = 0;
  let shownNoticeId: string | null = null;
  let isUnderThePointer = false;
  const view = doc.defaultView ?? window;

  const placeInTheCorner = (placed: HTMLElement) => {
    for (const property of PLACED_PROPERTIES) placed.style.removeProperty(property);
  };

  const clearOfWhatIsTaken = (wanted: Place, box: DOMRect, edited: DOMRect): Place | null => {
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
      .filter((at) => fitsTheView(at) && isFree(at));
    const inside = new DOMRect(
      edited.left + GAP_PX,
      edited.top + GAP_PX,
      Math.max(0, edited.width - GAP_PX * 2),
      Math.max(0, edited.height - GAP_PX * 2)
    );
    return beside.find((at) => !liesOver(at, box, inside)) ?? beside[0] ?? null;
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
    return clearOfWhatIsTaken({ left, top }, box, rect) ?? freeCornerFor(box);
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
    shownNoticeId = null;
    shownSave = null;
    kept = null;
    clearTimeout(actionExpiry);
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
    // security-allow raw-html: a constant template of the plugin, no document data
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

  const hideTheAction = (action: StatusAction) => {
    if (runButton !== action.run) return;
    runButton = null;
    const control = host?.shadowRoot?.querySelector("button");
    if (control) control.hidden = true;
  };

  const takenOnce = ({ label, run }: StatusAction, until: number): StatusAction => {
    const taken = {
      label,
      run() {
        hideTheAction(taken);
        if (kept?.action === taken) kept = null;
        if (Date.now() < until) run();
      },
    };
    return taken;
  };

  const keptAction = (): StatusAction | null =>
    kept && Date.now() < kept.until ? kept.action : null;

  const retryOrReload = (isReloadAsked: boolean): StatusAction =>
    isReloadAsked
      ? { label: t("common.reload"), run: onReload }
      : { label: t("common.retry"), run: onRetry };

  const display = ({ button, document, id, label, shownMs, status, tone }: ShownStatus) => {
    stopHiding();
    host ??= mount();
    const shadow = host.shadowRoot;
    if (shadow) translateMarkup(shadow, t);
    const text = shadow?.querySelector("span");
    const control = shadow?.querySelector("button");
    const link = shadow?.querySelector("a");
    shownDocument = document;
    runButton = button?.run ?? null;
    const toast = shadow?.querySelector('[role="status"]');
    toast?.setAttribute("data-status", status);
    toast?.setAttribute("data-tone", tone);
    if (text) text.textContent = label;
    shownNoticeId = id ?? label;
    if (link) {
      link.hidden = document === null;
      link.textContent = t("common.open");
      if (document) link.href = document.href;
      else link.removeAttribute("href");
    }
    if (control) {
      control.hidden = button === null;
      control.textContent = button?.label ?? "";
    }
    placeTheNotice();
    leftToShowMs = null;
    if (shownMs !== null) hideAfter(shownMs);
  };

  const showsItsOwnUndo = (): boolean => {
    const action = keptAction();
    return host !== null && shownSave === null && action !== null && runButton === action.run;
  };

  const showSave = (status: EditStatus, refusal: SaveRefusal, saved: SavedDocument | null) => {
    if (kept?.isOfANewRow && TYPED_STATUSES.has(status)) {
      const { action } = kept;
      kept = null;
      hideTheAction(action);
    }
    if (status === "saved" && showsItsOwnUndo()) return;
    const document = status === "saved" ? saved : null;
    shownSave = status;
    display({
      button: status === FAILED_STATUS ? retryOrReload(asksToReload(status, refusal)) : null,
      document,
      label: document
        ? t("save.draft", { name: document.name })
        : t(status === "failed" ? REFUSAL_LABELS[refusal] : LABELS[status]),
      shownMs: status === "saved" ? (document ? SAVED_DOCUMENT_SHOWN_MS : SAVED_SHOWN_MS) : null,
      status,
      tone: TONES[status],
    });
  };

  return {
    follow(element, clearOf = NOTHING_KEPT_CLEAR) {
      edited = element;
      keptClear = clearOf;
      place();
    },
    placeAgain: place,
    notify(notice) {
      const {
        action,
        asksToReload: isReloadAsked = false,
        document = null,
        hasFailed = false,
        label,
        id,
        opens = null,
        staysUntilDismissed = false,
      } = notice;
      const until = action?.until ?? Date.now() + NOTICE_SHOWN_MS;
      const own = action ? takenOnce(action, staysUntilDismissed ? until : Infinity) : null;
      kept = own && { action: own, isOfANewRow: action?.isOfANewRow ?? false, until };
      clearTimeout(actionExpiry);
      if (own && staysUntilDismissed) {
        actionExpiry = setTimeout(() => hideTheAction(own), until - Date.now());
      }
      if (KEPT_OVER_A_NOTICE.has(shownSave)) return;
      shownSave = null;
      if (!keepsItsPlace) placedAt = null;
      keepsItsPlace = true;
      display({
        button: isReloadAsked ? retryOrReload(true) : own,
        document: document ?? opens,
        id,
        label: document ? t("save.draft", { name: document.name }) : label,
        shownMs: isReloadAsked || staysUntilDismissed ? null : NOTICE_SHOWN_MS,
        status: hasFailed ? FAILED_STATUS : NOTICE_STATUS,
        tone: toneOf(notice),
      });
    },
    remove,
    withdrawTheAction() {
      const action = kept?.action;
      kept = null;
      if (action) hideTheAction(action);
    },
    withdraw(id) {
      if (shownNoticeId === id) remove();
    },
    show(status, refusal = SAVE_FAILED, saved = null) {
      keepsItsPlace = false;
      showSave(status, refusal, saved);
    },
  };
}
