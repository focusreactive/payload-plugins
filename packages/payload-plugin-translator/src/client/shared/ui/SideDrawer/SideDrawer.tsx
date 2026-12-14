"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import classNames from "classnames";
import { createPortal } from "react-dom";

import { ChevronRightIcon } from "../../lib/assets/icons/ChevronRightIcon.js";
import { CloseIcon } from "../../lib/assets/icons/CloseIcon.js";
import { DrawerOverlayContext } from "./DrawerOverlayContext.js";
import type { SideDrawerProps } from "./SideDrawer.types.js";
import { useTuckOnOutside } from "./useTuckOnOutside.js";

import styles from "./styles.module.scss";

export default function SideDrawer(props: SideDrawerProps) {
  const { open, onClose, labelledBy, children } = props;
  const side = props.variant === "side" ? props : null;
  const modeless = side !== null;
  const tucked = side?.tucked ?? false;
  const panel = useRef<HTMLDivElement>(null);
  const restore = useRef<HTMLButtonElement>(null);
  const wasTucked = useRef(false);
  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const close = useRef(onClose);

  useLayoutEffect(() => {
    close.current = onClose;
  });

  const markInside = useTuckOnOutside(side && open && !tucked ? side : null);

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  useLayoutEffect(() => {
    if (tucked && panel.current?.contains(document.activeElement)) restore.current?.focus();
    if (!tucked && wasTucked.current) panel.current?.focus();
    wasTucked.current = tucked;
  }, [tucked]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const inPanel = event.target instanceof Node && panel.current?.contains(event.target);
      const inAnotherDialog =
        !inPanel &&
        event.target instanceof Element &&
        event.target.closest('dialog, [role="dialog"]') !== null;
      if (modeless && (inAnotherDialog || (!tucked && !inPanel))) return;
      close.current();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open, modeless, tucked]);

  if (!open) return null;

  return createPortal(
    <div className={classNames(styles.root, modeless && styles.side)}>
      {!modeless && <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />}
      <div
        ref={panel}
        className={classNames(styles.panel, modeless && styles.sidePanel, tucked && styles.tucked)}
        role="dialog"
        aria-modal={modeless ? undefined : "true"}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        {...markInside}
      >
        <DrawerOverlayContext.Provider value={overlay}>
          <div className={styles.content} inert={tucked}>
            {children}
          </div>
        </DrawerOverlayContext.Provider>
        {side && tucked && (
          <div className={styles.strip}>
            <button ref={restore} type="button" className={styles.restore} onClick={side.onRestore}>
              <span className={styles.restoreArrow} aria-hidden="true">
                <ChevronRightIcon />
              </span>
              <span className={styles.restoreLabel}>{side.restoreLabel}</span>
            </button>
            <button
              type="button"
              className={styles.stripClose}
              aria-label="Close"
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          </div>
        )}
        <div ref={setOverlay} />
      </div>
    </div>,
    document.body
  );
}
