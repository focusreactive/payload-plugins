"use client";

import { useEffect, useRef, useState } from "react";

import hit from "../../../shared/ui/HitArea/styles.module.scss";

import styles from "./styles.module.scss";

export function FailedMessage({ text }: { text: string }) {
  const message = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const node = message.current;
    if (!node || open) return;
    const measure = () => setCut(node.scrollHeight > node.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, text]);

  return (
    <div className={styles.line}>
      <p
        ref={message}
        role="alert"
        className={open ? styles.failed : `${styles.failed} ${styles.clamped}`}
      >
        {text}
      </p>
      {(cut || open) && (
        <button
          type="button"
          className={`${styles.more} ${hit.hitArea}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : "Show details"}
        </button>
      )}
    </div>
  );
}
