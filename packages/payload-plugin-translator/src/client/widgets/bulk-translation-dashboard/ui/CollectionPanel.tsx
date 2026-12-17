"use client";

import type { LocaleCode } from "../../../../types/wire/primitives";
import type { LocaleChoice } from "../../../entities/translation/index";
import type { CollectionWords } from "../model/CollectionWords.types";
import { CollectionRunBar } from "./CollectionRunBar";
import { IntoSection } from "./IntoSection";
import { PanelHeader } from "./PanelHeader";
import { SelectedDocuments } from "./SelectedDocuments";
import styles from "./styles.module.scss";
import { UnmatchedAnswersSection } from "./UnmatchedAnswersSection";
import { useAddAll } from "./useAddAll";
import { useCollectionBatch } from "./useCollectionBatch";
import type { FreezeView } from "./useFreezeView";
import { useCollectionRunBar } from "./useCollectionRunBar";
import { usePanelSelection } from "./usePanelSelection";

type CollectionPanelProps = {
  headingId: string;
  collection: string;
  words: CollectionWords;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  freeze: FreezeView;
  onAside: () => void;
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
  const { notice, queuedByPanel, bar } = useCollectionRunBar({
    words,
    original,
    choice,
    selection,
    adding: freeze.pending,
  });

  return (
    <>
      <PanelHeader
        collection={collection}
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
        <SelectedDocuments
          selection={selection}
          live={choice.live}
          failed={choice.failed}
          queuedByPanel={queuedByPanel}
          addAll={addAll}
        />
      </div>

      <footer className={styles.foot}>
        <p className={styles.summary}>Saved as drafts — publish with Payload’s Publish.</p>
      </footer>
    </>
  );
}
