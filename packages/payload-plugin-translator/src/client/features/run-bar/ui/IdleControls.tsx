"use client";

import {
  type IdleBarState,
  type LabelOf,
  type RunPlan,
  idleWords,
  planSummary,
  runControlNames,
  translateText,
} from "../../../entities/translation/index.js";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index.js";
import { SplitButton } from "../../../shared/ui/SplitButton/index.js";
import { BarLine } from "./BarLine.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";
import { RunRules } from "./RunRules.js";

type StartControlProps = {
  state: IdleBarState;
  plan: RunPlan;
  commands: RunCommands;
  labelOf: LabelOf;
  rebuild: MenuItem;
  note?: string;
};

type Face = { line: string; text: string; name: string | undefined; reason: string | null };

function faceOf(
  state: Exclude<IdleBarState, { kind: "no-right" | "nothing-joinable" }>,
  plan: RunPlan,
  labelOf: LabelOf
): Face {
  if (state.kind !== "ready") {
    const words = idleWords(state, labelOf);
    return { line: words.line, text: words.button, name: undefined, reason: words.line };
  }
  const labels = plan.ticked.map(({ locale }) => labelOf(locale));
  return {
    line: planSummary(plan.ticked.length, plan.fields),
    text: translateText(labels),
    name: runControlNames(labels).translate,
    reason: null,
  };
}

export function StartControl({ state, plan, commands, labelOf, rebuild, note }: StartControlProps) {
  if (state.kind === "no-right" || state.kind === "nothing-joinable") return null;
  const face = faceOf(state, plan, labelOf);
  return (
    <SplitButton
      main={
        <RunButton
          command="start"
          pending={commands.pending}
          text={face.text}
          name={face.name}
          reason={face.reason}
          note={state.kind === "ready" ? note : undefined}
          primary
          onPress={() => commands.start(plan.ticked.map(({ locale, scope }) => [locale, scope]))}
        />
      }
      menu={{
        label: "More ways to translate",
        items: [rebuild],
        disabled: commands.pending !== null,
      }}
    />
  );
}

export function IdleControls(props: Omit<StartControlProps, "note">) {
  const { state, plan, commands, labelOf } = props;
  if (state.kind === "no-right" || state.kind === "nothing-joinable") return null;
  return (
    <>
      <BarLine
        text={faceOf(state, plan, labelOf).line}
        error={commands.error}
        tone="status"
        aside={state.kind === "ready" && <RunRules />}
      />
      <StartControl {...props} />
    </>
  );
}
