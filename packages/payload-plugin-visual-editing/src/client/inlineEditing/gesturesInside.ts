const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "dragstart"] as const;

const stopAtTheElement = (event: Event) => event.stopPropagation();

// Stopped in the bubble phase and never cancelled: page drag-scrollers and sliders above don't take the selection drag,
// while the document's capture handlers of the plugin still hear it.
export const keepGesturesInside = (element: Element): (() => void) => {
  for (const name of GESTURE_EVENTS) {
    element.addEventListener(name, stopAtTheElement, { passive: true });
  }
  return () => {
    for (const name of GESTURE_EVENTS) element.removeEventListener(name, stopAtTheElement);
  };
};
