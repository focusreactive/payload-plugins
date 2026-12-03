import type { ResolvedEntry, ResolvedSidebar } from "../types.js";

export const listPath = (href: string): string => href.split("?")[0] ?? href;

export const openPreset = (
  current: ResolvedSidebar["current"],
  pathname: string,
  urlPreset: string | null | undefined
): string => (current && current.path === pathname ? current.preset : (urlPreset ?? ""));

const hrefPreset = (href: string): string | undefined =>
  new URLSearchParams(href.split("?")[1] ?? "").get("preset") ?? undefined;

export const isCurrentPage = (entry: ResolvedEntry, pathname: string, preset: string): boolean => {
  const target = hrefPreset(entry.href);
  return (
    entry.active === "path" &&
    pathname === listPath(entry.href) &&
    (target === undefined || target === preset)
  );
};

// Payload's list keeps the open preset's where in client state across a same-route
// navigation, so leaving a preset takes a full load of the new URL.
export const needsReload = (entry: ResolvedEntry, pathname: string, preset: string): boolean => {
  const target = hrefPreset(entry.href);
  return (
    target !== undefined && preset !== "" && target !== preset && pathname === listPath(entry.href)
  );
};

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
