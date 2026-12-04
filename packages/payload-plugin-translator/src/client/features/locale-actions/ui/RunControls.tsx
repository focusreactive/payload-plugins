"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import Button from "../../../shared/ui/Button/index.js";
import type { LocaleCommands } from "./LocaleCommands.types.js";
import type { RunStage } from "./RunControls.types.js";

type RunControlsProps = {
  locales: readonly LocaleCode[];
  stage: RunStage;
  commands: LocaleCommands;
  startDisabled: boolean;
};

export function RunControls({ locales, stage, commands, startDisabled }: RunControlsProps) {
  const { abilities } = useTranslateKitConfig();
  const covers = locales.join(", ");
  const startsWork = stage === "waiting" || stage === "ended";
  const startLabel = stage === "ended" ? "Retry" : "Run now";
  return (
    <>
      {startsWork && abilities.runNow && (
        <Button
          type="button"
          $variant="outlined-light"
          title={`Acts on the whole run: ${covers}`}
          aria-label={`${startLabel} the run for ${covers}`}
          disabled={stage === "ended" ? startDisabled : commands.pending}
          onClick={commands.runNow}
        >
          {startLabel}
        </Button>
      )}
      {stage !== "ended" && abilities.cancel && (
        <Button
          type="button"
          $variant="outlined-light"
          title={`Acts on the whole run: ${covers}`}
          aria-label={`Cancel the run for ${covers}`}
          disabled={commands.pending}
          onClick={commands.cancel}
        >
          Cancel
        </Button>
      )}
    </>
  );
}
