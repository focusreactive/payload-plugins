"use client";

import { toast, useDocumentEvents } from "@payloadcms/ui";
import { use, useEffect, useState, useSyncExternalStore } from "react";

import type { PersonalSidebar, ResolvedSidebar } from "../types";
import { useKitText } from "../ui/KitText";
import { requestChain } from "../ui/request-chain";
import { entriesOf, type LiveSidebar, withPersonal, withReading } from "./live";
import type { PersonalIntent } from "./personal";
import { type Opened, usePage } from "./usePlace";

type Known = {
  viewer: string;
  page: object;
  urlPreset: string;
  live: LiveSidebar;
  current: ResolvedSidebar["current"];
};

// The nav remounts on every page; the last sidebar stands in until the next page's reads arrive.
let known: Known | undefined;
const listeners = new Set<() => void>();

const publish = (next: Known) => {
  known = next;
  for (const listener of listeners) {
    listener();
  }
};

const change = (viewer: string, apply: (live: LiveSidebar) => LiveSidebar) => {
  if (known?.viewer === viewer) {
    publish({ ...known, live: apply(known.live) });
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const lastKnown = () => known;
const nothingOnServer = () => undefined;

const request = requestChain();

const send = (endpoint: string, intent: PersonalIntent) =>
  request<PersonalSidebar>(endpoint, intent);

export const useLiveSidebar = ({
  viewer,
  endpoint,
  sidebar: pending,
}: {
  viewer: string;
  endpoint: string;
  sidebar: Promise<ResolvedSidebar>;
}) => {
  const text = useKitText();
  const [page] = useState(() => ({}));
  const { urlPreset } = usePage();
  const last = useSyncExternalStore(subscribe, lastKnown, nothingOnServer);
  const mine = last?.viewer === viewer ? last : undefined;
  const reading = mine ? undefined : use(pending);
  const live = mine?.live ?? withReading(undefined, reading as ResolvedSidebar);

  useEffect(() => {
    let left = false;
    const receive = async () => {
      const next = await pending;
      if (left) {
        change(viewer, (sidebar) => withReading(sidebar, next));
        return;
      }
      const before = known?.viewer === viewer ? known.live : undefined;
      const { current } = next;
      publish({ viewer, page, urlPreset, live: withReading(before, next), current });
    };
    void receive();
    return () => {
      left = true;
    };
  }, [pending, viewer, page, urlPreset]);

  const setPin = async (pin: string, pinned: boolean) => {
    const asked = { pin, pinned };
    const intent: PersonalIntent = { intent: pinned ? "pin" : "unpin", pin };
    const settle = (sidebar: LiveSidebar) => ({
      ...sidebar,
      changes: sidebar.changes.filter((other) => other !== asked),
    });
    change(viewer, (sidebar) => ({ ...sidebar, changes: [...sidebar.changes, asked] }));
    try {
      const answer = await send(endpoint, intent);
      change(viewer, (sidebar) => settle(withPersonal(sidebar, answer)));
    } catch {
      change(viewer, settle);
      toast.error(text("navPinFailed"));
    }
  };

  const upToDate = mine?.page === page && mine.urlPreset === urlPreset;
  return {
    live,
    current: mine ? (upToDate ? mine.current : undefined) : reading?.current,
    setPin,
  };
};

const AFTER_SAVE_MS = 1000;

const recorded = { opened: "", saved: "" };

const record = async (viewer: string, endpoint: string, collection: string, id: string) => {
  try {
    const answer = await send(endpoint, { intent: "opened", collection, id });
    change(viewer, (sidebar) => withPersonal(sidebar, answer));
  } catch {
    // The list only misses this document; the page the viewer works on is fine.
  }
};

export const useRecordOpened = ({
  viewer,
  endpoint,
  live,
  opened,
}: {
  viewer: string;
  endpoint: string;
  live: LiveSidebar;
  opened: Opened | undefined;
}) => {
  const { mostRecentUpdate } = useDocumentEvents();
  const listed = (collection: string) =>
    live.personal !== undefined &&
    entriesOf(live.sections).some((entry) => entry.collection === collection);

  const open = opened && listed(opened.collection) ? opened : undefined;
  const openCollection = open?.collection;
  const openId = open?.id;
  useEffect(() => {
    const visit = `${viewer}/${openCollection}/${openId}`;
    if (openCollection && openId && recorded.opened !== visit) {
      recorded.opened = visit;
      void record(viewer, endpoint, openCollection, openId);
    }
  }, [viewer, endpoint, openCollection, openId]);

  const saved =
    mostRecentUpdate && listed(mostRecentUpdate.entitySlug) ? mostRecentUpdate : undefined;
  const savedCollection = saved?.entitySlug;
  const savedId = saved && String(saved.id ?? saved.doc?.id);
  const savedAt = saved?.updatedAt;
  useEffect(() => {
    const save = `${viewer}/${savedCollection}/${savedId}/${savedAt}`;
    if (!(savedCollection && savedId) || recorded.saved === save) {
      return undefined;
    }
    const timer = setTimeout(() => {
      recorded.saved = save;
      void record(viewer, endpoint, savedCollection, savedId);
    }, AFTER_SAVE_MS);
    return () => clearTimeout(timer);
  }, [viewer, endpoint, savedCollection, savedId, savedAt]);
};
