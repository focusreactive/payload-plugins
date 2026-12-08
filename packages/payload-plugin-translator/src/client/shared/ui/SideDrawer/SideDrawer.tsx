"use client";

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { DrawerOverlayContext } from "./DrawerOverlayContext.js";

import styles from "./styles.module.scss";

type SideDrawerProps = {
  open: boolean;
  onClose: () => void;
  /** The id of the element that names the drawer, usually its heading. */
  labelledBy: string;
  children: ReactNode;
};

/**
 * Sits outside Payload's document form wherever its trigger lives.
 */
export default function SideDrawer({ open, onClose, labelledBy, children }: SideDrawerProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const close = useRef(onClose);

  useLayoutEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) close.current();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className={styles.root}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        <DrawerOverlayContext.Provider value={overlay}>{children}</DrawerOverlayContext.Provider>
        <div ref={setOverlay} />
      </div>
    </div>,
    document.body
  );
}
