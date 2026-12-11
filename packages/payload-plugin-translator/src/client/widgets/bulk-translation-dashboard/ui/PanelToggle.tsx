"use client";

import { forwardRef } from "react";

import { TranslateButton } from "../../../shared/ui/TranslateButton/index.js";

type PanelToggleProps = {
  count: number;
  expanded: boolean;
  onToggle: () => void;
};

export const PanelToggle = forwardRef<HTMLButtonElement, PanelToggleProps>(function PanelToggle(
  { count, expanded, onToggle },
  ref
) {
  return (
    <TranslateButton
      ref={ref}
      size="md"
      reason={null}
      $variant="filled"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {count === 0 ? "Translate" : `Translate · ${count}`}
    </TranslateButton>
  );
});
