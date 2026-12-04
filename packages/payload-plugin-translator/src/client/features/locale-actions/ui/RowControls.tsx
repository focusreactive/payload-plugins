"use client";

import type { LocaleRow, TranslationScope } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import Button from "../../../shared/ui/Button/index.js";
import { type MenuItem, MoreMenu } from "../../../shared/ui/MoreMenu/index.js";
import type { LocaleCommands } from "./LocaleCommands.types.js";
import { RunControls } from "./RunControls.js";
import type { RunStage } from "./RunControls.types.js";

const STAGE_OF: Readonly<
  Record<Extract<LocaleRow["kind"], "queued" | "translating" | "failed" | "not-started">, RunStage>
> = { queued: "waiting", translating: "running", failed: "ended", "not-started": "ended" };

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
  const anew: MenuItem[] = abilities.translate
    ? [{ label: "Translate anew", onSelect: onAskAnew }]
    : [];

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

  switch (row.kind) {
    case "behind": {
      const hide = { label: "Hide until the source changes", onSelect: commands.hide };
      return (
        <>
          {abilities.staleness && startButton("Update", { kind: "behind" })}
          {menu([...anew, ...(abilities.staleness ? [hide] : [])])}
        </>
      );
    }
    case "not-translated":
      return startButton("Translate", { kind: "whole" });
    case "written-by-hand":
      return (
        <>
          {startButton("Translate", { kind: "whole" })}
          {menu(anew)}
        </>
      );
    case "translated":
      return (
        <>
          {startButton("Translate again", { kind: "whole" })}
          {menu(anew)}
        </>
      );
    case "up-to-date":
      return menu(anew);
    case "queued":
    case "translating":
    case "failed":
    case "not-started":
      return (
        <RunControls
          locales={row.locales}
          stage={STAGE_OF[row.kind]}
          commands={commands}
          startDisabled={startDisabled}
        />
      );
    default:
      return null;
  }
}
