"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { Checkbox } from "../../../shared/ui/Checkbox/index.js";

import styles from "./styles.module.scss";

type IntoSectionProps = {
  candidates: readonly LocaleChoice[];
  unticked: ReadonlySet<LocaleCode>;
  onToggleLocale: (locale: LocaleCode) => void;
};

export function IntoSection({ candidates, unticked, onToggleLocale }: IntoSectionProps) {
  return (
    <section className={styles.section}>
      <h3 className={styles.eyebrow}>Into</h3>
      <div className={styles.picks}>
        {candidates.map(({ code, label }) => (
          <label key={code} className={styles.pick}>
            <Checkbox checked={!unticked.has(code)} onChange={() => onToggleLocale(code)} />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}
