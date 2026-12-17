"use client";

import classNames from "classnames";
import { type ComponentProps, type ReactNode, useId } from "react";

import Button from "../Button/index";
import { Spinner } from "../Spinner/index";
import { useBusyDelay } from "./useBusyDelay";

import styles from "./styles.module.scss";

export type DisabledReason = string | null;

type ReasonedButtonProps = Omit<
  ComponentProps<typeof Button>,
  "disabled" | "aria-disabled" | "aria-describedby" | "aria-busy"
> & {
  reason: DisabledReason;
  note?: string;
  busy?: boolean;
  icon?: ReactNode;
  "aria-describedby"?: never;
  "aria-busy"?: never;
};

export function ReasonedButton({
  reason,
  note,
  busy = false,
  icon,
  className,
  children,
  onClick,
  ...props
}: ReasonedButtonProps) {
  const reasonId = useId();
  const spinning = useBusyDelay(busy);
  const operable = reason === null && !busy;
  const described = reason ?? (operable ? (note ?? null) : null);
  const description = described === props["aria-label"] ? null : described;
  return (
    <>
      {description !== null && (
        <span id={reasonId} hidden>
          {description}
        </span>
      )}
      <Button
        type="button"
        {...props}
        className={classNames(className, spinning && icon === undefined && styles.spinning)}
        aria-disabled={!operable}
        aria-busy={busy || undefined}
        aria-describedby={description === null ? undefined : reasonId}
        onClick={(event) => {
          if (operable) onClick?.(event);
        }}
      >
        {spinning ? <Spinner /> : icon}
        {children}
      </Button>
    </>
  );
}
