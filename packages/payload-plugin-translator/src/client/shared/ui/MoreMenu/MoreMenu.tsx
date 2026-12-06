"use client";

import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";

import type { MenuItem } from "./MoreMenu.types.js";

import styles from "./styles.module.scss";

type MoreMenuProps = {
  disabled: boolean;
  items: readonly MenuItem[];
};

export function MoreMenu({ disabled, items }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={styles.more} aria-label="More actions" disabled={disabled}>
          ⋯
        </button>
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
