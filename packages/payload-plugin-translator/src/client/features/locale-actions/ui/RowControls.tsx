"use client";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleRow, TranslationScope } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import Button from "../../../shared/ui/Button/index.js";
import { type MenuItem, MoreMenu } from "../../../shared/ui/MoreMenu/index.js";
import type { LocaleCommands } from "./LocaleCommands.types.js";
import { RunControls } from "./RunControls.js";
import type { RunStage } from "./RunControls.types.js";

type RowControlsProps = {
  row: LocaleRow;
  localeLabel: string;
  startDisabled: boolean;
  commands: LocaleCommands;
  onAskAnew: () => void;
};

export function RowControls({
  row,
  localeLabel,
  startDisabled,
  commands,
  onAskAnew,
}: RowControlsProps) {
  const { abilities } = useTranslateKitConfig();
  const askAnew = { label: "Translate anew", onSelect: onAskAnew };

  const menu = (items: readonly MenuItem[]) => {
    return items.length > 0 && <MoreMenu disabled={startDisabled} items={items} />;
  };

  const startButton = (label: string, scope: TranslationScope) => {
    return (
      abilities.translate && (
        <Button
          type="button"
          $variant="outlined-light"
          aria-label={`${label} ${localeLabel}`}
          disabled={startDisabled}
          onClick={() => commands.translate(scope)}
        >
          {label}
        </Button>
      )
    );
  };

  const runControls = (locales: readonly LocaleCode[], stage: RunStage) => {
    return (
      <RunControls
        locales={locales}
        stage={stage}
        commands={commands}
        startDisabled={startDisabled}
      />
    );
  };

  switch (row.kind) {
    case "behind": {
      const hide = { label: "Hide until the source changes", onSelect: commands.hide };
      return (
        <>
          {abilities.staleness && startButton("Update", { kind: "behind" })}
          {menu([
            ...(abilities.translate ? [askAnew] : []),
            ...(abilities.staleness ? [hide] : []),
          ])}
        </>
      );
    }
    case "not-translated":
      return startButton("Translate", { kind: "whole" });
    case "written-by-hand":
      return (
        <>
          {startButton("Translate", { kind: "whole" })}
          {abilities.translate && menu([askAnew])}
        </>
      );
    case "translated":
      return (
        <>
          {startButton("Translate again", { kind: "whole" })}
          {abilities.translate && menu([askAnew])}
        </>
      );
    case "up-to-date":
      return abilities.translate && menu([askAnew]);
    case "queued":
      return runControls(row.locales, "waiting");
    case "translating":
      return runControls(row.locales, "running");
    case "failed":
    case "not-started":
      return runControls(row.locales, "ended");
    default:
      return null;
  }
}
