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
} from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index";
import { BarLine } from "./BarLine";
import { StartControl } from "./IdleControls";
import type { RunCommands } from "./RunCommands.types";
import { RunButton } from "./RunButton";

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
      <BarLine text={failedLine(state, labelOf)} tone="alert" />
      {abilities.runNow && state.may.run && (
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
