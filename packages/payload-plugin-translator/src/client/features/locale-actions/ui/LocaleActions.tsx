"use client";

import { type LocaleRow, rebuildConsequences } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { Confirm } from "../../../shared/ui/Confirm/index.js";
import { ErrorLine } from "../../../shared/ui/ErrorLine/index.js";
import { MoreMenu } from "../../../shared/ui/MoreMenu/index.js";
import type { LocaleActionsState } from "./LocaleActions.types.js";
import { menuItemsOf } from "./menuItems.js";

import styles from "./styles.module.scss";

type LocaleActionsProps = {
  localeLabel: string;
  sourceLabel: string;
  row: LocaleRow;
  blocked: boolean;
  actions: LocaleActionsState;
};

export function LocaleActions({
  localeLabel,
  sourceLabel,
  row,
  blocked,
  actions,
}: LocaleActionsProps) {
  const { abilities } = useTranslateKitConfig();
  const { commands } = actions;
  const disabled = blocked || commands.pending;
  const items = menuItemsOf({
    row,
    abilities,
    sourceLabel,
    askRebuild: actions.askRebuild,
    keep: commands.keep,
  });

  return (
    <div className={styles.actions}>
      {actions.askingRebuild && (
        <Confirm
          className={styles.confirm}
          warning={`Rebuild ${localeLabel} from ${sourceLabel}? ${rebuildConsequences(localeLabel)} The block order becomes ${sourceLabel}'s.`}
          confirm={`Rebuild ${localeLabel}`}
          confirmAriaLabel={`Confirm: rebuild ${localeLabel}`}
          backVariant="outlined-light"
          disabled={disabled}
          onBack={actions.settleRebuild}
          onConfirm={() => {
            actions.settleRebuild();
            commands.rebuild();
          }}
        />
      )}
      {!actions.askingRebuild && items.length > 0 && (
        <MoreMenu
          trigger="more"
          label={`More actions for ${localeLabel}`}
          disabled={disabled}
          items={items}
        />
      )}
      <ErrorLine error={commands.error} className={styles.error} />
    </div>
  );
}
