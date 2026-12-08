"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import Button from "../../../shared/ui/Button/index.js";
import { Confirm } from "../../../shared/ui/Confirm/index.js";

import styles from "./styles.module.scss";

type PanelActionsProps = {
  warning: string | null;
  disabled: boolean;
  onTranslate: () => void;
  onClose: () => void;
};

export function PanelActions({ warning, disabled, onTranslate, onClose }: PanelActionsProps) {
  const [confirming, setConfirming] = useState(false);
  const translateButton = useRef<HTMLButtonElement>(null);
  const back = () => {
    flushSync(() => setConfirming(false));
    translateButton.current?.focus();
  };
  const translate = () => {
    back();
    onTranslate();
  };
  if (confirming && warning !== null) {
    return (
      <Confirm
        warning={warning}
        confirm="Rebuild"
        confirmAriaLabel="Confirm: rebuild"
        disabled={disabled}
        backVariant="outlined"
        onConfirm={translate}
        onBack={back}
      />
    );
  }
  return (
    <div className={styles.actions}>
      <Button type="button" $variant="outlined" onClick={onClose}>
        Close
      </Button>
      <Button
        ref={translateButton}
        type="button"
        $variant="filled"
        disabled={disabled}
        onClick={warning === null ? translate : () => setConfirming(true)}
      >
        Translate
      </Button>
    </div>
  );
}
