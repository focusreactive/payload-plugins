"use client";

import classNames from "classnames";
import { forwardRef } from "react";

import { LanguageTranslateIcon } from "../../lib/assets/icons/LanguageTranslateIcon.js";
import { ReasonedButton } from "../ReasonedButton/index.js";
import type { TranslateButtonProps } from "./TranslateButton.types.js";

import styles from "./styles.module.scss";

export const TranslateButton = forwardRef<HTMLButtonElement, TranslateButtonProps>(
  function TranslateButton(props, ref) {
    const { size, reason, busy = false, className, iconOnly, ...rest } = props;
    const { children, adornment, ...buttonProps } = {
      children: undefined,
      adornment: undefined,
      ...rest,
    };
    return (
      <ReasonedButton
        {...buttonProps}
        ref={ref}
        reason={reason}
        busy={busy}
        $size={size}
        $isIconButton={iconOnly}
        className={classNames(
          styles.translate,
          size === "sm" && styles.sm,
          iconOnly && styles.iconOnly,
          className
        )}
      >
        <span className={styles.mark} aria-hidden="true">
          {busy ? <span className={styles.spinner} /> : <LanguageTranslateIcon />}
        </span>
        {iconOnly ? adornment : children}
      </ReasonedButton>
    );
  }
);
