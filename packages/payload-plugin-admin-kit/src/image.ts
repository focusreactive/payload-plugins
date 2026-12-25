import { valueAt } from "./paths";
import type { Image } from "./types";

type Upload = {
  url?: unknown;
  alt?: unknown;
  thumbnailURL?: unknown;
  sizes?: Record<string, { url?: unknown; width?: unknown } | undefined>;
};

const COVER_WIDTH = 800;

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

const imageFrom = (
  doc: unknown,
  { path, alt }: { path: string; alt: string },
  sources: (upload: Upload) => unknown[]
): Image | undefined => {
  const [upload] = [valueAt(doc, path)].flat() as (Upload | null | undefined)[];
  if (!upload || typeof upload !== "object") {
    return undefined;
  }
  const src = sources(upload).find(isText);
  return src ? { src, alt: isText(upload.alt) ? upload.alt : alt } : undefined;
};

const coversFrom = (sizes: Upload["sizes"]) =>
  Object.values(sizes ?? {})
    .map((size) => ({ url: size?.url, width: Number(size?.width ?? 0) }))
    .filter(({ width }) => width >= COVER_WIDTH)
    .sort((a, b) => a.width - b.width)
    .map(({ url }) => url);

export const coverAt = (doc: unknown, path: string, alt: string) =>
  imageFrom(doc, { path, alt }, ({ sizes, url }) => [...coversFrom(sizes), url]);

export const thumbnailAt = (doc: unknown, path: string, alt: string) =>
  imageFrom(doc, { path, alt }, ({ thumbnailURL, sizes, url }) => [
    thumbnailURL,
    sizes?.thumbnail?.url,
    url,
  ]);
