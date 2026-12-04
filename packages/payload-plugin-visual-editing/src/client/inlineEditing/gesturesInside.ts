const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "dragstart"] as const;

const stopAtTheElement = (event: Event) => event.stopPropagation();

export const keepGesturesInside = (element: Element): (() => void) => {
  for (const name of GESTURE_EVENTS) {
    element.addEventListener(name, stopAtTheElement, { passive: true });
  }
  return () => {
    for (const name of GESTURE_EVENTS) element.removeEventListener(name, stopAtTheElement);
  };
};
