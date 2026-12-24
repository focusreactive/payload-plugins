export function manifestKeyToExpId(manifestKey: string): string {
  return decodeURIComponent(manifestKey)
    .replace(/^\/+/u, "")
    .replace(/\/+$/u, "")
    .replaceAll("/", "_");
}

export function manifestKeyToExpCookieName(manifestKey: string): string {
  return `exp_${manifestKeyToExpId(manifestKey)}`;
}
