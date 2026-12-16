"use client";

import type { ComponentProps } from "react";

import { CloseIcon } from "../../lib/assets/icons/CloseIcon";
import { RetryIcon } from "../../lib/assets/icons/RetryIcon";
import { Hint } from "../Hint/index";
import { ReasonedButton } from "../ReasonedButton/index";

import styles from "./styles.module.scss";

const ICONS = { close: CloseIcon, retry: RetryIcon } as const;

type ReasonedIconButtonProps = Omit<
  ComponentProps<typeof ReasonedButton>,
  "$variant" | "$isIconButton" | "className" | "children" | "aria-label" | "title"
> & {
  icon: keyof typeof ICONS;
  label: string;
};

export function ReasonedIconButton({ icon, label, ...props }: ReasonedIconButtonProps) {
  const Icon = ICONS[icon];
  return (
    <Hint text={label}>
      <ReasonedButton
        {...props}
        $variant="unstyled"
        $isIconButton
        className={styles.iconButton}
        aria-label={label}
      >
        <Icon />
      </ReasonedButton>
    </Hint>
  );
}
