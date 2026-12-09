import { type FocusEvent, useLayoutEffect, useRef } from "react";

const LINE = '[role="status"], [role="alert"]';

export function useFocusKeptInBar() {
  const bar = useRef<HTMLElement>(null);
  const focusInside = useRef(false);

  useLayoutEffect(() => {
    if (!focusInside.current || document.activeElement !== document.body) return;
    bar.current?.querySelector<HTMLElement>(LINE)?.focus();
  });

  return {
    ref: bar,
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.contains(event.target)) focusInside.current = true;
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget;
      if (next !== null && !event.currentTarget.contains(next)) focusInside.current = false;
    },
  };
}
