"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

import Button from "../Button/index.js";
import { ReasonedButton } from "../ReasonedButton/index.js";
import { useDrawerOverlay } from "../SideDrawer/index.js";
import type { ConfirmDialogProps } from "./ConfirmDialog.types.js";
import { useDialogKeys } from "./useDialogKeys.js";

import styles from "./styles.module.scss";

const holdStill = (event: { preventDefault: () => void }) => {
  event.preventDefault();
};

export function ConfirmDialog({
  question,
  consequence,
  confirmLabel,
  confirmReason,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const slot = useDrawerOverlay();
  const box = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const questionId = useId();
  const consequenceId = useId();
  useDialogKeys(box, onCancel);

  useEffect(() => {
    const drawerPanel = slot?.parentElement;
    if (!drawerPanel) return;
    const opener = document.activeElement;
    keep.current?.focus();
    return () => {
      const back =
        opener instanceof HTMLElement && drawerPanel.contains(opener) ? opener : drawerPanel;
      back.focus();
    };
  }, [slot]);

  if (!slot) return null;
  return createPortal(
    <div
      className={styles.ground}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) holdStill(event);
      }}
    >
      <div className={styles.catcher} aria-hidden="true" onMouseDown={holdStill} />
      <div
        ref={box}
        className={styles.box}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={questionId}
        aria-describedby={consequenceId}
      >
        <h3 id={questionId} className={styles.question}>
          {question}
        </h3>
        <p id={consequenceId} className={styles.consequence}>
          {consequence}
        </p>
        {confirmReason !== null && <p className={styles.reason}>{confirmReason}</p>}
        <div className={styles.actions}>
          <Button ref={keep} type="button" $variant="outlined" onClick={onCancel}>
            Keep
          </Button>
          <ReasonedButton $variant="filled" reason={confirmReason} onClick={onConfirm}>
            {confirmLabel}
          </ReasonedButton>
        </div>
      </div>
    </div>,
    slot
  );
}
