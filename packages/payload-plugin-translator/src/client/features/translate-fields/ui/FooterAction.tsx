"use client";

import type { ReactNode } from "react";

import Button from "../../../shared/ui/Button/index.js";
import { SplitButton } from "../../../shared/ui/SplitButton/index.js";

type FooterActionProps = {
  menu: ReactNode | undefined;
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
};

export function FooterAction({ menu, label, disabled, onClick, children }: FooterActionProps) {
  const button = (
    <Button
      type="button"
      $variant={menu ? "unstyled" : "filled"}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
  return menu ? <SplitButton tone="filled" main={button} menu={menu} /> : button;
}
