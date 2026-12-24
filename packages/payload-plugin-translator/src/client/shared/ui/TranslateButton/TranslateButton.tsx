"use client";

import classNames from "classnames";
import { forwardRef } from "react";

import { ReasonedButton } from "../ReasonedButton/index";
import type { TranslateButtonProps } from "./TranslateButton.types";
import { TranslateGlyph } from "./TranslateGlyph";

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
        icon={<TranslateGlyph />}
      >
        {iconOnly ? adornment : children}
      </ReasonedButton>
    );
  }
);
