"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import styles from "./styles.module.scss";

function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return null;
}

export function StickyFooter({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const footer = ref.current;
    if (footer === null || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const shown = entry?.intersectionRatio ?? 1;
        setStuck(shown > 0 && shown < 1);
      },
      { root: scrollParentOf(footer), threshold: [0, 1] }
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={styles.footer} data-stuck={stuck || undefined}>
      {children}
    </div>
  );
}
