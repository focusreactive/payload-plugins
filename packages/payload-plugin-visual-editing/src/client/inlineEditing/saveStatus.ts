import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type { EditStatus } from "./editTransport.js";

import { CHANGED_ELSEWHERE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";

export type SavedDocument = { name: string; href: string; open(event: MouseEvent): void };

export interface SaveStatus {
  show(status: EditStatus, refusal?: SaveRefusal, saved?: SavedDocument | null): void;
  remove(): void;
}

export const DATA_VE_SAVE_STATUS_ATTR = "data-ve-save-status";

export const SAVED_SHOWN_MS = 2000;

export const SAVED_DOCUMENT_SHOWN_MS = SAVED_SHOWN_MS * 3;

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

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483646;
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
  [role="status"] {
    display: inline-flex;
    align-items: center;
    gap: 8px;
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
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--ve-text);
    outline-offset: 1px;
  }
  a {
    color: inherit;
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
<div role="status"><span></span><a target="_blank" rel="noopener noreferrer" hidden></a><button type="button" hidden></button></div>
`;

const reloadThePage = (doc: Document) => () => doc.defaultView?.location.reload();

const GAP_PX = 8;

const PLACED_PROPERTIES = ["top", "left", "right", "bottom"] as const;

const AUTO = "auto";

const isOfTheOverlay = (element: Element): boolean =>
  element.closest(`[${DATA_VE_LAYER_ATTR}]`) !== null;

const elementOf = (node: Node | null | undefined): Element | null =>
  node instanceof Element ? node : (node?.parentElement ?? null);

const placeOfTheEdit = (doc: Document): Element | null => {
  const focused = elementOf(doc.getSelection()?.focusNode) ?? doc.activeElement;
  if (!focused || focused === doc.body || focused === doc.documentElement) return null;
  return isOfTheOverlay(focused) ? null : focused;
};

const isInView = (rect: DOMRect, view: Window): boolean =>
  (rect.width > 0 || rect.height > 0) && rect.bottom > 0 && rect.top < view.innerHeight;

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

export function createSaveStatus(
  doc: Document,
  onRetry: () => void,
  onReload: () => void = reloadThePage(doc)
): SaveStatus {
  let host: HTMLElement | null = null;
  let hiding: ReturnType<typeof setTimeout> | null = null;
  let isReloadAsked = false;
  let shownDocument: SavedDocument | null = null;
  let edited: Element | null = null;
  const view = doc.defaultView ?? window;

  const placeInTheCorner = (placed: HTMLElement) => {
    for (const property of PLACED_PROPERTIES) placed.style.removeProperty(property);
  };

  const place = () => {
    if (!host) return;
    const rect = edited?.isConnected ? edited.getBoundingClientRect() : null;
    if (!rect || !isInView(rect, view)) {
      placeInTheCorner(host);
      return;
    }
    const box = host.getBoundingClientRect();
    const below = rect.bottom + GAP_PX;
    const fitsBelow = below + box.height <= view.innerHeight - GAP_PX;
    const top = fitsBelow ? below : Math.max(GAP_PX, rect.top - GAP_PX - box.height);
    const left = within(rect.left, GAP_PX, view.innerWidth - box.width - GAP_PX);
    Object.assign(host.style, { bottom: AUTO, left: `${left}px`, right: AUTO, top: `${top}px` });
  };

  const stopHiding = () => {
    if (hiding !== null) clearTimeout(hiding);
    hiding = null;
  };

  const remove = () => {
    stopHiding();
    view.removeEventListener("scroll", place, true);
    view.removeEventListener("resize", place);
    host?.remove();
    host = null;
  };

  const mount = (): HTMLElement => {
    const mounted = doc.createElement("div");
    mounted.setAttribute(DATA_VE_SAVE_STATUS_ATTR, "");
    mounted.setAttribute(DATA_VE_LAYER_ATTR, "status");
    const shadow = mounted.attachShadow({ mode: "open" });
    shadow.innerHTML = TEMPLATE;
    shadow.querySelector("button")?.addEventListener("click", () => {
      if (isReloadAsked) onReload();
      else onRetry();
    });
    shadow.querySelector("a")?.addEventListener("click", (event) => {
      shownDocument?.open(event);
    });
    doc.body.append(mounted);
    view.addEventListener("scroll", place, { capture: true, passive: true });
    view.addEventListener("resize", place, { passive: true });
    return mounted;
  };

  return {
    remove,
    show(status, refusal = SAVE_FAILED, saved = null) {
      stopHiding();
      edited = placeOfTheEdit(doc) ?? edited;
      host ??= mount();
      const shadow = host.shadowRoot;
      const label = shadow?.querySelector("span");
      const retry = shadow?.querySelector("button");
      const link = shadow?.querySelector("a");
      shownDocument = status === "saved" ? saved : null;
      shadow?.querySelector('[role="status"]')?.setAttribute("data-status", status);
      if (label) {
        label.textContent = shownDocument
          ? `${SAVED_DOCUMENT_LABEL} ${shownDocument.name}`
          : labelOf(status, refusal);
      }
      if (link) {
        link.hidden = shownDocument === null;
        link.textContent = OPEN_LABEL;
        if (shownDocument) link.href = shownDocument.href;
        else link.removeAttribute("href");
      }
      isReloadAsked = asksToReload(status, refusal);
      if (retry) {
        retry.hidden = status !== "failed";
        retry.textContent = isReloadAsked ? RELOAD_LABEL : RETRY_LABEL;
      }
      place();
      if (status === "saved") {
        hiding = setTimeout(remove, shownDocument ? SAVED_DOCUMENT_SHOWN_MS : SAVED_SHOWN_MS);
      }
    },
  };
}
