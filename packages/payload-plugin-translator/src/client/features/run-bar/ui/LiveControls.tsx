"use client";

import { type BarState, liveLine, runControlNames } from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { BarLine } from "./BarLine";
import type { RunCommands } from "./RunCommands.types";
import { RunButton } from "./RunButton";
import { RunRules } from "./RunRules";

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
      <BarLine text={liveLine(state, labelOf, now)} tone="status" aside={<RunRules />} />
      {state.kind === "queued" && abilities.runNow && state.may.run && (
        <RunButton
          command="run-now"
          pending={commands.pending}
          text="Run now"
          name={names.runNow}
          onPress={commands.runNow}
        />
      )}
      {abilities.cancel && state.may.cancel && (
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
