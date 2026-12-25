import type { PayloadRequest } from "payload";

import { READ_LIMIT_MS } from "../constants";
import { savedViews } from "../saved-view";
import { withTimeLimit } from "../time-limit";
import type { SidebarEntry, SidebarSection } from "../types";
import { viewerList } from "../viewer-list";
import type { EntryRead } from "./resolve";

export const readOrLog = async <T>(
  req: PayloadRequest,
  name: string,
  read: Promise<T>
): Promise<T | undefined> => {
  try {
    return await withTimeLimit(read, READ_LIMIT_MS.page);
  } catch (error) {
    req.payload.logger.error({ err: error, msg: `admin-kit: sidebar read failed for ${name}` });
    return undefined;
  }
};

const readEntry = async (
  req: PayloadRequest,
  entry: SidebarEntry,
  counts: boolean
): Promise<EntryRead> => {
  if ("queue" in entry) {
    const name = `queue "${entry.queue}"`;
    const view = await readOrLog(req, name, savedViews(req).queue(entry.queue));
    if (!view) {
      return {};
    }
    return {
      href: view.list.href,
      preset: String(view.id),
      count: counts && entry.count ? await readOrLog(req, name, view.list.count()) : undefined,
    };
  }
  if ("collection" in entry && counts && entry.count) {
    const list = viewerList(req, { collection: entry.collection });
    const name = `collection "${entry.collection}"`;
    return { href: list.href, count: await readOrLog(req, name, list.count()) };
  }
  return {};
};

export const readSidebar = async (
  req: PayloadRequest,
  sections: SidebarSection[],
  { counts }: { counts: boolean }
): Promise<Map<SidebarEntry, EntryRead>> => {
  const entries = sections.flatMap((section) => section.groups.flatMap((group) => group.entries));
  return new Map(
    await Promise.all(
      entries.map(async (entry) => [entry, await readEntry(req, entry, counts)] as const)
    )
  );
};
