"use client";

import {
  type IdleBarState,
  type RunPlan,
  idleReason,
  runControlNames,
  translateText,
} from "../../../entities/translation/index.js";
import { IdleLine } from "./IdleLine.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";

type IdleControlsProps = {
  state: IdleBarState;
  plan: RunPlan;
  commands: RunCommands;
  labelOf: (locale: string) => string;
};

export function IdleControls({ state, plan, commands, labelOf }: IdleControlsProps) {
  if (state.kind === "no-right" || state.kind === "nothing-joinable") return null;
  const labels = plan.ticked.map(({ locale }) => labelOf(locale));
  return (
    <>
      <IdleLine state={state} plan={plan} />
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
