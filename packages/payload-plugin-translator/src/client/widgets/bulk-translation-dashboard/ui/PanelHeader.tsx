"use client";

import IconButton from "../../../shared/ui/IconButton/index";

import { PanelRuns } from "./PanelRuns";
import styles from "./styles.module.scss";

type PanelHeaderProps = {
  collection: string;
  headingId: string;
  title: string;
  sourceLabel: string | undefined;
  onAside: () => void;
  onClose: () => void;
};

export function PanelHeader({
  collection,
  headingId,
  title,
  sourceLabel,
  onAside,
  onClose,
}: PanelHeaderProps) {
  return (
    <header className={styles.head}>
      <div className={styles.headRow}>
        <h2 id={headingId} className={styles.heading}>
          {title}
        </h2>
        {sourceLabel && <span className={styles.from}>From {sourceLabel}</span>}
        <IconButton icon="aside" aria-label="Move panel aside" onClick={onAside} />
        <IconButton icon="close" aria-label="Close panel" onClick={onClose} />
      </div>
      <PanelRuns collection={collection} />
    </header>
  );
}
