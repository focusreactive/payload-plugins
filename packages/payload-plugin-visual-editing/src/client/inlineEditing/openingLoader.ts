import { type Translate, translateEnglish } from "../../translations/translate.js";
import { ACCENT_VAR, DATA_VE_LAYER_ATTR, DEFAULT_ACCENT } from "../overlay/constants.js";

export interface OpeningLoader {
  start(element: Element): () => void;
  dispose(): void;
}

export const DATA_VE_OPENING_ATTR = "data-ve-opening";

export const OPENING_LOADER_DELAY_MS = 150;

const GAP_PX = 8;

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    z-index: 2147483646;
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
  i {
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border: 2px solid color-mix(in srgb, var(${ACCENT_VAR}, ${DEFAULT_ACCENT}) 25%, transparent);
    border-top-color: var(${ACCENT_VAR}, ${DEFAULT_ACCENT});
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
      border-color: var(${ACCENT_VAR}, ${DEFAULT_ACCENT});
    }
  }
</style>
<div role="status" aria-live="polite" aria-busy="true"><i aria-hidden="true"></i><span></span></div>
`;

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

export function createOpeningLoader(doc: Document, t: Translate = translateEnglish): OpeningLoader {
  const view = doc.defaultView ?? window;
  let host: HTMLElement | null = null;
  const waits = new Set<ReturnType<typeof setTimeout>>();

  const place = (element: Element) => {
    if (!host || !element.isConnected) return;
    const rect = element.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    const below = rect.bottom + GAP_PX;
    const fitsBelow = below + box.height <= view.innerHeight - GAP_PX;
    const top = fitsBelow ? below : Math.max(GAP_PX, rect.top - GAP_PX - box.height);
    const left = within(rect.left, GAP_PX, view.innerWidth - box.width - GAP_PX);
    Object.assign(host.style, { left: `${left}px`, top: `${top}px` });
  };

  const hide = (own: HTMLElement | null = host) => {
    own?.remove();
    if (own === host) host = null;
  };

  const show = (element: Element): HTMLElement => {
    hide();
    host = doc.createElement("div");
    host.setAttribute(DATA_VE_OPENING_ATTR, "");
    host.setAttribute(DATA_VE_LAYER_ATTR, "status");
    const shadow = host.attachShadow({ mode: "open" });
    // security-allow raw-html: a constant template of the plugin, no document data
    shadow.innerHTML = TEMPLATE;
    const label = shadow.querySelector("span");
    if (label) label.textContent = t("field.opening");
    doc.body.append(host);
    place(element);
    return host;
  };

  return {
    dispose() {
      for (const wait of waits) clearTimeout(wait);
      waits.clear();
      hide();
    },
    start(element) {
      let own: HTMLElement | null = null;
      const wait = setTimeout(() => {
        waits.delete(wait);
        own = show(element);
      }, OPENING_LOADER_DELAY_MS);
      waits.add(wait);
      return () => {
        clearTimeout(wait);
        waits.delete(wait);
        if (own) hide(own);
      };
    },
  };
}
