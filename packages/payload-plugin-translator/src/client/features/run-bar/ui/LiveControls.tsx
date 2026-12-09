"use client";

import { type BarState, liveLine, runControlNames } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { BarLine } from "./BarLine.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";
import { RunRules } from "./RunRules.js";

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
      <BarLine
        text={liveLine(state, labelOf, now)}
        error={commands.error}
        tone="status"
        aside={<RunRules />}
      />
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
