"use client";

import type { DocumentId } from "../../../../types/wire/primitives";
import { batchRebuildWords } from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { plural } from "../../../shared/lib/text/plural";
import { barNotes } from "../model/barNotes";
import type { CollectionWords } from "../model/CollectionWords.types";
import { notQueuedLine, upToDateLine } from "../model/queuedDocuments";
import { translateGate } from "../model/translateGate";
import type { CollectionRunBarProps } from "./CollectionRunBar.types";
import type { useCollectionBatch } from "./useCollectionBatch";
import type { usePanelSelection } from "./usePanelSelection";
import { useQueueSelection } from "./useQueueSelection";

type RunBarSources = {
  words: CollectionWords;
  original: string;
  choice: ReturnType<typeof useCollectionBatch>;
  selection: Pick<ReturnType<typeof usePanelSelection>, "read">;
  adding: boolean;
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
}: RunBarSources): {
  notice: string | null;
  queuedByPanel: ReadonlySet<DocumentId>;
  bar: CollectionRunBarProps;
} {
  const { abilities, maxDocumentsPerRequest } = useTranslateKitConfig();
  const { batch, targets } = choice;
  const queue = useQueueSelection(batch.queue);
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
    queuedByPanel: queue.queued,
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
