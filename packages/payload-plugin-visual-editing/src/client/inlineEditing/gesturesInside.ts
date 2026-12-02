const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "dragstart"] as const;

const stopAtTheElement = (event: Event) => event.stopPropagation();

// A gesture that starts in an element being edited is the editing of its text: a drag to select must not reach the
// page above it, where a row that scrolls by drag or a slider takes it. The events are stopped in the bubble phase
// and never cancelled, so the selection and the editor keep working, and the handlers of the plugin on the
// document hear them in the capture phase, before the element.
export const keepGesturesInside = (element: Element): (() => void) => {
  for (const name of GESTURE_EVENTS) {
    element.addEventListener(name, stopAtTheElement, { passive: true });
  }
  return () => {
    for (const name of GESTURE_EVENTS) element.removeEventListener(name, stopAtTheElement);
  };
};
