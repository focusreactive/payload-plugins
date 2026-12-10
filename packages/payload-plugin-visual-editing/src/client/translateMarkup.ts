import type { MessageKey, Translate } from "../translations/translate.js";

const ATTRIBUTES = {
  "data-ve-message": "textContent",
  "data-ve-label": "aria-label",
  "data-ve-title": "title",
  "data-ve-placeholder": "placeholder",
} as const;

export function translateMarkup(root: ParentNode, t: Translate): void {
  for (const [marker, attribute] of Object.entries(ATTRIBUTES)) {
    for (const element of root.querySelectorAll(`[${marker}]`)) {
      const text = t(element.getAttribute(marker) as MessageKey);
      if (attribute === "textContent") {
        if (element.textContent !== text) element.textContent = text;
      } else if (element.getAttribute(attribute) !== text) {
        element.setAttribute(attribute, text);
      }
    }
  }
}
