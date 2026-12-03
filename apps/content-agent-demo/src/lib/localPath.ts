const BASE = "http://site.invalid";

/** Returns the value as a same-site path, or null when it would leave the site. */
export const localPath = (value: string | null): string | null => {
  if (!value?.startsWith("/")) return null;
  const url = new URL(value, BASE);
  return url.origin === BASE ? `${url.pathname}${url.search}${url.hash}` : null;
};
