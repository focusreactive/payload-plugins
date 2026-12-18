"use client";

import { Hint } from "../../../shared/ui/Hint/index";
import IconButton from "../../../shared/ui/IconButton/index";
import RunMark from "../../../shared/ui/RunMark/index";
import type { DocumentRowData } from "../model/DocumentRows.types";

import styles from "./styles.module.scss";

type DocumentRowProps = {
  row: DocumentRowData;
  onRemove: () => void;
};

const LIVE_WORDS = { translating: "Translating", queued: "Queued" } as const;

type Note = NonNullable<DocumentRowData["note"]>;

function DocumentNote({ note }: { note: Note }) {
  if (note === "unavailable") return <span className={styles.skipped}>Not available</span>;
  if (note.state === "failed") {
    return (
      <>
        <span className={styles.live}>
          <Hint text={note.lines.join("\n")}>
            <RunMark kind="failed" />
            Failed
          </Hint>
        </span>
        <span className={styles.visuallyHidden}>— {note.lines.join("; ")}</span>
      </>
    );
  }
  return (
    <>
      <span className={styles.live}>
        <RunMark kind={note.state} />
        {LIVE_WORDS[note.state]}
      </span>
      <span className={styles.visuallyHidden}>
        {note.queuedByPanel ? `— ${note.state}` : `— skipped, already ${note.state}`}
      </span>
    </>
  );
}

export function DocumentRow({ row, onRemove }: DocumentRowProps) {
  const isLive = row.note !== null && row.note !== "unavailable" && row.note.state !== "failed";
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
