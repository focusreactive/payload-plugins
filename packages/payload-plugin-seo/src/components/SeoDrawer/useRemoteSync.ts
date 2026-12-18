"use client";

import { useRef, type RefObject } from "react";
import type { KeyphraseEntry } from "./keyphraseState";
import { entriesOrBlank } from "./keyphraseStorage";
import type { RemoteSaver } from "./remoteSaver";

export type PendingSync = "upload" | "retry" | null;

interface RemoteSyncArgs {
  saver: RemoteSaver | null;
  pending: PendingSync;
  listRef: RefObject<KeyphraseEntry[]>;
  replaceList: (next: KeyphraseEntry[]) => void;
}

export interface RemoteSync {
  syncOnOpen: () => void;
  cancelSync: () => void;
}

export function useRemoteSync({
  saver,
  pending,
  listRef,
  replaceList,
}: RemoteSyncArgs): RemoteSync {
  const pendingRef = useRef(pending);

  const cancelSync = () => {
    pendingRef.current = null;
  };

  const uploadBrowserCopy = async () => {
    const uploaded = listRef.current;
    const outcome = await saver?.save(uploaded, { ifAbsent: true });
    if (outcome?.status === "exists" && listRef.current === uploaded) {
      replaceList(entriesOrBlank(outcome.keyphrases));
    }
  };

  const retryUnsaved = () => {
    saver?.schedule(listRef.current);
    void saver?.flush();
  };

  const syncOnOpen = () => {
    const sync = pendingRef.current;
    pendingRef.current = null;

    if (sync === "upload") void uploadBrowserCopy();
    if (sync === "retry") retryUnsaved();
  };

  return { syncOnOpen, cancelSync };
}
