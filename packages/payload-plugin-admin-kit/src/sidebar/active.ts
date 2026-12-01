import type { ResolvedEntry } from "../types.js";

export const listPath = (href: string): string => href.split("?")[0] ?? href;

export const activeEntries = (
  entries: ResolvedEntry[],
  pathname: string,
  preset: string
): Set<ResolvedEntry> => {
  const queueActive = (entry: ResolvedEntry) =>
    typeof entry.active === "object" &&
    pathname === listPath(entry.href) &&
    preset === entry.active.preset;
  const activeLists = new Set(entries.filter(queueActive).map((entry) => listPath(entry.href)));
  const pathActive = (entry: ResolvedEntry) => {
    const path = listPath(entry.href);
    return (
      pathname.startsWith(path) &&
      ["/", undefined].includes(pathname[path.length]) &&
      !activeLists.has(path)
    );
  };
  return new Set(
    entries.filter((entry) =>
      typeof entry.active === "object" ? queueActive(entry) : pathActive(entry)
    )
  );
};
