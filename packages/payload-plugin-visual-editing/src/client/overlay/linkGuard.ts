import { isOfTheOverlay } from "./targetGeometry.js";

/** Given the absolute URL of a link of the page, the URL of its preview to load, or null to keep the link from navigating. */
export type PreviewUrlOf = (url: URL) => string | URL | null | undefined;

export type LinkGuardOptions = {
  previewUrlOf?: () => PreviewUrlOf | undefined;
  navigate?: (url: string) => void;
};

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

const hrefOf = (link: Element): URL | null => {
  try {
    return new URL(link.getAttribute("href") ?? "", link.ownerDocument.baseURI);
  } catch {
    return null;
  }
};

const withoutHash = (href: string): string => href.split("#")[0] ?? href;

const isInThePage = (link: Element, url: URL | null): boolean =>
  (link.getAttribute("href") ?? "").startsWith("#") ||
  (url !== null &&
    url.hash !== "" &&
    withoutHash(url.href) === withoutHash(link.ownerDocument.location.href));

// In the Live Preview of the admin a link must not take the frame to a page where the plugin is not mounted. This
// is for the mode Off, which hides the marks and the editing and leaves the page as it is, links included; the
// modes that edit hold links back in their own way. Links that open another tab and in-page hash links go on. A link
// to a page of the same origin goes to the preview the site names for it (`previewUrlOf`), and is kept from
// navigating when the site names none; a link to another origin is always kept.
export const keepLinksInThePreview = (
  main: HTMLElement,
  { navigate, previewUrlOf }: LinkGuardOptions = {}
): (() => void) => {
  const keepFromNavigating = (event: MouseEvent) => {
    if (!isPlainPrimaryClick(event)) return;
    const element = startOf(event);
    if (!element || isOfTheOverlay(element)) return;
    const link = element.closest("a[href], area[href]");
    if (!link || !opensInTheSameTab(link)) return;
    const url = hrefOf(link);
    if (isInThePage(link, url)) return;
    event.preventDefault();
    const doc = link.ownerDocument;
    if (!url || url.origin !== doc.location.origin) return;
    const preview = previewUrlOf?.()?.(url);
    if (preview === null || preview === undefined) return;
    const next = new URL(preview, doc.location.href).href;
    if (navigate) navigate(next);
    else doc.defaultView?.location.assign(next);
  };
  main.addEventListener("click", keepFromNavigating, true);
  return () => main.removeEventListener("click", keepFromNavigating, true);
};
