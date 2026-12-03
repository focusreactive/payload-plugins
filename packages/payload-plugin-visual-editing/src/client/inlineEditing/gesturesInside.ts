const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "dragstart"] as const;

const stopAtTheElement = (event: Event) => event.stopPropagation();

// Stopped in the bubble phase, never cancelled: page sliders don't take the selection drag, the plugin's capture handlers still see it.
export const keepGesturesInside = (element: Element): (() => void) => {
  for (const name of GESTURE_EVENTS) {
    element.addEventListener(name, stopAtTheElement, { passive: true });
  }
  return () => {
    for (const name of GESTURE_EVENTS) element.removeEventListener(name, stopAtTheElement);
  };
};
