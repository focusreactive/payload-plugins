import type {
  PersonalSidebar,
  RecentDocument,
  ResolvedEntry,
  ResolvedGroup,
  ResolvedSection,
  ResolvedSidebar,
} from "../types";

export const HOME = "home";

const RECENT_SHOWN = 5;

type PinChange = { pin: string; pinned: boolean };

export type LiveSidebar = Omit<ResolvedSidebar, "current"> & {
  recents: Record<string, RecentDocument[]>;
  changes: PinChange[];
};

export const isQueue = (entry: ResolvedEntry) => typeof entry.active === "object";

export const groupsOf = (sections: ResolvedSection[]): ResolvedGroup[] =>
  sections.flatMap((section) => section.groups);

export const entriesOf = (sections: ResolvedSection[]): ResolvedEntry[] =>
  groupsOf(sections).flatMap((group) => group.entries);

const keyOf = ({ collection, id }: RecentDocument) => `${collection}/${id}`;

const inShownOrder = (shown: RecentDocument[], latest: RecentDocument[]): RecentDocument[] => {
  const known = new Set(shown.map(keyOf));
  const fresh = new Map(latest.map((document) => [keyOf(document), document]));
  return [
    ...latest.filter((document) => !known.has(keyOf(document))),
    ...shown.flatMap((document) => fresh.get(keyOf(document)) ?? []),
  ];
};

const recentsByArea = (
  sections: ResolvedSection[],
  latest: RecentDocument[],
  shown: LiveSidebar["recents"] = {}
): LiveSidebar["recents"] => {
  const inGroup = ({ entries }: ResolvedGroup) => {
    const collections = new Set(
      entries.filter((entry) => !isQueue(entry)).map((entry) => entry.collection)
    );
    return latest.filter(({ collection }) => collections.has(collection));
  };
  const areas = [
    { id: HOME, documents: latest },
    ...groupsOf(sections).map((group) => ({ id: group.id, documents: inGroup(group) })),
  ];
  return Object.fromEntries(
    areas.map(({ id, documents }) => [
      id,
      inShownOrder(shown[id] ?? [], documents.slice(0, RECENT_SHOWN)),
    ])
  );
};

const newest = <T extends { readAt: number }>(known: T | undefined, next: T): T =>
  known && known.readAt > next.readAt ? known : next;

export const withReading = (
  known: LiveSidebar | undefined,
  reading: ResolvedSidebar
): LiveSidebar => {
  const { readAt, sections, personal: read } = newest<ResolvedSidebar>(known, reading);
  const personal = read && newest(known?.personal, read);
  return {
    readAt,
    sections,
    personal,
    recents: recentsByArea(sections, personal?.recents ?? [], known?.recents),
    changes: known?.changes ?? [],
  };
};

export const withPersonal = (known: LiveSidebar, answer: PersonalSidebar): LiveSidebar => {
  const personal = newest(known.personal, answer);
  return {
    ...known,
    personal,
    recents: recentsByArea(known.sections, personal.recents, known.recents),
  };
};

export const pinsOf = ({ personal, changes }: LiveSidebar): string[] =>
  changes.reduce((pins, { pin, pinned }) => {
    const others = pins.filter((other) => other !== pin);
    return pinned ? [...others, pin] : others;
  }, personal?.pins ?? []);
