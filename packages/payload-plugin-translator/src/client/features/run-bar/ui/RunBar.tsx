"use client";

import type { ReactNode } from "react";

import type { BarState, RunPlan } from "../../../entities/translation/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import { FailedControls } from "./FailedControls.js";
import { IdleControls } from "./IdleControls.js";
import { LiveControls } from "./LiveControls.js";
import type { RunCommands } from "./RunCommands.types.js";

import styles from "./styles.module.scss";

type RunBarProps = {
  state: BarState;
  plan: RunPlan | null;
  commands: RunCommands;
  labelOf: (locale: string) => string;
  now: Date;
};

function Contents({ state, plan, commands, labelOf, now }: RunBarProps): ReactNode {
  switch (state.kind) {
    case "loading":
      return (
        <p role="status" className={styles.line}>
          Reading the translations…
        </p>
      );
    case "unread":
    case "no-right":
      return null;
    case "queued":
    case "translating":
      return <LiveControls state={state} commands={commands} labelOf={labelOf} now={now} />;
    case "failed":
      return <FailedControls state={state} plan={plan} commands={commands} labelOf={labelOf} />;
    case "nothing-joinable":
    case "up-to-date":
    case "nothing-ticked":
    case "unanswered":
    case "ready":
      return (
        plan && <IdleControls state={state} plan={plan} commands={commands} labelOf={labelOf} />
      );
  }
  const unhandled: never = state;
  return unhandled;
}

export function RunBar(props: RunBarProps) {
  if (props.state.kind === "unread" || props.state.kind === "no-right") return null;
  return (
    <section className={styles.bar} aria-label="Translation run">
      <div className={styles.controls}>
        <Contents {...props} />
      </div>
      <ErrorLine error={props.commands.error} className={styles.error} />
    </section>
  );
}
