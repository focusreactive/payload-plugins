import type { PayloadRequest, Where } from "payload";

import { findAsViewer, PRESETS, presetWhere } from "./data.js";
import { kitOptions } from "./options.js";
import type { AdminKitOptions } from "./types.js";
import { type ViewerList, type ViewerListArgs, viewerList } from "./viewer-list.js";

export type SavedView = {
  id: string | number;
  title: string;
  collection: string;
  where?: Where;
  list: ViewerList;
};

export type SavedViews = {
  find(ref: { collection: string; title: string }): Promise<SavedView | undefined>;
  queue(key: string): Promise<SavedView | undefined>;
  clearHref(collection: string): string;
  current(open: {
    collection: string;
    urlPreset?: string | null;
    stored?: string | number | null;
  }): Promise<string | number | undefined>;
};

type Preset = { id: string | number; where?: Where | null };

export type SavedViewSource = {
  options: AdminKitOptions;
  open(args: ViewerListArgs): ViewerList;
  lookup(ref: { collection: string; title: string }): Promise<Preset | undefined>;
  reads(id: string | number): Promise<boolean>;
};

const isSet = (value: string | number | null | undefined): value is string | number =>
  value !== undefined && value !== null && value !== "";

export const savedViewsOf = (source: SavedViewSource): SavedViews => {
  const found = new Map<string, Promise<SavedView | undefined>>();
  const known = new Set<string>();

  const find: SavedViews["find"] = (ref) => {
    const key = JSON.stringify([ref.collection, ref.title]);
    const cached = found.get(key);
    if (cached) {
      return cached;
    }
    const pending = (async (): Promise<SavedView | undefined> => {
      const preset = await source.lookup(ref);
      if (!preset) {
        return undefined;
      }
      known.add(String(preset.id));
      const where = preset.where ?? undefined;
      return {
        id: preset.id,
        title: ref.title,
        collection: ref.collection,
        ...(where ? { where } : {}),
        list: source.open({ collection: ref.collection, savedView: { id: preset.id, where } }),
      };
    })();
    found.set(key, pending);
    return pending;
  };

  return {
    find,
    queue: (key) => {
      const queues = source.options.queues ?? {};
      const queue = Object.hasOwn(queues, key) ? queues[key] : undefined;
      return queue
        ? find({ collection: queue.collection, title: queue.preset })
        : Promise.resolve(undefined);
    },
    clearHref: (collection) => source.open({ collection }).href,
    current: async ({ urlPreset, stored }) => {
      const candidate = urlPreset === undefined || urlPreset === null ? stored : urlPreset;
      if (!isSet(candidate)) {
        return undefined;
      }
      // Payload's list applies no preset when the chosen one fails to read, so the list shows every row.
      if (known.has(String(candidate)) || (await source.reads(candidate))) {
        return candidate;
      }
      return undefined;
    },
  };
};

const memo = new WeakMap<PayloadRequest, SavedViews>();

export const savedViews = (req: PayloadRequest): SavedViews => {
  const cached = memo.get(req);
  if (cached) {
    return cached;
  }
  const views = savedViewsOf({
    options: kitOptions(req.payload.config),
    open: (args) => viewerList(req, args),
    lookup: async (ref) => {
      const { docs } = await findAsViewer(req, {
        collection: PRESETS,
        where: presetWhere({ collection: ref.collection, preset: ref.title }),
        sort: "createdAt",
        limit: 1,
        pagination: false,
        depth: 0,
      });
      return docs[0] as Preset | undefined;
    },
    reads: async (id) => {
      const { docs } = await findAsViewer(req, {
        collection: PRESETS,
        where: { id: { equals: id } },
        limit: 1,
        pagination: false,
        depth: 0,
      });
      return docs.length > 0;
    },
  });
  memo.set(req, views);
  return views;
};
