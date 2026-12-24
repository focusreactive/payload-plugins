import { valueAt } from "./paths";
import type { Image } from "./types";

type Upload = {
  url?: unknown;
  alt?: unknown;
  thumbnailURL?: unknown;
  sizes?: { thumbnail?: { url?: unknown } };
};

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

export const imageAt = (doc: unknown, path: string, alt: string) =>
  imageFrom(doc, { path, alt }, ({ sizes, url }) => [sizes?.thumbnail?.url, url]);

export const thumbnailAt = (doc: unknown, path: string, alt: string) =>
  imageFrom(doc, { path, alt }, ({ thumbnailURL, sizes, url }) => [
    thumbnailURL,
    sizes?.thumbnail?.url,
    url,
  ]);
