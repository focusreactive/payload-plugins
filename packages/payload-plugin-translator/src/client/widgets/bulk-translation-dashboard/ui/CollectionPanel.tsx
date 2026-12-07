"use client";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type LocaleChoice,
  batchSummary,
  useQueueListTranslation,
} from "../../../entities/translation/index.js";
import { CloseIcon } from "../../../shared/lib/assets/icons/CloseIcon.js";
import type { ListRow } from "../../../shared/lib/payload/hooks/useListView.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import { plural } from "../../../shared/lib/text/plural.js";

import { rebuildWarning } from "./batchOptions.js";
import { DocumentsSection } from "./DocumentsSection.js";
import { IntoSection } from "./IntoSection.js";
import { PanelActions } from "./PanelActions.js";
import styles from "./styles.module.scss";
import { UnlinkedSection } from "./UnlinkedSection.js";
import { useCollectionBatch } from "./useCollectionBatch.js";

type CollectionPanelProps = {
  headingId: string;
  collection: string;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  documents: readonly DocumentId[] | undefined;
  /** The rows to list by title; empty when the documents are the whole view. */
  rows: readonly ListRow[];
  list: ListTranslationState | undefined;
  onDone: () => void;
  onClose: () => void;
};

export function CollectionPanel(props: CollectionPanelProps) {
  const { headingId, locales, defaultLocale, documents, rows, onDone, onClose } = props;
  const queue = useQueueListTranslation();
  const { error, run } = useActionError();
  const choice = useCollectionBatch(props);
  const { batch, body } = choice;

  const source = locales.find(({ code }) => code === defaultLocale);
  const kept = batch.queue.length + batch.skipped.length;

  const translate = () => {
    if (!body) return;
    run(async () => {
      await queue.mutateAsync(body);
      onDone();
    });
  };

  return (
    <>
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          {documents ? `Translate ${plural(kept, "document", "documents")}` : "Translate"}
        </h2>
        {source && <span className={styles.from}>From {source.label}</span>}
        <button type="button" className={styles.close} aria-label="Close panel" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>

      <div className={styles.body}>
        <IntoSection
          candidates={choice.candidates}
          unticked={choice.unticked}
          onToggleLocale={choice.toggleLocale}
          options={choice.options}
          onOptions={choice.changeOptions}
        />
        {!choice.options.anew && (
          <UnlinkedSection
            name={`${headingId}-unlinked`}
            answer={choice.options.unlinked}
            onAnswer={(unlinked) => choice.changeOptions({ unlinked })}
          />
        )}
        <DocumentsSection
          documents={documents}
          rows={rows}
          removed={choice.removed}
          skipped={new Set(batch.skipped)}
          onRemove={choice.toggleDocument}
        />
      </div>

      <footer className={styles.foot}>
        <span className={styles.summary}>
          {batchSummary(batch.queue.length, choice.targets.length)}
          {batch.skipped.length > 0 && " A document already queued or translating is skipped."}{" "}
          Saved as drafts.
        </span>
        <ErrorLine error={error} />
        <PanelActions
          warning={rebuildWarning(choice.options)}
          disabled={!body || queue.isPending}
          onTranslate={translate}
          onClose={onClose}
        />
      </footer>
    </>
  );
}
