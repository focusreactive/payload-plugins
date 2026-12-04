"use client";

import { useState } from "react";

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
  const translate = () => {
    setConfirming(false);
    onTranslate();
  };
  if (confirming && warning !== null) {
    return (
      <Confirm
        warning={warning}
        confirm="Translate anew"
        confirmAriaLabel="Confirm: translate anew"
        disabled={disabled}
        backVariant="outlined"
        onConfirm={translate}
        onBack={() => setConfirming(false)}
      />
    );
  }
  return (
    <div className={styles.actions}>
      <Button type="button" $variant="outlined" onClick={onClose}>
        Close
      </Button>
      <Button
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
