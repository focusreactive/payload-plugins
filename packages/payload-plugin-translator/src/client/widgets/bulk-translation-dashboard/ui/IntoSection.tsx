"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { Checkbox } from "../../../shared/ui/Checkbox/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";

import { ANEW_HINT } from "./batchOptions.js";
import type { BatchOptions, ChangeOptions } from "./CollectionPanel.types.js";
import styles from "./styles.module.scss";

const BEHIND_HINT =
  "Fields whose source changed since their last translation. A locale with nothing in it yet is translated whole.";

type IntoSectionProps = {
  candidates: readonly LocaleChoice[];
  unticked: ReadonlySet<LocaleCode>;
  onToggleLocale: (locale: LocaleCode) => void;
  options: BatchOptions;
  onOptions: ChangeOptions;
};

export function IntoSection({
  candidates,
  unticked,
  onToggleLocale,
  options,
  onOptions,
}: IntoSectionProps) {
  const { abilities } = useTranslateKitConfig();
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
      {abilities.staleness && (
        <div className={styles.option}>
          <label className={styles.pick}>
            <Checkbox
              checked={options.onlyBehind && !options.anew}
              disabled={options.anew}
              onChange={(event) => onOptions({ onlyBehind: event.target.checked })}
            />
            Only what is behind the source
          </label>
          <InfoPopover label={BEHIND_HINT} content={BEHIND_HINT} />
        </div>
      )}
      <div className={styles.option}>
        <label className={styles.pick}>
          <Checkbox
            checked={options.anew}
            onChange={(event) => onOptions({ anew: event.target.checked })}
          />
          Translate anew
        </label>
        <InfoPopover label={ANEW_HINT} content={ANEW_HINT} />
      </div>
    </section>
  );
}
