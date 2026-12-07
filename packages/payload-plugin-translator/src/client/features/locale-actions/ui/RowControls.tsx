"use client";

import type { ReactNode } from "react";

import type { LocaleRow, TranslationScope } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import Button from "../../../shared/ui/Button/index.js";
import { MoreMenu } from "../../../shared/ui/MoreMenu/index.js";
import { SplitButton } from "../../../shared/ui/SplitButton/index.js";
import type { LocaleActionsState } from "./LocaleActions.types.js";
import { menuItemsOf } from "./menuItems.js";
import { RunControls } from "./RunControls.js";
import type { RunStage } from "./RunControls.types.js";

import styles from "./styles.module.scss";

const STAGE_OF: Readonly<
  Record<Extract<LocaleRow["kind"], "queued" | "translating" | "failed" | "not-started">, RunStage>
> = { queued: "waiting", translating: "running", failed: "ended", "not-started": "ended" };

type RowControlsProps = {
  row: LocaleRow;
  localeLabel: string;
  sourceLabel: string;
  startBlocked: boolean;
  actions: LocaleActionsState;
};

export function RowControls({
  row,
  localeLabel,
  sourceLabel,
  startBlocked,
  actions,
}: RowControlsProps) {
  const { abilities } = useTranslateKitConfig();
  const { commands } = actions;
  const startDisabled = startBlocked || commands.pending;
  const items = menuItemsOf({
    row,
    abilities,
    sourceLabel,
    askRebuild: actions.askRebuild,
    hide: commands.hide,
  });

  const startButton = (label: string, scope: TranslationScope): ReactNode => {
    if (!abilities.translate) return null;
    const button = (
      <Button
        type="button"
        $variant={items.length > 0 ? "unstyled" : "outlined-light"}
        aria-label={`${label} ${localeLabel}`}
        disabled={startDisabled}
        onClick={() => commands.translate(scope)}
      >
        {label}
      </Button>
    );
    if (items.length === 0) return button;
    const menu = (
      <MoreMenu
        trigger="arrow"
        label={`Other ways to translate ${localeLabel}`}
        disabled={startDisabled}
        items={items}
      />
    );
    return <SplitButton tone="light" main={button} menu={menu} />;
  };

  const content = (): ReactNode => {
    switch (row.kind) {
      case "behind":
        return abilities.translate && abilities.staleness
          ? startButton("Update", { kind: "behind" })
          : items.length > 0 && (
              <MoreMenu
                trigger="more"
                label={`More actions for ${localeLabel}`}
                disabled={startDisabled}
                items={items}
              />
            );
      case "not-translated":
      case "written-by-hand":
        return startButton("Translate", { kind: "whole" });
      case "translated":
        return startButton("Translate again", { kind: "whole" });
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
  };

  const shown = content();
  if (!shown) return null;
  return <div className={styles.controls}>{shown}</div>;
}
