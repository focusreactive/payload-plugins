import { isOfTheOverlay } from "./targetGeometry.js";

const isPlainPrimaryClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

// The element a click or an Enter started on, also inside a shadow root, where the target is its host.
const startOf = (event: MouseEvent): Element | null => {
  const [first] = event.composedPath();
  return first instanceof Element ? first : null;
};

const opensInTheSameTab = (link: Element): boolean => {
  const target = (link.getAttribute("target") ?? "").toLowerCase();
  return target === "" || target === "_self";
};

const isInThePage = (link: Element): boolean => (link.getAttribute("href") ?? "").startsWith("#");

// In the Live Preview of the admin a link must not take the frame to a page where the plugin is not mounted. This
// is for the mode Off, which hides the marks and the editing and leaves the page as it is, links included; the
// modes that edit hold links back in their own way. Links that open another tab and in-page hash links go on.
export const keepLinksInThePreview = (main: HTMLElement): (() => void) => {
  const keepFromNavigating = (event: MouseEvent) => {
    if (!isPlainPrimaryClick(event)) return;
    const element = startOf(event);
    if (!element || isOfTheOverlay(element)) return;
    const link = element.closest("a[href], area[href]");
    if (!link || !opensInTheSameTab(link) || isInThePage(link)) return;
    event.preventDefault();
  };
  main.addEventListener("click", keepFromNavigating, true);
  return () => main.removeEventListener("click", keepFromNavigating, true);
};
