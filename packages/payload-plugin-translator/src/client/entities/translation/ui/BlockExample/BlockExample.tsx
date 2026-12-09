"use client";

import type { ListAnswer } from "../../model/DocumentEnqueue.types.js";

import styles from "./styles.module.scss";

const ORIGINAL = ["Hero", "Features", "CTA"];
const BY_HAND = ["Quote", "FAQ"];

function Block({ name, look }: { name: string; look: "original" | "copy" | "hand" | "gone" }) {
  const hand = look === "hand" || look === "gone";
  return (
    <span className={`${styles.block} ${styles[look]}`} data-hand={hand || undefined}>
      {look === "gone" ? <s>{name}</s> : name}
    </span>
  );
}

export function BlockExample({ answer }: { answer: ListAnswer }) {
  const kept = answer === "append" ? "hand" : "gone";
  return (
    <figure className={styles.example} aria-hidden="true">
      <figcaption className={styles.caption}>For example</figcaption>
      <dl className={styles.rows}>
        <dt>Original</dt>
        <dd>
          {ORIGINAL.map((name) => (
            <Block key={name} name={name} look="original" />
          ))}
        </dd>
        <dt>Translation now</dt>
        <dd>
          {BY_HAND.map((name) => (
            <Block key={name} name={name} look="hand" />
          ))}
        </dd>
        <dt>After</dt>
        <dd>
          {BY_HAND.map((name) => (
            <Block key={name} name={name} look={kept} />
          ))}
          {ORIGINAL.map((name) => (
            <Block key={name} name={name} look="copy" />
          ))}
        </dd>
      </dl>
    </figure>
  );
}
