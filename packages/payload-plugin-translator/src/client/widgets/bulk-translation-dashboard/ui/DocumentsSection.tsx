"use client";

import type { ReactNode } from "react";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import Button from "../../../shared/ui/Button/index.js";
import { ReasonedButton } from "../../../shared/ui/ReasonedButton/index.js";
import type { DocumentRowData } from "../model/DocumentRows.types.js";
import { DocumentRow } from "./DocumentRow.js";

import styles from "./styles.module.scss";

type DocumentsSectionProps = {
  rows: readonly DocumentRowData[];
  addAll: { label: string; reason: string | null; busy: boolean; onClick: () => void };
  notices: ReactNode;
  onRemove: (id: DocumentId) => void;
  onClear: () => void;
};

export function DocumentsSection({
  rows,
  addAll,
  notices,
  onRemove,
  onClear,
}: DocumentsSectionProps) {
  const onPage = rows.filter(({ onThisPage }) => onThisPage).length;
  return (
    <section className={styles.section}>
      <h3 className={styles.eyebrow}>Documents</h3>
      {rows.length === 0 ? (
        <p className={styles.text}>Tick rows in the list, or add everything the list shows.</p>
      ) : (
        <p className={styles.text}>
          {rows.length} selected — {onPage} on this page
        </p>
      )}
      {notices}
      <div className={styles.addRow}>
        <ReasonedButton
          $variant="outlined"
          reason={addAll.reason}
          busy={addAll.busy}
          onClick={addAll.onClick}
        >
          {addAll.label}
        </ReasonedButton>
        {rows.length > 0 && (
          <Button type="button" $variant="outlined-light" onClick={onClear}>
            Clear selection
          </Button>
        )}
      </div>
      <ul className={styles.documents}>
        {rows.map((row) => (
          <DocumentRow key={row.id} row={row} onRemove={() => onRemove(row.id)} />
        ))}
      </ul>
    </section>
  );
}
