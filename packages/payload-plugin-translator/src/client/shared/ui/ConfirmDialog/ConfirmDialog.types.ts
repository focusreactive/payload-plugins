import type { DisabledReason } from "../ReasonedButton/index.js";

export type ConfirmDialogProps = {
  question: string;
  consequence: string;
  confirmLabel: string;
  confirmReason: DisabledReason;
  onConfirm: () => void;
  onCancel: () => void;
};
