"use client";

import {
  type BarState,
  type LocaleLabel,
  type RunPlan,
  failedLine,
  replacesFailedRun,
  retryNote,
  retryText,
  runControlNames,
} from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index.js";
import { BarLine } from "./BarLine.js";
import { StartControl } from "./IdleControls.js";
import type { RunCommands } from "./RunCommands.types.js";
import { RunButton } from "./RunButton.js";

type FailedControlsProps = {
  state: Extract<BarState, { kind: "failed" }>;
  plan: RunPlan | null;
  commands: RunCommands;
  labelOf: (locale: string) => string;
  rebuild: MenuItem;
  untranslated: readonly LocaleLabel[];
};

export function FailedControls({
  state,
  plan,
  commands,
  labelOf,
  rebuild,
  untranslated,
}: FailedControlsProps) {
  const { abilities } = useTranslateKitConfig();
  return (
    <>
      <BarLine text={failedLine(state, labelOf)} error={commands.error} tone="alert" />
      {abilities.runNow && (
        <RunButton
          command="retry"
          pending={commands.pending}
          text={retryText(state.retry.length)}
          name={runControlNames(untranslated).retry}
          note={retryNote(untranslated)}
          onPress={commands.retry}
        />
      )}
      {plan && (
        <StartControl
          state={state.idle}
          plan={plan}
          commands={commands}
          labelOf={labelOf}
          rebuild={rebuild}
          note={replacesFailedRun(untranslated)}
        />
      )}
    </>
  );
}
