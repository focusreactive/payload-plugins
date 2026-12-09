const BASE = "http://site.invalid";
const UNSAFE = /[\\\p{Cc}]/u;

export const localPath = (value: string | null): string | null => {
  if (!value?.startsWith("/")) return null;
  const url = new URL(value, BASE);
  if (url.origin !== BASE) return null;
  const path = `${url.pathname}${url.search}${url.hash}`;
  return path.startsWith("//") || UNSAFE.test(path) ? null : path;
};
