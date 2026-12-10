"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import type { CollectionWords } from "../model/CollectionWords.types.js";
import { CollectionRunBar } from "./CollectionRunBar.js";
import { IntoSection } from "./IntoSection.js";
import { PanelHeader } from "./PanelHeader.js";
import { SelectedDocuments } from "./SelectedDocuments.js";
import styles from "./styles.module.scss";
import { UnmatchedAnswersSection } from "./UnmatchedAnswersSection.js";
import { useAddAll } from "./useAddAll.js";
import { useCollectionBatch } from "./useCollectionBatch.js";
import type { FreezeView } from "./useFreezeView.js";
import { useCollectionRunBar } from "./useCollectionRunBar.js";
import { usePanelSelection } from "./usePanelSelection.js";

type CollectionPanelProps = {
  headingId: string;
  collection: string;
  words: CollectionWords;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  freeze: FreezeView;
  onAside: () => void;
  onDone: () => void;
  onClose: () => void;
};

export function CollectionPanel(props: CollectionPanelProps) {
  const { headingId, collection, words, locales, defaultLocale, freeze } = props;
  const selection = usePanelSelection(collection, defaultLocale);
  const choice = useCollectionBatch({
    collection,
    locales,
    defaultLocale,
    documents: selection.ids,
    unavailable: selection.unavailable,
    list: selection.read.state,
  });
  const addAll = useAddAll(freeze);
  const { batch } = choice;
  const source = locales.find(({ code }) => code === defaultLocale);
  const original = source?.label ?? "the original";
  const kept = batch.queue.length + batch.skipped.length;
  const { notice, bar } = useCollectionRunBar({
    words,
    original,
    choice,
    selection,
    adding: freeze.pending,
    onDone: props.onDone,
  });

  return (
    <>
      <PanelHeader
        headingId={headingId}
        title={kept > 0 ? words.countedHeading(kept) : words.heading}
        sourceLabel={source?.label}
        onAside={props.onAside}
        onClose={props.onClose}
      />

      <div className={styles.barSlot}>
        {notice !== null && (
          <p role="status" className={styles.note}>
            {notice}
          </p>
        )}
        <CollectionRunBar {...bar} />
      </div>

      <div className={styles.body}>
        <IntoSection
          candidates={choice.candidates}
          unticked={choice.unticked}
          onToggleLocale={choice.toggleLocale}
        />
        <UnmatchedAnswersSection
          name={`${headingId}-unmatched`}
          unmatched={choice.unmatched}
          checking={selection.asksCounts && selection.read.pending}
          answer={choice.answer}
          original={original}
          counted={words.counted}
          onAnswer={choice.setAnswer}
        />
        <SelectedDocuments selection={selection} live={choice.live} addAll={addAll} />
      </div>

      <footer className={styles.foot}>
        <p className={styles.summary}>Saved as drafts — publish with Payload’s Publish.</p>
      </footer>
    </>
  );
}
