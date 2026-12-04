import type { ComponentProps } from "react";

import Button from "../Button/index.js";

import styles from "./styles.module.scss";

type ConfirmProps = {
  warning: string;
  confirm: string;
  confirmAriaLabel: string;
  disabled: boolean;
  backVariant: ComponentProps<typeof Button>["$variant"];
  className?: string;
  onConfirm: () => void;
  onBack: () => void;
};

export function Confirm({
  warning,
  confirm,
  confirmAriaLabel,
  disabled,
  backVariant,
  className,
  onConfirm,
  onBack,
}: ConfirmProps) {
  return (
    <div className={className ? `${styles.confirm} ${className}` : styles.confirm}>
      <p className={styles.warning}>{warning}</p>
      <div className={styles.buttons}>
        <Button type="button" $variant={backVariant} onClick={onBack}>
          Keep
        </Button>
        <Button
          type="button"
          $variant="filled"
          aria-label={confirmAriaLabel}
          disabled={disabled}
          onClick={onConfirm}
        >
          {confirm}
        </Button>
      </div>
    </div>
  );
}
