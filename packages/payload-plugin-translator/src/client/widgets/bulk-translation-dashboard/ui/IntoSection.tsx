"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { Checkbox } from "../../../shared/ui/Checkbox/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";

import { REBUILD_HINT } from "./batchOptions.js";
import type { BatchOptions, ChangeOptions } from "./CollectionPanel.types.js";
import styles from "./styles.module.scss";

const BEHIND_HINT =
  "Fields whose source changed since their last translation; an empty locale is translated whole.";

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
          <InfoPopover label="About what is behind the source" content={BEHIND_HINT} />
        </div>
      )}
      <div className={styles.option}>
        <label className={styles.pick}>
          <Checkbox
            checked={options.anew}
            onChange={(event) => onOptions({ anew: event.target.checked })}
          />
          Rebuild from the source locale
        </label>
        <InfoPopover label="About rebuilding" content={REBUILD_HINT} />
      </div>
    </section>
  );
}
