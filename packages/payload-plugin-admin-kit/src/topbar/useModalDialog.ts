"use client";

import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export const useModalDialog = (initialFocus?: string) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    if (!dialog.current?.open) {
      returnTo.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setOpen(true);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!(open && element)) {
      return;
    }
    if (!element.open) {
      element.showModal();
    }
    if (initialFocus) {
      (
        element.querySelector<HTMLElement>(initialFocus) ?? element.querySelector("button")
      )?.focus();
    }
  }, [open, initialFocus]);

  const close = () => dialog.current?.close();

  const dialogProps = {
    ref: dialog,
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (event.target === event.currentTarget) {
        close();
      }
    },
    onClose: () => {
      setOpen(false);
      const previous = returnTo.current;
      returnTo.current = null;
      if (previous?.isConnected && previous !== document.body) {
        previous.focus();
      } else {
        trigger.current?.focus();
      }
    },
    onKeyDown: (event: KeyboardEvent<HTMLDialogElement>) => {
      // Inside Payload's admin the native Escape never closes the dialog, so close it here.
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    },
  };

  return { open, show, close, trigger, dialogProps };
};
