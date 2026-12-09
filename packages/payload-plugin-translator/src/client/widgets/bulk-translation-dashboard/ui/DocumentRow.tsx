"use client";

import ColorIndicator from "../../../shared/ui/ColorIndicator/index.js";
import IconButton from "../../../shared/ui/IconButton/index.js";
import type { DocumentRowData } from "../model/DocumentRows.types.js";

import styles from "./styles.module.scss";

type DocumentRowProps = {
  row: DocumentRowData;
  onRemove: () => void;
};

const LIVE_WORDS = { translating: "Translating", queued: "Queued" } as const;

function DocumentNote({ note }: { note: NonNullable<DocumentRowData["note"]> }) {
  if (note === "unavailable") return <span className={styles.skipped}>Not available</span>;
  return (
    <>
      <span className={styles.live}>
        <ColorIndicator $color="blue" $animated={note === "translating"} />
        {LIVE_WORDS[note]}
      </span>
      <span className={styles.visuallyHidden}>— skipped, already {note}</span>
    </>
  );
}

export function DocumentRow({ row, onRemove }: DocumentRowProps) {
  const isLive = row.note === "translating" || row.note === "queued";
  return (
    <li className={styles.document}>
      <span className={isLive ? `${styles.title} ${styles.muted}` : styles.title}>{row.name}</span>
      {row.note !== null && <DocumentNote note={row.note} />}
      {row.onThisPage && <span className={styles.pill}>this page</span>}
      <IconButton
        icon="close"
        aria-label={`Remove ${row.name} from the selection`}
        onClick={onRemove}
      />
    </li>
  );
}
