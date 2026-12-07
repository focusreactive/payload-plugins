import { isOfTheOverlay } from "./targetGeometry.js";

export type PreviewUrlOf = (url: URL) => string | URL | null | undefined;

export type LinkGuardOptions = {
  previewUrlOf?: () => PreviewUrlOf | undefined;
  navigate?: (url: string) => void;
};

const isPlainPrimaryClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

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

const isWebUrl = (url: URL): boolean => url.protocol === "http:" || url.protocol === "https:";

const leavesTheBrowserToIt = (link: Element, url: URL | null): boolean =>
  link.hasAttribute("download") || (url !== null && !isWebUrl(url));

const previewTargetOf = (preview: string | URL, doc: Document): string | null => {
  try {
    const next = new URL(preview, doc.location.href);
    return isWebUrl(next) && next.origin === doc.location.origin ? next.href : null;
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
    if (isInThePage(link, url) || leavesTheBrowserToIt(link, url)) return;
    event.preventDefault();
    const doc = link.ownerDocument;
    if (!url || url.origin !== doc.location.origin) return;
    const preview = previewUrlOf?.()?.(url);
    if (preview === null || preview === undefined) return;
    const next = previewTargetOf(preview, doc);
    if (next === null) return;
    if (navigate) navigate(next);
    else doc.defaultView?.location.assign(next);
  };
  main.addEventListener("click", keepFromNavigating, true);
  return () => main.removeEventListener("click", keepFromNavigating, true);
};
