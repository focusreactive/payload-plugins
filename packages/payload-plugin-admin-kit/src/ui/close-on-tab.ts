import type { KeyboardEvent } from "react";

// Radix swallows Tab inside a menu, so without this the menu stays open on Tab.
export const closeOnTab = (setOpen: (open: boolean) => void) => (event: KeyboardEvent) => {
  if (event.key === "Tab") {
    setOpen(false);
  }
};
