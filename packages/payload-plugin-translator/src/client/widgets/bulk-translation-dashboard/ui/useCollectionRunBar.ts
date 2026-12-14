"use client";

import { batchRebuildWords } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { plural } from "../../../shared/lib/text/plural.js";
import { barNotes } from "../model/barNotes.js";
import type { CollectionWords } from "../model/CollectionWords.types.js";
import { notQueuedLine, upToDateLine } from "../model/queuedDocuments.js";
import { translateGate } from "../model/translateGate.js";
import type { CollectionRunBarProps } from "./CollectionRunBar.types.js";
import type { useCollectionBatch } from "./useCollectionBatch.js";
import type { usePanelSelection } from "./usePanelSelection.js";
import { useQueueSelection } from "./useQueueSelection.js";

type RunBarSources = {
  words: CollectionWords;
  original: string;
  choice: ReturnType<typeof useCollectionBatch>;
  selection: Pick<ReturnType<typeof usePanelSelection>, "read" | "writes">;
  adding: boolean;
  onDone: () => void;
};

const noticeOf = (lines: readonly (string | null)[]): string | null => {
  const said = lines.filter((line) => line !== null);
  return said.length === 0 ? null : said.join(" ");
};

export function useCollectionRunBar({
  words,
  original,
  choice,
  selection,
  adding,
  onDone,
}: RunBarSources): { notice: string | null; bar: CollectionRunBarProps } {
  const { abilities, maxDocumentsPerRequest } = useTranslateKitConfig();
  const { batch, targets } = choice;
  const queue = useQueueSelection({
    sent: batch.queue,
    leave: selection.writes.remove,
    onAllQueued: onDone,
  });
  const gate = translateGate({
    targets,
    documents: batch.queue,
    list: selection.read.state,
    limit: maxDocumentsPerRequest,
    adding,
    reading: selection.read.pending,
    unreadable: selection.read.failedIdCount,
  });
  const sendFor = (rebuild: boolean) => {
    return () => {
      if (gate.state === "open") queue.send(choice.bodyFor(gate, rebuild));
    };
  };
  return {
    notice: noticeOf([
      notQueuedLine(queue.notQueued, words.counted),
      upToDateLine(queue.upToDate.count, queue.upToDate.queued, queue.upToDate.notQueued),
    ]),
    bar: {
      line: `${words.counted(batch.queue.length)} · ${plural(targets.length, "locale", "locales")}`,
      notes: barNotes(abilities.staleness, batch.skipped.length),
      pairs: batch.queue.length * targets.length,
      reason: gate.state === "blocked" ? gate.reason : null,
      pending: queue.pending,
      error: queue.error,
      rebuild: batchRebuildWords(words.counted(batch.queue.length), original),
      onTranslate: sendFor(false),
      onRebuild: sendFor(true),
    },
  };
}
