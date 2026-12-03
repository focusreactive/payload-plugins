import { isOfTheOverlay } from "./targetGeometry.js";

/** Given the absolute URL of a link of the page, the URL of its preview to load, or null to keep the link from navigating. */
export type PreviewUrlOf = (url: URL) => string | URL | null | undefined;

export type LinkGuardOptions = {
  previewUrlOf?: () => PreviewUrlOf | undefined;
  navigate?: (url: string) => void;
};

const isPlainPrimaryClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

// The first node of the composed path: inside a shadow root `event.target` is the host.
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

// Mode Off only (editing modes hold links back themselves): a link must not take the frame to a page without the plugin.
// Same-origin links go to the `previewUrlOf` URL or nowhere; other origins are always kept.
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
