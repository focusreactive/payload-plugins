"use client";

import { type BarState, liveLine, runControlNames } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";

import styles from "./styles.module.scss";

type LiveControlsProps = {
  state: Extract<BarState, { kind: "queued" | "translating" }>;
  commands: RunCommands;
  labelOf: (locale: string) => string;
  now: Date;
};

export function LiveControls({ state, commands, labelOf, now }: LiveControlsProps) {
  const { abilities } = useTranslateKitConfig();
  const names = runControlNames(state.undelivered.map(labelOf));
  return (
    <>
      <p role="status" className={styles.line}>
        {liveLine(state, labelOf, now)}
      </p>
      {state.kind === "queued" && abilities.runNow && (
        <RunButton
          command="run-now"
          pending={commands.pending}
          text="Run now"
          name={names.runNow}
          onPress={commands.runNow}
        />
      )}
      {abilities.cancel && (
        <RunButton
          command="cancel"
          pending={commands.pending}
          text={`Cancel · ${state.undelivered.length}`}
          name={names.cancel}
          onPress={commands.cancel}
        />
      )}
    </>
  );
}
