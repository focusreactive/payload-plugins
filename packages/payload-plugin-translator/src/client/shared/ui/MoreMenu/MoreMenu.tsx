"use client";

import * as Popover from "@radix-ui/react-popover";
import { type ReactElement, useRef, useState } from "react";

import IconButton from "../IconButton/index.js";
import { MenuEntry } from "./MenuEntry.js";
import type { MenuItem } from "./MoreMenu.types.js";

import styles from "./styles.module.scss";

type MoreMenuProps = {
  disabled: boolean;
  items: readonly MenuItem[];
  label: string;
  trigger?: ReactElement;
};

/**
 * Runs an item with focus already on the trigger and does not refocus on close, so whatever the
 * item opens keeps focus and sees the trigger as the element to return it to.
 */
export function MoreMenu({ disabled, items, label, trigger: face }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = useRef(false);

  const choose = (item: MenuItem) => {
    trigger.current?.focus();
    chosen.current = true;
    setOpen(false);
    item.onSelect();
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        asChild
        ref={trigger}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        {face ?? <IconButton icon="more" aria-label={label} />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={styles.menu}
          align="end"
          sideOffset={4}
          onCloseAutoFocus={(event) => {
            if (chosen.current) event.preventDefault();
            chosen.current = false;
          }}
        >
          {items.map((item) => (
            <MenuEntry key={item.label} item={item} onChoose={choose} />
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
