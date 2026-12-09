"use client";

import IconButton from "../../../shared/ui/IconButton/index.js";

import styles from "./styles.module.scss";

type PanelHeaderProps = {
  headingId: string;
  title: string;
  sourceLabel: string | undefined;
  onAside: () => void;
  onClose: () => void;
};

export function PanelHeader({ headingId, title, sourceLabel, onAside, onClose }: PanelHeaderProps) {
  return (
    <header className={styles.head}>
      <h2 id={headingId} className={styles.heading}>
        {title}
      </h2>
      {sourceLabel && <span className={styles.from}>From {sourceLabel}</span>}
      <IconButton icon="aside" aria-label="Move panel aside" onClick={onAside} />
      <IconButton icon="close" aria-label="Close panel" onClick={onClose} />
    </header>
  );
}
