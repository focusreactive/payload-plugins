import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

type TuckTarget = { onTuck: () => void; toggle: RefObject<HTMLElement | null> };

/**
 * "Inside" follows the React tree, not the DOM: a press in a popup the panel portals to `document.body` counts as inside.
 */
export function useTuckOnOutside(target: TuckTarget | null) {
  const inside = useRef<Event | null>(null);
  const latest = useRef(target);
  const active = target !== null;

  useLayoutEffect(() => {
    latest.current = target;
  });

  useEffect(() => {
    if (!active) return;
    const tuckIfOutside = (event: Event) => {
      const current = latest.current;
      if (current === null || inside.current === event) return;
      const keep = current.toggle.current;
      if (keep && event.target instanceof Node && keep.contains(event.target)) return;
      current.onTuck();
    };
    document.addEventListener("pointerdown", tuckIfOutside);
    document.addEventListener("focusin", tuckIfOutside);
    return () => {
      document.removeEventListener("pointerdown", tuckIfOutside);
      document.removeEventListener("focusin", tuckIfOutside);
    };
  }, [active]);

  return {
    onPointerDownCapture: (event: PointerEvent) => {
      inside.current = event.nativeEvent;
    },
    onFocusCapture: (event: FocusEvent) => {
      inside.current = event.nativeEvent;
    },
  };
}
