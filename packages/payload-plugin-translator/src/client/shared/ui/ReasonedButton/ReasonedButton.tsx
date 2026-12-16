"use client";

import { type ComponentProps, useId } from "react";

import Button from "../Button/index";

export type DisabledReason = string | null;

type ReasonedButtonProps = Omit<
  ComponentProps<typeof Button>,
  "disabled" | "aria-disabled" | "aria-describedby" | "aria-busy"
> & {
  reason: DisabledReason;
  note?: string;
  busy?: boolean;
  "aria-describedby"?: never;
  "aria-busy"?: never;
};

export function ReasonedButton({
  reason,
  note,
  busy = false,
  onClick,
  ...props
}: ReasonedButtonProps) {
  const reasonId = useId();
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
        aria-disabled={!operable}
        aria-busy={busy || undefined}
        aria-describedby={description === null ? undefined : reasonId}
        onClick={(event) => {
          if (operable) onClick?.(event);
        }}
      />
    </>
  );
}
