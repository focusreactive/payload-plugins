"use client";

import type { RunState } from "../../../../types/wire/RunState";
import { type LocaleRow, isLiveRun } from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index";
import { MoreMenu } from "../../../shared/ui/MoreMenu/index";
import type { LocaleCommands } from "./LocaleActions.types";
import { menuItemsOf } from "./menuItems";

import styles from "./styles.module.scss";

type LocaleActionsProps = {
  localeLabel: string;
  row: LocaleRow;
  run: Pick<RunState, "status"> | null;
  blocked: boolean;
  commands: LocaleCommands;
};

export function LocaleActions({ localeLabel, row, run, blocked, commands }: LocaleActionsProps) {
  const { abilities } = useTranslateKitConfig();
  const items = menuItemsOf({ row, abilities, keep: commands.keep });
  const showsMore = items.length > 0 || commands.pending || isLiveRun(run);

  return (
    <div className={styles.actions}>
      {showsMore && (
        <MoreMenu
          label={`More actions for ${localeLabel}`}
          disabled={blocked || commands.pending || items.length === 0}
          items={items}
        />
      )}
      <ErrorLine error={commands.error} className={styles.error} />
    </div>
  );
}
