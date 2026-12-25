import { GuardError } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import { PLUGIN } from "../constants";
import { collectionConfig, documentHref, documentTitle } from "../dashboard/shared";
import { selectOf } from "../paths";
import {
  createPreference,
  deletePreference,
  ownPreferences,
  updatePreference,
} from "../preferences";
import type {
  AdminKitOptions,
  PersonalSidebar,
  RecentDocument,
  SidebarEntry,
  SidebarSection,
} from "../types";
import { viewerList } from "../viewer-list";
import { readOrLog } from "./read";
import { pinOf } from "./resolve";

export type PersonalIntent =
  | { intent: "pin" | "unpin"; pin: string }
  | { intent: "opened"; collection: string; id: string };

// One row per pin and per document: a tab that changes one cannot overwrite what another tab just saved.
const PIN_KEY = `${PLUGIN}-pin-`;
const RECENT_KEY = `${PLUGIN}-recent-`;

const NEWEST = "-updatedAt";
const PINNED_BY_DEFAULT = 2;
const RECENT_KEPT = 50;
const DUPLICATES = 20;

type Placed = { options: AdminKitOptions; sections: SidebarSection[] };

const entriesOf = ({ sections }: Placed): SidebarEntry[] =>
  sections.flatMap((section) => section.groups.flatMap((group) => group.entries));

const pinsIn = (placed: Placed): string[] => [
  ...new Set(entriesOf(placed).flatMap((entry) => pinOf(entry) ?? [])),
];

const collectionsIn = (placed: Placed): Set<string> =>
  new Set(
    entriesOf(placed).flatMap((entry) => {
      if ("collection" in entry) {
        return [entry.collection];
      }
      return "queue" in entry ? (placed.options.queues?.[entry.queue]?.collection ?? []) : [];
    })
  );

const readPins = async (req: PayloadRequest, placed: Placed): Promise<string[]> => {
  const pins = pinsIn(placed);
  const rows = await ownPreferences(req, {
    where: { key: { in: pins.map((pin) => `${PIN_KEY}${pin}`) } },
    sort: NEWEST,
    limit: pins.length + DUPLICATES,
  });

  return pins
    .flatMap((pin, index) => {
      const saved = rows.find((row) => row.key === `${PIN_KEY}${pin}`);
      const pinned = saved
        ? (saved.value as { pinned?: boolean } | undefined)?.pinned === true
        : index < PINNED_BY_DEFAULT;
      return pinned ? [{ pin, since: saved ? Date.parse(saved.updatedAt) : 0 }] : [];
    })
    .sort((a, b) => a.since - b.since)
    .map(({ pin }) => pin);
};

const recentKey = (collection: string, id: string | number) => `${RECENT_KEY}${collection}-${id}`;

const documentsByKey = async (
  req: PayloadRequest,
  collection: string,
  ids: (string | number)[]
): Promise<[string, RecentDocument][]> => {
  const { docs } = await viewerList(req, { collection, where: { id: { in: ids } } }).rows({
    select: selectOf([collectionConfig(req, collection)?.admin?.useAsTitle ?? "id"]),
    depth: 0,
    limit: ids.length,
  });
  return docs.map((doc) => {
    const id = String(doc.id);
    return [
      recentKey(collection, id),
      {
        collection,
        id,
        title: documentTitle(req, collection, doc),
        href: documentHref(req, collection, id),
      },
    ];
  });
};

const readRecents = async (req: PayloadRequest, placed: Placed): Promise<RecentDocument[]> => {
  const readable = collectionsIn(placed);
  const rows = await ownPreferences(req, {
    where: { key: { contains: RECENT_KEY } },
    sort: NEWEST,
    limit: RECENT_KEPT,
  });

  const ids = new Map<string, Set<string | number>>();
  for (const { value } of rows) {
    const { collection, id } = (value ?? {}) as { collection?: unknown; id?: unknown };
    if (
      typeof collection === "string" &&
      readable.has(collection) &&
      (typeof id === "string" || typeof id === "number")
    ) {
      ids.set(collection, (ids.get(collection) ?? new Set()).add(id));
    }
  }

  const found = await Promise.all(
    [...ids].map(([collection, opened]) =>
      readOrLog(
        req,
        `the recent documents of "${collection}"`,
        documentsByKey(req, collection, [...opened])
      )
    )
  );
  const documents = new Map(found.flatMap((entries) => entries ?? []));
  return [...new Set(rows.map(({ key }) => key))].flatMap((key) => documents.get(key ?? "") ?? []);
};

export const readPersonal = async (
  req: PayloadRequest,
  placed: Placed
): Promise<PersonalSidebar> => {
  const readAt = Date.now();
  const [pins, recents] = await Promise.all([readPins(req, placed), readRecents(req, placed)]);
  return { readAt, pins, recents };
};

const save = async (req: PayloadRequest, key: string, value: Record<string, unknown>) => {
  const [newest, ...duplicates] = await ownPreferences(req, {
    where: { key: { equals: key } },
    sort: NEWEST,
    limit: DUPLICATES,
  });
  await (newest ? updatePreference(req, newest.id, value) : createPreference(req, key, value));
  for (const { id } of duplicates) {
    await deletePreference(req, id);
  }
};

const forgetOldest = async (req: PayloadRequest) => {
  const rows = await ownPreferences(req, {
    where: { key: { contains: RECENT_KEY } },
    sort: NEWEST,
    limit: RECENT_KEPT + DUPLICATES,
  });
  for (const { id } of rows.slice(RECENT_KEPT)) {
    await deletePreference(req, id);
  }
};

const saveOpened = async (
  req: PayloadRequest,
  placed: Placed,
  { collection, id }: { collection: string; id: string }
) => {
  const documents = collectionsIn(placed).has(collection)
    ? await viewerList(req, { collection, where: { id: { equals: id } } }).rows({
        select: selectOf(["id"]),
        depth: 0,
        limit: 1,
      })
    : undefined;
  const [document] = documents?.docs ?? [];
  if (!document) {
    throw new GuardError(404, "No such document in the sidebar");
  }

  const known = document.id as string | number;
  await save(req, recentKey(collection, known), { collection, id: known });
  await forgetOldest(req);
};

export const changePersonal = async (
  req: PayloadRequest,
  placed: Placed,
  change: PersonalIntent
): Promise<PersonalSidebar> => {
  if (change.intent === "opened") {
    await saveOpened(req, placed, change);
  } else if (pinsIn(placed).includes(change.pin)) {
    await save(req, `${PIN_KEY}${change.pin}`, { pinned: change.intent === "pin" });
  } else {
    throw new GuardError(400, "No such link in the sidebar");
  }
  return readPersonal(req, placed);
};
