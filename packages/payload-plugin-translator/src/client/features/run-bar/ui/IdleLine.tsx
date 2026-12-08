"use client";

import {
  type IdleBarState,
  type RunPlan,
  planSummary,
} from "../../../entities/translation/index.js";

import styles from "./styles.module.scss";

type IdleLineProps = {
  state: IdleBarState;
  plan: Pick<RunPlan, "ticked" | "fields">;
};

export function IdleLine({ state, plan }: IdleLineProps) {
  if (state.kind === "nothing-ticked") return null;
  return (
    <p role="status" className={styles.line}>
      {state.kind === "up-to-date"
        ? "Every locale is up to date"
        : planSummary(plan.ticked.length, plan.fields)}
    </p>
  );
}
