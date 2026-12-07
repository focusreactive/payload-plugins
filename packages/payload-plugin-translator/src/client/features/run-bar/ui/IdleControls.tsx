"use client";

import {
  type IdleBarState,
  type RunPlan,
  idleReason,
  planSummary,
  runControlNames,
  translateText,
} from "../../../entities/translation/index.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";

import styles from "./styles.module.scss";

type IdleControlsProps = {
  state: IdleBarState;
  plan: RunPlan;
  commands: RunCommands;
  labelOf: (locale: string) => string;
};

export function IdleControls({ state, plan, commands, labelOf }: IdleControlsProps) {
  if (state.kind === "no-right") return null;
  if (state.kind === "nothing-tickable") {
    return (
      <p role="status" className={styles.line}>
        Every locale is up to date
      </p>
    );
  }
  const labels = plan.ticked.map(({ locale }) => labelOf(locale));
  return (
    <>
      <p role="status" className={styles.line}>
        {planSummary(plan.ticked.length, plan.fields)}
      </p>
      <RunButton
        command="start"
        pending={commands.pending}
        text={translateText(labels)}
        name={labels.length > 0 ? runControlNames(labels).translate : undefined}
        reason={state.kind === "ready" ? null : idleReason(state, labelOf)}
        primary
        onPress={() => commands.start(plan.ticked.map(({ locale, scope }) => [locale, scope]))}
      />
    </>
  );
}
