"use client";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import { CloseIcon } from "../../../shared/lib/assets/icons/CloseIcon.js";
import type { ListRow } from "../../../shared/lib/payload/hooks/useListView.js";

import styles from "./styles.module.scss";

type DocumentsSectionProps = {
  documents: readonly DocumentId[] | undefined;
  rows: readonly ListRow[];
  removed: ReadonlySet<DocumentId>;
  skipped: ReadonlySet<DocumentId>;
  onRemove: (id: DocumentId) => void;
};

export function DocumentsSection({
  documents,
  rows,
  removed,
  skipped,
  onRemove,
}: DocumentsSectionProps) {
  if (rows.length === 0) {
    return (
      <section className={styles.section}>
        <p className={styles.text}>
          {documents
            ? `All ${documents.length} documents this view shows — the current search and filters.`
            : "Counting the documents this view shows…"}
        </p>
      </section>
    );
  }
  return (
    <section className={styles.section}>
      <h3 className={styles.eyebrow}>Selected in the list</h3>
      <ul className={styles.documents}>
        {rows
          .filter(({ id }) => (documents ?? []).includes(id) && !removed.has(id))
          .map(({ id, title }) => (
            <li key={id} className={styles.document}>
              <span className={styles.title}>{title}</span>
              {skipped.has(id) && (
                <span className={styles.skipped}>queued or translating — skipped</span>
              )}
              <button
                type="button"
                className={styles.remove}
                aria-label={`Remove ${title} from the selection`}
                onClick={() => onRemove(id)}
              >
                <CloseIcon />
              </button>
            </li>
          ))}
      </ul>
    </section>
  );
}
