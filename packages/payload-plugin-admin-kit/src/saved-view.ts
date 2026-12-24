import {
  type Config,
  createLocalReq,
  type Payload,
  type PayloadRequest,
  type Where,
} from "payload";

import { kitSystem } from "./capabilities";
import { QUEUE_SORT } from "./constants";
import { findAsViewer, PRESETS, presetWhere } from "./data";
import { kitOptions } from "./options";
import type { AdminKitOptions, QueueOptions } from "./types";
import { type ViewerList, type ViewerListArgs, viewerList } from "./viewer-list";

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
  const isQueue = ({ collection, title }: { collection: string; title: string }) =>
    Object.values(source.options.queues ?? {}).some(
      (queue) => queue.collection === collection && queue.preset === title
    );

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
        list: source.open({
          collection: ref.collection,
          savedView: { id: preset.id, where, ...(isQueue(ref) ? { sort: QUEUE_SORT } : {}) },
        }),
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

const needsPresets = (option: string, slug: string) =>
  new Error(
    `admin-kit: ${option} reads shared query presets, so the "${slug}" collection needs enableQueryPresets: true.`
  );

const usesSavedViews = ({ queues, lists }: AdminKitOptions): boolean =>
  Object.keys(queues ?? {}).length > 0 ||
  Object.values(lists ?? {}).some(({ chips }) => (chips?.presets.length ?? 0) > 0);

const limitsSharing = ({ queryPresets }: Config): boolean =>
  Boolean(queryPresets?.filterConstraints ?? queryPresets?.access?.create);

export const assertSavedViews = (config: Config, options: AdminKitOptions): void => {
  const collections = new Map((config.collections ?? []).map((entry) => [entry.slug, entry]));
  for (const [key, queue] of Object.entries(options.queues ?? {})) {
    const collection = collections.get(queue.collection);
    if (!collection) {
      throw new Error(
        `admin-kit: queues.${key} names no collection "${queue.collection}". Use a collection slug.`
      );
    }
    if (!collection.enableQueryPresets) {
      throw needsPresets(`queues.${key}`, queue.collection);
    }
  }
  for (const [slug, list] of Object.entries(options.lists ?? {})) {
    const collection = collections.get(slug);
    if (collection && (list.chips?.presets.length ?? 0) > 0 && !collection.enableQueryPresets) {
      throw needsPresets(`lists.${slug}.chips`, slug);
    }
  }
  if (usesSavedViews(options) && !limitsSharing(config)) {
    throw new Error(
      "admin-kit: queues and list chips find their saved view by title, and Payload lets any admin user share a view with that title. Say who may share in queryPresets.filterConstraints of the Payload config."
    );
  }
};

type PresetUser = { kind: "queue" | "list chip"; name: string; option: string };

const presetWarning = async (
  req: PayloadRequest,
  { kind, name, option }: PresetUser,
  { collection, preset }: Pick<QueueOptions, "collection" | "preset">
): Promise<string | undefined> => {
  const { totalDocs } = await kitSystem(
    req,
    "count the shared presets with a configured title, for a startup warning when no user is signed in"
  ).count({ collection: PRESETS, where: presetWhere({ collection, preset }) });
  if (totalDocs === 0) {
    return `admin-kit: ${kind} "${name}" names the preset "${preset}" on "${collection}", but no shared preset has that title, so the ${kind === "queue" ? "queue" : "chip"} is hidden. Create the preset in the list and share it with everyone, or fix the title in ${option}.`;
  }
  if (totalDocs > 1) {
    return `admin-kit: ${totalDocs} shared presets on "${collection}" are titled "${preset}"; ${kind} "${name}" uses the oldest. Rename the others.`;
  }
  return undefined;
};

const lookUp = async (
  req: PayloadRequest,
  user: PresetUser,
  ref: Pick<QueueOptions, "collection" | "preset">
): Promise<string | undefined> => {
  try {
    return await presetWarning(req, user, ref);
  } catch (error) {
    return `admin-kit: could not look up the preset of ${user.kind} "${user.name}": ${error instanceof Error ? error.message : String(error)}`;
  }
};

export const savedViewWarnings = async (
  payload: Payload,
  options: AdminKitOptions
): Promise<string[]> => {
  if (!payload.collections[PRESETS]) {
    return [];
  }
  const req = await createLocalReq({}, payload);
  const queues = Object.entries(options.queues ?? {}).map(([key, queue]) =>
    lookUp(req, { kind: "queue", name: key, option: "queues" }, queue)
  );
  const chips = Object.entries(options.lists ?? {}).flatMap(([collection, list]) =>
    (list.chips?.presets ?? []).map((preset) =>
      lookUp(
        req,
        { kind: "list chip", name: preset, option: `lists.${collection}.chips.presets` },
        { collection, preset }
      )
    )
  );
  const found = await Promise.all([...queues, ...chips]);
  return found.filter((warning) => warning !== undefined);
};
