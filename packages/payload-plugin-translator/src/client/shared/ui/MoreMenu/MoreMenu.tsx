"use client";

import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";

import { ChevronDownIcon } from "../../lib/assets/icons/ChevronDownIcon.js";
import { MoreIcon } from "../../lib/assets/icons/MoreIcon.js";
import Button from "../Button/index.js";
import type { MenuItem, MenuTrigger } from "./MoreMenu.types.js";

import styles from "./styles.module.scss";

type MoreMenuProps = {
  disabled: boolean;
  items: readonly MenuItem[];
  label: string;
  trigger: MenuTrigger;
};

export function MoreMenu({ disabled, items, label, trigger }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          $isIconButton
          $variant={trigger === "arrow" ? "unstyled" : "transparent"}
          aria-label={label}
          disabled={disabled}
        >
          {trigger === "arrow" ? <ChevronDownIcon /> : <MoreIcon />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={styles.menu} align="end" sideOffset={4}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className={styles.menuItem}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
