"use client";

import {
  type BarState,
  type RunPlan,
  failedLine,
  runControlNames,
} from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { FailedMessage } from "./FailedMessage.js";
import { IdleControls } from "./IdleControls.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";

import styles from "./styles.module.scss";

type FailedControlsProps = {
  state: Extract<BarState, { kind: "failed" }>;
  plan: RunPlan | null;
  commands: RunCommands;
  labelOf: (locale: string) => string;
};

export function FailedControls({ state, plan, commands, labelOf }: FailedControlsProps) {
  const { abilities } = useTranslateKitConfig();
  return (
    <>
      <div className={styles.group}>
        <FailedMessage text={failedLine(state, labelOf)} />
        {abilities.runNow && (
          <RunButton
            command="retry"
            pending={commands.pending}
            text={`Retry · ${state.retry.length}`}
            name={runControlNames(state.retry.map(labelOf)).retry}
            onPress={commands.retry}
          />
        )}
      </div>
      <div className={styles.group}>
        {plan && state.idle.kind !== "nothing-joinable" && (
          <IdleControls state={state.idle} plan={plan} commands={commands} labelOf={labelOf} />
        )}
        {state.idle.kind === "ready" && (
          <p className={styles.note}>
            Starting a new run replaces the failed one —{" "}
            {new Intl.ListFormat("en", { type: "conjunction" }).format(state.retry.map(labelOf))}{" "}
            stay untranslated.
          </p>
        )}
      </div>
    </>
  );
}
