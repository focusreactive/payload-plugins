import { type RefObject, useEffect, useRef } from "react";

function wrapTargetOf(
  node: HTMLElement,
  active: Element | null,
  shift: boolean
): HTMLButtonElement | undefined {
  const buttons = [...node.querySelectorAll("button")];
  const first = buttons.at(0);
  const last = buttons.at(-1);
  if (!node.contains(active)) return first;
  if (shift && active === first) return last;
  if (!shift && active === last) return first;
  return undefined;
}

export function useDialogKeys(box: RefObject<HTMLElement | null>, onCancel: () => void) {
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const node = box.current;
      if (!node) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel.current();
        return;
      }
      if (event.key !== "Tab") return;
      const wrapTo = wrapTargetOf(node, document.activeElement, event.shiftKey);
      if (!wrapTo) return;
      event.preventDefault();
      wrapTo.focus();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [box]);
}
