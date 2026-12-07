"use client";

import { type ComponentProps, useId } from "react";

import Button from "../Button/index.js";

import styles from "./styles.module.scss";

type DisabledReason = string | null;

type ReasonedButtonProps = Omit<ComponentProps<typeof Button>, "disabled" | "aria-describedby"> & {
  reason: DisabledReason;
};

export function ReasonedButton({ reason, onClick, ...props }: ReasonedButtonProps) {
  const reasonId = useId();
  return (
    <>
      {reason !== null && (
        <span id={reasonId} className={styles.hidden}>
          {reason}
        </span>
      )}
      <Button
        type="button"
        {...props}
        aria-disabled={reason !== null}
        aria-describedby={reason === null ? undefined : reasonId}
        onClick={(event) => {
          if (reason === null) onClick?.(event);
        }}
      />
    </>
  );
}
